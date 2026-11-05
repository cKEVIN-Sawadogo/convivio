"""
Vecteurs communs de `carte_document.couvre` — Python est la référence.

POURQUOI
--------
L'éditeur doit MONTRER ce qui recouvre le QR, pendant qu'on déplace un bloc :
bordure rouge, et un défaut bloquant dans les Vérifications. Il le faisait
avec un simple test de boîtes (`geometrie.chevauche`). Or le serveur ne juge
pas les boîtes : il juge l'ENCRE (`couvre`). Un cadre sans remplissage, un
ornement-cadre qui fait le tour de la carte, une image à opacité nulle ne
recouvrent rien — leur boîte, si.

Résultat, constaté le 2026-11-01 sur la carte « La croix » : l'éditeur
affichait en rouge le cadre de la carte et annonçait « Un élément recouvre le
QR » — un refus que le serveur ne prononce pas. Une alarme qui sonne sur le
cas le plus normal du métier apprend à l'ignorer ; le jour où elle a raison,
personne ne la lit.

La règle est donc réécrite dans `frontend/src/studio/couvre.js` et tenue
identique par ces vecteurs, exactement comme la personnalisation
(`vecteurs_personnaliser.py`) :

    python -m vecteurs_couvre --ecrire

La zone y est celle que le navigateur REÇOIT (`studio._zone_interdite`,
arrondie au millième), pas le rectangle exact : on juge le JavaScript sur
les données qu'il a vraiment.
"""

import json
import os
import sys

import carte_document as cd
import ornements

ICI = os.path.dirname(os.path.abspath(__file__))
CHEMIN = os.path.join(ICI, "tests", "vecteurs_couvre.json")

ACCES = {"face": "recto", "ancrage": "centre", "x": 52.5, "y": 110, "taille": 21}


def _zone_publiee():
    # Import tardif : `studio` charge la configuration (base de données…).
    # Importé au ramassage des tests, il la figerait AVANT que les modules de
    # test qui fixent `DATABASE_URL` aient pu le faire.
    import studio
    return studio._zone_interdite({"acces": ACCES})


def _rect_de(zone):
    return (zone["x"], zone["y"], zone["x"] + zone["largeur"], zone["y"] + zone["hauteur"])


def _cas():
    z = _zone_publiee()
    x1, y1, x2, y2 = _rect_de(z)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    base = {"rotation": 0, "miroir_x": False, "miroir_y": False, "depend_de": []}

    def o(t, x, y, l, h, **autres):
        return dict(base, t=t, x=x, y=y, largeur=l, hauteur=h, **autres)

    rect = lambda x, y, l, h, **a: o("forme", x, y, l, h, forme="rect", rayon=0, **a)
    orn = lambda ident, x, y, l, h, **a: o("ornement", x, y, l, h, id=ident, couleur="#B08D57", **a)
    return [
        ("loin de la zone", o("texte", 5, 5, 20, 10)),
        ("bord à bord : ne recouvre pas", o("texte", x1 - 10, y1, 10, 10)),
        ("un texte posé dessus", o("texte", cx - 5, cy - 5, 10, 10)),
        ("un aplat plein qui couvre la zone", rect(0, 0, 105, 148, remplissage="#222222", trait=None)),
        ("un cadre SANS remplissage qui l'entoure : rien au milieu",
         rect(4, 4, 97, 140, remplissage=None, trait="#B08D57", epaisseur=0.4)),
        ("un cadre dont le trait épais mord la zone",
         rect(x1 - 2, y1 - 2, (x2 - x1) + 4, (y2 - y1) + 4, remplissage=None, trait="#000000", epaisseur=3)),
        ("un anneau trop petit pour avoir un intérieur",
         rect(cx - 1, cy - 1, 2, 2, remplissage=None, trait="#000000", epaisseur=2)),
        ("une image transparente ne couvre rien",
         o("image", cx - 5, cy - 5, 10, 10, cle="", opacite=0)),
        ("une image visible couvre", o("image", cx - 5, cy - 5, 10, 10, cle="", opacite=1)),
        ("un ornement-cadre qui fait le tour de la carte", orn("cadre_double", 3, 3, 99, 142)),
        ("un ornement-cadre trop serré : son filet mord la zone",
         orn("cadre_double", x1 + 0.2, y1 - 3, (x2 - x1), (y2 - y1) + 6)),
        # L'angle laisse libre son quart bas-droit : la zone y loge.
        ("un ornement d'angle dont le vide (bas-droit) abrite la zone",
         orn("angle_feuillage", x1 - 50, y1 - 50, 100, 100)),
        ("le même, reflété : son vide passe à gauche, l'encre tombe sur la zone",
         orn("angle_feuillage", x1 - 50, y1 - 50, 100, 100, miroir_x=True)),
        ("reflété verticalement : le vide monte, l'encre tombe sur la zone",
         orn("angle_feuillage", x1 - 50, y1 - 50, 100, 100, miroir_y=True)),
        ("un ornement plein (zone libre nulle) couvre",
         orn("losange_orne", cx - 10, cy - 10, 20, 20)),
        ("un ornement inconnu du registre : prudence, il couvre",
         orn("inconnu", cx - 10, cy - 10, 20, 20)),
    ]


def zones_libres():
    """Ce que la palette publie (`ornements_moteur[id].zone_libre`)."""
    return {i: e.get("zone_libre") for i, e in ornements.charger_registre()["ornements"].items()}


def produire():
    z = _zone_publiee()
    r = _rect_de(z)
    return {
        "zone": z,
        "zones_libres": zones_libres(),
        "epaisseur_mm_min": cd.EPAISSEUR_MM_MIN,
        "cas": [{"raison": raison, "objet": objet, "couvre": cd.couvre(objet, r)}
                for raison, objet in _cas()],
    }


def serialiser(donnees):
    return json.dumps(donnees, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    if sys.argv[1:] != ["--ecrire"]:
        sys.exit("usage : python -m vecteurs_couvre --ecrire")
    with open(CHEMIN, "w", encoding="utf-8", newline="\n") as f:
        f.write(serialiser(produire()))
    print(f"écrit : {CHEMIN} ({len(_cas())} cas)")
