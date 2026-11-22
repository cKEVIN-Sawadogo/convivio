"""
Les messages de la fête (ADR-006, lot 6·d).

D'après la maquette « Après l'envoi · Messages et relances » : les messages
qui jalonnent une fête (l'invitation, la relance, la veille, le merci), leur
texte, leurs destinataires, leur date, et ce que reçoit l'invité.

CE QUE CE MODULE NE FAIT PAS, ET POURQUOI : il n'envoie rien tout seul. Les
messages partent du téléphone de l'organisateur (WhatsApp ou SMS), un bouton
par invité. Un envoi automatique demanderait un fournisseur payant (WhatsApp
Business, SMS), un consentement prouvé des invités (LCAP, CAN-SPAM) — et
Convivio ne connaît pas l'adresse courriel des invités. La date d'un message
est donc un RAPPEL : ce jour-là, le tableau de bord dit « c'est le jour ».
Décision à prendre par Christian (promesse « relances_automatiques »).

Fonctions pures, testées ; app.py ne fait que les appeler.
"""

from urllib.parse import quote
import datetime
import json

import carte_dates
import liens_invite

# Les champs qu'un message peut contenir. Notés entre accolades, en ASCII :
# le texte est écrit dans la langue de la fête, mais les champs doivent se
# reconnaître quelle que soit la langue de l'écran de l'organisateur.
CHAMPS = ("prenom", "lien", "date_limite", "date", "lieu")

# Les quatre messages d'une fête, dans l'ordre où ils partent.
MODELES = ("invitation", "relance", "veille", "merci")

# À qui chaque message s'adresse par défaut.
CIBLES_PAR_DEFAUT = {
    "invitation": {"reponses": "pas_envoyee", "groupes": []},
    "relance": {"reponses": "sans_reponse", "groupes": []},
    "veille": {"reponses": "presents", "groupes": []},
    "merci": {"reponses": "arrives", "groupes": []},
}
REPONSES = ("tous", "pas_envoyee", "sans_reponse", "presents", "absents", "arrives")

_TEXTES = {
    "fr": {
        "invitation": ("Les invitations", "Bonjour {prenom}, nous avons la joie de vous inviter à notre fête le {date}. Votre invitation personnelle est ici : {lien}"),
        "relance": ("Relance avant la date limite", "Bonjour {prenom}, nous espérons de tout cœur vous compter parmi nous le {date} ! Pourriez-vous nous dire si vous serez là avant le {date_limite} ? Votre carte est ici : {lien}"),
        "veille": ("Carte d'entrée et itinéraire", "Bonjour {prenom}, c'est demain ! Votre carte d'entrée et l'adresse ({lieu}) sont ici : {lien}. À très vite !"),
        "merci": ("Merci et photos", "Merci {prenom} d'avoir été là ! Retrouvez les photos et laissez un mot sur le mur de souvenirs : {lien}"),
    },
    "en": {
        "invitation": ("The invitations", "Hello {prenom}, we are delighted to invite you to our celebration on {date}. Your personal invitation is here: {lien}"),
        "relance": ("Reminder before the deadline", "Hello {prenom}, we truly hope to celebrate with you on {date}! Could you let us know if you can come before {date_limite}? Your card is here: {lien}"),
        "veille": ("Entry card and directions", "Hello {prenom}, it's tomorrow! Your entry card and the address ({lieu}) are here: {lien}. See you soon!"),
        "merci": ("Thank you and photos", "Thank you {prenom} for being there! See the photos and leave a word on the memory wall: {lien}"),
    },
    "es": {
        "invitation": ("Las invitaciones", "Hola, {prenom}: tenemos la alegría de invitarle a nuestra fiesta el {date}. Su invitación personal está aquí: {lien}"),
        "relance": ("Recordatorio antes de la fecha límite", "Hola, {prenom}: ¡esperamos de corazón contar con usted el {date}! ¿Podría decirnos si vendrá antes del {date_limite}? Su tarjeta está aquí: {lien}"),
        "veille": ("Tarjeta de entrada e itinerario", "Hola, {prenom}: ¡es mañana! Su tarjeta de entrada y la dirección ({lieu}) están aquí: {lien}. ¡Hasta muy pronto!"),
        "merci": ("Gracias y fotos", "¡Gracias, {prenom}, por haber venido! Vea las fotos y deje un mensaje en el muro de recuerdos: {lien}"),
    },
    "pt": {
        "invitation": ("Os convites", "Olá, {prenom}, temos a alegria de convidá-lo(a) para a nossa festa em {date}. O seu convite pessoal está aqui: {lien}"),
        "relance": ("Lembrete antes do prazo", "Olá, {prenom}, esperamos de coração contar com você em {date}! Pode nos dizer se virá antes de {date_limite}? O seu cartão está aqui: {lien}"),
        "veille": ("Cartão de entrada e itinerário", "Olá, {prenom}, é amanhã! O seu cartão de entrada e o endereço ({lieu}) estão aqui: {lien}. Até já!"),
        "merci": ("Obrigado e fotos", "Obrigado, {prenom}, por ter vindo! Veja as fotos e deixe uma mensagem no mural de lembranças: {lien}"),
    },
    "ar": {
        "invitation": ("الدعوات", "مرحبًا {prenom}، يسعدنا أن ندعوك إلى حفلنا يوم {date}. دعوتك الشخصية هنا: {lien}"),
        "relance": ("تذكير قبل الموعد النهائي", "مرحبًا {prenom}، نأمل من كل قلوبنا أن تكون معنا يوم {date}! هل يمكنك إخبارنا بحضورك قبل {date_limite}؟ بطاقتك هنا: {lien}"),
        "veille": ("بطاقة الدخول والطريق", "مرحبًا {prenom}، الحفل غدًا! بطاقة دخولك والعنوان ({lieu}) هنا: {lien}. نراك قريبًا!"),
        "merci": ("شكرًا والصور", "شكرًا {prenom} على حضورك! شاهد الصور واترك كلمة على جدار الذكريات: {lien}"),
    },
    "zh": {
        "invitation": ("邀请函", "{prenom}，您好！我们诚挚邀请您于{date}参加我们的庆典。您的专属邀请函在这里：{lien}"),
        "relance": ("截止日期前提醒", "{prenom}，您好！我们衷心期待{date}与您相聚！能否在{date_limite}前告诉我们您是否出席？您的请柬在这里：{lien}"),
        "veille": ("入场卡与路线", "{prenom}，您好！就在明天！您的入场卡和地址（{lieu}）在这里：{lien}。不见不散！"),
        "merci": ("感谢与照片", "感谢{prenom}的光临！在回忆墙查看照片并留言：{lien}"),
    },
}


def langue(lg):
    lg = (lg or "fr")[:2]
    return lg if lg in _TEXTES else "en"


def modele(cle, lg):
    """(titre, texte) du message par défaut, dans la langue de la fête."""
    return _TEXTES[langue(lg)][cle]


def cible_valide(cible):
    """Nettoie une cible reçue du navigateur ; None si elle est invalide."""
    if not isinstance(cible, dict):
        return None
    reponses = cible.get("reponses", "tous")
    if reponses not in REPONSES:
        return None
    groupes = cible.get("groupes") or []
    if not isinstance(groupes, list):
        return None
    return {"reponses": reponses, "groupes": sorted({str(g).strip()[:20] for g in groupes if str(g).strip()})}


def date_valide(texte):
    """Une date AAAA-MM-JJ, ou vide. None si elle est illisible."""
    texte = (texte or "").strip()
    if not texte:
        return ""
    try:
        return datetime.date.fromisoformat(texte).isoformat()
    except ValueError:
        return None


def _correspond(inv, reponses):
    r = inv.rsvp_reponse or ""
    if reponses == "tous":
        return True
    if reponses == "pas_envoyee":
        return not inv.envoyee_par
    if reponses == "sans_reponse":
        return r not in ("present", "absent")
    if reponses == "presents":
        return r == "present" or inv.statut == "arrive"
    if reponses == "absents":
        return r == "absent"
    if reponses == "arrives":
        return inv.statut == "arrive"
    return False


def destinataires(invites, cible):
    """Les invités visés par un message, dans un ordre stable (nom, prénom)."""
    groupes = set(cible.get("groupes") or [])
    choisis = [i for i in invites if _correspond(i, cible.get("reponses", "tous"))
               and (not groupes or (i.cote or "").strip() in groupes)]
    return sorted(choisis, key=lambda i: ((i.nom or "").lower(), (i.prenom or "").lower(), i.id))


def rendre(texte, ev, inv, base_url):
    """Le texte tel que le reçoit CET invité. Un champ inconnu reste tel quel :
    l'organisateur le voit dans l'aperçu plutôt que de le voir disparaître."""
    lg = getattr(ev, "langue", "fr")
    valeurs = {
        "prenom": (inv.prenom or inv.nom or "").strip(),
        # Le lien de la refonte (/i/<jeton>) ; les anciens /e/ redirigent.
        # Signé (audit de sécurité H1) : le code seul se devinait.
        "lien": f"{base_url}/i/{liens_invite.jeton(ev, inv.code)}",
        "date_limite": carte_dates.phrase(ev.date_limite_reponse, lg) if ev.date_limite_reponse else "",
        "date": carte_dates.phrase(ev.date_ceremonie, lg) if ev.date_ceremonie else "",
        "lieu": ev.lieu_reception or ev.lieu_ceremonie or "",
    }
    sortie = texte or ""
    for champ in CHAMPS:
        sortie = sortie.replace("{" + champ + "}", valeurs[champ])
    return sortie


def champs_vides(texte, ev):
    """Les champs utilisés par le message mais que la fête ne renseigne pas
    (« {date_limite} » sans date limite) : l'invité lirait une phrase trouée."""
    manquants = []
    if "{date_limite}" in (texte or "") and not ev.date_limite_reponse:
        manquants.append("date_limite")
    if "{date}" in (texte or "") and not ev.date_ceremonie:
        manquants.append("date")
    if "{lieu}" in (texte or "") and not (ev.lieu_reception or ev.lieu_ceremonie):
        manquants.append("lieu")
    return manquants


def du_jour(messages, aujourdhui=None):
    """Les messages dont le rappel est arrivé et qui n'ont pas tout envoyé.

    `messages` : des dict avec `rappel_le`, `destinataires`, `envoyes`.
    """
    aujourdhui = (aujourdhui or datetime.date.today()).isoformat()
    return [m for m in messages
            if m.get("rappel_le") and m["rappel_le"] <= aujourdhui
            and m.get("destinataires", 0) > m.get("envoyes", 0)]


def rappels_suggeres(ev):
    """Les dates de rappel proposées à l'étape « L'envoi » (lot 6·e) :
      - la relance 15 jours avant la date limite (à défaut, 3 semaines avant
        la fête) ;
      - la carte d'entrée et l'itinéraire la veille ;
      - le merci et les photos le lendemain.
    Une date qui tomberait dans le passé n'est pas proposée (vide) : on ne
    rappelle pas d'envoyer hier."""
    def decale(iso, jours):
        try:
            return (datetime.date.fromisoformat((iso or "")[:10]) + datetime.timedelta(days=jours)).isoformat()
        except ValueError:
            return ""
    aujourdhui = datetime.date.today().isoformat()
    proposes = {
        "relance": decale(ev.date_limite_reponse, -15) if ev.date_limite_reponse else decale(ev.date_ceremonie, -21),
        "veille": decale(ev.date_ceremonie, -1),
        "merci": decale(ev.date_ceremonie, 1),
    }
    return {k: (v if v and v >= aujourdhui else "") for k, v in proposes.items()}


def charger_cible(texte, cle):
    try:
        c = cible_valide(json.loads(texte or ""))
    except (TypeError, ValueError):
        c = None
    return c or dict(CIBLES_PAR_DEFAUT.get(cle, {"reponses": "tous", "groupes": []}))
