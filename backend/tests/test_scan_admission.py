"""
SCAN-01 — la saisie manuelle doit fonctionner en ligne comme hors-ligne.

Ces tests portent sur la porte. Leur échec ne se voit pas en développement :
il se voit un samedi soir, avec un invité refoulé et une file derrière lui.

Le test qui compte le plus est `test_signature_fausse_ne_degrade_pas` : sans
lui, on aurait réparé la saisie manuelle en rendant la signature contournable.
"""

import json

import pytest

import qr_signing
import scan_admission as sa

CLE = "cle-hmac-de-test-evenement-1"
AUTRE_CLE = "cle-hmac-d-un-autre-evenement"


def payload(code="A7F3K2", cle=CLE, nom="Ouedraogo", prenom="Awa", acc=0):
    return qr_signing.encoder_qr(
        {"c": code, "n": nom, "p": prenom, "acc": acc}, cle)


# --- Le chemin nominal : un QR scanné ---------------------------------------

def test_qr_signe_donne_le_code_et_le_mode_scanne():
    code, mode = sa.resoudre(payload(), CLE)
    assert code == "A7F3K2"
    assert mode == sa.SCANNE


def test_espaces_autour_du_payload_toleres():
    code, mode = sa.resoudre("  " + payload() + "\n", CLE)
    assert (code, mode) == ("A7F3K2", sa.SCANNE)


# --- Le défaut réparé : le code tapé à la main ------------------------------

def test_code_nu_accepte_et_marque_saisi():
    """Le cœur de SCAN-01. Avant le correctif, cette entrée produisait
    « Refusé — JSON invalide » et l'invité restait dehors."""
    code, mode = sa.resoudre("A7F3K2", CLE)
    assert code == "A7F3K2"
    assert mode == sa.SAISI


def test_code_nu_avec_espaces_nettoye():
    code, mode = sa.resoudre("  A7F3K2  ", CLE)
    assert (code, mode) == ("A7F3K2", sa.SAISI)


def test_code_nu_ne_depend_pas_de_la_cle():
    """Un code tapé n'atteste rien de cryptographique : il ne doit surtout pas
    échouer parce que la clé de l'événement a changé."""
    code, mode = sa.resoudre("A7F3K2", AUTRE_CLE)
    assert (code, mode) == ("A7F3K2", sa.SAISI)


# --- Registre A : ce qui doit rester refusé ---------------------------------

def test_signature_fausse_ne_degrade_pas():
    """LE test de ce fichier.

    Un payload dont la signature est cassée ne doit JAMAIS retomber sur le
    chemin « code nu ». Sinon la vérification de signature deviendrait
    contournable : il suffirait d'abîmer volontairement la signature pour
    passer en mode permissif.
    """
    p = json.loads(payload())
    p["s"] = "0" * 64
    with pytest.raises(sa.AdmissionRefusee):
        sa.resoudre(json.dumps(p), CLE)


def test_qr_d_un_autre_evenement_refuse():
    """La promesse centrale du produit : un QR ne vaut que pour SON événement."""
    with pytest.raises(sa.AdmissionRefusee):
        sa.resoudre(payload(cle=AUTRE_CLE), CLE)


def test_payload_tronque_refuse_et_non_pris_pour_un_code():
    """Un QR mal lu par la caméra commence par « { » et ne se termine pas.
    Le prendre pour un code de 200 caractères serait absurde."""
    with pytest.raises(sa.AdmissionRefusee, match="illisible"):
        sa.resoudre(payload()[:20], CLE)


def test_json_sans_les_champs_attendus_refuse():
    with pytest.raises(sa.AdmissionRefusee, match="illisible"):
        sa.resoudre('{"autre": 1}', CLE)


def test_champs_presents_mais_de_mauvais_types_refuses():
    """Le défaut que ce test a attrapé (2026-08-06).

    `{"d": 1, "s": 2}` a la bonne FORME — un objet avec `d` et `s` — mais pas
    les bons types. Il traversait `qr_signing.decoder_qr` jusqu'à
    `hmac.compare_digest(2, "...")`, qui lève un TypeError.

    Or les deux endpoints de pointage appellent `decoder_qr` directement, sur
    une entrée publique : un payload fabriqué produisait donc un **500** là où
    un refus propre était attendu. Corrigé des deux côtés — dans `qr_signing`
    (la source) et ici (la frontière, qui ne suppose rien de ce qu'il y a
    derrière elle).
    """
    with pytest.raises(sa.AdmissionRefusee, match="illisible"):
        sa.resoudre('{"d": 1, "s": 2}', CLE)


def test_qr_signing_refuse_proprement_les_mauvais_types():
    """Non-régression à la source : `decoder_qr` répond, il ne lève pas."""
    res = qr_signing.decoder_qr('{"d": 1, "s": 2}', CLE)
    assert res["valide"] is False
    assert res["donnees"] is None


def test_qr_signing_nominal_intact():
    """Le correctif ci-dessus ne doit rien changer au chemin normal."""
    res = qr_signing.decoder_qr(payload(), CLE)
    assert res["valide"] is True
    assert res["donnees"]["code"] == "A7F3K2"


def test_entree_vide_refusee():
    for vide in ("", "   ", None, 42):
        with pytest.raises(sa.AdmissionRefusee):
            sa.resoudre(vide, CLE)


def test_code_trop_long_refuse():
    """`Invite.code` est un String(40) : au-delà, ce n'est pas un code."""
    with pytest.raises(sa.AdmissionRefusee, match="trop long"):
        sa.resoudre("X" * (sa.CODE_MAX + 1), CLE)


def test_code_a_la_longueur_limite_accepte():
    code, mode = sa.resoudre("X" * sa.CODE_MAX, CLE)
    assert (code, mode) == ("X" * sa.CODE_MAX, sa.SAISI)


def test_payload_valide_sans_code_refuse():
    with pytest.raises(sa.AdmissionRefusee, match="sans code"):
        sa.resoudre(payload(code=""), CLE)


# --- Le mode consigné sur l'arrivée -----------------------------------------

def test_mode_scanne_si_le_payload_prouve_ce_code():
    assert sa.mode_de_confirmation(payload(), "A7F3K2", CLE) == sa.SCANNE


def test_mode_saisi_sans_payload():
    """Le défaut est la preuve la plus FAIBLE : en cas de doute, on inscrit
    « saisi ». Un client ne peut pas obtenir « scanné » sans le prouver."""
    assert sa.mode_de_confirmation(None, "A7F3K2", CLE) == sa.SAISI
    assert sa.mode_de_confirmation("", "A7F3K2", CLE) == sa.SAISI


def test_mode_saisi_si_le_code_tape_est_transmis():
    assert sa.mode_de_confirmation("A7F3K2", "A7F3K2", CLE) == sa.SAISI


def test_payload_d_un_autre_invite_ne_prouve_rien_pour_celui_ci():
    """Un QR valide pour Awa ne prouve rien sur l'entrée de Boubacar. Sans ce
    contrôle, un seul QR légitime rendrait « scanné » toutes les arrivées."""
    assert sa.mode_de_confirmation(payload(code="AUTRE1"), "A7F3K2", CLE) == sa.SAISI


def test_payload_mal_signe_ne_donne_jamais_scanne():
    p = json.loads(payload())
    p["s"] = "0" * 64
    assert sa.mode_de_confirmation(json.dumps(p), "A7F3K2", CLE) == sa.SAISI


def test_mode_de_confirmation_ne_leve_jamais():
    """Consigner un mode ne doit jamais empêcher quelqu'un d'entrer : à ce
    stade la personne est déjà autorisée. En cas de doute, « saisi »."""
    for entree in ("{{{", "\x00", "X" * 500, '{"d":1,"s":2}', b"octets", {}, [1]):
        assert sa.mode_de_confirmation(entree, "A7F3K2", CLE) == sa.SAISI



# --- De quoi éprouver la lecture de bout en bout -----------------------------
#
# Les tests ci-dessus sont unitaires : ils n'ont besoin ni de base ni d'HTTP.
# Ceux qui suivent vérifient que ce qui est ÉCRIT à la porte se RELIT le
# lendemain — ce qui exige la chaîne entière, sinon on teste une fonction et
# non une promesse.

import os
import sys
import tempfile

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///" + tempfile.NamedTemporaryFile(suffix=".db", delete=False).name)
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _a(jeton):
    return {"Authorization": f"Bearer {jeton}"}


@pytest.fixture()
def client_scan():
    """Un événement pointable : deux invités, et la clé HMAC de l'événement."""
    from app import create_app

    app = create_app()
    app.testing = True
    with app.test_client() as c:
        r = c.post("/api/auth/inscription",
                   json={"email": f"porte-{os.urandom(4).hex()}@test.com",
                         "mot_de_passe": "motdepasse123"})
        jeton = r.get_json()["jeton"]
        ev = c.post("/api/evenements", headers=_a(jeton),
                    json={"nom_marie": "Moussa", "nom_mariee": "Awa"}).get_json()["id"]
        for code, prenom, nom in (("AAA111", "Awa", "Ouédraogo"),
                                  ("BBB222", "Salif", "Kaboré")):
            c.post(f"/api/evenements/{ev}/invites", headers=_a(jeton),
                   json={"code": code, "prenom": prenom, "nom": nom,
                         "accompagnants_max": 2})
        cle = c.get(f"/api/evenements/{ev}",
                    headers=_a(jeton)).get_json()["cle_hmac"]
        yield c, jeton, ev, cle


# --- Lire ce qu'on a écrit ----------------------------------------------------
#
# `mode_admission` était écrit et lu NULLE PART : ni dans `to_dict()`, ni dans
# l'export CSV, ni dans les statistiques. La migration 0032 dit pourtant que la
# colonne répond à « comment cette personne est-elle entrée ? », le lendemain,
# en cas de litige — et la seule façon de poser la question était un SELECT à
# la main sur la production.
#
# Une donnée qu'on ne sait pas lire n'est pas une donnée, c'est un octet.

def test_le_registre_separe_l_atteste_de_l_affirme(client_scan):
    """Les deux modes ne se valent pas, et le registre ne les mélange pas.

    Un QR signé est ATTESTÉ — la signature HMAC par événement prouve qu'il n'a
    été ni forgé ni rejoué. Un code tapé est AFFIRMÉ : il prouve seulement que
    quelqu'un connaissait le code. Le produit vend la première garantie ; les
    confondre dans un même compte l'affaiblirait en silence.
    """
    import registre_admission as ra
    from db import get_session

    client, jeton, ev, cle = client_scan
    # Un invité entre par son QR signé, l'autre par son code tapé.
    qr = qr_signing.encoder_qr(
        {"c": "AAA111", "n": "Ouédraogo", "p": "Awa", "acc": []}, cle)
    client.post(f"/api/evenements/{ev}/confirmer-arrivee", headers=_a(jeton),
                json={"code": "AAA111", "heure": "18:10", "presents": 1, "qr": qr})
    client.post(f"/api/evenements/{ev}/confirmer-arrivee", headers=_a(jeton),
                json={"code": "BBB222", "heure": "18:20", "presents": 2,
                      "qr": "BBB222"})

    releve = ra.relever(get_session(), ev)
    assert releve["total"] == 2
    assert releve["par_mode"][sa.SCANNE] == 1
    assert releve["par_mode"][sa.SAISI] == 1

    saisi = [e for e in releve["entrees"] if e["mode"] == sa.SAISI]
    assert len(saisi) == 1
    assert saisi[0]["code"] == "BBB222"
    # Le nom est là : sans lui, « une entrée contestée » n'est pas identifiable.
    assert "Kaboré" in saisi[0]["nom"]
    assert saisi[0]["presents"] == 2


def test_le_registre_ne_modifie_rien(client_scan):
    """Lecture seule, et on le vérifie plutôt que de l'écrire en commentaire."""
    import registre_admission as ra
    from db import get_session

    client, jeton, ev, cle = client_scan
    client.post(f"/api/evenements/{ev}/confirmer-arrivee", headers=_a(jeton),
                json={"code": "AAA111", "heure": "18:10", "presents": 1,
                      "qr": "AAA111"})
    avant = ra.relever(get_session(), ev)
    ra.relever(get_session(), ev)
    apres = ra.relever(get_session(), ev)
    assert avant == apres


def test_un_evenement_sans_arrivee_ne_ment_pas(client_scan):
    """Zéro arrivée doit dire zéro, pas planter et pas inventer une ligne."""
    import registre_admission as ra
    from db import get_session

    client, jeton, ev, cle = client_scan
    releve = ra.relever(get_session(), ev)
    assert releve["total"] == 0 and not releve["entrees"]
