"""Le fichier de vecteurs de `couvre` est-il celui que produit le code ACTUEL ?

Voir `vecteurs_couvre.py`. S'il tombe : `python -m vecteurs_couvre --ecrire`,
puis faire suivre `frontend/src/studio/couvre.js` jusqu'à ce que `npm test`
repasse.
"""
import vecteurs_couvre as vc


def test_le_fichier_de_vecteurs_est_a_jour():
    with open(vc.CHEMIN, encoding="utf-8") as f:
        assert f.read() == vc.serialiser(vc.produire()), (
            "vecteurs périmés : python -m vecteurs_couvre --ecrire, "
            "puis faire suivre frontend/src/studio/couvre.js")


def test_la_palette_publie_ce_que_le_navigateur_doit_savoir():
    # Le navigateur juge avec les zones libres et l'épaisseur minimale de la
    # PALETTE ; elles doivent être celles des vecteurs.
    import studio
    pal = studio.palette()
    assert {i: o["zone_libre"] for i, o in pal["ornements_moteur"].items()} == vc.zones_libres()
    assert pal["limites"]["epaisseur_mm_min"] == vc.produire()["epaisseur_mm_min"]
