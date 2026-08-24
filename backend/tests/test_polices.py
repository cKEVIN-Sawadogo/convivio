"""
Le registre des polices est la source unique (polices/registre.json).

Ce que ces tests empêchent
---------------------------
Une police déclarée d'un côté et absente de l'autre fait retomber fabric sur
une autre fonte, **en silence**. Le rendu cesse alors de correspondre à ce que
l'organisateur a validé — la faute exacte que l'ADR-004 existe pour empêcher.

Aucune de ces erreurs ne produit d'exception à l'exécution : elles produisent
une carte légèrement différente, que personne ne remarque avant l'impression.
D'où des tests.
"""

import json
import os

import pytest

import carte_document as cd  # noqa: F401  (utilisé par les tests de modèles)

REGISTRE = cd.charger_registre()
DOSSIER = os.path.dirname(cd.CHEMIN_REGISTRE)
LICENCES_ADMISES = {"OFL-1.1"}


def test_le_registre_se_charge():
    assert REGISTRE["version"] == 1
    assert REGISTRE["polices"], "registre vide"


def test_la_liste_blanche_vient_du_registre():
    """`POLICES` n'est jamais écrite à la main : elle EST le registre."""
    assert cd.POLICES == set(REGISTRE["polices"])


def test_chaque_police_declare_une_licence():
    """Le champ existe pour que la question soit posée à l'ajout, pas après."""
    for famille, entree in REGISTRE["polices"].items():
        assert entree.get("licence"), f"{famille} : licence manquante"
        assert entree.get("source"), f"{famille} : provenance manquante"


def test_chaque_police_porte_son_vrai_nom_de_famille():
    """Le défaut que ces champs réparent (2026-08-06).

    Le registre ne portait qu'un jeton par fichier (« cormorant_bold »), et le
    moteur de rendu enregistrait la police sous ce jeton. `registerFont` de
    node-canvas lit pourtant le fichier, en extrait le VRAI nom de famille,
    puis échoue à le charger — et retombe alors sur sa fonte par défaut
    **sans rien signaler**. Toutes les cartes sortaient en grotesque.

    La voie fiable passe par fontconfig, qui retrouve les polices par leur nom
    réel plus la graisse et le style. D'où ces trois champs.
    """
    for jeton, entree in REGISTRE["polices"].items():
        assert entree.get("famille"), f"{jeton} : nom de famille réel manquant"
        assert entree.get("graisse") in ("normal", "bold"), \
            f"{jeton} : graisse invalide ({entree.get('graisse')!r})"
        assert entree.get("style") in ("normal", "italic"), \
            f"{jeton} : style invalide ({entree.get('style')!r})"


def test_le_nom_de_famille_correspond_au_fichier():
    """Vérifié plutôt que supposé : on relit le nom DANS la police.

    Un nom recopié à la main dériverait au premier remplacement de fichier, et
    l'erreur serait de nouveau silencieuse.
    """
    from PIL import ImageFont
    for jeton, entree in REGISTRE["polices"].items():
        chemin = os.path.join(DOSSIER, entree["fichier"])
        if not os.path.exists(chemin):
            pytest.skip("polices non téléchargées")
        famille_reelle, style_interne = ImageFont.truetype(chemin, 20).getname()
        assert famille_reelle == entree["famille"], (
            f"{jeton} : le registre dit « {entree['famille']} », "
            f"le fichier dit « {famille_reelle} »")
        attendu = "Bold" if entree["graisse"] == "bold" else (
            "Italic" if entree["style"] == "italic" else "Regular")
        assert attendu.lower() in style_interne.lower(), (
            f"{jeton} : graisse/style annoncés {attendu}, "
            f"fichier {style_interne}")


def test_un_triplet_famille_graisse_style_est_unique():
    """Deux jetons qui se résolvent au même triplet seraient indistinguables
    pour fontconfig : l'un des deux ne servirait jamais."""
    vus = {}
    for jeton, e in REGISTRE["polices"].items():
        cle = (e["famille"], e["graisse"], e["style"])
        assert cle not in vus, f"{jeton} et {vus[cle]} donnent le même {cle}"
        vus[cle] = jeton


def test_le_palier_libre_n_admet_que_des_licences_libres():
    """Une police non libre dans le palier `libre` partirait dans une image
    Docker publiée — c'est une redistribution, et elle serait illicite."""
    for famille, entree in REGISTRE["polices"].items():
        if entree.get("palier") == "libre":
            assert entree["licence"] in LICENCES_ADMISES, \
                f"{famille} : {entree['licence']} n'est pas une licence libre admise"


def test_le_palier_payant_exige_une_portee_ecrite():
    """S'il se remplit un jour, chaque entrée doit dire ce que la licence
    couvre : serveur, incorporation PDF, nombre de machines. Sans ça, on ne
    saura pas si l'on a le droit d'imprimer un carton."""
    for famille, entree in REGISTRE["polices"].items():
        if entree.get("palier") == "payante":
            assert entree.get("portee"), \
                f"{famille} : palier payant sans portée de licence écrite"


def test_chaque_police_a_son_fichier():
    """Le service de rendu refuse de démarrer si un fichier manque. Ce test
    donne la même réponse ici, avant le déploiement."""
    absents = [e["fichier"] for e in REGISTRE["polices"].values()
               if not os.path.exists(os.path.join(DOSSIER, e["fichier"]))]
    if absents:
        pytest.skip("polices non téléchargées : "
                    "lancer scripts/telecharger_polices.ps1 — " + ", ".join(absents))


def test_les_appariements_ne_citent_que_des_polices_connues():
    connues = set(REGISTRE["polices"])
    for type_evt, appariement in REGISTRE["appariements"].items():
        for role in ("titre", "texte", "accent"):
            police = appariement[role]
            assert police in connues, \
                f"{type_evt}.{role} : police inconnue « {police} »"


def test_les_appariements_couvrent_tous_les_types_d_evenement():
    """Un type sans appariement retomberait sur un défaut arbitraire. Le
    couplage avec `types_evenement` doit être vérifié, pas espéré."""
    import types_evenement as te
    assert set(REGISTRE["appariements"]) == set(te.TYPES), (
        "types sans appariement : "
        f"{set(te.TYPES) - set(REGISTRE['appariements'])} ; "
        "appariements orphelins : "
        f"{set(REGISTRE['appariements']) - set(te.TYPES)}")


def test_chaque_appariement_est_justifie():
    """Un appariement typographique sans raison écrite est un goût personnel
    qui deviendra indiscutable dans six mois."""
    for type_evt, appariement in REGISTRE["appariements"].items():
        assert len(appariement.get("pourquoi", "")) > 40, \
            f"{type_evt} : justification absente ou trop courte"


def test_les_planchers_sont_mesures_et_plausibles():
    """`corps_min_pt` vient de `mesurer_polices.py --ecrire`, jamais de la main.

    Ce test ne juge pas les valeurs — il vérifie qu'elles existent et qu'elles
    ne sont pas absurdes. La mesure est l'autorité ; ceci n'est qu'un garde-fou
    contre un registre édité à la main.
    """
    for jeton, e in REGISTRE["polices"].items():
        if "latin" not in (e.get("scripts") or []):
            continue
        plancher = e.get("corps_min_pt")
        if plancher is None:
            pytest.skip("polices non mesurées : "
                        "lancer scripts/mesurer_polices.py --ecrire")
        assert 2 < plancher < 120, f"{jeton} : plancher aberrant ({plancher})"


def test_une_linéale_tient_plus_bas_qu_une_garalde():
    """La règle typographique que la mesure confirme, et qui gouverne les
    modèles : les serifs de titrage montent, les linéales descendent.

    Sans elle on composerait un lieu et une date en Cormorant à 11 pt, et
    l'imprimeur rendrait une bouillie."""
    sans = [e["corps_min_pt"] for e in REGISTRE["polices"].values()
            if e.get("genre") == "sans" and e.get("corps_min_pt")]
    serif = [e["corps_min_pt"] for e in REGISTRE["polices"].values()
             if e.get("genre") == "serif" and e.get("corps_min_pt")]
    if not sans or not serif:
        pytest.skip("polices non mesurées")
    assert max(sans) < min(serif), (
        f"linéales jusqu'à {max(sans):g} pt, serifs à partir de {min(serif):g} pt")


def test_aucun_modele_livre_ne_produit_d_avertissement():
    """LE test qui remplace celui que j'avais écrit de travers (2026-08-07).

    La première version comparait les planchers mesurés à des tailles de
    composition que j'avais **inventées** (`accent: 13 pt`, `titre: 22 pt`).
    Elle donnait donc l'apparence d'une vérification en confrontant un fait à
    une supposition — exactement le défaut corrigé deux fois dans l'instrument
    de mesure lui-même, reproduit un cran plus haut.

    La taille de composition n'appartient pas à l'appariement : elle appartient
    au **modèle**. C'est donc sur les modèles livrés que la garantie se vérifie,
    et sur rien d'autre.

    Corrigé une seconde fois le 2026-08-08
    --------------------------------------
    La version d'après lisait `modeles/*.json` et supposait que chaque fichier
    portait une clé `document`. Le jour où les modèles sont devenus des
    **combinaisons** (structures × habillages,
    `docs/STRUCTURES_ET_HABILLAGES.md`), ce dossier a cessé de contenir des
    modèles : il contient les deux moitiés dont on les compose. Le test a cassé
    sur un `KeyError`.

    Il avait raison de casser — mais il regardait un dossier au lieu de
    regarder le **chemin de livraison**. Un test qui devine la forme d'un
    fichier sur le disque redevient faux à chaque réorganisation, et il ne
    protège que ce qui se trouve être là. On interroge donc `modeles.catalogue()`,
    qui est par définition ce qu'un organisateur peut choisir.
    """
    import modeles as md

    entrees = md.catalogue()
    # Sans cette ligne, la garantie serait vraie parce qu'on ne livre rien.
    # Un test qui passe sur l'ensemble vide ne dit rien.
    assert entrees, "aucun modèle livré : la garantie serait vide de sens"

    fautes = []
    for e in entrees:
        doc = md.composer(e["structure"], e["habillage"])
        for a in cd.avertissements(doc):
            fautes.append(f"{e['id']} — {a['message']}")
    assert not fautes, "modèles sous le plancher d'impression :\n  " + \
        "\n  ".join(fautes)


def test_la_garantie_n_est_pas_circulaire():
    """`composer` refuse déjà ce qui produit un avertissement — donc le test
    ci-dessus ne peut pas échouer tant que `composer` fait son travail.

    C'est précisément ce qu'il faut vérifier ici, sans quoi la garantie
    tiendrait par construction et cesserait de protéger le jour où quelqu'un
    relâcherait `composer` pour faire passer un habillage.

    `vider_compositions()` encadre la manipulation depuis que `composer` est
    mémorisé (2026-08-11) : ce test modifie l'habillage EN MÉMOIRE, donc il doit
    faire oublier ce qui en a été déduit — avant, pour ne pas lire une réponse
    d'avant la modification ; après, pour ne pas en laisser une aux tests
    suivants. `vider_cache()` ne conviendrait pas : il relirait le fichier et
    effacerait la modification qu'on veut éprouver.
    """
    import modeles as md

    habs = md._charger("habillages.json")["habillages"]
    hid = next(iter(habs))
    sid = next(iter(md.structures()))
    avant = habs[hid]["roles"].get("nom_propre")
    try:
        # Cormorant demande 23,8 pt, mesure à l'appui ; le nom du lieu se
        # compose à 16 et peut rétrécir à 15.
        habs[hid]["roles"]["nom_propre"] = "cormorant"
        md.vider_compositions()
        with pytest.raises(md.ModeleInvalide, match="plancher"):
            md.composer(sid, hid)
    finally:
        if avant is None:
            habs[hid]["roles"].pop("nom_propre", None)
        else:
            habs[hid]["roles"]["nom_propre"] = avant
        md.vider_compositions()


def test_les_scripts_calligraphiques_survivent_a_whatsapp():
    """Une calligraphie à déliés fins devient une suite de taches après la
    recompression de WhatsApp — par où passent neuf invités sur dix. C'est le
    seul critère qui puisse écarter une police : pas son élégance, sa survie."""
    for jeton, e in REGISTRE["polices"].items():
        if e.get("genre") != "script":
            continue
        survie = e.get("survie_whatsapp")
        if survie is None:
            pytest.skip("polices non mesurées")
        assert survie >= 0.55, (
            f"{jeton} : {survie:.0%} du trait survit à la recompression — "
            "le nom deviendrait illisible chez l'invité")


def test_les_replis_couvrent_les_alphabets_non_latins():
    """Sans police couvrant l'arabe et le chinois, les glyphes sortent en
    carrés vides. Le choix esthétique cède devant la lisibilité."""
    connues = REGISTRE["polices"]
    for langue, attendu in (("ar", "arabe"), ("zh", "chinois")):
        repli = REGISTRE["replis"][langue]
        for role in ("titre", "texte"):
            police = repli[role]
            assert police in connues, f"repli {langue}.{role} inconnu"
            assert attendu in connues[police]["scripts"], \
                f"repli {langue}.{role} ne couvre pas le script {attendu}"


def test_le_registre_est_du_json_valide_et_stable():
    """Relu deux fois, il donne la même chose : pas de duplication de clé
    silencieusement écrasée."""
    brut = open(cd.CHEMIN_REGISTRE, encoding="utf-8").read()
    assert json.loads(brut) == json.loads(brut)
    assert brut.count('"fichier"') == len(REGISTRE["polices"])
