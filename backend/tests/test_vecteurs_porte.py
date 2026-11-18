"""Le fichier de vecteurs de la porte est-il celui que produit porte.py ACTUEL ?

Voir `vecteurs_porte.py`. Si ce test tombe : `python -m vecteurs_porte --ecrire`,
puis faire suivre `frontend/src/scan/porte.js` jusqu'à ce que `npm test` repasse.
"""
import vecteurs_porte as vp


def test_le_fichier_de_vecteurs_de_la_porte_est_a_jour():
    with open(vp.CHEMIN, encoding="utf-8") as f:
        sur_disque = f.read()
    assert sur_disque == vp.serialiser(vp.produire()), (
        "vecteurs périmés : python -m vecteurs_porte --ecrire, "
        "puis faire suivre frontend/src/scan/porte.js")


def test_les_vecteurs_couvrent_chaque_verdict_et_chaque_raison():
    """Un jeu de vecteurs qui oublierait « refuser » laisserait passer un
    JavaScript qui ne refuse jamais."""
    import porte
    d = vp.produire()["decider"]
    assert {c["attendu"]["verdict"] for c in d} == {porte.ADMETTRE, porte.AVERTIR, porte.REFUSER}
    assert {c["attendu"]["raison"] for c in d} == {
        porte.OK, porte.SANS_REPONSE, porte.A_DECLINE, porte.HORS_MOMENT, porte.DEJA_ENTRE}
    assert {c["attendu"]["forcable"] for c in d} == {True, False}
    assert len({c["attendu"] for c in vp.produire()["moment_courant"]}) >= 4
