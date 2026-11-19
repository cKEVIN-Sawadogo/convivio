"""
La planche d'essai du QR — l'instrument du test de pénombre (registre A).

    docker compose exec backend python -m planche_qr --evenement <ID>

Depuis l'ADR-010 (2026-11-19), le studio et le moteur de carte sont retirés :
le QR n'est plus imprimé sur une invitation, il vit sur la carte d'entrée
(écran) et sur le passe imprimable (`passe_entree.py`, 62 mm). La planche
reste l'instrument de mesure ; elle dessine avec `qr_trace.py`, repris à
l'identique de `carte_tampon.dessiner_qr` (prouvé au pixel près le jour du
retrait). L'historique ci-dessous parle des « cartons » : c'est leur époque.

Pourquoi cet instrument existe
------------------------------
`carte_document.QR_MM_MIN` vaut 20 mm et porte, depuis août, la mention « VALEUR
PROVISOIRE … DOIT être confirmée par un vrai test de scan en pénombre, avec le
scanner du produit, avant la première carte imprimée ». Ce test n'a jamais eu
lieu.

En préparant la planche, une mesure a changé la nature du test : **le QR imprimé
ne mesure pas 20 mm.** `carte_tampon.dessiner_qr` rabat le dessin sur un nombre
ENTIER de pixels par module — à raison, un décodeur perd de la marge sur des
modules irréguliers. Mais à 260 ppp (la résolution de génération), un QR
déclaré à 20 mm sortait entre 15,5 et 17,9 mm selon la longueur du nom de
l'invité, car la charge utile contenait le nom et le prénom : plus le nom était
long, plus la grille avait de modules, et l'arrondi ne tombait pas au même
endroit. Depuis la charge courte (`qr_signing.charge_invite`, 2026-10-28), seul
le code voyage : 33 à 41 modules au lieu de 53 à 61, des modules de 0,39 à
0,59 mm au lieu de 0,29.

Un test fait avec un QR « de 20 mm » dessiné à la main validerait donc une
valeur que le produit n'imprime jamais. Ce serait le garde-fou qui ne garde
rien, une fois de plus. Cette planche ne dessine RIEN elle-même : chaque QR
sort de `dessiner_qr`, à `PPP_GENERATION`, avec la charge utile signée d'un
invité réel de l'événement. Ce qui est sur la feuille est ce qui serait sur les
cartons.

Ce que la planche contient
--------------------------
Quatre tailles déclarées (18, 20, 22, 25 mm) × trois cas :
  · la charge utile la plus COURTE de l'événement, sur blanc ;
  · la plus LONGUE, sur blanc ;
  · la plus longue sur le cartouche pâle d'une carte sombre (nuit et or),
    parce que c'est là que le contraste est le plus faible.
Sous chaque QR : la taille déclarée, la taille RÉELLE, le module en mm. Et une
règle de 100 mm : si elle ne mesure pas 100 mm sur le papier, l'imprimante a
mis la page à l'échelle et le test ne vaut rien.

Les QR portent de vraies signatures : scannés avec le scanner du produit
(`/scan/<id>`), ils doivent répondre « admis ». C'est la chaîne entière qui est
éprouvée, pas seulement le décodage.
"""

import argparse
import io
import sys

from PIL import Image, ImageDraw, ImageFont

import qr_signing
import qr_trace as qt

TAILLES_MM = (18, 20, 22, 25)
A4_MM = (210, 297)
FOND_SOMBRE = "#10141A"      # « nuit et or » — le cartouche le plus pâle-sur-sombre


def _charge(invite, cle_hmac):
    """EXACTEMENT la charge du passe imprimable et de la carte d'entrée
    (ADR-009) : `qr_signing.charge_invite`. Si l'une change sans l'autre,
    `test_planche_qr` tombe."""
    return qr_signing.charge_invite(invite["code"], cle_hmac)


def extremes(invites, cle_hmac):
    """Les invités dont la charge utile est la plus courte et la plus longue.

    On trie sur la CHARGE ENCODÉE, pas sur la longueur du nom : les accents
    prennent deux octets en UTF-8, et le nombre d'accompagnants s'y ajoute.
    C'est la charge qui décide du nombre de modules, donc c'est elle qu'on
    mesure.
    """
    if not invites:
        raise ValueError(
            "Cet événement n'a aucun invité. Ajoutez-en au moins deux — un nom "
            "court et un nom long, par exemple « Awa Bâ » et « Marie-Christine "
            "Ouédraogo-Kaboré » — puis relancez.")
    tries = sorted(invites, key=lambda i: len(_charge(i, cle_hmac).encode("utf-8")))
    return tries[0], tries[-1]


def mesurer(charge, taille_mm, ppp):
    """Ce que `qr_trace.dessiner` produira VRAIMENT pour cette charge et cette taille."""
    modules = len(qt.matrice(charge))
    cote = qt.mm_en_px(taille_mm, ppp)
    echelle = max(1, int(cote) // modules)
    return {
        "declare_mm": taille_mm,
        "modules": modules,
        "px_par_module": echelle,
        "reel_mm": round(echelle * modules / ppp * 25.4, 2),
        "module_mm": round(echelle / ppp * 25.4, 3),
        "octets": len(charge.encode("utf-8")),
    }


def _police(taille_px):
    try:
        return ImageFont.truetype(qt.POLICE_CODE, taille_px)
    except Exception:
        return ImageFont.load_default(size=taille_px)


def fabriquer(cle_hmac, invites, ppp=None):
    """Renvoie `(octets_pdf, mesures)`. Ne touche à aucune base : testable seul."""
    ppp = ppp or qt.PPP_GENERATION
    court, long_ = extremes(invites, cle_hmac)
    pale = qt.teinte_pale(FOND_SOMBRE)
    colonnes = [
        ("charge courte · blanc", court, (255, 255, 255), None),
        ("charge longue · blanc", long_, (255, 255, 255), None),
        ("charge longue · cartouche sur carte sombre", long_, pale, FOND_SOMBRE),
    ]

    mm = lambda v: int(round(qt.mm_en_px(v, ppp)))
    page = Image.new("RGB", (mm(A4_MM[0]), mm(A4_MM[1])), "white")
    d = ImageDraw.Draw(page)
    titre, petit, mini = _police(mm(4.2)), _police(mm(2.6)), _police(mm(2.1))
    encre = (20, 20, 20)

    d.text((mm(12), mm(10)), "Convivio · planche d'essai du QR (registre A)",
           fill=encre, font=titre)
    d.text((mm(12), mm(17)),
           f"Générée à {ppp} ppp — la résolution des cartons. Imprimer à 100 %, "
           "sans « ajuster à la page ».", fill=encre, font=petit)

    # La règle de contrôle : 100 mm, graduée tous les 10 mm.
    x0, y0 = mm(12), mm(24)
    d.line([(x0, y0), (x0 + mm(100), y0)], fill=encre, width=max(1, mm(0.3)))
    for k in range(11):
        h = mm(3) if k % 5 == 0 else mm(1.8)
        d.line([(x0 + mm(10 * k), y0), (x0 + mm(10 * k), y0 + h)],
               fill=encre, width=max(1, mm(0.25)))
    d.text((x0 + mm(103), y0 - mm(1)),
           "← doit mesurer 100 mm. Sinon : test invalide.", fill=encre, font=petit)

    mesures = []
    col_x = [mm(12), mm(80), mm(148)]
    for c, (libelle, inv, clair, fond_carte) in enumerate(colonnes):
        d.text((col_x[c], mm(34)), libelle, fill=encre, font=petit)
        d.text((col_x[c], mm(38)), f"invité {inv['code']}", fill=encre, font=mini)
        charge = _charge(inv, cle_hmac)
        y = mm(46)
        for taille in TAILLES_MM:
            m = mesurer(charge, taille, ppp)
            m.update({"colonne": libelle, "invite": inv["code"]})
            mesures.append(m)
            cote = qt.mm_en_px(taille, ppp)
            if fond_carte:
                # Un morceau de carte sombre, le cartouche pâle posé dessus —
                # la situation de `tamponner` quand le fond ne porte pas le QR.
                marge = mm(4)
                d.rectangle([col_x[c] - marge, y - marge,
                             col_x[c] + int(cote) + marge, y + int(cote) + marge],
                            fill=fond_carte)
                d.rounded_rectangle([col_x[c] - mm(1.5), y - mm(1.5),
                                     col_x[c] + int(cote) + mm(1.5),
                                     y + int(cote) + mm(1.5)],
                                    radius=mm(1), fill=clair)
            qr = qt.dessiner(charge, cote, clair=clair)
            page.paste(qr, (col_x[c], y))
            ty = y + int(cote) + mm(5 if fond_carte else 2)
            d.text((col_x[c], ty),
                   f"déclaré {taille} mm · réel {m['reel_mm']:.1f} mm".replace(".", ","),
                   fill=encre, font=mini)
            d.text((col_x[c], ty + mm(3)),
                   f"module {m['module_mm']:.2f} mm · {m['modules']} modules".replace(".", ","),
                   fill=encre, font=mini)
            y = ty + mm(12)

    d.text((mm(12), mm(272)),
           "Protocole : pénombre (lampe de chevet seule), à bout de bras, scanner "
           "du produit (/scan/<id>) et non l'appareil photo.", fill=encre, font=mini)
    d.text((mm(12), mm(276)),
           "Trois téléphones dont un Android d'entrée de gamme. Noter pour chaque "
           "QR : lu du premier coup / lu après 2-3 s / pas lu.", fill=encre, font=mini)
    d.text((mm(12), mm(280)),
           "Puis le même essai sur l'écran d'un téléphone, carte reçue par "
           "WhatsApp : c'est ainsi que 9 invités sur 10 la présenteront.",
           fill=encre, font=mini)

    tampon = io.BytesIO()
    # `resolution` fixe la taille physique de la page PDF : px / ppp pouces.
    # C'est ce qui fait qu'un module de 3 px mesure 0,29 mm sur le papier.
    page.save(tampon, "PDF", resolution=float(ppp))
    return tampon.getvalue(), mesures


def afficher(mesures):
    print(f"  {'cas':44} {'déclaré':>8} {'réel':>8} {'module':>9} {'modules':>8}")
    for m in mesures:
        print(f"  {m['colonne']:44} {m['declare_mm']:>6} mm {m['reel_mm']:>5.1f} mm"
              f" {m['module_mm']:>6.3f} mm {m['modules']:>8}")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    p.add_argument("--evenement", required=True, help="identifiant de l'événement d'essai")
    p.add_argument("--sortie", default="/data/storage/planche_qr.pdf")
    a = p.parse_args(argv)

    from sqlalchemy import select
    from db import get_session
    from models import Evenement, Invite

    session = get_session()
    try:
        ev = session.get(Evenement, a.evenement)
        if not ev:
            sys.exit(f"Événement introuvable : {a.evenement}")
        invites = [i.to_dict() for i in session.scalars(
            select(Invite).where(Invite.evenement_id == ev.id))]
        try:
            pdf, mesures = fabriquer(ev.cle_hmac, invites)
        except ValueError as e:
            sys.exit(str(e))
        with open(a.sortie, "wb") as f:
            f.write(pdf)
        afficher(mesures)
        print(f"\n  planche écrite : {a.sortie}")
    finally:
        session.remove()


if __name__ == "__main__":
    main()
