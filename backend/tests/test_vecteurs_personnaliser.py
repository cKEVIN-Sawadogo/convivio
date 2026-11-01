"""Le fichier de vecteurs est-il celui que produit la fonction Python ACTUELLE ?

Voir `vecteurs_personnaliser.py`. Si ce test tombe, c'est que
`carte_rendu.personnaliser` (ou le registre des polices) a changé : régénérer
avec `python -m vecteurs_personnaliser --ecrire`, puis faire suivre
`frontend/src/studio/personnaliser.js` jusqu'à ce que `npm test` repasse.
"""
import copy

import vecteurs_personnaliser as vp


def test_le_fichier_de_vecteurs_est_a_jour():
    with open(vp.CHEMIN, encoding="utf-8") as f:
        sur_disque = f.read()
    assert sur_disque == vp.serialiser(vp.produire()), (
        "vecteurs périmés : python -m vecteurs_personnaliser --ecrire, "
        "puis faire suivre frontend/src/studio/personnaliser.js")


def test_chaque_cas_exerce_quelque_chose():
    # Un vecteur dont la sortie égale l'entrée ne protège rien : il passerait
    # contre une implémentation JavaScript qui renverrait le document intact.
    for raison, doc, valeurs, langue in vp.CAS:
        attendu = vp._personnaliser_avec(copy.deepcopy(doc), valeurs, langue)
        assert attendu["faces"] != doc["faces"] or raison.startswith("une langue sans repli"), raison


def test_les_valeurs_imposees_ne_fuient_pas():
    # `_personnaliser_avec` remplace temporairement `valeurs_invite` : la
    # vraie doit revenir, même si le cas lève.
    import carte_rendu
    avant = carte_rendu.valeurs_invite
    vp.produire()
    assert carte_rendu.valeurs_invite is avant
