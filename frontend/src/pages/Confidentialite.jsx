import { Typography } from "@mui/material";
import CadreLegal from "../components/CadreLegal";

export default function Confidentialite() {
  return (
    <CadreLegal titre="Politique de confidentialité" maj="[date]">
      <Typography variant="h6">1. Responsable du traitement</Typography>
      <Typography paragraph>
        Le responsable du traitement des données est [Nom de l'entreprise], [forme juridique],
        immatriculée sous le numéro [NEQ / RCCM], dont le siège est situé [adresse]. Contact :
        [adresse e-mail].
      </Typography>

      <Typography variant="h6">2. Données collectées</Typography>
      <Typography paragraph>
        Nous collectons : les données de compte (adresse e-mail, nom, mot de passe chiffré) ;
        les données d'événement que vous saisissez (titre, dates, lieux, listes d'invités avec
        noms, téléphones et réponses RSVP) ; les données de paiement traitées par nos prestataires
        (Stripe, CinetPay) — nous ne stockons jamais vos numéros de carte ; et des données
        techniques minimales nécessaires au fonctionnement.
      </Typography>

      <Typography variant="h6">3. Finalités et base légale</Typography>
      <Typography paragraph>
        Les données sont traitées pour fournir le service (exécution du contrat), gérer la
        facturation, et assurer la sécurité. Les invités sont traités sur la base de l'intérêt
        légitime de l'organisateur à gérer son événement.
      </Typography>

      <Typography variant="h6">4. Destinataires et sous-traitants</Typography>
      <Typography paragraph>
        Vos données peuvent être traitées par : l'hébergeur [nom], les prestataires de paiement
        Stripe et CinetPay, et le service d'e-mail transactionnel [nom]. Aucune donnée n'est
        vendue à des tiers.
      </Typography>

      <Typography variant="h6">5. Durée de conservation</Typography>
      <Typography paragraph>
        Les données d'un événement sont conservées tant que votre compte est actif. Vous pouvez
        supprimer un événement ou l'intégralité de votre compte à tout moment ; les données sont
        alors effacées. Certaines données de facturation peuvent être conservées pour répondre
        aux obligations légales.
      </Typography>

      <Typography variant="h6">6. Vos droits</Typography>
      <Typography paragraph>
        Conformément au RGPD et à la loi 25 (Québec), vous disposez d'un droit d'accès, de
        rectification, d'effacement et de portabilité. L'application vous permet d'exporter vos
        données (Mon compte → Exporter) et de supprimer votre compte directement. Pour toute
        demande, contactez [adresse e-mail].
      </Typography>

      <Typography variant="h6">7. Stockage local (cookies)</Typography>
      <Typography paragraph>
        Nous n'utilisons aucun cookie publicitaire ni traceur tiers. Nous utilisons uniquement le
        stockage local de votre navigateur pour des fonctions essentielles : votre session
        (rester connecté), votre préférence de thème, et la file d'attente hors-ligne du scanner.
      </Typography>

      <Typography variant="h6">8. Sécurité</Typography>
      <Typography paragraph>
        Les communications sont chiffrées (HTTPS), les mots de passe sont hachés, et chaque
        événement dispose d'une clé de signature unique pour ses QR codes.
      </Typography>
    </CadreLegal>
  );
}
