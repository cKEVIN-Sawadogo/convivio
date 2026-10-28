"""
La charge courte du QR — « CV1.<code>.<signature> » (2026-10-28).

Ce qui a changé et pourquoi : voir `qr_signing.py`. En une phrase : le nom de
l'invité voyageait dans le QR sans que le scanner le lise jamais, et il rendait
les modules deux fois plus petits — trop petits pour la pénombre.

Ce que ces tests défendent, dans l'ordre de gravité :
  1. on ne peut pas forger ni détourner la nouvelle signature ;
  2. les cartons DÉJÀ ENVOYÉS, à l'ancien format, ouvrent toujours la porte ;
  3. tout ce qui émet un QR émet le nouveau format, et le même ;
  4. le gain annoncé — des modules plus gros — existe vraiment.
"""

import json
import os
import string
import sys
import tempfile

import pytest

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import carte_tampon as ct          # noqa: E402
import qr_signing as qs            # noqa: E402
import scan_admission as sa        # noqa: E402

CLE = "cle-hmac-de-test-evenement-1"
AUTRE_CLE = "cle-hmac-d-un-autre-evenement"
CODES = ["a3f91c0d", "G0002", "Table.3.B", "Café-1", "x" * 40]


# --- 1. On ne forge pas, on ne détourne pas ---------------------------------

@pytest.mark.parametrize("code", CODES)
def test_aller_retour(code):
    res = qs.decoder_qr(qs.charge_invite(code, CLE), CLE)
    assert res["valide"] is True
    assert res["donnees"]["code"] == code


def test_la_forme_exacte():
    charge = qs.charge_invite("a3f91c0d", CLE)
    prefixe, code, signature = charge.split(".")
    assert prefixe + "." == qs.PREFIXE
    assert len(signature) == qs.LONGUEUR_SIGNATURE == 16
    assert set(signature) <= set(string.ascii_uppercase + "234567")


def _alterer_un_caractere(texte, position):
    c = texte[position]
    return texte[:position] + ("B" if c != "B" else "C") + texte[position + 1:]


def test_changer_le_code_casse_la_signature():
    """Le coeur de l'attestation : on ne garde pas une signature valide en
    remplaçant le code par celui d'un autre invité."""
    charge = qs.charge_invite("a3f91c0d", CLE)
    autre = charge.replace("a3f91c0d", "a3f91c0e")
    assert qs.decoder_qr(autre, CLE)["valide"] is False


@pytest.mark.parametrize("position", range(-16, 0))
def test_changer_un_seul_caractere_de_signature_casse_tout(position):
    charge = qs.charge_invite("a3f91c0d", CLE)
    assert qs.decoder_qr(_alterer_un_caractere(charge, position), CLE)["valide"] is False


def test_un_qr_ne_vaut_que_chez_son_evenement():
    assert qs.decoder_qr(qs.charge_invite("a3f91c0d", CLE), AUTRE_CLE)["valide"] is False


@pytest.mark.parametrize("abime", [
    "CV1.", "CV1..", "CV1.a3f91c0d", "CV1.a3f91c0d.",
    "CV1..PQ4HXCR3CUJ6JU5D",                   # code vide
    "CV1.a3f91c0d.PQ4HXCR3CUJ6",                # signature tronquée
    "CV1.a3f91c0d.pq4hxcr3cuj6ju5d",            # minuscules : hors alphabet
    "CV1.a3f91c0d.PQ4HXCR3CUJ6JU5D0",           # trop longue
    "CV1.a3f91c0d.PQ4HXCR3CUJ6JU5!",            # caractère étranger
])
def test_les_charges_abimees_sont_refusees(abime):
    assert qs.decoder_qr(abime, CLE)["valide"] is False


def test_les_deux_formats_ne_se_pretent_pas_leurs_signatures():
    """La séparation de domaine « CV1| » : un HMAC du code SANS ce préfixe ne
    doit pas valoir signature. Sans elle, une signature fabriquée pour un autre
    usage du même HMAC pourrait servir de passe-partout."""
    import base64, hashlib, hmac
    sans_domaine = base64.b32encode(
        hmac.new(CLE.encode(), b"a3f91c0d", hashlib.sha256).digest()[:10]).decode()
    assert qs.decoder_qr(f"CV1.a3f91c0d.{sans_domaine}", CLE)["valide"] is False


@pytest.mark.parametrize("entree", [None, 42, "", "CV1.\x00", "CV1." + "a" * 5000, ["CV1."]])
def test_le_decodeur_ne_leve_jamais(entree):
    """Les routes de pointage l'appellent sur une entrée publique : une
    exception y serait un 500 à la porte."""
    assert qs.decoder_qr(entree, CLE)["valide"] is False


def test_pas_de_charge_sans_code():
    with pytest.raises(ValueError):
        qs.charge_invite("", CLE)


# --- 2. Les cartons déjà envoyés ouvrent toujours la porte ------------------

def _ancien(code="A7F3K2", cle=CLE):
    return qs.encoder_qr({"c": code, "n": "Ouedraogo", "p": "Awa", "acc": 0}, cle)


def test_l_ancien_format_est_toujours_atteste():
    code, mode = sa.resoudre(_ancien(), CLE)
    assert (code, mode) == ("A7F3K2", sa.SCANNE)


def test_le_nouveau_format_est_atteste():
    code, mode = sa.resoudre("  " + qs.charge_invite("a3f91c0d", CLE) + "\n", CLE)
    assert (code, mode) == ("a3f91c0d", sa.SCANNE)


def test_le_nouveau_format_n_est_jamais_pris_pour_un_code_tape():
    """Sans la branche dédiée, « CV1.a3f91c0d.… » (29 caractères, sous la
    borne du code nu) aurait été traité comme un code TAPÉ : aucun invité ne
    porte ce code, et toutes les cartes du nouveau format auraient été
    refusées le jour du changement."""
    code, _ = sa.resoudre(qs.charge_invite("a3f91c0d", CLE), CLE)
    assert code == "a3f91c0d"


def test_une_signature_fausse_ne_retombe_jamais_sur_le_code_nu():
    """La règle de `scan_admission` : abîmer la signature ne doit pas faire
    entrer par le chemin « saisi »."""
    abime = _alterer_un_caractere(qs.charge_invite("a3f91c0d", CLE), -1)
    with pytest.raises(sa.AdmissionRefusee):
        sa.resoudre(abime, CLE)
    with pytest.raises(sa.AdmissionRefusee):
        sa.resoudre(qs.charge_invite("a3f91c0d", AUTRE_CLE), CLE)


def test_le_mode_consigne_suit_la_preuve():
    charge = qs.charge_invite("a3f91c0d", CLE)
    assert sa.mode_de_confirmation(charge, "a3f91c0d", CLE) == sa.SCANNE
    # Un QR valide pour quelqu'un d'autre ne prouve rien sur cette personne.
    assert sa.mode_de_confirmation(charge, "autre", CLE) == sa.SAISI


# --- 3. Tout émet le même format --------------------------------------------

def test_les_cartons_du_studio_portent_le_nouveau_format(monkeypatch):
    import io
    import carte_document as cd
    import modeles
    from PIL import Image
    capture = []
    vrai = ct.dessiner_qr
    monkeypatch.setattr(ct, "dessiner_qr",
                        lambda charge, *a, **k: capture.append(charge) or vrai(charge, *a, **k))
    doc = cd.valider(modeles.composer("croix", "or_ivoire"), "ev")
    fond = io.BytesIO()
    Image.new("RGB", (int(cd.mm_en_px(105, 100)), int(cd.mm_en_px(148, 100))),
              "white").save(fond, "PNG")
    ct.tamponner(fond.getvalue(), doc,
                 {"code": "a3f91c0d", "nom": "Ouédraogo-Kaboré", "prenom": "Marie"},
                 CLE, 100)
    assert capture == [qs.charge_invite("a3f91c0d", CLE)]
    assert "Ouédraogo" not in capture[0], "le nom voyage encore dans le QR"


def test_le_moteur_historique_porte_le_nouveau_format(monkeypatch):
    """Les douze événements d'avant le studio génèrent encore par ce moteur.

    Aucun `try/except` ici : la première version en avait un, « on ne teste
    que la charge ». Il aurait aussi avalé une génération cassée — un test qui
    ne peut pas voir le moteur tomber ne garde que la moitié de ce qu'il
    prétend garder. On espionne le vrai dessin du QR, on ne le remplace pas.
    """
    import invitations
    capture = []
    vrai = invitations._qr_image
    monkeypatch.setattr(invitations, "_qr_image",
                        lambda charge, *a, **k: capture.append(charge) or vrai(charge, *a, **k))
    sorties = invitations.generer_images(
        {"nom_marie": "A", "nom_mariee": "B", "theme": next(iter(invitations.THEMES))},
        {"code": "a3f91c0d", "nom": "X", "prenom": "Y"}, CLE)
    assert sorties.get("recto"), "le moteur historique n'a rien produit"
    assert capture == [qs.charge_invite("a3f91c0d", CLE)]


# --- 4. Le gain annoncé existe ----------------------------------------------

def test_moitie_moins_de_modules_qu_avant():
    """Ce test porte la raison d'être du changement. S'il tombe, le QR a
    regrossi et la lecture en pénombre est à re-mesurer."""
    ancien = ct._matrice_qr(qs.encoder_qr(
        {"c": "a3f91c0d", "n": "Ouédraogo-Kaboré", "p": "Marie-Christine", "acc": 3}, CLE))
    nouveau = ct._matrice_qr(qs.charge_invite("a3f91c0d", CLE))
    assert len(ancien) >= 53
    assert len(nouveau) <= 37
    # Le pire cas : un code importé de 40 caractères, la borne du schéma.
    assert len(ct._matrice_qr(qs.charge_invite("x" * 40, CLE))) <= 41


# --- Le parcours entier, par l'API ------------------------------------------

@pytest.fixture()
def client():
    from app import create_app
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _evenement_avec_invite(client, email, code="a3f91c0d"):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    jeton = r.get_json()["jeton"]
    h = {"Authorization": f"Bearer {jeton}"}
    ev = client.post("/api/evenements", headers=h, json={}).get_json()
    client.post(f"/api/evenements/{ev['id']}/invites", headers=h,
                json={"nom": "Kaboré", "prenom": "Awa", "code": code})
    cle = client.get(f"/api/evenements/{ev['id']}", headers=h).get_json()["cle_hmac"]
    return ev["id"], h, cle


def test_la_porte_s_ouvre_avec_le_nouveau_qr(client):
    ev, h, cle = _evenement_avec_invite(client, "qrcourt-porte@test.com")
    r = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h,
                    json={"qr": qs.charge_invite("a3f91c0d", cle)})
    assert r.get_json()["autorise"] is True


def test_et_toujours_avec_l_ancien(client):
    ev, h, cle = _evenement_avec_invite(client, "qrcourt-ancien@test.com")
    r = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h,
                    json={"qr": _ancien("a3f91c0d", cle)})
    assert r.get_json()["autorise"] is True


def test_le_qr_d_un_autre_evenement_reste_refuse(client):
    ev, h, _ = _evenement_avec_invite(client, "qrcourt-autre@test.com")
    r = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h,
                    json={"qr": qs.charge_invite("a3f91c0d", "une-autre-cle")})
    assert r.get_json()["autorise"] is False


def test_le_qr_a_l_ecran_est_celui_du_carton(client, monkeypatch):
    """L'invité ne doit pas avoir deux QR selon qu'il montre son écran ou son
    papier. Les deux passent désormais par la même fonction ; on le vérifie
    sur la route elle-même."""
    import qrcode
    capture = []
    vrai = qrcode.make
    monkeypatch.setattr(qrcode, "make", lambda data, **k: capture.append(data) or vrai(data, **k))
    ev, _, cle = _evenement_avec_invite(client, "qrcourt-ecran@test.com")
    r = client.get(f"/api/rsvp/{ev}/a3f91c0d/qr.png")
    assert r.status_code == 200
    assert capture == [qs.charge_invite("a3f91c0d", cle)]


# --- Le code TAPÉ, repli du QR illisible (défaut trouvé le 2026-10-28) -------
#
# Le code est imprimé EN CAPITALES sous le QR ; les codes automatiques sont en
# minuscules. L'agent tapait ce qu'il lisait, et l'invité était refusé. Le
# repli ne marchait pour aucun code automatique — le soir même où, en
# pénombre, le QR ne se lit pas.

def _avec_code_auto(client, email):
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = client.post("/api/evenements", headers=h, json={}).get_json()["id"]
    client.post(f"/api/evenements/{ev}/invites", headers=h, json={"nom": "Traoré", "prenom": "Awa"})
    code = client.get(f"/api/evenements/{ev}/invites", headers=h).get_json()[0]["code"]
    return ev, h, code


def test_le_code_imprime_en_capitales_ouvre_la_porte(client):
    ev, h, code = _avec_code_auto(client, "tape-capitales@test.com")
    assert code == code.lower() and code != code.upper(), "le code auto n'est plus en minuscules"
    imprime = code.upper()                       # ce que l'agent lit et tape

    v = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h, json={"qr": imprime}).get_json()
    assert v["autorise"] is True, v
    assert v["mode"] == "saisi"
    # Le serveur renvoie le code CANONIQUE : c'est lui que le scanner confirme.
    assert v["invite"]["code"] == code

    # Et même si un client confirmait avec le texte tapé, ça tient.
    c = client.post(f"/api/evenements/{ev}/confirmer-arrivee", headers=h,
                    json={"code": imprime, "qr": imprime, "presents": 1}).get_json()
    assert c.get("confirme") is True, c


def test_deux_codes_qui_ne_different_que_par_la_casse_ne_sont_pas_departages(client):
    r = client.post("/api/auth/inscription", json={"email": "tape-ambigu@test.com",
                                                  "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = client.post("/api/evenements", headers=h, json={}).get_json()["id"]
    for code, nom in (("Ab12", "Un"), ("AB12", "Deux")):
        client.post(f"/api/evenements/{ev}/invites", headers=h, json={"nom": nom, "code": code})

    v = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h, json={"qr": "ab12"}).get_json()
    assert v["autorise"] is False and "ambigu" in v["raison"].lower()
    # L'exact garde la priorité : « AB12 » désigne sans doute possible le second.
    v = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h, json={"qr": "AB12"}).get_json()
    assert v["autorise"] is True and v["invite"]["nom"] == "Deux"


def test_la_tolerance_ne_traverse_pas_les_evenements(client):
    """Insensible à la casse, mais toujours DANS l'événement."""
    ev1, h1, code = _avec_code_auto(client, "tape-ev1@test.com")
    ev2 = client.post("/api/evenements", headers=h1, json={}).get_json()["id"]
    v = client.post(f"/api/evenements/{ev2}/verifier-qr", headers=h1,
                    json={"qr": code.upper()}).get_json()
    assert v["autorise"] is False


# --- Trouvés en revue (2026-10-28) ------------------------------------------

@pytest.mark.parametrize("forge", ['{"d":{"c":"A1"},"s":"é"}', '{"d":{"c":"A1"},"s":"ÿ中"}'])
def test_une_signature_non_ascii_est_refusee_et_ne_fait_pas_tomber_la_route(forge):
    """`hmac.compare_digest` sur deux chaînes lève TypeError au premier
    caractère non ASCII. Ce QR forgé faisait répondre 500 aux routes de
    pointage — le défaut datait de l'origine du module."""
    assert qs.decoder_qr(forge, CLE)["valide"] is False
    with pytest.raises(sa.AdmissionRefusee):
        sa.resoudre(forge, CLE)


def test_la_route_repond_un_refus_pas_un_500(client):
    ev, h, _ = _evenement_avec_invite(client, "revue-500@test.com")
    r = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h,
                    json={"qr": '{"d":{"c":"a3f91c0d"},"s":"é"}'})
    assert r.status_code == 200 and r.get_json()["autorise"] is False


def test_une_entree_plus_longue_qu_un_qr_n_est_pas_analysee(monkeypatch):
    """Un QR ne porte pas plus de 2 953 octets. Au-delà, l'entrée ne vient pas
    d'un QR : refusée AVANT tout parsing.

    La première version de ce test vérifiait seulement le refus — et passait
    sans la borne, parce que l'entrée géante finissait refusée quand même,
    après avoir été analysée. Elle gardait le résultat, pas la protection. On
    mesure donc ce que la borne protège : que rien ne soit parsé.
    """
    appels = []
    monkeypatch.setattr(sa.json, "loads", lambda *a, **k: appels.append("json") or {})
    monkeypatch.setattr(sa.qr_signing, "decoder_qr",
                        lambda *a, **k: appels.append("qr") or {"valide": False, "erreur": "x"})
    for geant in ("{" + " " * (sa.QR_MAX + 1) + "}", qs.PREFIXE + "x" * sa.QR_MAX):
        with pytest.raises(sa.AdmissionRefusee):
            sa.resoudre(geant, CLE)
    assert appels == [], f"l'entrée géante a été analysée : {appels}"


def test_la_tolerance_de_casse_s_arrete_a_l_ascii(client):
    """La docstring promettait l'ASCII, le code ne le faisait pas : PostgreSQL
    abaisse « É », SQLite non. Le même code aurait été trouvé en production et
    pas dans les tests — un comportement que la suite ne pouvait pas voir."""
    r = client.post("/api/auth/inscription", json={"email": "revue-ascii@test.com",
                                                  "mot_de_passe": "motdepasse123"})
    h = {"Authorization": f"Bearer {r.get_json()['jeton']}"}
    ev = client.post("/api/evenements", headers=h, json={}).get_json()["id"]
    client.post(f"/api/evenements/{ev}/invites", headers=h, json={"nom": "Z", "code": "Café-1"})
    v = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h, json={"qr": "CAFÉ-1"}).get_json()
    assert v["autorise"] is False
    v = client.post(f"/api/evenements/{ev}/verifier-qr", headers=h, json={"qr": "Café-1"}).get_json()
    assert v["autorise"] is True
