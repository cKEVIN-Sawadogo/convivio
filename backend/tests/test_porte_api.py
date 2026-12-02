"""La porte de l'ADR-009 par les routes : le QR suit le « oui », la règle de
l'organisateur, les moments, l'usage unique, le passage forcé, le hors ligne.

Les tests de la règle seule sont dans test_porte.py ; ici, les faits viennent
de la vraie base, par les vraies routes.
"""
import os
import sys
import tempfile

import pytest

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp.name}")
os.environ.setdefault("APP_SECRET_KEY", "test-secret")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
import qr_signing  # noqa: E402
from tests.liens import jeton as _jeton, signe as _signe  # noqa: E402,F401

_n = [0]


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    with app.test_client() as c:
        yield c


def _auth(j):
    return {"Authorization": f"Bearer {j}"}


def _aujourdhui():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _fete(client, regle=None, moments=None):
    """Une fête d'aujourd'hui (le jeton du scanner meurt avec la nuit de la
    fête), son organisateur, et son jeton de scanner par PIN."""
    _n[0] += 1
    email = f"porte{_n[0]}@test.com"
    r = client.post("/api/auth/inscription", json={"email": email, "mot_de_passe": "motdepasse123"})
    j = r.get_json()["jeton"]
    corps = {"date_ceremonie": _aujourdhui(), "fuseau": "UTC"}
    if regle:
        corps["porte_sans_oui"] = regle
    ev = client.post("/api/evenements", headers=_auth(j), json=corps).get_json()
    client.patch(f"/api/evenements/{ev['id']}", headers=_auth(j), json={"pin_orga": "7314"})
    if moments:
        client.put(f"/api/evenements/{ev['id']}/moments", headers=_auth(j), json={"moments": moments})
    return j, ev


def _invite(client, j, ev, code, reponse=None, cote="", moments=None, acc=0):
    client.post(f"/api/evenements/{ev['id']}/invites", headers=_auth(j),
                json={"nom": "N", "prenom": code, "code": code, "cote": cote,
                      "accompagnants_max": acc})
    if reponse:
        corps = {"reponse": reponse}
        if moments is not None:
            corps["moments"] = moments
        r = client.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], code)}", json=corps)
        assert r.status_code == 200, r.get_json()


def _moments(client, j, ev):
    return {m["nom"]: m["id"] for m in
            client.get(f"/api/evenements/{ev['id']}/moments", headers=_auth(j)).get_json()["moments"]}


def _jeton_pin(client, ev):
    return client.post(f"/api/scan/{ev['id']}/ouvrir", json={"pin": "7314"}).get_json()["token"]


def _qr(client, j, ev, code):
    cle = client.get(f"/api/evenements/{ev['id']}", headers=_auth(j)).get_json()["cle_hmac"]
    return qr_signing.charge_invite(code, cle)


def _verifier(client, ev, token, qr, moment=""):
    return client.post(f"/api/scan/{ev['id']}/verifier", headers={"X-Scanner-Token": token},
                       json={"qr": qr, "moment": moment}).get_json()


def _confirmer(client, ev, token, code, **autres):
    r = client.post(f"/api/scan/{ev['id']}/confirmer", headers={"X-Scanner-Token": token},
                    json=dict({"code": code, "heure": "19:00"}, **autres))
    return r.status_code, r.get_json()


# --- D1 : le QR n'est remis qu'après le « oui » ------------------------------

def test_le_qr_n_est_servi_qu_apres_un_oui(client):
    j, ev = _fete(client)
    _invite(client, j, ev, "SANS")
    _invite(client, j, ev, "NON", "absent")
    _invite(client, j, ev, "OUI", "present")
    r = client.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'SANS')}/qr.png")
    assert r.status_code == 403 and r.get_json()["raison"] == "sans_reponse"
    assert r.headers["Cache-Control"] == "no-store"
    assert client.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'NON')}/qr.png").get_json()["raison"] == "a_decline"
    oui = client.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'OUI')}/qr.png")
    assert oui.status_code == 200
    # Le QR servi ne se garde pas non plus dans le cache du navigateur : sinon,
    # après un « non », l'ancienne image revenait pendant 5 minutes (2026-12-02).
    assert oui.headers["Cache-Control"] == "no-store"


def test_oui_puis_non_apres_avoir_garde_le_qr_c_est_la_porte_qui_tranche(client):
    """Le QR gardé dans le téléphone (CarteEntree.jsx) reste lisible : la
    porte, elle, connaît la réponse d'aujourd'hui."""
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "VOLTE", "present")
    qr = _qr(client, j, ev, "VOLTE")
    assert client.get(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'VOLTE')}/qr.png").status_code == 200
    client.post(f"/api/rsvp/{ev['id']}/{_signe(ev['id'], 'VOLTE')}", json={"reponse": "absent"})
    v = _verifier(client, ev, _jeton_pin(client, ev), qr)
    assert (v["autorise"], v["verdict"], v["raison"]) == (False, "refuser", "a_decline")
    assert v["invite"]["prenom"] == "VOLTE"   # l'agent sait qui est devant lui


# --- D2 : la règle de l'organisateur ----------------------------------------

def test_par_defaut_avertir_laisse_entrer_en_le_disant(client):
    j, ev = _fete(client)
    assert ev["porte_sans_oui"] == "avertir"
    _invite(client, j, ev, "AV1")
    tok = _jeton_pin(client, ev)
    v = _verifier(client, ev, tok, _qr(client, j, ev, "AV1"))
    assert (v["autorise"], v["verdict"], v["raison"]) == (True, "avertir", "sans_reponse")
    statut, c = _confirmer(client, ev, tok, "AV1")
    assert statut == 200 and c["confirme"] is True and c["motif"] == "sans_reponse"


def test_refuser_ferme_la_porte_sans_passage_force(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "RF1")
    tok = _jeton_pin(client, ev)
    v = _verifier(client, ev, tok, _qr(client, j, ev, "RF1"))
    assert (v["autorise"], v["raison"], v["forcable"]) == (False, "sans_reponse", True)
    statut, c = _confirmer(client, ev, tok, "RF1")
    assert statut == 409 and c["refuse"] is True


def test_une_regle_inconnue_est_refusee_au_reglage(client):
    j, ev = _fete(client)
    r = client.patch(f"/api/evenements/{ev['id']}", headers=_auth(j), json={"porte_sans_oui": "ouvrir"})
    assert r.status_code == 400 and r.get_json()["champ"] == "porte_sans_oui"


def test_changer_la_regle_s_applique_au_scan_suivant_et_se_journalise(client):
    from db import get_session
    from models import EntreeJournal
    j, ev = _fete(client)
    _invite(client, j, ev, "CH1")
    tok = _jeton_pin(client, ev)
    qr = _qr(client, j, ev, "CH1")
    assert _verifier(client, ev, tok, qr)["autorise"] is True
    assert client.patch(f"/api/evenements/{ev['id']}", headers=_auth(j),
                        json={"porte_sans_oui": "refuser"}).status_code == 200
    assert _verifier(client, ev, tok, qr)["autorise"] is False
    lignes = get_session().query(EntreeJournal).filter_by(action="regle_porte_modifiee").all()
    assert any(ev["id"] in (l.details or "") and '"apres": "refuser"' in l.details for l in lignes)


# --- Le passage forcé --------------------------------------------------------

def test_passage_force_par_le_pin_inscrit_et_journalise(client):
    from db import get_session
    from models import Arrivee, EntreeJournal
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "PF1", "absent")
    statut, c = _confirmer(client, ev, _jeton_pin(client, ev), "PF1", forcer=True)
    assert statut == 200 and c["force"] is True
    s = get_session()
    a = s.query(Arrivee).filter_by(evenement_id=ev["id"]).one()
    assert a.force is True and a.motif == "a_decline"
    assert any(ev["id"] in (l.details or "")
               for l in s.query(EntreeJournal).filter_by(action="passage_force").all())


def _jeton_cle(client, j, ev, empreinte):
    cle = client.post(f"/api/evenements/{ev['id']}/cles", headers=_auth(j), json={"nom": "Ali"}).get_json()
    tok = client.post(f"/api/cle/{ev['id']}/reclamer",
                      json={"invitation": cle["invitation"], "empreinte": empreinte}).get_json()["token"]
    return cle, tok


def test_une_cle_sans_le_droit_ne_force_pas(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "PF2")
    cle, tok = _jeton_cle(client, j, ev, "tel-pf2")
    assert cle["peut_forcer"] is False
    v = _verifier(client, ev, tok, _qr(client, j, ev, "PF2"))
    assert v["forcable"] is False      # l'écran dit « appelez l'organisateur »
    statut, c = _confirmer(client, ev, tok, "PF2", forcer=True)
    assert statut == 403 and c["erreur"] == "passage_force_interdit"


def test_une_cle_cochee_peut_laisser_passer(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "PF3")
    cle, tok = _jeton_cle(client, j, ev, "tel-pf3")
    r = client.patch(f"/api/evenements/{ev['id']}/cles/{cle['id']}", headers=_auth(j),
                     json={"peut_forcer": True})
    assert r.status_code == 200 and r.get_json()["peut_forcer"] is True
    assert _verifier(client, ev, tok, _qr(client, j, ev, "PF3"))["forcable"] is True
    statut, c = _confirmer(client, ev, tok, "PF3", forcer=True)
    assert statut == 200 and c["force"] is True


def test_le_reglage_d_une_cle_reste_chez_son_organisateur(client):
    j, ev = _fete(client)
    cle, _ = _jeton_cle(client, j, ev, "tel-x")
    j2, _ = _fete(client)
    r = client.patch(f"/api/evenements/{ev['id']}/cles/{cle['id']}", headers=_auth(j2),
                     json={"peut_forcer": True})
    assert r.status_code in (403, 404)
    r = client.patch(f"/api/evenements/{ev['id']}/cles/{cle['id']}", headers=_auth(j),
                     json={"peut_forcer": "oui"})
    assert r.status_code == 400


# --- Les moments et l'usage unique -------------------------------------------

MOMENTS = [{"nom": "Cérémonie", "heure": "00:00", "groupes": ["famille"]},
           {"nom": "Dîner", "heure": "23:59"}]


def test_un_qr_pour_la_journee_une_entree_par_moment(client):
    j, ev = _fete(client, moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "MO1", "present", cote="famille")
    tok = _jeton_pin(client, ev)
    assert _confirmer(client, ev, tok, "MO1", moment=m["Cérémonie"])[1]["confirme"] is True
    # Le même QR au dîner : il entre.
    assert _confirmer(client, ev, tok, "MO1", moment=m["Dîner"])[1]["confirme"] is True
    # Le même QR une seconde fois au dîner (capture partagée) : déjà entré.
    v = _verifier(client, ev, tok, _qr(client, j, ev, "MO1"), m["Dîner"])
    assert (v["autorise"], v["raison"], v["forcable"], v["deja_heure"]) == (False, "deja_scanne", False, "19:00")
    assert _confirmer(client, ev, tok, "MO1", moment=m["Dîner"])[1]["deja"] is True


def test_invite_du_diner_a_la_ceremonie_est_signale_avec_ses_moments(client):
    j, ev = _fete(client, regle="refuser", moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "MO2", "present", cote="amis")
    v = _verifier(client, ev, _jeton_pin(client, ev), _qr(client, j, ev, "MO2"), m["Cérémonie"])
    assert (v["autorise"], v["raison"], v["moment_nom"]) == (False, "hors_moment", "Cérémonie")
    assert v["moments_invite"] == ["Dîner"]


def test_les_moments_choisis_par_un_oui_comptent(client):
    j, ev = _fete(client, regle="refuser", moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "MO3", "present", cote="famille", moments=[m["Dîner"]])
    v = _verifier(client, ev, _jeton_pin(client, ev), _qr(client, j, ev, "MO3"), m["Cérémonie"])
    assert v["raison"] == "hors_moment"


def test_sans_moment_envoye_le_serveur_prend_celui_de_l_heure(client):
    """Un ancien écran n'envoie pas de moment : la porte ne devient pas
    une entrée « générale » qui laisserait passer deux fois."""
    j, ev = _fete(client, moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "MO4", "present", cote="famille")
    tok = _jeton_pin(client, ev)
    v = _verifier(client, ev, tok, _qr(client, j, ev, "MO4"))
    assert v["moment"] in m.values()
    _confirmer(client, ev, tok, "MO4")
    assert _confirmer(client, ev, tok, "MO4")[1]["deja"] is True


def test_places_depassees_signalees_jamais_refusees(client):
    from db import get_session
    from models import Arrivee
    j, ev = _fete(client)
    _invite(client, j, ev, "PL1", "present")
    statut, c = _confirmer(client, ev, _jeton_pin(client, ev), "PL1", presents=4)
    assert statut == 200 and c["motif"] == "places"
    assert get_session().query(Arrivee).filter_by(evenement_id=ev["id"]).one().nb_presents == 4


def test_mauvaise_fete_refusee(client):
    j, ev = _fete(client)
    _invite(client, j, ev, "MF1", "present")
    j2, ev2 = _fete(client)
    v = _verifier(client, ev2, _jeton_pin(client, ev2), _qr(client, j, ev, "MF1"))
    assert v["autorise"] is False and "invite" not in v


# --- Hors ligne ----------------------------------------------------------------

def test_une_arrivee_hors_ligne_n_est_jamais_effacee(client):
    """Le scanner a fait entrer hors ligne avec la règle qu'il avait ; la
    personne est dedans. Refuser l'inscription n'effacerait que la trace."""
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "HL1")
    statut, c = _confirmer(client, ev, _jeton_pin(client, ev), "HL1", hors_ligne=True)
    assert statut == 200 and c["motif"] == "hors_ligne:sans_reponse" and c["force"] is False


def test_la_liste_et_la_porte_pour_le_hors_ligne(client):
    j, ev = _fete(client, regle="refuser", moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "HL2", "present", cote="amis")
    tok = _jeton_pin(client, ev)
    _confirmer(client, ev, tok, "HL2", moment=m["Dîner"])
    h = {"X-Scanner-Token": tok}
    codes = client.get(f"/api/scan/{ev['id']}/codes", headers=h).get_json()
    assert codes[0]["moments"] == [m["Dîner"]] and codes[0]["rsvp_reponse"] == "present"
    porte = client.get(f"/api/scan/{ev['id']}/porte", headers=h).get_json()
    assert porte["regle"] == "refuser" and porte["peut_forcer"] is True
    assert [x["nom"] for x in porte["moments"]] == ["Cérémonie", "Dîner"]
    assert porte["entres"] == [["HL2", m["Dîner"]]]
    assert client.get(f"/api/scan/{ev['id']}/porte", headers={"X-Scanner-Token": "x"}).status_code == 403
    # Le scanner de l'organisateur reçoit la même chose.
    assert client.get(f"/api/evenements/{ev['id']}/porte/codes", headers=_auth(j)).get_json() == codes
    assert client.get(f"/api/evenements/{ev['id']}/porte", headers=_auth(j)).get_json()["regle"] == "refuser"


# --- La route de l'organisateur -------------------------------------------------

def test_l_organisateur_suit_la_meme_regle_et_peut_forcer(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "OR1")
    qr = _qr(client, j, ev, "OR1")
    v = client.post(f"/api/evenements/{ev['id']}/verifier-qr", headers=_auth(j), json={"qr": qr}).get_json()
    assert (v["autorise"], v["forcable"]) == (False, True)
    r = client.post(f"/api/evenements/{ev['id']}/confirmer-arrivee", headers=_auth(j), json={"code": "OR1"})
    assert r.status_code == 409
    r = client.post(f"/api/evenements/{ev['id']}/confirmer-arrivee", headers=_auth(j),
                    json={"code": "OR1", "forcer": True})
    assert r.status_code == 200 and r.get_json()["force"] is True
    inv = [i for i in client.get(f"/api/evenements/{ev['id']}/invites", headers=_auth(j)).get_json()
           if i["code"] == "OR1"][0]
    assert inv["statut"] == "arrive"


def test_un_refus_de_l_organisateur_ne_marque_pas_l_invite_arrive(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "OR2")
    client.post(f"/api/evenements/{ev['id']}/confirmer-arrivee", headers=_auth(j), json={"code": "OR2"})
    inv = [i for i in client.get(f"/api/evenements/{ev['id']}/invites", headers=_auth(j)).get_json()
           if i["code"] == "OR2"][0]
    assert inv["statut"] != "arrive"


# --- Les compteurs : des invités, pas des lignes d'arrivée ---------------------

def test_un_invite_entre_a_deux_moments_compte_une_fois(client):
    import json as _json
    import purge_rgpd
    from db import get_session
    from models import Evenement
    j, ev = _fete(client, moments=MOMENTS)
    m = _moments(client, j, ev)
    _invite(client, j, ev, "CP1", "present", cote="famille", acc=2)
    tok = _jeton_pin(client, ev)
    _confirmer(client, ev, tok, "CP1", moment=m["Cérémonie"], presents=3)
    _confirmer(client, ev, tok, "CP1", moment=m["Dîner"], presents=2)
    stats = client.get(f"/api/evenements/{ev['id']}/statistiques", headers=_auth(j)).get_json()
    assert stats["arrives"] == 1
    s = get_session()
    e = s.get(Evenement, ev["id"])
    purge_rgpd._figer_stats(s, e)
    archive = _json.loads(e.stats_archive)
    assert (archive["arrives"], archive["personnes_entrees"]) == (1, 3)
    s.rollback()


def test_le_registre_du_lendemain_montre_les_passages_forces(client, capsys):
    import registre_admission
    from db import get_session
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "RG1", "absent")
    _confirmer(client, ev, _jeton_pin(client, ev), "RG1", forcer=True)
    releve = registre_admission.relever(get_session(), ev["id"])
    assert (releve["entrees"][0]["force"], releve["entrees"][0]["motif"]) == (True, "a_decline")
    registre_admission.afficher(get_session(), ev["id"])
    assert "PASSAGE(S) FORCÉ(S)" in capsys.readouterr().out


def test_un_passage_force_hors_ligne_reste_inscrit_si_le_droit_a_ete_retire_entre_temps(client):
    j, ev = _fete(client, regle="refuser")
    _invite(client, j, ev, "HL3")
    _, tok = _jeton_cle(client, j, ev, "tel-hl3")
    statut, c = _confirmer(client, ev, tok, "HL3", forcer=True, hors_ligne=True)
    assert statut == 200 and c["force"] is False and c["motif"] == "hors_ligne:sans_reponse"


# --- Le passe imprimable (invités sans téléphone) -------------------------------

def _id_invite(client, j, ev, code):
    return [i for i in client.get(f"/api/evenements/{ev['id']}/invites", headers=_auth(j)).get_json()
            if i["code"] == code][0]["id"]


def test_le_passe_imprimable_suit_le_oui(client):
    j, ev = _fete(client, moments=MOMENTS)
    _invite(client, j, ev, "PS1")
    _invite(client, j, ev, "PS2", "present", cote="famille")
    url = f"/api/evenements/{ev['id']}/invites/{{}}/passe.pdf"
    r = client.get(url.format(_id_invite(client, j, ev, "PS1")), headers=_auth(j))
    assert r.status_code == 409 and r.get_json()["raison"] == "sans_reponse"
    r = client.get(url.format(_id_invite(client, j, ev, "PS2")), headers=_auth(j))
    assert r.status_code == 200 and r.mimetype == "application/pdf"
    assert r.get_data()[:5] == b"%PDF-"
    assert "PS2" in r.headers["Content-Disposition"] and r.headers["Cache-Control"] == "no-store"


def test_le_passe_d_une_autre_fete_est_introuvable(client):
    j, ev = _fete(client)
    _invite(client, j, ev, "PS3", "present")
    j2, ev2 = _fete(client)
    iid = _id_invite(client, j, ev, "PS3")
    assert client.get(f"/api/evenements/{ev2['id']}/invites/{iid}/passe.pdf", headers=_auth(j2)).status_code == 404
    assert client.get(f"/api/evenements/{ev['id']}/invites/{iid}/passe.pdf", headers=_auth(j2)).status_code in (403, 404)


def test_le_qr_du_passe_est_celui_de_la_porte():
    """Le passe papier porte la charge de `charge_invite`, la fabrique unique,
    décodée et admise par la porte (scan_admission)."""
    from types import SimpleNamespace
    import passe_entree
    import scan_admission
    pris = {}
    vrai = qr_signing.charge_invite

    def espion(code, cle):
        pris["charge"] = vrai(code, cle)
        return pris["charge"]
    qr_signing.charge_invite = espion
    try:
        ev = SimpleNamespace(date_ceremonie="2026-12-12", cle_hmac="cle-test")
        inv = SimpleNamespace(rsvp_reponse="present", prenom="Awa", nom="Traoré", code="ab12", langue="fr")
        assert passe_entree.fabriquer(ev, inv, "Awa & Moussa", ["Dîner"])[:5] == b"%PDF-"
    finally:
        qr_signing.charge_invite = vrai
    assert scan_admission.resoudre(pris["charge"], "cle-test") == ("ab12", scan_admission.SCANNE)


@pytest.mark.parametrize("prenom", ["Awa", "王芳", "عائشة"])
def test_le_passe_se_fabrique_quel_que_soit_l_alphabet(prenom):
    from types import SimpleNamespace
    import passe_entree
    ev = SimpleNamespace(date_ceremonie="2026-12-12", cle_hmac="k")
    inv = SimpleNamespace(rsvp_reponse="present", prenom=prenom, nom="", code="c1", langue="zh")
    assert passe_entree.fabriquer(ev, inv, "Fête", [], "zh")[:5] == b"%PDF-"


def test_l_invite_de_marque_est_annonce_au_scan(client):
    """Lot V1 de la vitrine (gala) : « signalés au scan, l'accueil les conduit
    à leur place ». En ligne (vérifier) comme hors ligne (la liste /codes)."""
    import re as _re
    j = client.post("/api/auth/inscription", json={"email": "marque-porte@test.com", "mot_de_passe": "motdepasse123"}).get_json()["jeton"]
    h = {"Authorization": f"Bearer {j}"}
    ev = client.post("/api/evenements", headers=h, json={"type": "gala", "date_ceremonie": "2031-06-14"}).get_json()
    e = ev["id"]
    vip = client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": "Ministre", "code": "VIP1"}).get_json()
    client.post(f"/api/evenements/{e}/invites", headers=h, json={"nom": "Simple", "code": "SIM1"})
    # Seul un vrai booléen allume la case.
    assert client.patch(f"/api/evenements/{e}/invites/{vip['id']}", headers=h, json={"marque": "oui"}).get_json()["marque"] is False
    assert client.patch(f"/api/evenements/{e}/invites/{vip['id']}", headers=h, json={"marque": True}).get_json()["marque"] is True
    codes = {c["code"]: c for c in client.get(f"/api/evenements/{e}/porte/codes", headers=h).get_json()}
    assert codes["VIP1"]["marque"] is True and codes["SIM1"]["marque"] is False
    for code, attendu in (("VIP1", True), ("SIM1", False)):
        client.post(f"/api/rsvp/{e}/{_signe(e, code)}", json={"reponse": "present"})
        r = client.post(f"/api/evenements/{e}/verifier-qr", headers=h, json={"qr": code})
        assert r.status_code == 200 and r.get_json()["marque"] is attendu, (code, r.get_json())
