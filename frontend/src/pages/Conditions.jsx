import { Typography } from "@mui/material";
import CadreLegal from "../components/CadreLegal";

export default function Conditions() {
  return (
    <CadreLegal titre="Conditions générales d'utilisation et de vente" maj="8 juin 2026">
      <Typography variant="h6">1. Objet</Typography>
      <Typography paragraph>
        Les présentes conditions régissent l'utilisation de Convivio, plateforme de gestion
        d'invitations et de contrôle d'accès aux événements, accessible à l'adresse
        conviviotech.com, exploitée par Christian Sawadogo, entreprise individuelle établie au
        Québec (Canada).
      </Typography>

      <Typography variant="h6">2. Compte</Typography>
      <Typography paragraph>
        L'utilisateur est responsable de l'exactitude des informations fournies et de la
        confidentialité de ses identifiants. Il s'engage à un usage licite du service et à
        disposer du consentement nécessaire pour traiter les données de ses invités. Le service
        est réservé aux personnes majeures.
      </Typography>

      <Typography variant="h6">3. Offres et tarifs</Typography>
      <Typography paragraph>
        Le service propose un plan gratuit (jusqu'à 25 invités, toutes fonctionnalités incluses,
        sans filigrane) et des formules payantes par événement : Essentiel (39 $ CAD, jusqu'à 150
        invités) et Prestige (99 $ CAD, invités illimités). Les paiements sont opérés par carte
        bancaire via Stripe (Visa, Mastercard, American Express, ainsi qu'Apple Pay et Google Pay).
        Les prix sont libellés en dollars canadiens (CAD) ; selon votre pays, le montant peut vous
        être présenté dans votre devise locale au moment du paiement. Taxes applicables selon votre
        juridiction. Les tarifs peuvent évoluer ; le prix applicable est celui affiché au moment de l'achat.
      </Typography>

      <Typography variant="h6">4. Paiement et accès</Typography>
      <Typography paragraph>
        Le paiement d'une formule augmente le quota d'invités de l'événement concerné et débloque
        les fonctionnalités associées. La validation du paiement est confirmée par le prestataire
        de paiement. Sauf disposition légale impérative, les sommes versées pour un service rendu
        (génération et diffusion des invitations, accès aux fonctionnalités) ne sont pas
        remboursables.
      </Typography>

      <Typography variant="h6">5. Propriété intellectuelle</Typography>
      <Typography paragraph>
        Le service, sa marque « Convivio » et son code demeurent la propriété de l'éditeur. Les
        contenus que vous importez (photos, visuels, textes, listes) restent votre propriété ;
        vous nous accordez une licence limitée, strictement nécessaire à leur hébergement et à
        leur affichage dans le cadre du service. Vous garantissez détenir les droits sur les
        visuels que vous importez.
      </Typography>

      <Typography variant="h6">6. Disponibilité et responsabilité</Typography>
      <Typography paragraph>
        Le service est fourni « en l'état ». Nous mettons tout en œuvre pour assurer sa
        disponibilité et la fiabilité du contrôle d'accès, sans toutefois garantir une absence
        totale d'interruption. Notre responsabilité ne saurait être engagée pour les dommages
        indirects liés à l'usage du service ; en tout état de cause, elle est limitée au montant
        payé pour l'événement concerné.
      </Typography>

      <Typography variant="h6">7. Résiliation</Typography>
      <Typography paragraph>
        Vous pouvez cesser d'utiliser le service et supprimer votre compte à tout moment depuis
        l'application. Nous pouvons suspendre ou clôturer un compte en cas d'usage abusif,
        frauduleux ou illicite.
      </Typography>

      <Typography variant="h6">8. Droit applicable</Typography>
      <Typography paragraph>
        Les présentes conditions sont régies par le droit applicable au Québec (Canada). Tout
        litige relève de la compétence des tribunaux du district judiciaire compétent au Québec.
      </Typography>

      <Typography variant="h6">9. Contact</Typography>
      <Typography paragraph>
        Pour toute question relative aux présentes conditions : contact@conviviotech.com.
      </Typography>
    </CadreLegal>
  );
}
