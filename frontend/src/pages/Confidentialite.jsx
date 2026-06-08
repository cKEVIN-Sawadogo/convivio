import { Typography } from "@mui/material";
import CadreLegal from "../components/CadreLegal";

export default function Confidentialite() {
  return (
    <CadreLegal titre="Politique de confidentialité" maj="8 juin 2026">
      <Typography variant="h6">1. Responsable du traitement</Typography>
      <Typography paragraph>
        Convivio est un service exploité par Christian Sawadogo, entreprise individuelle
        établie au Québec (Canada) [NEQ et adresse à compléter à l'immatriculation]. Pour toute
        question relative à vos données : contact@conviviotech.com.
      </Typography>

      <Typography variant="h6">2. Données collectées</Typography>
      <Typography paragraph>
        Nous collectons : les données de compte (adresse e-mail, nom, mot de passe — stocké
        uniquement sous forme chiffrée) ; les données d'événement que vous saisissez (titre, dates,
        lieux, listes d'invités avec noms, téléphones et réponses RSVP) ; les données de paiement,
        traitées directement par nos prestataires (Stripe, CinetPay) — nous ne stockons jamais vos
        numéros de carte ; et des données techniques minimales nécessaires au fonctionnement et à
        la sécurité (journaux d'erreurs, limitation de débit).
      </Typography>

      <Typography variant="h6">3. Finalités et base légale</Typography>
      <Typography paragraph>
        Les données sont traitées pour fournir le service (exécution du contrat), gérer la
        facturation, assurer la sécurité et améliorer le produit. Les données des invités sont
        traitées sur la base de l'intérêt légitime de l'organisateur à gérer son événement ;
        l'organisateur s'engage à disposer du droit de les fournir.
      </Typography>

      <Typography variant="h6">4. Destinataires et sous-traitants</Typography>
      <Typography paragraph>
        Vos données sont traitées par des prestataires soigneusement choisis : DigitalOcean
        (hébergement, région de Toronto, Canada — vos données sont hébergées au Canada) ; Stripe
        et CinetPay (traitement des paiements) ; Brevo (envoi des e-mails transactionnels). Notre
        outil de statistiques (Umami) est auto-hébergé sur notre serveur : aucune donnée
        d'audience n'est transmise à un tiers. Nous ne vendons jamais vos données.
      </Typography>

      <Typography variant="h6">5. Durée de conservation</Typography>
      <Typography paragraph>
        Les données d'un événement sont conservées tant que votre compte est actif. Vous pouvez
        supprimer un événement, ou l'intégralité de votre compte, à tout moment depuis
        l'application — les données associées sont alors effacées, y compris les fichiers
        (invitations, photos). Certaines données de facturation peuvent être conservées le temps
        requis par les obligations légales et comptables.
      </Typography>

      <Typography variant="h6">6. Vos droits</Typography>
      <Typography paragraph>
        Conformément à la Loi 25 (Québec) et, le cas échéant, au RGPD, vous disposez d'un droit
        d'accès, de rectification, d'effacement et de portabilité de vos données. L'application
        vous permet d'exporter vos données (Mon compte → « Exporter mes données ») et de supprimer
        votre compte directement. Pour toute autre demande : contact@conviviotech.com.
      </Typography>

      <Typography variant="h6">7. Témoins et stockage local (cookies)</Typography>
      <Typography paragraph>
        Nous n'utilisons aucun cookie publicitaire ni traceur tiers. Nous utilisons uniquement le
        stockage local de votre navigateur pour des fonctions essentielles : votre session (rester
        connecté), votre préférence de thème (clair/sombre) et la file d'attente hors-ligne du
        scanner. Nos statistiques de fréquentation (Umami) fonctionnent sans cookie et de manière
        anonyme.
      </Typography>

      <Typography variant="h6">8. Sécurité</Typography>
      <Typography paragraph>
        Les communications sont chiffrées (HTTPS/TLS), les mots de passe sont hachés, chaque
        événement dispose d'une clé de signature unique pour ses QR codes, et l'accès aux données
        est strictement cloisonné par compte. Des sauvegardes chiffrées et hors-site sont réalisées
        régulièrement.
      </Typography>

      <Typography variant="h6">9. Modifications</Typography>
      <Typography paragraph>
        Cette politique peut être mise à jour ; la date de dernière mise à jour figure en tête de
        page. En cas de changement important, nous vous en informerons par e-mail ou via
        l'application.
      </Typography>
    </CadreLegal>
  );
}
