// Les conditions EN VIGUEUR, portées mot pour mot depuis pages/Conditions.jsx
// (refonte, ADR-007 phase 2) : seul l'habillage change.
// 2026-11-12 (décision 21) : §3 suit la nouvelle grille — plus de plan
// gratuit à l'envoi, Signature ajoutée, prix d'Essentiel et de Prestige
// relevés, montée de formule à la différence. Les prix écrits ici doivent
// suivre backend/config.py (test_tarifs.py le vérifie).
import { useT } from "../../i18n";

// Pages légales : rédigées en français et en anglais uniquement (usage Québec/Canada).
// La version française fait foi ; les autres langues d'interface affichent l'anglais.
export default function ConditionsEnVigueur() {
  const { langue } = useT();
  if (langue === "fr") {
    return (
      <div className="leg-texte" data-titre="Conditions générales d'utilisation et de vente" data-maj="12 novembre 2026">
        <h2 className="leg-h2">1. Objet</h2>
        <p>
          Les présentes conditions régissent l'utilisation de Convivio, plateforme de gestion
          d'invitations et de contrôle d'accès aux événements, accessible à l'adresse
          conviviotech.com, exploitée par Christian Sawadogo, entreprise individuelle établie au
          Québec (Canada).
        </p>

        <h2 className="leg-h2">2. Compte</h2>
        <p>
          L'utilisateur est responsable de l'exactitude des informations fournies et de la
          confidentialité de ses identifiants. Il s'engage à un usage licite du service et à
          disposer du consentement nécessaire pour traiter les données de ses invités. Le service
          est réservé aux personnes majeures.
        </p>

        <h2 className="leg-h2">3. Offres et tarifs</h2>
        <p>
          La création d'un événement est gratuite ; l'envoi des invitations requiert une formule
          payante par événement : Essentiel (49 $ CAD, jusqu'à 150 invités), Signature (89 $ CAD,
          jusqu'à 350 invités) et Prestige (149 $ CAD, invités illimités). Passer à une formule
          supérieure ne fait payer que la différence. Les paiements sont opérés par carte
          bancaire via Stripe (Visa, Mastercard, American Express, ainsi qu'Apple Pay et Google Pay).
          Les prix sont libellés en dollars canadiens (CAD) ; selon votre pays, le montant peut vous
          être présenté dans votre devise locale au moment du paiement. Taxes applicables selon votre
          juridiction. Les tarifs peuvent évoluer ; le prix applicable est celui affiché au moment de l'achat.
        </p>

        <h2 className="leg-h2">4. Paiement et accès</h2>
        <p>
          Le paiement d'une formule augmente le quota d'invités de l'événement concerné et débloque
          les fonctionnalités associées. La validation du paiement est confirmée par le prestataire
          de paiement. Sauf disposition légale impérative, les sommes versées pour un service rendu
          (génération et diffusion des invitations, accès aux fonctionnalités) ne sont pas
          remboursables.
        </p>

        <h2 className="leg-h2">5. Propriété intellectuelle</h2>
        <p>
          Le service, sa marque « Convivio » et son code demeurent la propriété de l'éditeur. Les
          contenus que vous importez (photos, visuels, textes, listes) restent votre propriété ;
          vous nous accordez une licence limitée, strictement nécessaire à leur hébergement et à
          leur affichage dans le cadre du service. Vous garantissez détenir les droits sur les
          visuels que vous importez.
        </p>
        <p>
          Une carte d'invitation importée (« Ma propre carte ») reste sous votre responsabilité :
          vous déclarez en détenir les droits (création, polices, illustrations achetées) et
          qu'elle ne porte pas atteinte aux droits d'autrui. Elle est visible par toute personne
          qui a le lien d'un invité, n'est pas indexée par les moteurs de recherche, peut être
          retirée à tout moment par vous, ou à la demande de quiconque s'estime lésé (formulaire
          de contact), et est effacée avec la liste des invités.
        </p>

        <h2 className="leg-h2">6. Disponibilité et responsabilité</h2>
        <p>
          Le service est fourni « en l'état ». Nous mettons tout en œuvre pour assurer sa
          disponibilité et la fiabilité du contrôle d'accès, sans toutefois garantir une absence
          totale d'interruption. Notre responsabilité ne saurait être engagée pour les dommages
          indirects liés à l'usage du service ; en tout état de cause, elle est limitée au montant
          payé pour l'événement concerné.
        </p>

        <h2 className="leg-h2">7. Résiliation</h2>
        <p>
          Vous pouvez cesser d'utiliser le service et supprimer votre compte à tout moment depuis
          l'application. Nous pouvons suspendre ou clôturer un compte en cas d'usage abusif,
          frauduleux ou illicite.
        </p>

        <h2 className="leg-h2">8. Droit applicable</h2>
        <p>
          Les présentes conditions sont régies par le droit applicable au Québec (Canada). Tout
          litige relève de la compétence des tribunaux du district judiciaire compétent au Québec.
        </p>

        <h2 className="leg-h2">9. Contact</h2>
        <p>
          Pour toute question relative aux présentes conditions : contact@conviviotech.com.
        </p>
      </div>
    );
  }

  return (
    <div className="leg-texte" data-titre="Terms of Use and Sale" data-maj="November 12, 2026">
      <p className="cv-doux cv-petit"><em>
        This is an English translation provided for convenience. The French version prevails.
      </em></p>

      <h2 className="leg-h2">1. Purpose</h2>
      <p>
        These terms govern the use of Convivio, a platform for managing invitations and event
        access control, available at conviviotech.com, operated by Christian Sawadogo, a sole
        proprietorship established in Québec (Canada).
      </p>

      <h2 className="leg-h2">2. Account</h2>
      <p>
        The user is responsible for the accuracy of the information provided and for the
        confidentiality of their credentials. The user agrees to lawful use of the service and to
        having the consent required to process their guests' data. The service is reserved for
        adults.
      </p>

      <h2 className="leg-h2">3. Plans and pricing</h2>
      <p>
        Creating an event is free; sending invitations requires a paid plan per event: Essential
        (CAD 49, up to 150 guests), Signature (CAD 89, up to 350 guests) and Prestige (CAD 149,
        unlimited guests). Moving up to a larger plan only charges the difference. Payments are processed by card via Stripe (Visa, Mastercard, American Express, as
        well as Apple Pay and Google Pay). Prices are stated in Canadian dollars (CAD); depending on
        your country, the amount may be shown in your local currency at checkout. Taxes apply
        according to your jurisdiction. Prices may change; the applicable price is the one displayed
        at the time of purchase.
      </p>

      <h2 className="leg-h2">4. Payment and access</h2>
      <p>
        Paying for a plan increases the guest quota of the relevant event and unlocks the associated
        features. Payment validation is confirmed by the payment provider. Except where mandatory
        law provides otherwise, amounts paid for a service rendered (generation and distribution of
        invitations, access to features) are non-refundable.
      </p>

      <h2 className="leg-h2">5. Intellectual property</h2>
      <p>
        The service, its "Convivio" trademark and its code remain the property of the publisher. The
        content you upload (photos, visuals, texts, lists) remains your property; you grant us a
        limited license, strictly necessary to host and display it within the service. You warrant
        that you hold the rights to the visuals you upload.
      </p>
      <p>
        An imported invitation card ("My own card") remains your responsibility: you declare that
        you hold the rights to it (design, fonts, purchased artwork) and that it does not infringe
        anyone else's rights. It is visible to anyone with a guest's link, is not indexed by search
        engines, can be removed at any time by you, or at the request of anyone who considers
        themselves harmed (contact form), and is deleted together with the guest list.
      </p>

      <h2 className="leg-h2">6. Availability and liability</h2>
      <p>
        The service is provided "as is". We make every effort to ensure its availability and the
        reliability of access control, without however guaranteeing the complete absence of
        interruption. We cannot be held liable for indirect damages related to the use of the
        service; in any event, our liability is limited to the amount paid for the relevant event.
      </p>

      <h2 className="leg-h2">7. Termination</h2>
      <p>
        You may stop using the service and delete your account at any time from the application. We
        may suspend or close an account in the event of abusive, fraudulent or unlawful use.
      </p>

      <h2 className="leg-h2">8. Governing law</h2>
      <p>
        These terms are governed by the law applicable in Québec (Canada). Any dispute falls under
        the jurisdiction of the competent courts of the relevant judicial district in Québec.
      </p>

      <h2 className="leg-h2">9. Contact</h2>
      <p>
        For any question regarding these terms: contact@conviviotech.com.
      </p>
    </div>
  );
}
