# Conformité RGPD / Loi 25 — Convivio (LEG-01, LEG-02)

> Document de travail à faire valider par un juriste qualifié dans chaque
> juridiction visée (UE, Québec, Afrique de l'Ouest). Il structure ce qui
> existe déjà dans le produit et ce qui reste à formaliser.

## 1. Rôles

- **Responsable de traitement** : l'organisateur de l'événement (il décide
  quelles données d'invités il collecte et pourquoi).
- **Sous-traitant** : Convivio (héberge et traite pour le compte de
  l'organisateur). Conséquence : un **contrat de sous-traitance (art. 28
  RGPD)** doit figurer dans les CGU — clause à ajouter.

## 2. Registre des traitements (à tenir à jour)

| Traitement | Données | Base légale | Durée de conservation |
|---|---|---|---|
| Compte organisateur | email, nom, hash mdp | Contrat (CGU) | Vie du compte + 30 j |
| Liste d'invités | nom, prénom, téléphone, table, RSVP | Contrat organisateur (intérêt légitime vis-à-vis des invités) | **À définir : purge N mois après l'événement** |
| Pointage jour J | heure d'arrivée, présents | Contrat organisateur | Identique liste d'invités |
| Cagnotte | donateur, montant, message, réf. paiement | Contrat + obligations comptables | 10 ans (pièces comptables) |
| Galerie live | photos déposées par les invités | Consentement (mention au dépôt — en place, `gal.consent`) | Purge avec l'événement |
| E-mails transactionnels | email destinataire | Contrat | Logs Brevo (voir DPA Brevo) |
| Analytics | pages vues (Umami, sans cookies) | Intérêt légitime | Agrégé |

## 3. Sous-traitants ultérieurs — DPA à signer/archiver

Brevo (e-mails) · Stripe (paiements) · CinetPay (mobile money) ·
hébergeur du VPS · Cloudflare R2/S3 si activé · Sentry (erreurs,
`send_default_pii=False` déjà configuré) · Umami (auto-hébergé : OK).

## 4. Droits des personnes — état

| Droit | État |
|---|---|
| Accès / portabilité (organisateur) | ✅ `GET /api/compte/export` (JSON complet) |
| Effacement (organisateur) | ✅ `DELETE /api/compte` (cascade + purge stockage) |
| Effacement (invité) | ⚠️ passe par l'organisateur — à documenter dans la politique de confidentialité |
| Retrait d'une photo de galerie | ⚠️ mention en place ; prévoir la suppression par l'organisateur dans l'UI |

## 5. Actions restantes

1. Définir et implémenter la **purge automatique** des données invités
   N mois après la date de l'événement (proposition : 6 mois, configurable).
2. Ajouter la clause de sous-traitance art. 28 aux CGU.
3. Signer/archiver les DPA des sous-traitants (§3).
4. Documenter la procédure de **violation de données** (qui notifie qui,
   sous 72 h).
5. Base légale des envois SMS/WhatsApp aux invités : à valider par juriste.
