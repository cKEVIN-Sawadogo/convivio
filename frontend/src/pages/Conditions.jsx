import { Typography } from "@mui/material";
import CadreLegal from "../components/CadreLegal";

export default function Conditions() {
  return (
    <CadreLegal titre="Conditions générales d'utilisation et de vente" maj="[date]">
      <Typography variant="h6">1. Objet</Typography>
      <Typography paragraph>
        Les présentes conditions régissent l'utilisation du service Convivio, plateforme de
        gestion d'invitations et de contrôle d'accès aux événements, éditée par [Nom de
        l'entreprise].
      </Typography>

      <Typography variant="h6">2. Compte</Typography>
      <Typography paragraph>
        L'utilisateur est responsable de l'exactitude des informations fournies et de la
        confidentialité de ses identifiants. Il s'engage à un usage licite du service et à
        disposer du consentement nécessaire pour traiter les données de ses invités.
      </Typography>

      <Typography variant="h6">3. Offres et tarifs</Typography>
      <Typography paragraph>
        Le service propose une offre gratuite (limitée) et des formules payantes par événement,
        dont les prix sont indiqués dans l'application. Les paiements sont opérés via Stripe ou
        CinetPay selon la devise. Les prix s'entendent toutes taxes applicables selon votre
        juridiction.
      </Typography>

      <Typography variant="h6">4. Paiement et accès</Typography>
      <Typography paragraph>
        Le paiement d'une formule débloque les fonctionnalités correspondantes pour l'événement
        concerné. Sauf disposition légale impérative, les sommes versées ne sont pas remboursables
        une fois le service rendu (génération et diffusion des invitations).
      </Typography>

      <Typography variant="h6">5. Propriété intellectuelle</Typography>
      <Typography paragraph>
        Le service, sa marque et son code restent la propriété de [Nom de l'entreprise]. Les
        contenus que vous importez (photos, textes, listes) restent votre propriété ; vous nous
        accordez une licence limitée pour les héberger et les afficher dans le cadre du service.
      </Typography>

      <Typography variant="h6">6. Responsabilités</Typography>
      <Typography paragraph>
        Le service est fourni « en l'état ». Nous nous efforçons d'assurer sa disponibilité mais
        ne garantissons pas une absence totale d'interruption. Notre responsabilité ne saurait
        être engagée pour les conséquences indirectes liées à l'usage du service.
      </Typography>

      <Typography variant="h6">7. Résiliation</Typography>
      <Typography paragraph>
        Vous pouvez cesser d'utiliser le service et supprimer votre compte à tout moment depuis
        l'application. Nous pouvons suspendre un compte en cas d'usage abusif ou illicite.
      </Typography>

      <Typography variant="h6">8. Droit applicable</Typography>
      <Typography paragraph>
        Les présentes conditions sont régies par le droit [du Québec / applicable]. Tout litige
        relève des tribunaux compétents de [ressort].
      </Typography>
    </CadreLegal>
  );
}
