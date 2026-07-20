"""
Couche print-on-demand abstraite (Mur de Souvenirs Phase 2 / E5).

Même principe que payments.py et storage.py : le reste de l'application
n'appelle JAMAIS le partenaire directement, elle passe par get_print_provider().

- FakePrintProvider   : dev/test — aucun appel réseau.
- GelatoPrintProvider : partenaire retenu pour la V1 (un seul, cf. ADR-003 §5).
  Squelette prêt : l'appel réel sera branché quand le compte API existera et
  que le devis (coût/page, expédition) aura confirmé le modèle de marge.

Leçon PAY-02 conservée : en production, jamais de repli silencieux sur le
fournisseur factice — clé manquante = erreur explicite.
"""

import uuid

import config


class PrintProvider:
    """Interface commune à tous les partenaires d'impression."""

    def creer_commande(self, commande: dict) -> str:
        """Transmet la commande (payload normalisé). Retourne la référence partenaire.

        Payload attendu :
        {
          "ref": "...", "pdf_url": "...", "nb_pages": 60,
          "destinataire": {"nom": ..., "email": ...},
          "produit": "livre-photo-21x21-relie"
        }
        """
        raise NotImplementedError


class FakePrintProvider(PrintProvider):
    """Partenaire factice (développement et tests) — aucun appel réseau."""

    def creer_commande(self, commande):
        return "FAKE-PRINT-" + uuid.uuid4().hex[:12]


class GelatoPrintProvider(PrintProvider):
    """Adaptateur Gelato (API v4). Squelette V1 — à brancher après devis.

    Doc : https://dashboard.gelato.com/docs/orders/v4/
    """

    URL = "https://order.gelatoapis.com/v4/orders"

    def __init__(self, api_key=None):
        self.api_key = api_key or config.GELATO_API_KEY

    def creer_commande(self, commande):
        import requests
        payload = {
            "orderType": "order",
            "orderReferenceId": commande["ref"],
            "currency": commande.get("devise", "CAD"),
            "items": [{
                "itemReferenceId": commande["ref"] + "-livre",
                "productUid": commande.get("produit", "photobooks-hardcover_pf_210x210"),
                "quantity": 1,
                "files": [{"type": "default", "url": commande["pdf_url"]}],
            }],
            # Adresse de livraison : à collecter au checkout (Stripe la fournit
            # via shipping_details) — champ à compléter au branchement réel.
        }
        r = requests.post(self.URL, json=payload, timeout=30,
                          headers={"X-API-KEY": self.api_key})
        out = r.json()
        if r.status_code in (200, 201) and out.get("id"):
            return str(out["id"])
        raise RuntimeError(f"Gelato a refusé la commande : {out}")


def get_print_provider() -> PrintProvider:
    if config.ENV in ("development", "test"):
        return FakePrintProvider()
    if not config.GELATO_API_KEY:
        raise RuntimeError(
            "Impression indisponible : GELATO_API_KEY non configurée en production "
            "(pas de repli silencieux sur le fournisseur factice)."
        )
    return GelatoPrintProvider()
