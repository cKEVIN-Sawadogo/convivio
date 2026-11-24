"""
Modeles de donnees multi-tenant.

Hierarchie d'isolation :
    Compte  1---*  Evenement  1---*  Invite
                              1---*  Arrivee
                              1---*  Paiement

Toute donnee metier est rattachee a un evenement, lui-meme rattache
a un compte. Aucune requete ne doit lire de donnees sans filtrer par
le compte authentifie (voir security.tenant_required).
"""

import ambiances as _ambiances
import json
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    select, String, Integer, Text, DateTime, ForeignKey, UniqueConstraint, Numeric, Index, Boolean,
)
from sqlalchemy import false as sa_false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db import Base


def _uuid() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso_utc(moment):
    """Une date avec son fuseau, ou None. SQLite rend des dates sans fuseau
    que le navigateur lirait en heure locale (défaut du 2026-11-09, lot 6·a)."""
    if moment is None:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.isoformat()


def _charger_json(valeur, defaut):
    """Parse une colonne JSON stockée en texte, en tolérant les valeurs vides/corrompues."""
    try:
        return json.loads(valeur) if valeur else defaut
    except (ValueError, TypeError):
        return defaut


class Compte(Base):
    __tablename__ = "comptes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    mot_de_passe_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    nom: Mapped[str] = mapped_column(String(255), default="")
    # Refonte (ADR-007, 1·c) : « Bonjour Awa » et la langue de l'interface et
    # des courriels (vide = celle du navigateur).
    prenom: Mapped[str] = mapped_column(String(120), default="")
    langue: Mapped[str] = mapped_column(String(5), default="")
    type: Mapped[str] = mapped_column(String(20), default="particulier")  # particulier|agence
    # La facture au nom de l'entreprise du client (migration 0061, facture.py).
    facturation_nom: Mapped[str] = mapped_column(String(160), default="")
    facturation_adresse: Mapped[str] = mapped_column(String(400), default="")
    # Abonnement « Agence » (événements illimités, au niveau du compte)
    abonnement_actif: Mapped[bool] = mapped_column(Boolean, default=False)
    stripe_customer_id: Mapped[str] = mapped_column(String(64), default="")
    stripe_subscription_id: Mapped[str] = mapped_column(String(64), default="", index=True)
    # Révocation des jetons (SEC-01) : incrémenter ce compteur invalide
    # immédiatement tous les jetons émis avant (déconnexion globale,
    # réinitialisation de mot de passe, jeton volé...).
    jeton_version: Mapped[int] = mapped_column(Integer, default=0)
    # « À ton tour » : le cadeau reçu d'un couple, en attente d'être posé sur
    # le premier événement de ce compte. Vidé une fois consommé. Voir dons.py.
    don_recu_id: Mapped[str] = mapped_column(String(32), default="")
    # Console de contrôle (ADR-006 §2.4, lot 2).
    # `role` : « client » ou « admin ». JAMAIS modifiable par l'API — seulement
    # par la commande `python -m console promouvoir` sur le serveur. Une route
    # qui accorderait le rôle admin serait la première cible d'un attaquant.
    role: Mapped[str] = mapped_column(String(20), default="client")
    # `statut` : « actif », « suspendu » (réversible) ou « banni ». Un compte
    # non actif ne se connecte plus et ses jetons sont refusés (security.py).
    # Le motif est obligatoire : chaque refus est motivé.
    statut: Mapped[str] = mapped_column(String(20), default="actif")
    statut_motif: Mapped[str] = mapped_column(String(500), default="")
    statut_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # Cagnotte (ADR-006, lot 2·b) : la PREMIÈRE cagnotte d'un compte n'est
    # servie aux invités qu'après approbation dans la console. Une fois le
    # compte de confiance, ses cagnottes s'ouvrent directement. Raison : l'argent
    # arrive sur le compte Stripe de la plateforme et Christian le reverse à la
    # main (Interac, virement) — un fraudeur qui encaisse avec des cartes volées
    # laisse les contestations à la plateforme.
    cagnotte_confiance: Mapped[bool] = mapped_column(Boolean, default=False)
    cagnotte_confiance_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    evenements: Mapped[list["Evenement"]] = relationship(
        back_populates="compte", cascade="all, delete-orphan"
    )

    def to_dict(self):
        # `role` voyage pour que le front sache s'il doit montrer la console ;
        # il ne protège rien — c'est admin_required, côté serveur, qui décide.
        return {"id": self.id, "email": self.email, "nom": self.nom, "prenom": self.prenom or "",
                "langue": self.langue or "", "type": self.type,
                "facturation_nom": self.facturation_nom or "", "facturation_adresse": self.facturation_adresse or "",
                "abonnement_actif": bool(self.abonnement_actif),
                "role": self.role or "client"}


class Evenement(Base):
    __tablename__ = "evenements"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    compte_id: Mapped[str] = mapped_column(
        ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[str] = mapped_column(String(30), default="mariage")  # type d'événement
    titre: Mapped[str] = mapped_column(String(160), default="")        # identité générique
    sous_titre: Mapped[str] = mapped_column(String(200), default="")
    nom_marie: Mapped[str] = mapped_column(String(120), default="")    # spécifique mariage
    nom_mariee: Mapped[str] = mapped_column(String(120), default="")
    date_ceremonie: Mapped[str] = mapped_column(String(20), default="")
    heure_ceremonie: Mapped[str] = mapped_column(String(10), default="")
    lieu_ceremonie: Mapped[str] = mapped_column(String(255), default="")
    heure_reception: Mapped[str] = mapped_column(String(10), default="")
    # La date avant laquelle les invités sont priés de répondre (lot 6·d) :
    # elle remplit « {date_limite} » dans les messages et le tableau de bord.
    date_limite_reponse: Mapped[str] = mapped_column(String(10), default="")
    # Le nombre d'invités annoncé à la création (lot 6·e) : un ordre de
    # grandeur pour conseiller une formule, jamais un compteur de quota.
    invites_prevus: Mapped[int] = mapped_column(Integer, default=0)
    # Refonte, phase 3 (ADR-007) : le genre de fête (fiançailles, dot,
    # hommage… voir genres.py ; vide = le type suffit), la ville, et la
    # dernière étape franchie de la création (« Reprendre » dans Mes fêtes).
    genre: Mapped[str] = mapped_column(String(20), default="")
    ville: Mapped[str] = mapped_column(String(120), default="")
    creation_etape: Mapped[str] = mapped_column(String(12), default="")
    # Les langues de la carte (« fr,en ») et les rappels automatiques choisis
    # à l'envoi (« relance,veille,lendemain »), séparés par des virgules.
    langues: Mapped[str] = mapped_column(String(40), default="")
    rappels: Mapped[str] = mapped_column(String(60), default="")
    lieu_reception: Mapped[str] = mapped_column(String(255), default="")
    theme_id: Mapped[str] = mapped_column(String(50), default="classique")
    police: Mapped[str] = mapped_column(String(20), default="serif")  # serif | sans
    langue: Mapped[str] = mapped_column(String(5), default="fr")  # langue carte + e-mails
    # Fuseau IANA de l'événement (« Africa/Ouagadougou », « America/Toronto »),
    # rempli à la création depuis le navigateur. Vide = fuseau inconnu, on
    # retombe sur des marges larges. Voir fuseaux.py — pré-requis de la veille
    # jour J, du pass vivant et de l'extinction des jetons de porte.
    fuseau: Mapped[str] = mapped_column(String(64), default="")
    couleur_primaire: Mapped[str] = mapped_column(String(9), default="")   # accent, ex #C9A96E
    couleur_secondaire: Mapped[str] = mapped_column(String(9), default="") # fond, ex #23190F
    # Textes personnalisables par l'organisateur (vides = textes par défaut)
    texte_intro: Mapped[str] = mapped_column(String(200), default="")      # phrase d'invitation
    texte_familles: Mapped[str] = mapped_column(String(200), default="")   # ligne des familles
    message_verso: Mapped[str] = mapped_column(Text, default="")           # message au verso
    # Recadrage de la photo : position verticale (0-100 %) et zoom (1.0-2.5)
    photo_offset: Mapped[float] = mapped_column(Numeric(5, 1), default=0)
    photo_zoom: Mapped[float] = mapped_column(Numeric(4, 2), default=1)
    # Cle HMAC UNIQUE par evenement : garantit qu'un QR d'un evenement
    # ne peut jamais etre valide sur un autre.
    cle_hmac: Mapped[str] = mapped_column(String(64), nullable=False)
    pin_orga: Mapped[str] = mapped_column(String(10), default="0000")
    plan: Mapped[str] = mapped_column(String(20), default="gratuit")
    devise: Mapped[str] = mapped_column(String(10), default="CAD")  # devise des paiements
    # Questions RSVP personnalisées : JSON [{id, label, type:"texte"|"choix", options:[]}]
    questions_rsvp: Mapped[str] = mapped_column(Text, default="[]")
    # Galerie photo live : interrupteur organisateur (N5 / SEC-04 / LEG-02).
    # True par défaut : comportement historique conservé.
    galerie_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Refonte, phase 7·a : les hôtes valident les publications du fil avant
    # qu'elles paraissent (par défaut), ou les laissent paraître tout de suite.
    fil_validation: Mapped[bool] = mapped_column(Boolean, default=True)
    # La règle de la porte pour un invité qui n'a pas dit « oui » (ADR-009,
    # porte.py) : « avertir » l'agent, ou « refuser ». Choisie à la création,
    # modifiable ensuite. « avertir » par défaut, fêtes existantes comprises
    # (migration 0055) : c'est le comportement d'avant, plus un avertissement.
    porte_sans_oui: Mapped[str] = mapped_column(String(10), default="avertir",
                                                server_default="avertir")
    # La carte, c'est la page de l'invité (ADR-010, D4 ; migration 0057). Voir
    # ambiances.py : ambiance (vide = celle du type), tête (ornement | photo),
    # formule d'accueil (JSON), ouverture (auto | directe).
    ambiance: Mapped[str] = mapped_column(String(32), default="", server_default="")
    tete: Mapped[str] = mapped_column(String(12), default="ornement", server_default="ornement")
    formule: Mapped[str] = mapped_column(Text, default="", server_default="")
    ouverture: Mapped[str] = mapped_column(String(10), default="auto", server_default="auto")
    # Le bandeau « mis à jour » (ADR-010, D5 ; mises_a_jour.py) : ce que les
    # invités ont reçu au premier envoi (JSON), et quand cela a changé depuis.
    infos_envoyees: Mapped[str] = mapped_column(Text, default="", server_default="")
    infos_changees_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # « Ma propre carte » (ADR-010, D7 ; migration 0058) : l'état JSON de la
    # carte importée (faces, avertissements, confirmation, cadrage). Les
    # octets vivent dans le stockage. Voir carte_importee.py.
    carte_importee: Mapped[str] = mapped_column(Text, default="", server_default="")
    # Le pilote mesuré (ADR-010 ; pilote.py, migration 0059).
    pilote: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false())
    # Cagnotte (contributions financières des invités)
    cagnotte_active: Mapped[bool] = mapped_column(Boolean, default=False)
    cagnotte_titre: Mapped[str] = mapped_column(String(120), default="")
    cagnotte_message: Mapped[str] = mapped_column(Text, default="")
    cagnotte_objectif: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    # Qui porte les frais de transaction. True (défaut) = le donateur les
    # couvre et les mariés reçoivent le compte rond ; False = déduits du don,
    # et l'écran le dit. Dans les deux cas la plateforme est neutre — elle ne
    # comble plus la différence de sa poche. Voir frais.py.
    cagnotte_frais_donateur: Mapped[bool] = mapped_column(Boolean, default=True)
    # Versements aux mariés (ADR-006, lot 2·b) : l'admin peut les BLOQUER, avec
    # un motif — par exemple le temps d'une contestation bancaire.
    versements_bloques: Mapped[bool] = mapped_column(Boolean, default=False)
    versements_motif: Mapped[str] = mapped_column(String(500), default="")
    # `gabarit_config` vivait ici — le mode « mon visuel », supprimé le
    # 2026-08-11 (ADR-004 §11, migration 0035). La colonne part avec le code :
    # une colonne que plus rien n'écrit est une invitation à la réutiliser pour
    # autre chose, et c'est ainsi qu'un schéma devient illisible.
    # Les colonnes du studio (carte_doc, carte_maj_le, carte_structure,
    # carte_habillage) sont parties le 2026-11-19 avec le studio (ADR-010,
    # migration 0056). Le document de carte vit sous l'étiquette `studio-v1`.
    # « Aux couleurs des tiens » (aso-ebi) : identité visuelle par groupe.
    # JSON {cote: {couleur, pagne, limite}}. Aucune donnée personnelle —
    # une couleur de tissu n'en est pas une. Voir cotes.py.
    cotes_config: Mapped[str] = mapped_column(Text, default="")
    # L'ordre de passage des groupes (dot, délégations ; migration 0062,
    # ordre_passage.py) : JSON, liste de noms de groupes.
    ordre_passage: Mapped[str] = mapped_column(Text, default="")
    # Le mode surprise et la liste « Qui vient » (migration 0063, surprise.py).
    surprise: Mapped[bool] = mapped_column(Boolean, default=False)
    qui_vient_visible: Mapped[bool] = mapped_column(Boolean, default=True)
    # Venir de loin : hébergement recommandé et salon de covoiturage
    # (migration 0064, hebergement.py).
    hebergements: Mapped[str] = mapped_column(Text, default="")
    covoiturage: Mapped[bool] = mapped_column(Boolean, default=False)
    statut_paiement: Mapped[str] = mapped_column(String(20), default="impaye")
    quota_invites: Mapped[int] = mapped_column(Integer, default=25)
    # Décision 21 (droits.py) : vrai pour les fêtes créées AVANT la grille du
    # 2026-11-12 (posé par la migration 0054) — elles gardent toutes les
    # fonctions que leurs conditions promettaient.
    droits_complets: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    # Mur de Souvenirs (ADR-003 Phase 1) : relance anniversaire J+365 envoyée.
    relance_anniversaire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # Mur de Souvenirs (Phase 2) : coffre opt-in — l'organisateur consent
    # explicitement à conserver les photos au-delà des 13 mois (LEG-01).
    conservation_etendue: Mapped[bool] = mapped_column(Boolean, default=False)
    # Purge RGPD post-événement (LEG-01 / N4) : horodatages des étapes.
    purge_avertie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    purge_invites_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    purge_photos_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # Statistiques agrégées, figées juste avant la purge des invités (JSON).
    # L'organisateur garde ses chiffres (taux RSVP, présents…) sans aucune donnée nominative.
    stats_archive: Mapped[str] = mapped_column(Text, default="")

    compte: Mapped["Compte"] = relationship(back_populates="evenements")
    invites: Mapped[list["Invite"]] = relationship(
        back_populates="evenement", cascade="all, delete-orphan"
    )
    arrivees: Mapped[list["Arrivee"]] = relationship(
        back_populates="evenement", cascade="all, delete-orphan"
    )
    paiements: Mapped[list["Paiement"]] = relationship(
        back_populates="evenement", cascade="all, delete-orphan"
    )

    def _droits(self):
        import droits
        from sqlalchemy.orm import object_session
        s = object_session(self)
        jours = 1
        if s is not None and self.id:
            dates = {d for d in s.scalars(select(Moment.date).where(Moment.evenement_id == self.id)).all() if d}
            jours = max(1, len(dates))
        langues = len([l for l in (self.langues or "").split(",") if l]) or 1
        return droits.resume(self, langues, jours)

    def to_dict(self, avec_secrets=False):
        d = {
            "id": self.id,
            "type": self.type,
            "titre": self.titre,
            "sous_titre": self.sous_titre,
            "nom_marie": self.nom_marie,
            "nom_mariee": self.nom_mariee,
            "date_ceremonie": self.date_ceremonie,
            "heure_ceremonie": self.heure_ceremonie,
            "lieu_ceremonie": self.lieu_ceremonie,
            "heure_reception": self.heure_reception,
            "date_limite_reponse": self.date_limite_reponse or "",
            "invites_prevus": self.invites_prevus or 0,
            "genre": self.genre or "",
            "ville": self.ville or "",
            "creation_etape": self.creation_etape or "",
            "langues": [l for l in (self.langues or "").split(",") if l] or [self.langue or "fr"],
            "rappels": [r for r in (self.rappels or "").split(",") if r],
            "lieu_reception": self.lieu_reception,
            "theme_id": self.theme_id,
            "police": self.police or "serif",
            "langue": self.langue or "fr",
            "fuseau": self.fuseau or "",
            "couleur_primaire": self.couleur_primaire,
            "couleur_secondaire": self.couleur_secondaire,
            "texte_intro": self.texte_intro,
            "texte_familles": self.texte_familles,
            "message_verso": self.message_verso,
            "photo_offset": float(self.photo_offset or 0),
            "photo_zoom": float(self.photo_zoom or 1),
            "questions_rsvp": _charger_json(self.questions_rsvp, []),
            "galerie_active": bool(self.galerie_active) if self.galerie_active is not None else True,
            "fil_validation": self.fil_validation is not False,
            "porte_sans_oui": self.porte_sans_oui or "avertir",
            "carte": _ambiances.reglages(self),
            "cagnotte_active": bool(self.cagnotte_active),
            "cagnotte_titre": self.cagnotte_titre,
            "cagnotte_message": self.cagnotte_message,
            "cagnotte_objectif": float(self.cagnotte_objectif or 0),
            "cotes": _charger_json(self.cotes_config, {}),
            "ordre_passage": _charger_json(self.ordre_passage, []),
            "surprise": bool(self.surprise),
            "qui_vient_visible": self.qui_vient_visible is not False,
            "hebergements": _charger_json(self.hebergements, []),
            "covoiturage": bool(self.covoiturage),
            "plan": self.plan,
            "devise": self.devise or "XOF",
            "statut_paiement": self.statut_paiement,
            "quota_invites": self.quota_invites,
            # Ce que la formule permet (droits.py) ; les écrans s'y fient.
            "droits": self._droits(),
            # Purge RGPD (N4) : transparence — dates effectives et prévues.
            "conservation_etendue": bool(self.conservation_etendue),
            "purge_invites_le": self.purge_invites_le.isoformat() if self.purge_invites_le else None,
            "purge_photos_le": self.purge_photos_le.isoformat() if self.purge_photos_le else None,
            "purge_invites_prevue": self.purge_prevue("invites"),
            "purge_photos_prevue": self.purge_prevue("photos"),
            "stats_archive": _charger_json(self.stats_archive, None),
        }
        if avec_secrets:
            # La cagnotte est active mais pas encore servie aux invités : le
            # compte attend l'approbation de sa première cagnotte (lot 2·b).
            d["cagnotte_en_validation"] = bool(
                self.cagnotte_active and self.compte is not None
                and not self.compte.cagnotte_confiance)
            d["pin_orga"] = self.pin_orga
            d["cle_hmac"] = self.cle_hmac
            # Événements créés avant l'hygiène de porte : ils peuvent encore
            # porter la valeur d'usine `0000`. On ne change RIEN dans leur dos
            # (l'organisateur l'a peut-être noté quelque part) — on le signale,
            # et l'interface insiste. Voir pin_porte.py.
            import pin_porte
            d["pin_faible"] = pin_porte.est_faible(self.pin_orga)
        return d

    def purge_prevue(self, quoi="invites"):
        """Date prévue de purge ("YYYY-MM-DD") selon la date de l'événement, ou None."""
        import config
        if not self.date_ceremonie:
            return None
        try:
            annee, mois, jour = (int(x) for x in self.date_ceremonie.split("-"))
        except (ValueError, AttributeError):
            return None
        delta = config.PURGE_INVITES_MOIS if quoi == "invites" else config.PURGE_PHOTOS_MOIS
        mois_total = mois - 1 + delta
        annee, mois = annee + mois_total // 12, mois_total % 12 + 1
        # Jour borné à la fin du mois cible (ex. 31 janv. + 1 mois -> 28/29 févr.).
        import calendar
        jour = min(jour, calendar.monthrange(annee, mois)[1])
        return f"{annee:04d}-{mois:02d}-{jour:02d}"


class Invite(Base):
    __tablename__ = "invites"
    __table_args__ = (
        UniqueConstraint("evenement_id", "code", name="uq_invite_event_code"),
        Index("ix_invites_evenement", "evenement_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(40), nullable=False)  # unique PAR evenement
    nom: Mapped[str] = mapped_column(String(120), nullable=False)
    prenom: Mapped[str] = mapped_column(String(120), default="")
    cote: Mapped[str] = mapped_column(String(20), default="")
    # L'invité de marque (lot V1 de la vitrine, migration 0060) : le scanner
    # l'annonce, l'accueil le conduit à sa place.
    marque: Mapped[bool] = mapped_column(Boolean, default=False)
    # Refonte, phase 3 : le courriel (relances automatiques par courriel,
    # décision 5) et la langue de l'invité (vide = celle de la fête).
    courriel: Mapped[str] = mapped_column(String(255), default="")
    langue: Mapped[str] = mapped_column(String(5), default="")
    accompagnants: Mapped[str] = mapped_column(Text, default="[]")  # JSON : noms (optionnel)
    # Refonte, phase 4 (reponse_invite.py). Les allergies sont des
    # renseignements de santé : gardées SEULEMENT avec l'accord de l'invité,
    # daté (REFONTE.md §6). « Être là autrement » quand il ne vient pas.
    allergies: Mapped[str] = mapped_column(String(300), default="")
    allergies_accord_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    absent_direct: Mapped[bool] = mapped_column(Boolean, default=False)
    absent_photos: Mapped[bool] = mapped_column(Boolean, default=False)
    # Allocation : nombre d'accompagnants AUTORISÉS par l'organisateur (modèle A).
    # Source unique : la carte l'affiche, le RSVP le plafonne, la porte s'y conforme.
    accompagnants_max: Mapped[int] = mapped_column(Integer, default=0)
    telephone: Mapped[str] = mapped_column(String(40), default="")
    statut: Mapped[str] = mapped_column(String(20), default="en_attente")
    # Plan de table : table à laquelle l'invité est affecté (ou None = non placé)
    table_id: Mapped[str] = mapped_column(
        ForeignKey("tables.id", ondelete="SET NULL"), nullable=True, index=True
    )
    # RSVP en ligne (réponse de l'invité via son lien personnel)
    rsvp_reponse: Mapped[str] = mapped_column(String(10), default="")   # "present" | "absent" | ""
    rsvp_nb: Mapped[int] = mapped_column(Integer, default=0)            # accompagnants confirmés
    rsvp_message: Mapped[str] = mapped_column(Text, default="")
    rsvp_extra: Mapped[str] = mapped_column(Text, default="{}")  # réponses aux questions perso (JSON)
    rsvp_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # « La parole des absents » : le vœu / la bénédiction laissée par celui qui
    # a répondu NON, à l'instant exact où il vient de le dire. Distinct de
    # `rsvp_message` (mot générique de celui qui vient) : ce texte-ci est
    # destiné à être lu, rassemblé, parfois dit à voix haute pendant la
    # cérémonie. Voir benedictions.py.
    benediction: Mapped[str] = mapped_column(Text, default="")
    # Les mariés peuvent retirer un mot déplacé de la page sans l'effacer —
    # même geste que la modération de la galerie.
    benediction_masquee: Mapped[bool] = mapped_column(Boolean, default=False)
    # Aso-ebi : l'invité déclare avoir son pagne. Alimente la jauge du groupe
    # (« 40 confirmés / 55 ») et remplace la relance manuelle sur WhatsApp.
    pagne_confirme: Mapped[bool] = mapped_column(Boolean, default=False)
    # Suivi (ADR-006, lot 6·b ; voir suivi_invites.py). L'ouverture est
    # comptée quand l'invité ouvre SON lien (pas l'aperçu d'un réseau social,
    # qui ne lance pas la page), et deux ouvertures à moins de 30 min n'en
    # font qu'une : un rechargement n'est pas une relecture.
    ouverte_nb: Mapped[int] = mapped_column(Integer, default=0)
    ouverte_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    envoyee_par: Mapped[str] = mapped_column(String(12), default="")
    envoyee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    reponse_par: Mapped[str] = mapped_column(String(12), default="")   # "invite" | "organisateur"

    evenement: Mapped["Evenement"] = relationship(back_populates="invites")

    def to_dict(self):
        return {
            "id": self.id,
            "code": self.code,
            "nom": self.nom,
            "prenom": self.prenom,
            "cote": self.cote,
            "marque": bool(self.marque),
            "accompagnants": json.loads(self.accompagnants or "[]"),
            # Allocation effective : valeur explicite, sinon longueur de la liste de noms.
            "accompagnants_max": self.accompagnants_max or len(json.loads(self.accompagnants or "[]")),
            "telephone": self.telephone,
            "courriel": self.courriel or "",
            "langue": self.langue or "",
            "statut": self.statut,
            "rsvp_reponse": self.rsvp_reponse,
            "rsvp_nb": self.rsvp_nb,
            "rsvp_message": self.rsvp_message,
            "rsvp_extra": _charger_json(self.rsvp_extra, {}),
            "table_id": self.table_id,
            "pagne_confirme": bool(self.pagne_confirme),
            "ouverte_nb": self.ouverte_nb or 0,
            "ouverte_le": _iso_utc(self.ouverte_le),
            "envoyee_par": self.envoyee_par or "",
            "envoyee_le": _iso_utc(self.envoyee_le),
            "reponse_par": self.reponse_par or "",
        }

    def to_dict_porte(self):
        """Vue MINIMALE pour l'agent à la porte (jeton scanner délégué).

        Le porteur du code de porte n'est pas l'organisateur : c'est souvent un
        cousin ou un placeur embauché pour la soirée. Il a besoin de savoir qui
        entre et où l'asseoir — pas de lire le téléphone de 200 personnes, ni
        le mot qu'elles ont laissé aux mariés, ni leurs réponses aux questions
        personnalisées (allergies, régime : parfois des données de santé).

        Principe de minimisation (RGPD art. 5(1)(c)) appliqué à un rôle, pas
        seulement à un stockage. Ce qui n'est pas nécessaire au geste ne sort
        pas de la base.
        """
        return {
            "id": self.id,
            "code": self.code,
            "nom": self.nom,
            "prenom": self.prenom,
            "cote": self.cote,
            # Combien de personnes sont attendues sous ce QR : l'agent doit
            # pouvoir compter ceux qui se présentent.
            "accompagnants_max": self.accompagnants_max or len(
                json.loads(self.accompagnants or "[]")),
            "rsvp_reponse": self.rsvp_reponse,
            "rsvp_nb": self.rsvp_nb,
        }


class Table(Base):
    __tablename__ = "tables"
    __table_args__ = (Index("ix_tables_evenement", "evenement_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    nom: Mapped[str] = mapped_column(String(80), nullable=False)
    capacite: Mapped[int] = mapped_column(Integer, default=8)
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    # Lot 6·c (plan_table.py) : la salle de la table, et la table d'honneur
    # (dessinée à part, jamais remplie par le placement automatique).
    espace: Mapped[str] = mapped_column(String(40), default="")
    honneur: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        return {"id": self.id, "nom": self.nom, "capacite": self.capacite, "ordre": self.ordre,
                "espace": self.espace or "", "honneur": bool(self.honneur)}


class Contribution(Base):
    """Don d'un invité à la cagnotte de l'événement (via mobile money)."""
    __tablename__ = "contributions"
    __table_args__ = (Index("ix_contributions_evenement", "evenement_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    donateur: Mapped[str] = mapped_column(String(120), default="")
    message: Mapped[str] = mapped_column(Text, default="")
    # Ce qui est DÉBITÉ au donateur.
    montant: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    # Ce que le fournisseur a prélevé sur cette contribution. Sans cette
    # colonne, impossible de rapprocher un versement d'un relevé Stripe.
    # 0 pour l'historique — et c'est exact : la plateforme absorbait alors les
    # frais et reversait le brut, donc les mariés recevaient bien `montant`.
    frais: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    # La politique EN VIGUEUR au moment du don. On ne la déduit pas de
    # l'événement : elle peut changer entre deux contributions, et une trace
    # comptable ne se recalcule pas après coup.
    frais_donateur: Mapped[bool] = mapped_column(Boolean, default=False)
    devise: Mapped[str] = mapped_column(String(10), default="XOF")
    ref_externe: Mapped[str] = mapped_column(String(120), default="", index=True)
    statut: Mapped[str] = mapped_column(String(20), default="en_attente")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    @property
    def net(self):
        """Ce qui revient réellement aux mariés."""
        return float(self.montant or 0) - float(self.frais or 0)

    def to_dict(self, public=False):
        d = {
            "id": self.id,
            "donateur": self.donateur or "Anonyme",
            "message": self.message,
            # `montant` : ce que le donateur a donné. Refonte, phase 4 : il
            # n'est plus montré publiquement — la maquette promet aux invités
            # que « le montant de chacun reste discret » ; seuls les hôtes le
            # voient (to_dict(public=False)).
            "montant": float(self.montant or 0),
            "devise": self.devise,
            "statut": self.statut,
        }
        if not public:
            d["cree_le"] = self.cree_le.isoformat() if self.cree_le else None
            d["frais"] = float(self.frais or 0)
            d["net"] = self.net
        return d


class Media(Base):
    """Photo de la galerie (Mur de Souvenirs, ADR-003 Phase 1).

    Une ligne par fichier stocké sous `<evenement>/galerie/`. Le dédoublonnage
    regroupe les photos quasi identiques (`groupe_rafale`) ; seule la plus
    nette (`meilleure=True`) est montrée en tête. Rien n'est supprimé.
    """
    __tablename__ = "medias"
    __table_args__ = (
        UniqueConstraint("evenement_id", "nom_fichier", name="uq_media_event_fichier"),
        Index("ix_medias_evenement", "evenement_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    nom_fichier: Mapped[str] = mapped_column(String(80), nullable=False)  # ex. "abc.jpg"
    auteur_nom: Mapped[str] = mapped_column(String(120), default="")
    dhash: Mapped[str] = mapped_column(String(16), default="", index=True)
    groupe_rafale: Mapped[str] = mapped_column(String(32), default="")  # id du média tête de groupe
    meilleure: Mapped[bool] = mapped_column(Boolean, default=True)
    nettete: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    largeur: Mapped[int] = mapped_column(Integer, default=0)
    hauteur: Mapped[int] = mapped_column(Integer, default=0)
    # 'publie' | 'rejete' (filtres qualité/NSFW) | 'signale' (invités)
    #
    # Les deux causes de retrait sont DISTINCTES à dessein. « rejeté » dit
    # « la machine a écarté » — souvent un faux positif à revoir. « signalé »
    # dit « des humains présents ont trouvé ça déplacé », ce qui n'appelle ni
    # le même arbitrage ni la même urgence.
    statut: Mapped[str] = mapped_column(String(15), default="publie")
    # Refonte, phase 7·a : la publication du fil qui porte cette photo. Une
    # photo du fil a `statut = "fil"` : la galerie publique ne la voit pas.
    publication_id: Mapped[str] = mapped_column(String(32), nullable=True)
    # Phase 8 : l'invité qui a déposé la photo par son lien (souvenirs.py).
    invite_id: Mapped[str] = mapped_column(String(32), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)

    def to_dict(self):
        return {
            "id": self.id, "nom": self.nom_fichier, "auteur": self.auteur_nom,
            "groupe_rafale": self.groupe_rafale, "meilleure": bool(self.meilleure),
            "largeur": self.largeur, "hauteur": self.hauteur,
            "cree_le": self.cree_le.isoformat() if self.cree_le else None,
        }


class Interaction(Base):
    """Like ou commentaire d'un invité sur une photo (Mur de Souvenirs P3).

    Les invités n'ont pas de compte : `empreinte` est un jeton anonyme généré
    côté navigateur (localStorage, par événement). Un like par (photo,
    empreinte) — vérifié applicativement. Cascade : la suppression d'un média
    emporte ses interactions.
    """
    __tablename__ = "interactions"
    __table_args__ = (
        Index("ix_interactions_media", "media_id"),
        Index("ix_interactions_evenement", "evenement_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    media_id: Mapped[str] = mapped_column(
        ForeignKey("medias.id", ondelete="CASCADE"), nullable=False
    )
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(15), default="like")  # 'like' | 'commentaire'
    auteur_nom: Mapped[str] = mapped_column(String(60), default="")
    texte: Mapped[str] = mapped_column(Text, default="")
    empreinte: Mapped[str] = mapped_column(String(40), default="", index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        return {
            "id": self.id, "type": self.type, "auteur": self.auteur_nom,
            "texte": self.texte,
            "cree_le": self.cree_le.isoformat() if self.cree_le else None,
        }


class Signalement(Base):
    """Un invité signale une photo déplacée.

    Pourquoi une table à part, et pas un `type` de plus dans `interactions`
    ---------------------------------------------------------------------
    Un signalement n'est pas une interaction. Un like et un commentaire sont
    faits pour être VUS ; un signalement ne doit l'être par personne, sauf
    l'organisateur. Rangé dans `interactions`, il aurait fallu penser à
    l'exclure du listage public, du compteur du « pouls » live (qui fait
    vibrer la galerie à chaque nouvelle ligne), et de tout affichage futur.
    Chaque oubli aurait produit exactement la scène qu'on veut éviter : un
    invité qui apprend qu'une photo a été signalée, ou pire, son auteur.

    Une table séparée rend la fuite impossible plutôt qu'improbable.

    Ce que ce dispositif est vraiment
    ---------------------------------
    L'organisateur est à son propre mariage. Si quelque chose d'ignoble
    apparaît à 21 h pendant la réception, personne ne surveille l'écran. Cent
    invités le voient, eux. On leur donne le seul geste utile.

    `empreinte` est le même jeton anonyme de navigateur que les likes. Un
    signalement par (photo, empreinte). **Ce n'est pas une protection forte** :
    vider son stockage local suffit à en émettre plusieurs. C'est assumé — le
    masquage est RÉVERSIBLE et l'organisateur est prévenu, donc le coût d'un
    abus reste borné, alors que le coût d'une photo ignoble laissée en place
    pendant une noce ne l'est pas.
    """
    __tablename__ = "signalements"
    __table_args__ = (
        Index("ix_signalements_media", "media_id"),
        Index("ix_signalements_evenement", "evenement_id"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    media_id: Mapped[str] = mapped_column(
        ForeignKey("medias.id", ondelete="CASCADE"), nullable=False
    )
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    empreinte: Mapped[str] = mapped_column(String(40), default="", index=True)
    # Motif libre et court, facultatif. Sert à l'organisateur pour arbitrer,
    # jamais affiché publiquement.
    motif: Mapped[str] = mapped_column(String(40), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class PrintOrder(Base):
    """Commande de livre photo (Mur de Souvenirs Phase 2 / E5).

    Cycle : brouillon (PDF prêt, proposé à J+7) → paye (checkout confirmé par
    webhook) → envoye_partenaire (commande transmise au print-on-demand).
    """
    __tablename__ = "print_orders"
    __table_args__ = (
        Index("ix_print_orders_evenement", "evenement_id"),
        Index("ix_print_orders_ref", "ref_paiement"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    statut: Mapped[str] = mapped_column(String(20), default="brouillon")
    media_noms: Mapped[str] = mapped_column(Text, default="[]")   # JSON des fichiers retenus
    pdf_cle: Mapped[str] = mapped_column(String(120), default="")  # clé storage du PDF
    montant: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    devise: Mapped[str] = mapped_column(String(10), default="CAD")
    partenaire: Mapped[str] = mapped_column(String(20), default="")
    ref_partenaire: Mapped[str] = mapped_column(String(120), default="")
    ref_paiement: Mapped[str] = mapped_column(String(120), default="")
    # Attestation de l'organisateur au moment de commander : il confirme
    # détenir le droit de reproduction des images (droit à l'image des
    # personnes visibles). Horodatage = trace de conformité (RGPD art. 5(2),
    # « accountability ») — on doit pouvoir démontrer le consentement.
    consentement_impression_le: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True)
    # --- Destination, collectée AVANT le paiement ---
    #
    # Pourquoi avant et pas après (via les shipping_details de Stripe, comme le
    # prévoyait le premier squelette) : après paiement, si la destination n'est
    # pas desservie, l'argent est déjà pris et on ne peut plus honorer. Or la
    # clientèle visée, ce sont des Québécois qui offrent à une famille à
    # Ouagadougou ou Abidjan — la destination lointaine est le cas courant, pas
    # le cas limite. On demande l'adresse, on obtient un devis d'expédition
    # réel pour CE pays, et on n'encaisse que si un transporteur répond.
    #
    # Données personnelles : purgées avec l'événement (CASCADE) et par la purge
    # photos à 13 mois. Ne jamais renvoyer l'adresse complète dans to_dict().
    dest_nom: Mapped[str] = mapped_column(String(120), default="")
    dest_ligne1: Mapped[str] = mapped_column(String(160), default="")
    dest_ligne2: Mapped[str] = mapped_column(String(160), default="")
    dest_ville: Mapped[str] = mapped_column(String(80), default="")
    dest_region: Mapped[str] = mapped_column(String(80), default="")
    dest_code_postal: Mapped[str] = mapped_column(String(20), default="")
    dest_pays: Mapped[str] = mapped_column(String(2), default="")      # ISO 3166-1 alpha-2
    dest_email: Mapped[str] = mapped_column(String(160), default="")
    dest_telephone: Mapped[str] = mapped_column(String(40), default="")
    # Méthode retenue au devis, figée au moment du checkout : le prix affiché
    # au client doit être celui qu'on a réellement obtenu, pas un autre plus
    # tard.
    expedition_uid: Mapped[str] = mapped_column(String(120), default="")
    expedition_nom: Mapped[str] = mapped_column(String(80), default="")
    expedition_cout: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    # Trace d'un échec APRÈS encaissement : le client a payé, l'imprimeur a
    # refusé. Cette colonne existe pour que l'incident soit visible en base et
    # pas seulement dans un fichier de log que personne ne lit.
    echec_partenaire: Mapped[str] = mapped_column(Text, default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        return {
            "id": self.id, "statut": self.statut,
            "nb_photos": len(_charger_json(self.media_noms, [])),
            "montant": float(self.montant or 0), "devise": self.devise,
            "consentement": self.consentement_impression_le.isoformat()
            if self.consentement_impression_le else None,
            # Rappel de destination volontairement partiel : de quoi se
            # rassurer sur le pays d'envoi, jamais l'adresse en clair.
            "destination": (f"{self.dest_ville}, {self.dest_pays}"
                            if self.dest_pays else ""),
            "expedition": self.expedition_nom or "",
            "cree_le": self.cree_le.isoformat() if self.cree_le else None,
        }


class ClePorte(Base):
    """Une clé de porte confiée à quelqu'un (« Le trousseau », 2026-07-29 volet b).

    Remplace « le code qu'on donne » par « la clé qu'on tend ». L'organisateur
    nomme une clé, un QR s'affiche sur SON écran, l'agent le scanne avec son
    téléphone — et la clé se lie à cet appareil au premier scan.

    Ce que ça change, et qui n'est pas technique : **la révocation sans
    humiliation.** Retirer un PIN partagé oblige à le changer pour tout le
    monde et à dire tout haut qu'on ne fait plus confiance à quelqu'un.
    Retirer UNE clé est silencieux, personnel, et ne vexe personne. Convivio
    ne sécurise pas seulement une porte : il permet de faire confiance à un
    cousin, et de la retirer, sans scène.

    Limites à dire franchement, jamais à survendre :
      - L'empreinte d'appareil **n'est pas une serrure**, c'est un
        ralentisseur : elle arrête la capture d'écran transférée, pas un
        adversaire décidé.
      - En mode hors-ligne, une clé révoquée déjà partie avec son cache de
        codes continue de scanner jusqu'à sa reconnexion. C'est inhérent à
        l'hors-ligne-d'abord — écrit noir sur blanc plutôt qu'ignoré.
    """
    __tablename__ = "cles_porte"
    __table_args__ = (Index("ix_cles_porte_evenement", "evenement_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    # Donnée personnelle. Base légale : intérêt légitime de l'organisateur
    # (responsable de traitement). Finalité écrite : ATTRIBUTION, jamais
    # surveillance — aucun écran de « productivité par agent ».
    nom: Mapped[str] = mapped_column(String(80), default="")
    empreinte: Mapped[str] = mapped_column(String(64), default="")
    cle_version: Mapped[int] = mapped_column(Integer, default=0)
    revoquee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # « Peut laisser passer » (ADR-009) : cette clé peut forcer un passage que
    # la règle de la porte refuse. Faux par défaut : confier la porte à un
    # cousin ne lui confie pas l'exception.
    peut_forcer: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false(),
                                              nullable=False)
    derniere_vue_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        return {
            "id": self.id,
            "nom": self.nom,
            "liee": bool(self.empreinte),      # a-t-elle trouvé son téléphone ?
            "revoquee": self.revoquee_le is not None,
            "peut_forcer": bool(self.peut_forcer),
            "derniere_vue_le": self.derniere_vue_le.isoformat()
            if self.derniere_vue_le else None,
            "cree_le": self.cree_le.isoformat() if self.cree_le else None,
        }


class Don(Base):
    """Un premier événement offert par un couple à un proche (« À ton tour »).

    Ce n'est pas un code promo : c'est la version numérique d'un rituel — à
    chaque célébration, les mariés bénissent les célibataires, « toi aussi
    bientôt, à ton tour ». La rareté (dons.DONS_MAX par événement) fait
    l'honneur ; sans elle, ce serait du spam.

    La ligne porte tout le chaînage d'attribution : quel événement a semé quel
    nouvel organisateur. C'est ce qui permet de MESURER la viralité au lieu de
    l'espérer — et c'est la moitié la plus importante de l'idée.
    """
    __tablename__ = "dons"
    __table_args__ = (Index("ix_dons_source", "evenement_source_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_source_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    # Le prénom tel que les mariés l'écrivent (« Pour Kadi »). Facultatif.
    pour: Mapped[str] = mapped_column(String(80), default="")
    reclame_par: Mapped[str] = mapped_column(String(32), default="")
    reclame_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # Pas de ForeignKey : un don doit survivre à la suppression de l'événement
    # qu'il a semé, sinon on perd la trace de la viralité au moment précis où
    # elle devient intéressante.
    evenement_filleul_id: Mapped[str] = mapped_column(String(32), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

class CommandeCarton(Base):
    """Commande de cartons nominatifs imprimés (« Le carton d'honneur »).

    Table distincte de `print_orders` alors que la chaîne technique est la
    même : le livre encaisse APRÈS la fête, le carton AVANT. Un livre en
    retard est un agacement ; un carton en retard abîme une noce. Deux cycles
    de vie, deux tables — les mélanger aurait fini par mélanger les délais.

    L'adresse postale est la seule vraie donnée nouvelle du produit. Base
    légale : exécution du contrat de vente. Finalité : expédier CE colis.
    Durée : effacée à livraison + 90 j (`adresse_purgee_le`), et au plus tard
    avec la purge des invités.
    """
    __tablename__ = "commandes_carton"
    __table_args__ = (
        Index("ix_cartons_evenement", "evenement_id"),
        Index("ix_cartons_ref", "ref_paiement"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    statut: Mapped[str] = mapped_column(String(20), default="brouillon")
    codes: Mapped[str] = mapped_column(Text, default="[]")   # JSON des invités retenus
    montant: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    devise: Mapped[str] = mapped_column(String(10), default="CAD")
    dest_nom: Mapped[str] = mapped_column(String(120), default="")
    dest_ligne1: Mapped[str] = mapped_column(String(200), default="")
    dest_ligne2: Mapped[str] = mapped_column(String(200), default="")
    dest_ville: Mapped[str] = mapped_column(String(120), default="")
    dest_code_postal: Mapped[str] = mapped_column(String(20), default="")
    dest_pays: Mapped[str] = mapped_column(String(2), default="")
    adresse_purgee_le: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True)
    ref_paiement: Mapped[str] = mapped_column(String(120), default="")
    ref_partenaire: Mapped[str] = mapped_column(String(120), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        # L'adresse ne ressort JAMAIS en entier d'une lecture d'API : on en
        # renvoie de quoi se reconnaître, pas de quoi la recopier.
        return {
            "id": self.id, "statut": self.statut,
            "nb_cartons": len(_charger_json(self.codes, [])),
            "montant": float(self.montant or 0), "devise": self.devise,
            "livre_a": f"{self.dest_nom}, {self.dest_ville}".strip(", ")
            if self.dest_nom else "",
            "adresse_purgee": self.adresse_purgee_le is not None,
            "cree_le": self.cree_le.isoformat() if self.cree_le else None,
        }


class LivraisonPro(Base):
    """Le lien de livraison confié à un professionnel (photographe, vidéaste).

    Troisième usage du même patron : un lien signé tendu à quelqu'un qui n'a
    pas de compte (après le lien d'invité et la clé de porte). La mécanique ne
    change pas d'un iota — c'est ce qui rend l'idée peu coûteuse.

    Le professionnel n'est ni le responsable de traitement (c'est
    l'organisateur) ni notre sous-traitant : sa position est écrite dans
    `docs/POSITION_PRESTATAIRE.md`, avant le premier dépôt et non après.
    """
    __tablename__ = "livraisons_pro"
    __table_args__ = (Index("ix_livraisons_evenement", "evenement_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    nom: Mapped[str] = mapped_column(String(120), default="")
    jeton_version: Mapped[int] = mapped_column(Integer, default=0)
    revoquee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    premier_depot_le: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True)
    # Plafond porté par la livraison, pas par la galerie : le coût marginal
    # d'un dépôt pro doit rester lisible ligne par ligne (c'est la première
    # idée du vivier qui en a un).
    photos_deposees: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Arrivee(Base):
    __tablename__ = "arrivees"
    __table_args__ = (
        Index("ix_arrivees_evenement", "evenement_id"),
        # Une seule arrivée par invité ET PAR MOMENT (ADR-009, migration 0055) :
        # empêche le double-pointage (course au scan, capture du QR partagée)
        # tout en laissant l'invité de la cérémonie revenir au dîner. Avant,
        # l'unicité portait sur l'invité seul : un QR unique pour la journée
        # aurait été « déjà entré » au deuxième moment.
        UniqueConstraint("invite_id", "moment_id", name="uq_arrivee_invite_moment"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    invite_id: Mapped[str] = mapped_column(
        ForeignKey("invites.id", ondelete="CASCADE"), nullable=False
    )
    # La clé qui a laissé entrer cette personne. Le lendemain, « qui a fait
    # entrer les 14 personnes hors liste ? » a une réponse. Vide si le
    # pointage vient de l'organisateur lui-même ou d'un PIN historique.
    # Pas de ForeignKey : une arrivée doit survivre à la suppression de sa clé.
    cle_id: Mapped[str] = mapped_column(String(32), default="")
    heure_arrivee: Mapped[str] = mapped_column(String(10), default="")
    # Comment l'identité a été établie à la porte (SCAN-01, migration 0032) :
    #   'scanne' — payload signé, signature vérifiée par le serveur ;
    #   'saisi'  — code tapé par l'agent, le QR étant illisible ;
    #   ''       — arrivées antérieures à la mesure : on ne sait pas, et on
    #              préfère l'écrire que de le supposer.
    # Le produit vend un QR infalsifiable : la distinction doit donc survivre
    # à la soirée. Finalité écrite, comme pour `cle_id` — attribution, JAMAIS
    # surveillance. Aucun écran de « taux de scan par agent » ne doit naître
    # de cette colonne.
    mode_admission: Mapped[str] = mapped_column(String(10), default="")
    # Nombre de personnes réellement entrées sous ce QR (invité principal inclus).
    # Permet à l'agent de porte de confirmer combien d'accompagnants sont vraiment là.
    nb_presents: Mapped[int] = mapped_column(Integer, default=1)
    # Le moment dont l'agent tenait l'entrée ('' : fête sans moment, ou
    # arrivée antérieure à la migration 0055). Jamais NULL : PostgreSQL tient
    # deux NULL pour distincts, et l'unicité ne garderait plus rien. Pas de
    # ForeignKey : les moments sont remplacés en bloc (moments.remplacer), une
    # arrivée doit leur survivre.
    moment_id: Mapped[str] = mapped_column(String(32), default="", server_default="",
                                           nullable=False)
    # Passage forcé (ADR-009) : la règle de la porte disait « refuser », une
    # personne autorisée a fait entrer quand même. `motif` dit aussi pourquoi
    # l'agent a été averti quand il n'y avait rien à forcer (« sans_reponse »,
    # « hors_moment », « places »). Finalité : que l'organisateur sache, le
    # lendemain, qui est entré hors des règles qu'il avait posées.
    force: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sa_false(),
                                        nullable=False)
    motif: Mapped[str] = mapped_column(String(40), default="", server_default="",
                                       nullable=False)
    horodatage: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    evenement: Mapped["Evenement"] = relationship(back_populates="arrivees")


class Paiement(Base):
    __tablename__ = "paiements"
    __table_args__ = (Index("ix_paiements_evenement", "evenement_id"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False
    )
    montant: Mapped[float] = mapped_column(Numeric(12, 2), default=0)
    devise: Mapped[str] = mapped_column(String(10), default="XOF")
    moyen: Mapped[str] = mapped_column(String(30), default="mobile_money")
    plan: Mapped[str] = mapped_column(String(20), default="")  # plan acheté
    ref_externe: Mapped[str] = mapped_column(String(120), default="", index=True)
    statut: Mapped[str] = mapped_column(String(20), default="en_attente")  # en_attente|reussi|echoue
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    evenement: Mapped["Evenement"] = relationship(back_populates="paiements")

    def to_dict(self):
        return {
            "id": self.id,
            "evenement_id": self.evenement_id,
            "montant": float(self.montant),
            "devise": self.devise,
            "moyen": self.moyen,
            "plan": self.plan,
            "ref_externe": self.ref_externe,
            "statut": self.statut,
        }


class InscriptionAttente(Base):
    """Une adresse en liste d'attente de la refonte (ADR-006, lot 1·b).

    Volontairement SANS lien avec `Compte` : être prévenu de l'ouverture ne fait
    pas de quelqu'un un client. Les règles (double confirmation, jeton haché,
    retrait = suppression) sont expliquées dans liste_attente.py.
    """
    __tablename__ = "liste_attente"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(200), nullable=False)
    langue: Mapped[str] = mapped_column(String(5), default="fr")
    consentement_version: Mapped[str] = mapped_column(String(20), nullable=False)
    consenti_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    confirme_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    jeton_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    envoye_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    __table_args__ = (
        Index("ux_liste_attente_email", "email", unique=True),
        Index("ix_liste_attente_jeton", "jeton_hash"),
    )


class EntreeJournal(Base):
    """Une ligne du journal des connexions et des actions sensibles (ADR-006 §2.4).

    Ce qui est noté, et pourquoi c'est borné
    -----------------------------------------
    Qui (compte, ou l'adresse tentée pour une connexion échouée), quoi
    (`action`, liste fermée dans journal.py), quand, d'où (IP, appareil
    résumé). Rien du CONTENU : ni mot de passe tenté, ni données d'invités.
    Conservé `config.JOURNAL_JOURS` jours, puis purgé (purge_rgpd.py).

    `compte_id` n'a PAS de clé étrangère : quand un compte est supprimé (droit à
    l'effacement), ses lignes de journal partent avec lui par la route de
    suppression ; une clé étrangère en cascade le ferait aussi, mais
    silencieusement, et on veut que ce soit écrit là où ça se passe.
    """
    __tablename__ = "journal"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    quand: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    action: Mapped[str] = mapped_column(String(40), nullable=False)
    compte_id: Mapped[str] = mapped_column(String(32), default="")
    email: Mapped[str] = mapped_column(String(255), default="")
    ip: Mapped[str] = mapped_column(String(45), default="")
    appareil: Mapped[str] = mapped_column(String(80), default="")
    # Qui a agi, quand ce n'est pas le compte lui-même (un admin qui suspend).
    acteur_id: Mapped[str] = mapped_column(String(32), default="")
    details: Mapped[str] = mapped_column(Text, default="")

    __table_args__ = (
        Index("ix_journal_quand", "quand"),
        Index("ix_journal_compte", "compte_id"),
        Index("ix_journal_action", "action"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            # Toujours AVEC fuseau. Défaut vu le 2026-11-08 dans la console : SQLite
            # rend des dates naïves, le navigateur lisait « 14:00 » comme 14 h à
            # Québec (UTC−5) — cinq heures dans le futur — et tout le journal
            # s'affichait « à l'instant ». Les dates sont écrites en UTC.
            "quand": (self.quand if self.quand.tzinfo else self.quand.replace(tzinfo=timezone.utc)
                      ).isoformat() if self.quand else None,
            "action": self.action,
            "compte_id": self.compte_id,
            "email": self.email,
            "ip": self.ip,
            "appareil": self.appareil,
            "acteur_id": self.acteur_id,
            "details": _charger_json(self.details, {}),
        }


class Versement(Base):
    """Un versement fait À LA MAIN aux mariés (Interac, virement) — lot 2·b.

    L'argent des cagnottes arrive sur le compte de la plateforme (Stripe
    Connect est décidé, ADR-002, pas construit). Chaque versement est noté ici
    par l'admin, avec la référence de son virement : c'est ce qui permet de
    savoir, à tout moment, ce qui reste dû — et de le prouver.

    Une ligne n'est jamais modifiée ni supprimée : une erreur se corrige par une
    ligne de montant négatif, motivée. Une trace comptable ne se réécrit pas.
    """
    __tablename__ = "versements"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    montant: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    devise: Mapped[str] = mapped_column(String(10), nullable=False)
    moyen: Mapped[str] = mapped_column(String(20), nullable=False)   # interac|virement|autre
    reference: Mapped[str] = mapped_column(String(200), default="")
    note: Mapped[str] = mapped_column(String(500), default="")
    acteur_id: Mapped[str] = mapped_column(String(32), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        quand = self.cree_le
        if quand is not None and quand.tzinfo is None:
            quand = quand.replace(tzinfo=timezone.utc)
        return {"id": self.id, "montant": float(self.montant), "devise": self.devise,
                "moyen": self.moyen, "reference": self.reference, "note": self.note,
                "cree_le": quand.isoformat() if quand else None}


class MessageFete(Base):
    """Un message de la fête (ADR-006, lot 6·d ; voir messages_fete.py).

    Les quatre modèles (invitation, relance, veille, merci) sont créés à la
    première ouverture de la page ; l'organisateur peut en ajouter d'autres
    (`cle` = « libre-… »). `rappel_le` n'envoie RIEN : c'est le jour où le
    tableau de bord dit « c'est le jour d'envoyer ce message ».
    """
    __tablename__ = "messages_fete"
    __table_args__ = (UniqueConstraint("evenement_id", "cle", name="uq_message_fete_cle"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    cle: Mapped[str] = mapped_column(String(40), nullable=False)
    titre: Mapped[str] = mapped_column(String(120), default="")
    cible: Mapped[str] = mapped_column(Text, default="{}")
    texte: Mapped[str] = mapped_column(Text, default="")
    rappel_le: Mapped[str] = mapped_column(String(10), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    modifie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class EnvoiMessage(Base):
    """Un message parti vers un invité, par le téléphone de l'organisateur.

    Une ligne par (message, invité) : renvoyer met à jour le canal et l'heure.
    Supprimée avec l'invité (purge RGPD comprise).
    """
    __tablename__ = "envois_message"
    __table_args__ = (UniqueConstraint("message_id", "invite_id", name="uq_envoi_message_invite"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    message_id: Mapped[str] = mapped_column(
        ForeignKey("messages_fete.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(
        ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, index=True)
    canal: Mapped[str] = mapped_column(String(12), default="")
    le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class LienConnexion(Base):
    """Un lien de connexion envoyé par courriel (ADR-007, 1·c ; liens_connexion.py).

    `empreinte` est le SHA-256 du jeton : le jeton lui-même n'est jamais
    stocké. Un lien sert une fois (`utilise_le`) ; un nouveau lien annule les
    précédents (`annule_le`).
    """
    __tablename__ = "liens_connexion"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    compte_id: Mapped[str] = mapped_column(
        ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, index=True)
    empreinte: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    utilise_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    annule_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    ip: Mapped[str] = mapped_column(String(64), default="")


class CoOrganisateur(Base):
    """Un co-organisateur d'une fête (migration 0065, coorganisation.py) :
    invité par courriel, lié à son compte quand il accepte."""
    __tablename__ = "coorganisateurs"
    __table_args__ = (UniqueConstraint("evenement_id", "courriel", name="uq_coorganisateur_evenement_courriel"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    courriel: Mapped[str] = mapped_column(String(255), nullable=False)
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id", ondelete="CASCADE"), nullable=True, index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    accepte_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)


class Moment(Base):
    """Un moment de la journée (cérémonie civile, vin d'honneur…) ; moments.py."""
    __tablename__ = "moments"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    nom: Mapped[str] = mapped_column(String(80), nullable=False)
    date: Mapped[str] = mapped_column(String(10), default="")
    heure: Mapped[str] = mapped_column(String(5), default="")
    lieu: Mapped[str] = mapped_column(String(255), default="")
    ordre: Mapped[int] = mapped_column(Integer, default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    def to_dict(self):
        return {"id": self.id, "nom": self.nom, "date": self.date or "", "heure": self.heure or "",
                "lieu": self.lieu or "", "ordre": self.ordre}


class MomentGroupe(Base):
    """« Qui est convié à quoi » : le groupe d'invités (Invite.cote) ouvert à ce moment."""
    __tablename__ = "moments_groupes"
    __table_args__ = (UniqueConstraint("moment_id", "groupe", name="uq_moment_groupe"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    moment_id: Mapped[str] = mapped_column(
        ForeignKey("moments.id", ondelete="CASCADE"), nullable=False, index=True)
    groupe: Mapped[str] = mapped_column(String(20), nullable=False)


class ReponseMoment(Base):
    """Les moments choisis par un invité qui vient (reponse_invite.py).
    Aucune ligne = tous ses moments : la règle suit les moments ajoutés
    plus tard par les hôtes."""
    __tablename__ = "reponses_moment"
    __table_args__ = (UniqueConstraint("invite_id", "moment_id", name="uq_reponse_moment"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    invite_id: Mapped[str] = mapped_column(
        ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, index=True)
    moment_id: Mapped[str] = mapped_column(
        ForeignKey("moments.id", ondelete="CASCADE"), nullable=False)


class ProfilFil(Base):
    """Comment un invité paraît dans le fil (fil.py)."""
    __tablename__ = "profils_fil"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(
        ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, unique=True)
    nom_affiche: Mapped[str] = mapped_column(String(80), default="")
    identification: Mapped[str] = mapped_column(String(10), default="demander")  # oui | demander | jamais
    langue: Mapped[str] = mapped_column(String(5), default="")
    confiance: Mapped[bool] = mapped_column(Boolean, default=False)
    # Phase 7·c : « Qui vient » seulement s'il l'a accepté (non par défaut).
    dans_liste: Mapped[bool] = mapped_column(Boolean, default=False)
    lien_hotes: Mapped[str] = mapped_column(String(80), default="")
    ville: Mapped[str] = mapped_column(String(80), default="")
    accueilli: Mapped[bool] = mapped_column(Boolean, default=False)
    # Phase 10·b : suspendu du fil par l'équipe (il lit, il ne publie plus).
    suspendu: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Publication(Base):
    """Un message ou des photos dans le fil (fil.py)."""
    __tablename__ = "publications"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=True)
    par_hotes: Mapped[bool] = mapped_column(Boolean, default=False)
    type: Mapped[str] = mapped_column(String(12), default="message")  # message | photos | annonce
    texte: Mapped[str] = mapped_column(Text, default="")
    etat: Mapped[str] = mapped_column(String(10), default="attente")  # attente | publiee | retiree
    epinglee: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    decide_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    # Phase 10·b : les hôtes ont confié ce signalement à l'équipe (escalade.py).
    aide_demandee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    aide_decidee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)


class ReactionFil(Base):
    """« J'aime » et commentaires d'une publication du fil."""
    __tablename__ = "reactions_fil"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    publication_id: Mapped[str] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=True)
    par_hotes: Mapped[bool] = mapped_column(Boolean, default=False)
    type: Mapped[str] = mapped_column(String(12), default="aime")  # aime | commentaire
    # Pour type « aime » : LA réaction de cette personne (ADR-013, migration
    # 0068) — pouce, coeur, rire, wow, triste, priere. Un « J'aime » d'avant
    # est devenu « coeur ».
    reaction: Mapped[str] = mapped_column(String(12), default="")
    texte: Mapped[str] = mapped_column(Text, default="")
    retire: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class SignalementFil(Base):
    """Un signalement d'une publication : anonyme pour les hôtes."""
    __tablename__ = "signalements_fil"
    __table_args__ = (UniqueConstraint("publication_id", "invite_id", name="uq_signalement_fil"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    publication_id: Mapped[str] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"), nullable=False)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=True)
    motif: Mapped[str] = mapped_column(String(40), default="")
    decision: Mapped[str] = mapped_column(String(10), default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    decide_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)


class MessageSalon(Base):
    """Un message dans un salon de la fête (salons.py). Pas de message privé."""
    __tablename__ = "messages_salon"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(
        ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False)
    salon: Mapped[str] = mapped_column(String(48), nullable=False)  # annonces | tous | table:<id>
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=True)
    par_hotes: Mapped[bool] = mapped_column(Boolean, default=False)
    texte: Mapped[str] = mapped_column(Text, default="")
    # « Répondre » (ADR-013) : le message cité, du même salon.
    repond_a: Mapped[str] = mapped_column(String(32), nullable=True)
    retire: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Artisan(Base):
    """La fiche d'un artisan et l'état de sa vérification (artisans.py)."""
    __tablename__ = "artisans"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, unique=True)
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    nom: Mapped[str] = mapped_column(String(120), default="")
    metier: Mapped[str] = mapped_column(String(40), default="")
    ville: Mapped[str] = mapped_column(String(80), default="")
    presentation: Mapped[str] = mapped_column(Text, default="")
    langues: Mapped[str] = mapped_column(String(40), default="")
    tarif_indicatif: Mapped[str] = mapped_column(String(120), default="")
    site: Mapped[str] = mapped_column(String(255), default="")
    etat: Mapped[str] = mapped_column(String(12), default="brouillon")
    motif: Mapped[str] = mapped_column(String(500), default="")
    consentement_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    verifie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class PieceArtisan(Base):
    """La preuve d'un artisan : chiffrée, jamais publique, supprimable (artisans.py)."""
    __tablename__ = "pieces_artisan"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    artisan_id: Mapped[str] = mapped_column(ForeignKey("artisans.id", ondelete="CASCADE"), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    page_url: Mapped[str] = mapped_column(String(500), default="")
    fichier_cle: Mapped[str] = mapped_column(String(255), default="")
    fichier_type: Mapped[str] = mapped_column(String(40), default="")
    renseignements: Mapped[str] = mapped_column(Text, default="")  # chiffré (Fernet)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class DemandeArtisan(Base):
    """Un hôte écrit à un artisan pour une de ses fêtes (demandes.py)."""
    __tablename__ = "demandes_artisan"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    artisan_id: Mapped[str] = mapped_column(ForeignKey("artisans.id", ondelete="CASCADE"), nullable=False)
    evenement_id: Mapped[str] = mapped_column(ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False)
    besoin: Mapped[str] = mapped_column(Text, default="")
    etat: Mapped[str] = mapped_column(String(16), default="nouvelle")  # nouvelle | disponible | pas_disponible | close
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    repondue_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)


class MessageDemande(Base):
    """La conversation d'une demande, et rien d'autre (demandes.py)."""
    __tablename__ = "messages_demande"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    demande_id: Mapped[str] = mapped_column(ForeignKey("demandes_artisan.id", ondelete="CASCADE"), nullable=False)
    de: Mapped[str] = mapped_column(String(10), nullable=False)  # hote | artisan
    texte: Mapped[str] = mapped_column(Text, default="")
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class RappelEnvoye(Base):
    """Un rappel automatique parti (rappels_auto.py) : une ligne par invité et
    par rappel, pour qu'il ne parte qu'une fois même si la tâche tourne deux
    fois. Effacée avec l'invité (purge RGPD comprise)."""
    __tablename__ = "rappels_envoyes"
    __table_args__ = (UniqueConstraint("invite_id", "type", name="uq_rappel_invite_type"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    envoye_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AbonnementPush(Base):
    """Un appareil de l'organisateur abonné aux notifications (ADR-011,
    migration 0066 ; push_web.py, notifications.py). Un compte peut en avoir
    plusieurs (téléphone, ordinateur) ; l'adresse identifie l'appareil."""
    __tablename__ = "abonnements_push"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id", ondelete="CASCADE"), nullable=False, index=True)
    # L'adresse du service de push (FCM, Mozilla, Apple, WNS) — vérifiée par
    # push_web.adresse_valide avant d'être gardée, et avant chaque envoi.
    endpoint: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    p256dh: Mapped[str] = mapped_column(String(120), nullable=False)
    auth: Mapped[str] = mapped_column(String(40), nullable=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AbonnementPushInvite(Base):
    """Un appareil d'INVITÉ abonné aux nouvelles de la fête (ADR-012,
    migration 0067). Pas de compte : l'invité est connu par son lien signé.
    Trois choix, cochés par défaut, que l'invité décoche à son gré."""
    __tablename__ = "abonnements_push_invites"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    evenement_id: Mapped[str] = mapped_column(ForeignKey("evenements.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=False, index=True)
    endpoint: Mapped[str] = mapped_column(Text, nullable=False)
    p256dh: Mapped[str] = mapped_column(String(120), nullable=False)
    auth: Mapped[str] = mapped_column(String(40), nullable=False)
    # La langue de la page quand il s'est abonné (vide = la sienne, puis celle de la fête).
    langue: Mapped[str] = mapped_column(String(5), default="")
    annonces: Mapped[bool] = mapped_column(Boolean, default=True)
    changements: Mapped[bool] = mapped_column(Boolean, default=True)
    publications: Mapped[bool] = mapped_column(Boolean, default=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)



class ReactionSalon(Base):
    """La réaction d'un invité à un message de salon (ADR-013, migration 0068) :
    une par personne et par message."""
    __tablename__ = "reactions_salon"
    __table_args__ = (UniqueConstraint("message_id", "invite_id", name="uq_reaction_salon_message_invite"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    message_id: Mapped[str] = mapped_column(ForeignKey("messages_salon.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=False)
    reaction: Mapped[str] = mapped_column(String(12), nullable=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class SignalementSalon(Base):
    """Un invité signale un message de salon (ADR-013). Les hôtes voient un
    nombre, jamais qui ; un invité ne signale qu'une fois un message."""
    __tablename__ = "signalements_salon"
    __table_args__ = (UniqueConstraint("message_id", "invite_id", name="uq_signalement_salon_message_invite"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    message_id: Mapped[str] = mapped_column(ForeignKey("messages_salon.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_id: Mapped[str] = mapped_column(ForeignKey("invites.id", ondelete="CASCADE"), nullable=False)
    motif: Mapped[str] = mapped_column(String(20), nullable=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
