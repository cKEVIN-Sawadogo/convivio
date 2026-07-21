"""
Devis Gelato — coût réel de production d'un livre photo (E5 / ADR-003).

But : remplacer les deux hypothèses du modèle de marge (coût par page,
prix de base) par les chiffres réels de l'API Gelato, pour trancher le
go/no-go du livre sur des faits.

Sécurité : la clé est lue depuis le .env du projet et n'est JAMAIS affichée.

Usage :  cd backend && python devis_gelato.py [--pays CA --devise CAD --pages 60]
"""

import argparse
import json
import os
import sys

import requests

CATALOG_BASE = "https://product.gelatoapis.com/v3"


def lire_cle_env():
    """Lit GELATO_API_KEY depuis l'environnement ou le .env du projet."""
    cle = os.environ.get("GELATO_API_KEY", "")
    if cle:
        return cle
    env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
    try:
        with open(env_path, encoding="utf-8") as f:
            for ligne in f:
                ligne = ligne.strip()
                if ligne.startswith("GELATO_API_KEY="):
                    return ligne.split("=", 1)[1].strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    return ""


def _entetes(cle):
    return {"X-API-KEY": cle, "Content-Type": "application/json"}


def trouver_catalogue_photobook(cle):
    """Retourne l'uid du catalogue des livres photo, ou None."""
    r = requests.get(f"{CATALOG_BASE}/catalogs", headers=_entetes(cle), timeout=30)
    r.raise_for_status()
    catalogues = r.json().get("data", r.json() if isinstance(r.json(), list) else [])
    for c in catalogues:
        uid = (c.get("catalogUid") or c.get("uid") or "")
        titre = (c.get("title") or "").lower()
        if "photo" in uid.lower() and "book" in uid.lower():
            return uid
        if "photo book" in titre or "photobook" in titre:
            return uid
    # Repli : afficher tout pour diagnostic
    print("Catalogues disponibles :", [c.get("catalogUid") or c.get("uid") for c in catalogues])
    return None


def chercher_produits(cle, catalog_uid, limite=20):
    """Cherche des produits (livres reliés) dans le catalogue."""
    r = requests.post(
        f"{CATALOG_BASE}/catalogs/{catalog_uid}/products:search",
        headers=_entetes(cle), json={"limit": limite}, timeout=30)
    r.raise_for_status()
    return r.json().get("products", r.json().get("data", []))


def prix_produit(cle, product_uid, pays, devise, pages):
    """Prix de production (hors expédition) pour toutes les quantités."""
    params = {"country": pays, "currency": devise, "pageCount": pages}
    r = requests.get(f"{CATALOG_BASE}/products/{product_uid}/prices",
                     headers=_entetes(cle), params=params, timeout=30)
    r.raise_for_status()
    return r.json()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pays", default="CA")
    ap.add_argument("--devise", default="CAD")
    ap.add_argument("--pages", type=int, default=60)
    args = ap.parse_args()

    cle = lire_cle_env()
    if not cle:
        print("ERREUR : GELATO_API_KEY introuvable (ni env, ni .env).")
        sys.exit(1)
    print(f"Clé chargée (…{cle[-4:]}). Interrogation de Gelato — pays={args.pays} "
          f"devise={args.devise} pages={args.pages}\n")

    try:
        catalog_uid = trouver_catalogue_photobook(cle)
        if not catalog_uid:
            print("Catalogue livre photo introuvable automatiquement — voir la liste ci-dessus.")
            sys.exit(2)
        print(f"Catalogue : {catalog_uid}")

        produits = chercher_produits(cle, catalog_uid)
        print(f"{len(produits)} produits trouvés dans ce catalogue.\n")
        # On garde les reliés (hardcover) si l'attribut est présent ; sinon tout.
        candidats = []
        for p in produits:
            uid = p.get("productUid") or p.get("uid") or ""
            attrs = json.dumps(p.get("attributes", p), ensure_ascii=False).lower()
            relie = "hardcover" in attrs or "hard" in attrs
            candidats.append((uid, relie, attrs[:120]))
        for uid, relie, apercu in candidats[:12]:
            print(f"  [{'relié' if relie else '—    '}] {uid}")

        # On cible les formats CARRÉS reliés (20×20 et 28×28 cm) — les plus
        # proches de notre « 21×21 » (qui n'existe pas au catalogue Gelato).
        carres = [u for u, _, _ in candidats
                  if ("200x200" in u or "280x280" in u)]
        if not carres:
            carres = [candidats[0][0]] if candidats else []
        if not carres:
            print("\nAucun produit exploitable retourné.")
            sys.exit(3)

        for cible in carres:
            fmt = "20×20 cm (8×8\")" if "200x200" in cible else \
                  "28×28 cm (11×11\")" if "280x280" in cible else "?"
            print(f"\n>>> Devis {fmt} — {cible[:60]}…")
            prix = prix_produit(cle, cible, args.pays, args.devise, args.pages)
            lignes = prix if isinstance(prix, list) else prix.get("data", [])
            if not lignes:
                print("   Réponse brute :", json.dumps(prix, ensure_ascii=False)[:300])
                continue
            # Prix pour la quantité 1 (ce qui nous intéresse : 1 livre / événement).
            unite = min(lignes, key=lambda l: l.get("quantity", 999)) if lignes else None
            for l in sorted(lignes, key=lambda x: x.get("quantity", 0))[:3]:
                q = l.get("quantity")
                montant = l.get("price", l.get("amount"))
                dev = l.get("currency", args.devise)
                print(f"   Quantité {q:>3} : {montant} {dev}  ({args.pages} pages, production seule)")
        print("\nNB : PRODUCTION seule (hors expédition). L'expédition se chiffre à "
              "la commande (order quote, avec adresse) — compter la fourchette du "
              "modèle. Reporte le coût quantité=1 dans Analyse_marge_livre_photo.xlsx "
              "(Hypothèses B5/B6), et n'oublie pas d'ajuster le format visé.")
    except requests.HTTPError as e:
        corps = e.response.text[:400] if e.response is not None else str(e)
        print(f"Gelato a renvoyé une erreur HTTP {e.response.status_code if e.response else '?'} :")
        print(corps)
        print("\n(401/403 = clé invalide ou droits API insuffisants ; "
              "404 = endpoint/UID à ajuster.)")
        sys.exit(4)


if __name__ == "__main__":
    main()
