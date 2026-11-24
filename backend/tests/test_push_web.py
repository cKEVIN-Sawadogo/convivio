"""Le push web (push_web.py, ADR-011). Registre A : chiffrement, signature,
adresse appelée."""
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# RFC 8291, annexe A : le vecteur de test officiel.
RFC = {
    "clair": b"When I grow up, I want to be a watermelon",
    "as_private": "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
    "ua_public": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    "ua_private": "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
    "sel": "DGv6ra1nlYgDCS1FRnbzlw",
    "auth": "BTBZMqHH6r4Tts7J_aSIgg",
    "attendu": ("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_"
                "yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"),
}


def test_le_chiffrement_rend_exactement_le_vecteur_de_la_rfc_8291():
    import push_web as pw
    corps = pw.chiffrer(RFC["clair"], RFC["ua_public"], RFC["auth"],
                        sel=pw.deb64(RFC["sel"]), cle_serveur=pw.cle_privee(RFC["as_private"]))
    assert pw.b64(corps) == RFC["attendu"]


def _dechiffrer(corps, ua_private_b64, auth_b64):
    """Le côté NAVIGATEUR, écrit indépendamment (RFC 8188 + 8291)."""
    import hashlib
    import hmac
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    import push_web as pw
    h = lambda k, d: hmac.new(k, d, hashlib.sha256).digest()  # noqa: E731
    sel, idlen = corps[:16], corps[20]
    as_pub = corps[21:21 + idlen]
    ua = pw.cle_privee(ua_private_b64)
    ua_pub = ua.public_key().public_bytes(__import__("cryptography").hazmat.primitives.serialization.Encoding.X962,
                                          __import__("cryptography").hazmat.primitives.serialization.PublicFormat.UncompressedPoint)
    ecdh = ua.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
    ikm = h(h(pw.deb64(auth_b64), ecdh), b"WebPush: info\x00" + ua_pub + as_pub + b"\x01")
    prk = h(sel, ikm)
    clair = AESGCM(h(prk, b"Content-Encoding: aes128gcm\x00\x01")[:16]).decrypt(
        h(prk, b"Content-Encoding: nonce\x00\x01")[:12], corps[21 + idlen:], None)
    assert clair.endswith(b"\x02")
    return clair[:-1]


def test_un_message_neuf_se_relit_cote_navigateur_et_change_a_chaque_envoi():
    import push_web as pw
    a = pw.chiffrer("Photo à valider".encode(), RFC["ua_public"], RFC["auth"])
    b = pw.chiffrer("Photo à valider".encode(), RFC["ua_public"], RFC["auth"])
    assert a != b, "sel et clé éphémère neufs à chaque message"
    assert _dechiffrer(a, RFC["ua_private"], RFC["auth"]).decode() == "Photo à valider"


def test_abonnement_et_message_invalides_refuses():
    import push_web as pw
    with pytest.raises(ValueError):
        pw.chiffrer(b"x", "AAAA", RFC["auth"])
    with pytest.raises(ValueError):
        pw.chiffrer(b"x" * (pw.MAX_CLAIR + 1), RFC["ua_public"], RFC["auth"])


@pytest.mark.parametrize("adresse", [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QGt",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
])
def test_les_services_de_push_connus_sont_acceptes(adresse):
    import push_web as pw
    assert pw.adresse_valide(adresse)


@pytest.mark.parametrize("adresse", [
    "http://fcm.googleapis.com/fcm/send/abc",            # pas https
    "https://fcm.googleapis.com:8443/x",                  # autre port
    "https://user:mdp@fcm.googleapis.com/x",              # identifiants
    "https://127.0.0.1/x", "https://localhost/x",         # le serveur lui-même
    "https://169.254.169.254/latest/meta-data",           # métadonnées du nuage
    "https://fcm.googleapis.com.attaquant.example/x",     # faux suffixe
    "https://notify.windows.com/x",                        # le suffixe seul
    "https://evilnotify.windows.com.example/x",
    "file:///etc/passwd", "", None, "https://[::1]/x",
])
def test_toute_autre_adresse_est_refusee_ssrf(adresse):
    import push_web as pw
    assert not pw.adresse_valide(adresse)
    with pytest.raises(ValueError):
        pw.envoyer({"endpoint": adresse, "p256dh": RFC["ua_public"], "auth": RFC["auth"]}, {"t": 1},
                   pw.cle_privee(RFC["as_private"]), "mailto:contact@conviviotech.com",
                   session_http=_Interdit())


class _Interdit:
    def post(self, *a, **k):
        raise AssertionError("aucun appel réseau vers une adresse refusée")


def test_la_signature_vapid_se_verifie_et_vise_le_seul_service_de_push():
    import base64
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
    import push_web as pw
    cle = pw.cle_privee(RFC["as_private"])
    entete = pw.entete_vapid("https://fcm.googleapis.com/fcm/send/abc", cle, "mailto:contact@conviviotech.com",
                             maintenant=1_000_000)
    t = entete.split("t=")[1].split(",")[0]
    k = entete.split("k=")[1]
    tete, corps, sig = t.split(".")
    rev = json.loads(pw.deb64(corps))
    assert rev == {"aud": "https://fcm.googleapis.com", "exp": 1_000_000 + 12 * 3600,
                   "sub": "mailto:contact@conviviotech.com"}
    assert json.loads(pw.deb64(tete))["alg"] == "ES256"
    brut = pw.deb64(sig)
    publique = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), pw.deb64(k))
    publique.verify(encode_dss_signature(int.from_bytes(brut[:32], "big"), int.from_bytes(brut[32:], "big")),
                    f"{tete}.{corps}".encode(), ec.ECDSA(hashes.SHA256()))
    assert base64  # (import gardé pour la lisibilité du test)


def test_envoyer_poste_le_message_chiffre_avec_les_bons_en_tetes():
    import push_web as pw

    class _Http:
        def post(self, url, data, timeout, allow_redirects, headers):
            self.vu = (url, data, allow_redirects, headers)
            return type("R", (), {"status_code": 201})()
    http = _Http()
    code = pw.envoyer({"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "p256dh": RFC["ua_public"],
                       "auth": RFC["auth"]}, {"titre": "Photo à valider"},
                      pw.cle_privee(RFC["as_private"]), "mailto:contact@conviviotech.com", session_http=http)
    url, data, redir, h = http.vu
    assert code == 201 and redir is False
    assert h["Content-Encoding"] == "aes128gcm" and h["Urgency"] == "high" and h["Authorization"].startswith("vapid t=")
    assert json.loads(_dechiffrer(data, RFC["ua_private"], RFC["auth"])) == {"titre": "Photo à valider"}
