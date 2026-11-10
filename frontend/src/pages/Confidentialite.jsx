import { Typography } from "@mui/material";
import CadreLegal from "../components/CadreLegal";
import { useT } from "../i18n";

// Pages légales : rédigées en français et en anglais uniquement (usage Québec/Canada).
// La version française fait foi ; les autres langues d'interface affichent l'anglais.
export default function Confidentialite() {
  const { langue } = useT();
  if (langue === "fr") {
    return (
      <CadreLegal titre="Politique de confidentialité" maj="8 novembre 2026">
        <Typography variant="h6">1. Responsable du traitement</Typography>
        <Typography paragraph>
          Convivio est un service exploité par Christian Sawadogo, entreprise individuelle
          établie au Québec (Canada). Pour toute question relative à vos données ou pour exercer
          vos droits : contact@conviviotech.com.
        </Typography>

        <Typography variant="h6">2. Données collectées</Typography>
        <Typography paragraph>
          Nous collectons : les données de compte (adresse e-mail, nom, mot de passe — stocké
          uniquement sous forme chiffrée) ; les données d'événement que vous saisissez (titre, dates,
          lieux, listes d'invités avec noms, téléphones et réponses RSVP ; pour chaque invité, le
          moyen par lequel son invitation a été envoyée, et le nombre et la date des ouvertures de
          son lien personnel, montrés à l'organisateur seul) ; les données de paiement,
          traitées directement par notre prestataire (Stripe) — nous ne stockons jamais vos
          numéros de carte ; et des données techniques minimales nécessaires au fonctionnement et à
          la sécurité (journaux d'erreurs, limitation de débit, et un journal des connexions :
          date, adresse IP, navigateur et système de l'appareil, résultat de la connexion). Si vous vous inscrivez à la liste
          d'attente du nouveau site : votre adresse e-mail, la langue de votre navigateur, et la date
          et la version du consentement accepté ainsi que de sa confirmation. Rien d'autre (ni nom,
          ni adresse IP).
        </Typography>

        <Typography variant="h6">3. Finalités et base légale</Typography>
        <Typography paragraph>
          Les données sont traitées pour fournir le service (exécution du contrat), gérer la
          facturation, assurer la sécurité et améliorer le produit. Les données des invités sont
          traitées sur la base de l'intérêt légitime de l'organisateur à gérer son événement ;
          l'organisateur s'engage à disposer du droit de les fournir. La liste d'attente repose sur
          votre consentement, que vous pouvez retirer à tout moment par le lien présent dans chaque
          courriel ou en nous écrivant ; votre adresse est alors effacée.
        </Typography>

        <Typography variant="h6">4. Destinataires et sous-traitants</Typography>
        <Typography paragraph>
          Vos données sont traitées par des prestataires soigneusement choisis : DigitalOcean
          (hébergement, région de Toronto, Canada — vos données sont hébergées au Canada) ; Stripe
          (traitement des paiements par carte) ; Brevo (envoi des e-mails transactionnels). Si vous
          commandez un livre souvenir imprimé, les photos sélectionnées sont transmises à notre
          imprimeur partenaire (Gelato) uniquement pour fabriquer et livrer votre livre. Notre
          outil de statistiques (Umami) est auto-hébergé sur notre serveur : aucune donnée
          d'audience n'est transmise à un tiers. Nous ne vendons jamais vos données.
        </Typography>

        <Typography variant="h6">5. Durée de conservation</Typography>
        <Typography paragraph>
          Les données nominatives des invités (liste, réponses RSVP, pointage des arrivées, fichiers
          d'invitation générés) sont automatiquement supprimées 6 mois après la date de l'événement.
          Les photos de la galerie sont conservées 13 mois après l'événement, afin de vous permettre
          de les revivre à la date anniversaire, puis supprimées. Ces photos peuvent être réunies
          dans un livre souvenir imprimé que l'organisateur peut commander : en le commandant,
          l'organisateur atteste détenir le droit de reproduire les images (accord des personnes
          visibles). Un e-mail vous prévient avant chaque suppression, et vos statistiques agrégées
          (taux de réponse, présences) restent disponibles. Vous pouvez aussi supprimer un
          événement, une photo, ou l'intégralité de votre compte à tout moment depuis l'application.
          Certaines données de facturation sont conservées le temps requis par les obligations
          légales et comptables (jusqu'à 10 ans). Liste d'attente : une adresse non confirmée est
          effacée 30 jours après la demande ; une adresse confirmée est conservée jusqu'à votre
          retrait, et au plus tard 24 mois après la confirmation. Le journal des connexions est
          effacé après 90 jours ; il sert à détecter un accès frauduleux à votre compte (intérêt
          légitime de sécurité).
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
          anonyme. Pendant la refonte du site, un témoin technique (« convivio_coulisses ») est posé
          uniquement dans le navigateur des personnes à qui nous avons remis un lien d'accès ; il ne
          contient aucune donnée personnelle et expire après 30 jours.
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

  return (
    <CadreLegal titre="Privacy Policy" maj="November 8, 2026">
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 2, fontStyle: "italic" }}>
        This is an English translation provided for convenience. The French version prevails.
      </Typography>

      <Typography variant="h6">1. Data controller</Typography>
      <Typography paragraph>
        Convivio is a service operated by Christian Sawadogo, a sole proprietorship established in
        Québec (Canada). For any question regarding your data or to exercise your rights:
        contact@conviviotech.com.
      </Typography>

      <Typography variant="h6">2. Data collected</Typography>
      <Typography paragraph>
        We collect: account data (email address, name, password — stored only in encrypted form);
        the event data you enter (title, dates, venues, guest lists with names, phone numbers and
        RSVP replies; for each guest, how their invitation was sent, and how many times and when
        their personal link was opened, shown to the organizer only); payment data, processed directly by our provider (Stripe) — we never store
        your card numbers; and minimal technical data necessary for operation and security (error
        logs, rate limiting, and a connection log: date, IP address, device browser and operating
        system, outcome of the sign-in). If you join the waiting list for the new site: your email address,
        your browser language, and the date and version of the consent you accepted and of its
        confirmation. Nothing else (no name, no IP address).
      </Typography>

      <Typography variant="h6">3. Purposes and legal basis</Typography>
      <Typography paragraph>
        Data is processed to provide the service (performance of the contract), manage billing,
        ensure security and improve the product. Guests' data is processed on the basis of the
        organizer's legitimate interest in managing their event; the organizer undertakes to have
        the right to provide it. The waiting list is based on your consent, which you can withdraw at
        any time using the link in every email or by writing to us; your address is then deleted.
      </Typography>

      <Typography variant="h6">4. Recipients and processors</Typography>
      <Typography paragraph>
        Your data is processed by carefully selected providers: DigitalOcean (hosting, Toronto
        region, Canada — your data is hosted in Canada); Stripe (card payment processing); Brevo
        (sending transactional emails). If you order a printed keepsake book, the selected photos
        are sent to our print partner (Gelato) solely to produce and deliver your book. Our
        analytics tool (Umami) is self-hosted on our server: no audience data is transmitted to a
        third party. We never sell your data.
      </Typography>

      <Typography variant="h6">5. Retention period</Typography>
      <Typography paragraph>
        Guests' personal data (list, RSVP replies, check-in records, generated invitation files) is
        automatically deleted 6 months after the event date. Gallery photos are kept for 13 months
        after the event — so you can relive them on the anniversary — then deleted. These photos may
        be compiled into a printed keepsake book that the organizer can order: by ordering it, the
        organizer confirms they have the right to reproduce the images (consent of the people shown).
        An email notifies you before each deletion, and your aggregated statistics (response rate,
        attendance) remain available. You can also delete an event, a photo, or your entire account
        at any time from the application. Certain billing data is retained for the time required by
        legal and accounting obligations (up to 10 years). Waiting list: an unconfirmed address is
        deleted 30 days after the request; a confirmed address is kept until you withdraw, and at
        most 24 months after confirmation. The connection log is deleted after 90 days; it is used
        to detect fraudulent access to your account (legitimate security interest).
      </Typography>

      <Typography variant="h6">6. Your rights</Typography>
      <Typography paragraph>
        In accordance with Law 25 (Québec) and, where applicable, the GDPR, you have the right to
        access, rectify, erase and port your data. The application lets you export your data (My
        account → "Export my data") and delete your account directly. For any other request:
        contact@conviviotech.com.
      </Typography>

      <Typography variant="h6">7. Local storage (cookies)</Typography>
      <Typography paragraph>
        We do not use any advertising cookies or third-party trackers. We only use your browser's
        local storage for essential functions: your session (staying logged in), your theme
        preference (light/dark) and the scanner's offline queue. Our visit statistics (Umami) work
        without cookies and anonymously. While the site is being redesigned, a technical cookie
        ("convivio_coulisses") is set only in the browsers of people we gave an access link to; it
        contains no personal data and expires after 30 days.
      </Typography>

      <Typography variant="h6">8. Security</Typography>
      <Typography paragraph>
        Communications are encrypted (HTTPS/TLS), passwords are hashed, each event has a unique
        signing key for its QR codes, and data access is strictly partitioned by account. Encrypted,
        off-site backups are performed regularly.
      </Typography>

      <Typography variant="h6">9. Changes</Typography>
      <Typography paragraph>
        This policy may be updated; the date of the last update appears at the top of the page. In
        the event of a significant change, we will notify you by email or via the application.
      </Typography>
    </CadreLegal>
  );
}
