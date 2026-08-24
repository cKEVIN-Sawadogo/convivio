"""
La date se CONSTRUIT par langue, elle ne se traduit pas.

C'est la différence entre un produit qui parle six langues et un produit
traduit en six langues. Ces tests portent sur des structures, pas sur des
chaînes : l'espagnol insère « de » deux fois, le chinois va du grand au petit
et place le jour de la semaine à la fin.

Voir docs/DATES_ET_LIEUX.md.
"""

import pytest

import carte_dates as cdt

# Samedi 12 septembre 2026, 16 h 30.
SAMEDI = "2026-09-12"
PREMIER = "2026-09-01"   # un mardi — le cas de l'ordinal


# --- La phrase, par langue ---------------------------------------------------

@pytest.mark.parametrize("langue,attendu", [
    ("fr", "samedi 12 septembre 2026"),
    ("en", "Saturday, 12 September 2026"),
    ("es", "sábado 12 de septiembre de 2026"),
    ("pt", "sábado, 12 de setembro de 2026"),
    ("zh", "2026年9月12日 星期六"),
])
def test_la_phrase_suit_la_structure_de_la_langue(langue, attendu):
    assert cdt.phrase(SAMEDI, langue) == attendu


def test_l_espagnol_et_le_portugais_insèrent_deux_fois_de():
    """Traduire les mots sans la structure donnerait « sábado 12 septiembre
    2026 », qui sonne faux à une oreille hispanophone — et que personne dans
    l'équipe n'entendrait."""
    for langue in ("es", "pt"):
        assert cdt.phrase(SAMEDI, langue).count(" de ") == 2, langue


def test_le_chinois_va_du_grand_au_petit_et_finit_par_le_jour():
    """Ce n'est pas une variante de présentation, c'est l'ordre de la langue."""
    p = cdt.phrase(SAMEDI, "zh")
    assert p.index("2026") < p.index("9月") < p.index("12日")
    assert p.endswith("星期六")


def test_une_langue_inconnue_retombe_sur_le_francais():
    assert cdt.phrase(SAMEDI, "xx") == cdt.phrase(SAMEDI, "fr")


# --- L'ordinal ---------------------------------------------------------------

def test_l_ordinal_du_premier_en_francais_et_en_portugais():
    assert "1er septembre" in cdt.phrase(PREMIER, "fr")
    assert "1º de setembro" in cdt.phrase(PREMIER, "pt")


def test_pas_d_ordinal_ailleurs_dans_le_mois():
    """L'ordinal ne vaut QUE pour le premier : « 2 septembre », jamais
    « 2e septembre »."""
    assert "2 septembre" in cdt.phrase("2026-09-02", "fr")


def test_l_anglais_n_emploie_pas_d_ordinal():
    """Le défaut corrigé le 2026-08-07.

    Une première version écrivait « Saturday, 12th September 2026 ». C'est de
    l'anglais britannique courant, pas de la papeterie : une invitation
    formelle écrit « 12 September 2026 », ou « the twelfth of September » pour
    le grand style. J'avais généralisé une règle qui n'en est une que dans
    deux langues.
    """
    for jour in ("2026-09-01", "2026-09-02", "2026-09-03", "2026-09-12"):
        p = cdt.phrase(jour, "en")
        for suffixe in ("st", "nd", "rd", "th"):
            assert f"1{suffixe}" not in p and f"2{suffixe}" not in p, p


# --- L'heure -----------------------------------------------------------------

def test_l_heure_francaise_a_ses_espaces_et_perd_les_minutes_rondes():
    """« 16 h », pas « 16h00 ». Règle typographique française, qui ne se
    devine pas depuis l'anglais."""
    assert cdt.heure("16:30", "fr") == "16 h 30"
    assert cdt.heure("16:00", "fr") == "16 h"
    assert cdt.heure("09:05", "fr") == "9 h 05"


def test_l_heure_ailleurs_reste_numerique():
    assert cdt.heure("16:30", "en") == "16:30"
    assert cdt.heure("16:00", "zh") == "16点"


# --- Les rangs, sans quoi la date en croix est inconstructible ---------------

def test_les_rangs_sont_accessibles_separement():
    """LA raison d'être de ce module.

    La « date en croix » — le quantième au centre, grand, entre deux filets,
    le mois et l'année de part et d'autre — est la forme classique de la
    papeterie de mariage. Elle exige d'atteindre chaque rang séparément ; le
    moteur ne savait imprimer `date_ceremonie` qu'en un bloc.
    """
    c = cdt.champs({"date_ceremonie": SAMEDI, "heure_ceremonie": "16:00"}, "fr")
    assert c["jour_semaine"] == "samedi"
    assert c["jour"] == "12"
    assert c["mois"] == "septembre"
    assert c["annee"] == "2026"
    assert c["heure"] == "16 h"


def test_le_quantieme_est_le_rang_qu_on_retient():
    """Le quantième seul doit être court : c'est lui qu'on compose en grand.
    S'il portait « 12 septembre », la croix serait impossible."""
    c = cdt.champs({"date_ceremonie": SAMEDI}, "fr")
    assert c["jour"].isdigit() or c["jour"] == "1er"
    assert len(c["jour"]) <= 3


# --- Le lieu : deux rangs, pas trois ----------------------------------------

def test_le_lieu_se_separe_en_nom_et_ville():
    """L'adresse ne monte pas sur la carte : elle vit sur la page que le QR
    ouvre. Le nom du lieu est une promesse, le numéro de rue n'annonce rien
    (docs/DATES_ET_LIEUX.md §4)."""
    nom, ville = cdt.nom_et_ville(
        "Salle Le Baobab, 32 av. Kwame Nkrumah, Ouagadougou")
    assert nom == "Salle Le Baobab"
    assert ville == "Ouagadougou"


def test_un_lieu_sans_virgule_n_invente_pas_de_ville():
    nom, ville = cdt.nom_et_ville("Chez Tante Awa")
    assert nom == "Chez Tante Awa"
    assert ville == ""


def test_un_lieu_vide_ne_produit_rien():
    assert cdt.nom_et_ville("") == ("", "")
    assert cdt.nom_et_ville(None) == ("", "")


# --- Robustesse : une carte sort toujours -----------------------------------

@pytest.mark.parametrize("mauvais", ["", None, "pas-une-date", "2026-13-45",
                                     "2026/09/12", 12345])
def test_une_date_illisible_ne_leve_jamais(mauvais):
    """Une date absente ou fautive ne doit pas empêcher une carte de sortir.
    Elle produit des champs vides, et les lignes qui les portent disparaissent
    (`carte_rendu.resoudre_texte`) — plutôt qu'un trou libellé."""
    assert cdt.phrase(mauvais, "fr") == ""
    c = cdt.champs({"date_ceremonie": mauvais}, "fr")
    assert c["jour"] == "" and c["mois"] == "" and c["annee"] == ""


def test_tous_les_champs_existent_meme_sans_evenement():
    """Un modèle qui pose {{ville}} ne doit pas exploser sur un événement qui
    n'en a pas."""
    c = cdt.champs({}, "fr")
    for cle in ("date", "jour", "mois", "annee", "heure", "lieu", "ville"):
        assert cle in c and c[cle] == ""


def test_les_six_langues_ont_leurs_douze_mois_et_sept_jours():
    """Une langue à onze mois produirait une IndexError en décembre — et
    seulement en décembre."""
    for langue in ("fr", "en", "es", "pt", "ar", "zh"):
        assert len(cdt.MOIS[langue]) == 12, langue
        assert len(cdt.JOURS[langue]) == 7, langue


def test_chaque_mois_de_l_annee_se_rend_dans_chaque_langue():
    for langue in ("fr", "en", "es", "pt", "ar", "zh"):
        for mois in range(1, 13):
            assert cdt.phrase(f"2026-{mois:02d}-15", langue), (langue, mois)
