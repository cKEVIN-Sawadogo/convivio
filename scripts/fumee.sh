#!/usr/bin/env bash
# ==========================================================================
# Tests de fumée — le site répond-il correctement, maintenant, en vrai ?
#
#   ./scripts/fumee.sh https://convivio.example
#   ./scripts/fumee.sh https://staging.example --parcours-complet
#   ./scripts/fumee.sh https://convivio.recette --parcours-complet --cert-local
#
# Deux modes, et la distinction est délibérée
# --------------------------------------------
# Par défaut : LECTURE SEULE. Aucun compte créé, aucune donnée écrite. C'est
# ce qu'on lance sur la production après chaque déploiement, autant de fois
# qu'on veut.
#
# `--parcours-complet` : crée un compte de test, un événement, des invités,
# scanne un QR, fait une contribution — puis SUPPRIME tout. À réserver à un
# environnement de recette. Sur la production, ça laisserait des traces dans
# les statistiques, dans Stripe et dans les journaux.
#
# Ce que ces tests vérifient et que la suite unitaire ne peut pas voir :
# le reverse-proxy, les vrais en-têtes HTTP, le certificat, la configuration
# réellement chargée, les interrupteurs de fonctionnalité en production.
# ==========================================================================
set -uo pipefail

BASE="${1:-}"
shift || true
MODE=""
INSECURE=""
for arg in "$@"; do
  case "$arg" in
    --parcours-complet) MODE="--parcours-complet" ;;
    # Uniquement pour une recette locale : Caddy y délivre un certificat
    # interne que rien ne peut valider. En production, la VALIDATION DU
    # CERTIFICAT EST UN TEST À PART ENTIÈRE — ne jamais passer cette option.
    --cert-local)       INSECURE="-k" ;;
    *) echo "Option inconnue : $arg"; exit 2 ;;
  esac
done
[ -n "$BASE" ] || { echo "Usage : $0 https://domaine [--parcours-complet] [--cert-local]"; exit 2; }
BASE="${BASE%/}"
# Un point final (« https://conviviotech.com. », faute de frappe vue le
# 2026-11-08) change le nom envoyé au serveur : Caddy ne reconnaît plus le
# site, le TLS échoue, et le script annonçait « l'API ne répond pas ».
BASE="${BASE%.}"

OK=0; KO=0
vert()  { printf '  \033[32m✓\033[0m %s\n' "$*"; OK=$((OK+1)); }
rouge() { printf '  \033[31m✗\033[0m %s\n' "$*"; KO=$((KO+1)); }
jaune() { printf '  \033[33m·\033[0m %s\n' "$*"; }
titre() { echo; echo "── $* ──"; }

# `-s` silencieux, `--max-time` pour ne jamais rester bloqué sur un serveur muet.
C="curl -s --max-time 15 $INSECURE"

# --------------------------------------------------------------------------
titre "Disponibilité"
# --------------------------------------------------------------------------
SANTE="$($C "$BASE/api/sante" || true)"
echo "$SANTE" | grep -q '"statut": *"ok"' \
  && vert "l'API répond (/api/sante)" \
  || rouge "l'API ne répond pas — rien d'autre n'a de sens, on s'arrête"
[ "$KO" -eq 0 ] || exit 1

if [ -z "$INSECURE" ]; then
  curl -s --max-time 15 -o /dev/null "$BASE/api/sante" \
    && vert "certificat TLS valide" \
    || rouge "certificat TLS invalide ou expiré"
else
  jaune "validation du certificat désactivée (--cert-local)"
fi

CODE_ACCUEIL="$($C -o /dev/null -w '%{http_code}' "$BASE/" || true)"
# Page de l'application servie à coup sûr. C'est l'accueil, sauf pendant la
# page d'attente (ADR-006 §3) : l'accueil y répond 503 exprès, et le bundle se
# lit alors sur une page restée ouverte.
PAGE_APP="/"
EN_ATTENTE=0
# Contient-elle le marqueur de la page d'attente ? Le corps est lu EN ENTIER
# avant d'être examiné — jamais `curl … | grep -q` ici.
#
# Défaut trouvé en production le 2026-11-08 : `/connexion` et `/inscription`
# sortaient « ouvert au public » alors que la page d'attente les couvrait bien.
# Cause : ce script tourne sous `set -o pipefail`. `grep -q` s'arrête au premier
# marqueur trouvé ; si curl n'a pas fini d'écrire, il meurt de SIGPIPE (141), le
# tuyau entier est déclaré en échec, et « trouvé » devient « absent ». En local
# la réponse arrivait d'un bloc et tout passait ; sur le vrai réseau elle arrive
# en morceaux, et le faux négatif tombe au hasard (`/compte` est passé par
# chance dans le même essai). Le même défaut guettait la recherche du traqueur
# dans le bundle, plus bas.
contient() { local corps; corps="$($C "${@:2}" 2>/dev/null || true)"; [[ "$corps" == *"$1"* ]]; }
if [ "$CODE_ACCUEIL" = "503" ] && contient 'convivio-maintenance' "$BASE/"; then
  EN_ATTENTE=1
  PAGE_APP="/conditions"
  jaune "page d'attente ACTIVE — l'accueil répond 503 volontairement"
elif [ "$CODE_ACCUEIL" = "200" ]; then
  vert "la page d'accueil se charge"
else
  rouge "page d'accueil : HTTP $CODE_ACCUEIL"
fi

# HTTP doit rediriger vers HTTPS.
DOMAINE_NU="${BASE#https://}"
CODE_HTTP="$($C -o /dev/null -w '%{http_code}' "http://$DOMAINE_NU/" || true)"
case "$CODE_HTTP" in
  30*) vert "HTTP redirige vers HTTPS ($CODE_HTTP)" ;;
  *)   rouge "HTTP ne redirige pas (code $CODE_HTTP)" ;;
esac

# --------------------------------------------------------------------------
if [ "$EN_ATTENTE" -eq 1 ]; then
titre "Page d'attente : les mariages en cours passent-ils ? (ADR-006 §3)"
# --------------------------------------------------------------------------
# Le rideau tombe sur le public, JAMAIS sur un invité. Une route invitée
# oubliée dans le Caddyfile, et un mariage du week-end ne peut plus répondre
# ni être scanné : c'est ce que ce bloc empêche. La liste doit suivre celle du
# Caddyfile (`@maintenance`, ligne `not path`).
#
# Prouvé par mutation le 2026-11-08 : `/rsvp/*` retiré du Caddyfile → la ligne
# « /rsvp/… » passe au rouge ; restauré → vert.
est_rideau() { contient 'convivio-maintenance' "$@"; }
for p in /e/fumee /e/fumee/code /rsvp/fumee/code /i/fumee-code /i/fumee-code/entree /galerie/fumee /a-ton-tour/fumee \
         /livraison/fumee /scan/fumee /cle/fumee /paiement/retour \
         /confidentialite /conditions /api/sante /.well-known/security.txt \
         /sw.js /manifest.webmanifest /icone-192.png; do
  est_rideau "$BASE$p" && rouge "$p est FERMÉ — un invité serait bloqué" || vert "$p ouvert"
done
for p in /connexion /inscription /compte /evenements/1; do
  est_rideau "$BASE$p" && vert "$p derrière le rideau" || rouge "$p reste ouvert au public"
done
CODE_INSCR="$($C -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -d '{}' "$BASE/api/auth/inscription" || true)"
[ "$CODE_INSCR" = "503" ] \
  && vert "inscription par l'API fermée (503)" \
  || rouge "inscription par l'API : HTTP $CODE_INSCR (attendu 503)"
# La création PAR LIEN (la voie de la refonte) doit l'être aussi : Caddy pose
# X-Convivio-Rideau, le backend refuse `creer` (défaut trouvé le 2026-11-13).
# Adresse en example.com : si la porte était ouverte, rien ne partirait chez
# une vraie personne. L'en-tête forgé à 0 ne doit rien rouvrir (Caddy l'efface).
CODE_LIEN="$($C -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
  -H 'X-Convivio-Rideau: 0' \
  -d '{"email":"fumee-rideau@example.com","creer":true}' "$BASE/api/auth/lien" || true)"
[ "$CODE_LIEN" = "503" ] \
  && vert "création de compte par lien fermée (503)" \
  || rouge "création de compte par lien : HTTP $CODE_LIEN (attendu 503)"
# Un faux cookie de coulisses ne doit rien ouvrir.
est_rideau -b "convivio_coulisses=devine" "$BASE/connexion" \
  && vert "un faux cookie de coulisses n'ouvre rien" \
  || rouge "un faux cookie de coulisses OUVRE le site"
fi

# --------------------------------------------------------------------------
titre "En-têtes de sécurité (ce que la suite unitaire ne peut pas voir)"
# --------------------------------------------------------------------------
ENTETES="$($C -D - -o /dev/null "$BASE/" || true)"
verifier_entete() {
  echo "$ENTETES" | grep -qi "^$1:" \
    && vert "$1" \
    || rouge "$1 ABSENT"
}
for h in Strict-Transport-Security Content-Security-Policy X-Content-Type-Options \
         X-Frame-Options Referrer-Policy Cross-Origin-Opener-Policy \
         Cross-Origin-Resource-Policy Permissions-Policy; do
  verifier_entete "$h"
done

# La CSP doit être resserrée : `img-src ... https:` autorise n'importe quelle
# image de n'importe quel site — le vecteur d'exfiltration le plus discret.
CSP="$(echo "$ENTETES" | grep -i '^content-security-policy:' || true)"
echo "$CSP" | grep -qE 'img-src[^;]*[^.]https:( |;)' \
  && rouge "la CSP autorise encore img-src https: (trop large)" \
  || vert "img-src resserré"

# L'aperçu de la création (lot 6·e) encadre la page invité du même site ; et
# personne d'autre ne doit pouvoir encadrer Convivio.
echo "$CSP" | grep -qE "frame-src 'self'"   && vert "frame-src autorise l'aperçu de la création"   || rouge "frame-src n'autorise pas 'self' : l'aperçu de la création sera vide"
echo "$CSP" | grep -qE "frame-ancestors 'self'"   && vert "frame-ancestors limité au site"   || rouge "frame-ancestors absent ou trop large"

echo "$ENTETES" | grep -qi '^server:' \
  && jaune "en-tête Server présent (mineur, mais il renseigne un attaquant)" \
  || vert "en-tête Server masqué"

# --------------------------------------------------------------------------
titre "Divulgation responsable"
# --------------------------------------------------------------------------
SECU="$($C "$BASE/.well-known/security.txt" || true)"
echo "$SECU" | grep -qi '^Contact:' \
  && vert "security.txt publié (RFC 9116)" \
  || rouge "security.txt absent — un chercheur qui trouve une faille publiera"

# --------------------------------------------------------------------------
titre "Interrupteurs de fonctionnalité"
# --------------------------------------------------------------------------
# Une fonction livrée mais volontairement éteinte devient dangereuse le jour
# où quelqu'un allume le flag sans relire pourquoi il était éteint. On le
# vérifie à chaque déploiement, en interrogeant le vrai serveur.
#
# On ne peut pas lire ces flags sans compte : on vérifie ce qui est
# observable publiquement, et on rappelle le reste.
jaune "CARTON_ACTIF / LIVRAISON_PRO_ACTIF : à confirmer dans .env (docs/SECURITE.md)"
# Se connecter avec Google : le bouton n'apparaît que si le serveur est
# configuré. Ici on dit seulement ce qui est en place (2026-11-13).
if $C "$BASE/api/auth/fournisseurs" 2>/dev/null | grep -q '"google": *true'; then
  CODE_G="$($C -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/api/auth/google/debut" || true)"
  case "$CODE_G" in
    "302 https://accounts.google.com/"*) vert "connexion Google configurée (redirige vers Google)" ;;
    *) rouge "connexion Google annoncée mais /api/auth/google/debut répond : $CODE_G" ;;
  esac
else
  jaune "connexion Google non configurée (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET vides) : pas de bouton"
fi

# --------------------------------------------------------------------------
titre "Fuites d'information"
# --------------------------------------------------------------------------
ERR="$($C "$BASE/api/rsvp/inexistant/inexistant" || true)"
FUITE=0
for motif in Traceback sqlalchemy 'File "' /app/ psycopg; do
  echo "$ERR" | grep -qi -- "$motif" && { rouge "une erreur expose « $motif »"; FUITE=1; }
done
[ "$FUITE" -eq 0 ] && vert "les erreurs ne révèlent rien de l'intérieur"

# Traversée de chemin : non exploitable aujourd'hui (le routage la bloque),
# mais on vérifie qu'aucune régression ne l'a rouverte.
for charge in '..%2f..%2fetc%2fpasswd' '..%2f..%2f.env'; do
  CODE="$($C -o /dev/null -w '%{http_code}' "$BASE/api/galerie/x/$charge" || true)"
  case "$CODE" in
    200) rouge "traversée de chemin possible ($charge)" ;;
    *)   vert "traversée refusée ($CODE)" ;;
  esac
done

# --------------------------------------------------------------------------
titre "Mesure d'audience (le traqueur est-il CHARGEABLE, pas seulement servi ?)"
# --------------------------------------------------------------------------
# Ajouté le 2026-08-24, après une panne qu'aucun contrôle existant ne voyait.
#
# `Cross-Origin-Resource-Policy: same-origin` avait été posé sur le sous-domaine
# analytics — à juste titre pour la console, à tort pour le traqueur, qui n'a de
# sens que chargé par une AUTRE origine. Umami a cessé de compter le moindre
# visiteur.
#
# Ce qui a rendu la panne invisible pendant des jours : **curl n'applique pas
# CORP, seuls les navigateurs le font.** Le script sortait en 200, les
# conteneurs étaient verts, le bundle contenait le traqueur, l'identifiant de
# site était bon. Tout passait, rien n'était mesuré.
#
# La leçon dépasse Umami : un en-tête dont l'effet ne s'observe QUE dans un
# navigateur ne se vérifie pas en constatant que la ressource est servie. Il
# faut regarder l'en-tête LUI-MÊME.
# `DOMAINE_NU` est déjà calculé plus haut (le domaine sans le schéma).
ANALYTICS="https://analytics.$DOMAINE_NU"
CORP="$($C -I "$ANALYTICS/script.js" 2>/dev/null | grep -i '^cross-origin-resource-policy:' | tr -d '\r' || true)"

if [ -z "$CORP" ]; then
  vert "traqueur : aucun CORP déclaré (chargeable depuis une autre origine)"
elif echo "$CORP" | grep -qi "cross-origin"; then
  vert "traqueur : CORP cross-origin"
else
  rouge "traqueur : $CORP — le navigateur REFUSERA de le charger depuis le site"
  rouge "  → Umami ne comptera plus rien, sans qu'aucun code HTTP ne le signale"
fi

# Et le pendant côté site : le traqueur est-il seulement DANS le bundle ?
# Il est injecté au BUILD (VITE_UMAMI_SRC / VITE_UMAMI_WEBSITE_ID) et son
# absence est silencieuse — `main.jsx` teste les deux variables et n'injecte
# rien si l'une manque. Chaque reconstruction du front est une occasion de
# perdre la mesure sans le savoir.
BUNDLE="$($C -s "$BASE$PAGE_APP" 2>/dev/null | grep -o 'assets/[^"]*\.js' | head -1 || true)"
if [ -n "$BUNDLE" ] && contient "analytics." "$BASE/$BUNDLE"; then
  vert "traqueur présent dans le bundle servi"
else
  rouge "traqueur ABSENT du bundle — VITE_UMAMI_* manquait au build du front"
fi

# --------------------------------------------------------------------------
titre "Notifications du téléphone (ADR-011)"
# --------------------------------------------------------------------------
# Sans clé VAPID, les notifications sont éteintes : rien ne casse, mais
# l'organisateur n'est prévenu que par courriel. Le service worker doit être
# servi SANS cache : sinon un téléphone garde des jours une vieille version.
contient '"actif": true' "$BASE/api/push/cle" || contient '"actif":true' "$BASE/api/push/cle" \
  && vert "clé VAPID chargée : les notifications sont actives" \
  || jaune "notifications éteintes (VAPID_CLE_PRIVEE absente du .env)"
contient 'notificationclick' "$BASE/sw.js" && vert "service worker servi" || rouge "/sw.js introuvable"
$C -D - -o /dev/null "$BASE/sw.js" | grep -qi '^cache-control:.*no-cache' \
  && vert "service worker jamais mis en cache" || rouge "/sw.js sans Cache-Control: no-cache"
contient '"display": "standalone"' "$BASE/manifest.webmanifest" \
  && vert "manifeste servi (l'iPhone peut installer Convivio)" || rouge "manifeste introuvable"

# --------------------------------------------------------------------------
titre "Console de contrôle (ADR-006 §2.4)"
# --------------------------------------------------------------------------
# La console doit exister ET être fermée : sans jeton, 401 ; jamais 200.
CODE_CONSOLE="$($C -o /dev/null -w '%{http_code}' "$BASE/api/console/resume" || true)"
case "$CODE_CONSOLE" in
  401) vert "console fermée sans jeton (401)" ;;
  200) rouge "la console répond 200 SANS jeton — fermer immédiatement" ;;
  *)   rouge "console : HTTP $CODE_CONSOLE (attendu 401 ; route absente ?)" ;;
esac

# --------------------------------------------------------------------------
titre "Invitation de démonstration (ADR-006, lot 4·c)"
# --------------------------------------------------------------------------
# La carte de démonstration rendue par le moteur est partie avec lui le
# 2026-11-19 (ADR-010) : on vérifie qu'elle ne répond PLUS (un ancien
# conteneur resté en place la servirait encore) et que le QR de la démo, lui,
# est toujours là.
if contient 'Awa & Kofi' "$BASE/api/demo?langue=fr"; then
  vert "contenu de la démo servi"
else
  rouge "/api/demo ne sert pas l'invitation d'Awa & Kofi"
fi
CODE_CARTE="$($C -o /dev/null -w '%{http_code}' "$BASE/api/demo/carte.png?langue=fr" || true)"
if [ "$CODE_CARTE" = "404" ]; then
  vert "carte de démonstration du moteur retirée (404)"
else
  rouge "/api/demo/carte.png répond $CODE_CARTE (attendu 404 : le moteur est retiré)"
fi
TYPE_QR="$($C -o /dev/null -w '%{http_code} %{content_type}' "$BASE/api/demo/qr.png" || true)"
case "$TYPE_QR" in
  "200 image/png"*) vert "QR de démonstration servi (PNG)" ;;
  *) rouge "QR de démonstration : $TYPE_QR (attendu 200 image/png)" ;;
esac

# --------------------------------------------------------------------------
titre "Référencement (ADR-010)"
# --------------------------------------------------------------------------
# robots.txt et le plan du site doivent répondre MÊME sous le rideau ; une
# page privée (le lien d'un invité) doit porter noindex. L'en-tête vient de
# Caddy : aucun test local ne peut le voir.
for F in robots.txt sitemap.xml; do
  CODE_F="$($C -o /dev/null -w '%{http_code}' "$BASE/$F" || true)"
  if [ "$CODE_F" = "200" ]; then vert "/$F servi"; else rouge "/$F : $CODE_F (attendu 200, rideau compris)"; fi
done
if contient "Sitemap:" "$BASE/robots.txt"; then vert "robots.txt annonce le plan du site"; else rouge "robots.txt sans ligne Sitemap"; fi
if $C -D - -o /dev/null "$BASE/i/fumee-code" | grep -qi '^x-robots-tag: noindex'; then
  vert "une invitation porte noindex"
else
  rouge "/i/… sans X-Robots-Tag noindex : un lien d'invité pourrait être indexé"
fi

# --------------------------------------------------------------------------
titre "Grille tarifaire"
# --------------------------------------------------------------------------
# La page d'accueil lit ses prix ici. Si la route ne répond pas, elle bascule
# sur son repli codé en dur — SANS RIEN DIRE, et c'est le but : mieux vaut un
# prix un peu ancien qu'une section « Nos tarifs » vide.
#
# Mais ce silence est précisément ce qui rend la panne invisible. Le site
# paraît parfait ; il annonce simplement des prix que le serveur ne pratique
# peut-être plus. Cette sonde est le seul endroit qui le remarque.
REP="$($C -s "$BASE/api/tarifs" 2>/dev/null || true)"
# 2026-11-12 (décision 21) : « gratuit » n'est plus une formule servie ; la
# sonde l'exigeait encore et aurait crié à la panne au premier déploiement.
if echo "$REP" | grep -q '"essentiel"' \
   && echo "$REP" | grep -q '"signature"' \
   && echo "$REP" | grep -q '"prestige"'; then
  vert "la grille répond avec les trois plans"
  # Un plan sans prix se voit à l'endroit exact où le visiteur décide.
  echo "$REP" | grep -q '"prix": *{ *}' \
    && rouge "un plan est servi SANS PRIX" \
    || vert "chaque plan porte ses montants"
else
  rouge "/api/tarifs ne répond pas — l'accueil affiche son repli, sans le dire"
  rouge "  → les prix annoncés peuvent être ceux d'avant le dernier ajustement"
fi

# --------------------------------------------------------------------------
titre "Formulaire de contact"
# --------------------------------------------------------------------------
# On ne peut pas prouver par HTTP que le courriel ARRIVE — seule une boîte de
# réception le dit. Mais on peut prouver les choses qui cassent en silence,
# et sans déclencher le moindre envoi.
#
# POURQUOI 429 EST UN SUCCÈS ICI, et pas une tolérance de complaisance
# --------------------------------------------------------------------
# `RATE_LIMIT_CONTACT` vaut 5/heure et compte AUSSI les requêtes refusées —
# c'est tout l'intérêt d'une limite anti-abus. Ces sondes partent donc du même
# budget que n'importe quel visiteur venant de l'IP du serveur. Au troisième
# passage dans l'heure, le budget est épuisé.
#
# Un test qui échoue parce qu'on l'a répété ne mesure plus rien : il apprend à
# ignorer le rouge, ce qui est exactement le contraire du but. Et un 429 est
# une réponse RICHE : il prouve que la route existe ET que la limite tient. On
# le compte comme un succès, en le disant.

# 1. Le piège à robots. La sonde la plus informative : elle traverse la route
#    de bout en bout et doit renvoyer un succès SANS rien poster — un robot
#    qui apprend qu'il est repéré change de méthode. On la passe en premier,
#    pour qu'elle soit celle qui bénéficie du budget s'il n'en reste qu'un.
CODE="$($C -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
      -d '{"nom":"Robot","email":"robot@test.invalid","motif":"question","site":"http://x.invalid","message":"un message assez long pour passer la validation"}' \
      "$BASE/api/contact" || true)"
case "$CODE" in
  200) vert "le piège à robots répond 200 sans rien envoyer" ;;
  429) vert "budget de contact déjà consommé (429) — route et limite en place" ;;
  404) rouge "/api/contact absente — le formulaire d'accueil écrit dans le vide" ;;
  *)   rouge "le piège à robots répond $CODE — il se trahit auprès des robots" ;;
esac

# 2. La validation. Un message trop court doit être REFUSÉ (400). Un 200
#    signifierait qu'on ne valide rien et qu'on relaie tout.
CODE="$($C -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
      -d '{"nom":"Fumee","email":"fumee@test.invalid","motif":"question","message":"court"}' \
      "$BASE/api/contact" || true)"
case "$CODE" in
  400) vert "un message invalide est refusé" ;;
  429) vert "budget de contact épuisé (429) — validation non contrôlée ce tour-ci" ;;
  404) rouge "/api/contact absente — le formulaire d'accueil écrit dans le vide" ;;
  200) rouge "un message invalide a été ACCEPTÉ — la validation ne s'applique pas" ;;
  *)   rouge "/api/contact répond $CODE" ;;
esac

# 3. CONTACT_EMAIL est-il renseigné ? Aucune requête publique ne peut le dire
#    sans provoquer un envoi. La question se pose donc au conteneur, quand on
#    tourne sur le serveur.
if command -v docker >/dev/null 2>&1 && docker compose ps backend >/dev/null 2>&1; then
  if docker compose exec -T backend python -c \
       "import sys, config; sys.exit(0 if config.CONTACT_EMAIL else 1)" >/dev/null 2>&1; then
    vert "CONTACT_EMAIL est renseigné dans le conteneur"
  else
    rouge "CONTACT_EMAIL est VIDE — la route répondra 503 et les messages seront perdus"
    rouge "  → poser CONTACT_EMAIL dans le .env du serveur, puis redéployer"
  fi
fi

# --------------------------------------------------------------------------
titre "Limitation de débit"
# --------------------------------------------------------------------------
# On tape volontairement sur l'authentification, qui est la plus contrainte
# (10/min). Si aucune requête n'est refusée, la limitation ne fonctionne pas —
# souvent parce que Redis n'est pas joignable.
LIMITE=0
for _ in $(seq 1 15); do
  CODE="$($C -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
        -d '{"email":"fumee@test.invalid","mot_de_passe":"mauvais-mot-de-passe"}' \
        "$BASE/api/auth/connexion" || true)"
  [ "$CODE" = "429" ] && { LIMITE=1; break; }
done
[ "$LIMITE" -eq 1 ] \
  && vert "la limitation de débit répond (429 obtenu)" \
  || rouge "aucun 429 après 15 tentatives — Redis est-il joignable ?"

# --------------------------------------------------------------------------
if [ "$MODE" = "--parcours-complet" ]; then
titre "Parcours complet (⚠ écrit des données — recette uniquement)"
  SUFFIXE="$(date +%s)"
  EMAIL="fumee-$SUFFIXE@test.invalid"
  MDP="motdepasse-de-fumee-$SUFFIXE"

  JETON="$($C -X POST -H 'Content-Type: application/json' \
    -d "{\"email\":\"$EMAIL\",\"mot_de_passe\":\"$MDP\"}" \
    "$BASE/api/auth/inscription" | grep -o '"jeton": *"[^"]*"' | cut -d'"' -f4)"
  [ -n "$JETON" ] && vert "compte créé" || { rouge "inscription impossible"; exit 1; }
  AUTH="Authorization: Bearer $JETON"

  EV="$($C -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d '{"nom_marie":"Test","nom_mariee":"Fumee","date_ceremonie":"2027-06-01","devise":"CAD"}' \
    "$BASE/api/evenements")"
  EV_ID="$(echo "$EV" | grep -o '"id": *"[^"]*"' | head -1 | cut -d'"' -f4)"
  [ -n "$EV_ID" ] && vert "événement créé" || rouge "création d'événement impossible"

  # Le PIN de porte ne doit JAMAIS être la valeur d'usine.
  echo "$EV" | grep -q '"pin_orga": *"0000"' \
    && rouge "le PIN de porte vaut encore 0000" \
    || vert "PIN de porte tiré au sort"

  $C -X POST -H "$AUTH" -H 'Content-Type: application/json' \
    -d '{"nom":"Traore","prenom":"Awa","code":"FUMEE1"}' \
    "$BASE/api/evenements/$EV_ID/invites" >/dev/null
  vert "invité ajouté"

  # Le pass vivant : la place doit être SCELLÉE avant le jour J.
  RSVP="$($C "$BASE/api/rsvp/$EV_ID/FUMEE1")"
  echo "$RSVP" | grep -q '"phase": *"avant"' \
    && vert "pass vivant en phase « avant »" \
    || rouge "phase du pass vivant inattendue"

  # Décompte de cagnotte : le donateur doit voir ce qu'il paie.
  $C -X PATCH -H "$AUTH" -H 'Content-Type: application/json' \
    -d '{"cagnotte_active":true,"cagnotte_frais_donateur":true}' \
    "$BASE/api/evenements/$EV_ID" >/dev/null
  DEC="$($C "$BASE/api/cagnotte/$EV_ID/decompte?montant=125")"
  echo "$DEC" | grep -q '"net": *125' \
    && vert "décompte de cagnotte : les mariés reçoivent bien 125" \
    || rouge "décompte de cagnotte incorrect : $DEC"

  # Ménage. On ne laisse pas de compte de test derrière soi.
  $C -X DELETE -H "$AUTH" -H 'Content-Type: application/json' \
    -d "{\"mot_de_passe\":\"$MDP\"}" "$BASE/api/compte" >/dev/null
  RESTE="$($C -o /dev/null -w '%{http_code}' -H "$AUTH" "$BASE/api/evenements")"
  [ "$RESTE" = "401" ] || [ "$RESTE" = "404" ] \
    && vert "compte de test supprimé" \
    || rouge "le compte de test n'a pas été supprimé — à nettoyer à la main"
else
  titre "Parcours complet"
  jaune "non exécuté (lecture seule). Ajoute --parcours-complet en recette."
fi

# --------------------------------------------------------------------------
echo
echo "══ $OK réussis · $KO échoués ══"
[ "$KO" -eq 0 ] || exit 1
