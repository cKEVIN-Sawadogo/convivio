"""La facture d'un paiement de formule (lot V1 de la vitrine, 2026-11-23).

Registre A (paiement) : ce document dit ce qui a été payé, par qui, à qui.
Il ne dit RIEN qui ne soit vrai :
  · le vendeur est la personne légale qui encaisse, lue dans valeurs.json
    (`legal.raison_sociale`, `legal.adresse_postale`) — jamais recopiée ici ;
  · AUCUNE TAXE : Christian n'est pas inscrit aux fichiers de la TPS et de
    la TVQ (décision du 2026-11-23). Un vendeur non inscrit ne peut pas en
    percevoir ; le prix payé est le prix final, et la facture le dit ;
  · seul un paiement RÉUSSI a une facture (un paiement en attente, échoué ou
    au montant non conforme n'en a pas) ;
  · le client est le nom de facturation du compte (raison sociale de son
    entreprise ou de sa fondation), à défaut son prénom et son nom.

Rien n'est gardé : la facture se recalcule à la demande à partir du paiement.
Son numéro est donc stable : « CV-<année>-<8 premiers caractères du paiement> ».
"""
import os

import valeurs

ICI = os.path.dirname(os.path.abspath(__file__))
POLICES = os.environ.get("DOSSIER_POLICES") or os.path.join(os.path.dirname(ICI), "polices")

MENTION_TAXES = {
    "fr": "Vendeur non inscrit aux fichiers de la TPS et de la TVQ : aucune taxe n'est perçue.",
    "en": "Seller not registered for GST/QST: no tax is charged.",
}
MOTS = {
    "fr": {"titre": "Facture", "numero": "Numéro", "date": "Date du paiement", "vendeur": "Vendeur",
           "client": "Client", "objet": "Objet", "total": "Total payé", "ref": "Référence du paiement",
           "formule": "Formule {plan} — {fete}", "acquittee": "Facture acquittée."},
    "en": {"titre": "Invoice", "numero": "Number", "date": "Payment date", "vendeur": "Seller",
           "client": "Customer", "objet": "Item", "total": "Total paid", "ref": "Payment reference",
           "formule": "{plan} plan — {fete}", "acquittee": "Invoice paid in full."},
}


class FactureIndisponible(ValueError):
    """Pas de facture : le paiement n'est pas réussi, ou le vendeur n'est pas connu."""


def numero(p):
    annee = p.cree_le.year if p.cree_le else 0
    return f"CV-{annee}-{(p.id or '')[:8].upper()}"


def vendeur():
    nom = valeurs.lire("legal.raison_sociale")
    if not nom:
        # Sans le nom légal du vendeur, ce ne serait pas une facture.
        raise FactureIndisponible("vendeur")
    return {"nom": nom, "adresse": valeurs.lire("legal.adresse_postale", ""),
            "courriel": valeurs.lire("legal.responsable_courriel", "")}


def contenu(p, ev, compte, titre_fete, langue="fr"):
    """Ce que dit la facture, en clair (le PDF ne fait que le mettre en page)."""
    if p.statut != "reussi":
        raise FactureIndisponible("statut")
    l = langue if langue in MOTS else "en"
    M = MOTS[l]
    client_nom = (compte.facturation_nom or "").strip() or f"{compte.prenom or ''} {compte.nom or ''}".strip() or compte.email
    return {
        "titre": M["titre"],
        "numero": numero(p),
        "date": p.cree_le.date().isoformat() if p.cree_le else "",
        "vendeur": vendeur(),
        "client": {"nom": client_nom, "adresse": (compte.facturation_adresse or "").strip(), "courriel": compte.email},
        "objet": M["formule"].format(plan=(p.plan or "").capitalize(), fete=titre_fete or ""),
        "montant": f"{float(p.montant or 0):.2f} {p.devise}",
        "ref": p.ref_externe or "",
        "taxes": MENTION_TAXES[l],
        "acquittee": M["acquittee"],
        "mots": M,
    }


def fabriquer(c):
    """Les octets du PDF (A4) pour un contenu de `contenu()`."""
    from fpdf import FPDF
    from fpdf.enums import XPos, YPos
    saut = {"new_x": XPos.LMARGIN, "new_y": YPos.NEXT}
    M = c["mots"]
    pdf = FPDF(format="A4")
    pdf.set_margins(20, 20, 20)
    pdf.add_page()
    pdf.add_font("inter", "", os.path.join(POLICES, "Inter-Regular.ttf"))
    pdf.add_font("inter", "B", os.path.join(POLICES, "Inter-Bold.ttf"))
    pdf.add_font("noto-sc", "", os.path.join(POLICES, "NotoSansSC-Regular.ttf"))
    pdf.set_fallback_fonts(["noto-sc"])

    def texte(t, taille=10, gras=False, h=5.5):
        pdf.set_font("inter", "B" if gras else "", taille)
        pdf.multi_cell(0, h, t, **saut)

    texte(c["titre"].upper(), 18, True, 9)
    texte(f"{M['numero']} : {c['numero']}    {M['date']} : {c['date']}", 10)
    pdf.ln(6)
    for cle in ("vendeur", "client"):
        texte(M[cle], 9, True)
        bloc = c[cle]
        for ligne in (bloc["nom"], bloc["adresse"], bloc["courriel"]):
            if ligne:
                texte(ligne, 10)
        pdf.ln(4)
    texte(M["objet"], 9, True)
    texte(c["objet"], 11)
    pdf.ln(4)
    texte(f"{M['total']} : {c['montant']}", 14, True, 8)
    texte(c["taxes"], 9)
    pdf.ln(2)
    if c["ref"]:
        texte(f"{M['ref']} : {c['ref']}", 8)
    texte(c["acquittee"], 9)
    return bytes(pdf.output())
