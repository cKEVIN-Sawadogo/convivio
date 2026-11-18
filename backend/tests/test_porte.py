"""La règle de la porte (porte.py, ADR-009) — sans base, sans heure.

Chaque test nomme un cas du registre de l'ADR-009 §4. Le même comportement
est exigé du navigateur hors ligne par les vecteurs (vecteurs_porte.py).
"""
import pytest

import porte as p

DINER = {"id": "diner", "nom": "Dîner", "date": "", "heure": "19:00", "ordre": 2, "groupes": []}
CEREMONIE = {"id": "cere", "nom": "Cérémonie", "date": "", "heure": "14:00", "ordre": 1,
             "groupes": ["famille"]}
MOMENTS = [CEREMONIE, DINER]


# --- La règle sans « oui » -------------------------------------------------

@pytest.mark.parametrize("reponse, raison", [("", p.SANS_REPONSE), ("absent", p.A_DECLINE)])
def test_avertir_laisse_entrer_en_le_disant(reponse, raison):
    d = p.decider(reponse, ["diner"], "diner", p.AVERTIR, False)
    assert d == {"verdict": p.AVERTIR, "raison": raison, "forcable": False}


@pytest.mark.parametrize("reponse, raison", [("", p.SANS_REPONSE), ("absent", p.A_DECLINE)])
def test_refuser_ne_laisse_entrer_que_par_un_passage_force(reponse, raison):
    d = p.decider(reponse, ["diner"], "diner", p.REFUSER, False)
    assert d == {"verdict": p.REFUSER, "raison": raison, "forcable": True}


def test_un_oui_entre():
    assert p.decider("present", ["diner"], "diner", p.REFUSER, False)["verdict"] == p.ADMETTRE


def test_a_decline_et_sans_reponse_ne_se_confondent_pas():
    assert p.decider("absent", [], "", p.AVERTIR, False)["raison"] == p.A_DECLINE
    assert p.decider("", [], "", p.AVERTIR, False)["raison"] == p.SANS_REPONSE


def test_une_regle_inconnue_retombe_sur_avertir():
    """Une faute de frappe en base ne ferme pas la porte, et n'ouvre pas sans
    rien dire : « avertir » montre tout à l'agent."""
    assert p.decider("", [], "", "nimporte", False)["verdict"] == p.AVERTIR
    assert p.regle_valide(None) == p.AVERTIR


# --- Usage unique ----------------------------------------------------------

def test_deja_entre_a_ce_moment_jamais_forcable():
    """Une capture du QR partagée ne fait entrer qu'une fois."""
    d = p.decider("present", ["diner"], "diner", p.AVERTIR, True)
    assert d == {"verdict": p.REFUSER, "raison": p.DEJA_ENTRE, "forcable": False}


def test_deja_entre_prime_sur_tout():
    assert p.decider("absent", [], "diner", p.REFUSER, True)["raison"] == p.DEJA_ENTRE


# --- Les moments -----------------------------------------------------------

def test_invite_du_diner_a_la_ceremonie_est_signale():
    d = p.decider("present", ["diner"], "cere", p.AVERTIR, False)
    assert (d["verdict"], d["raison"]) == (p.AVERTIR, p.HORS_MOMENT)
    d = p.decider("present", ["diner"], "cere", p.REFUSER, False)
    assert d == {"verdict": p.REFUSER, "raison": p.HORS_MOMENT, "forcable": True}


def test_a_decline_prime_sur_le_moment():
    assert p.decider("absent", ["diner"], "cere", p.REFUSER, False)["raison"] == p.A_DECLINE


def test_une_fete_sans_moment_ne_verifie_pas_de_moment():
    assert p.decider("present", [], p.SANS_MOMENT, p.REFUSER, False)["verdict"] == p.ADMETTRE


def test_moments_du_groupe():
    assert p.moments_de_l_invite(MOMENTS, "famille", "", []) == ["cere", "diner"]
    assert p.moments_de_l_invite(MOMENTS, "amis", "", []) == ["diner"]


def test_les_choix_d_un_oui_restreignent():
    assert p.moments_de_l_invite(MOMENTS, "famille", "present", ["diner"]) == ["diner"]


def test_les_choix_ne_valent_que_pour_un_oui():
    """Des choix restés d'un ancien « oui » ne réduisent pas les moments d'un
    invité redevenu sans réponse : la règle sans « oui » s'applique d'abord."""
    assert p.moments_de_l_invite(MOMENTS, "famille", "absent", ["diner"]) == ["cere", "diner"]


def test_des_choix_perimes_ne_vident_pas_les_moments():
    assert p.moments_de_l_invite(MOMENTS, "famille", "present", ["disparu"]) == ["cere", "diner"]


# --- Le moment probable ----------------------------------------------------

def test_avant_le_premier_moment_on_propose_le_premier():
    assert p.moment_courant(MOMENTS, "2026-12-12", "2026-12-12 08:00") == "cere"


def test_une_heure_avant_le_diner_on_propose_le_diner():
    assert p.moment_courant(MOMENTS, "2026-12-12", "2026-12-12 17:59") == "cere"
    assert p.moment_courant(MOMENTS, "2026-12-12", "2026-12-12 18:00") == "diner"


def test_plusieurs_jours():
    j1 = dict(CEREMONIE, date="2026-12-11", heure="10:00")
    j2 = dict(DINER, date="2026-12-12", heure="10:00")
    assert p.moment_courant([j2, j1], "", "2026-12-11 23:00") == "cere"
    assert p.moment_courant([j2, j1], "", "2026-12-12 09:30") == "diner"


def test_sans_moment():
    assert p.moment_courant([], "2026-12-12", "2026-12-12 10:00") == p.SANS_MOMENT


def test_places_depassees():
    assert p.places_depassees(3, 1) is True
    assert p.places_depassees(2, 1) is False
    assert p.places_depassees(None, None) is False
