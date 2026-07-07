#!/usr/bin/env bash
# ==========================================================================
# Sauvegarde automatique de la base PostgreSQL de Convivio.
# À lancer via cron sur le VPS (voir GUIDE_DEPLOIEMENT.md, étape 7).
#   Exemple cron quotidien à 3h : 0 3 * * * /chemin/scripts/backup.sh >> /var/log/convivio-backup.log 2>&1
# ==========================================================================
set -euo pipefail

# Dossier où sont stockées les sauvegardes (à adapter).
DIR_PROJET="$(cd "$(dirname "$0")/.." && pwd)"
DIR_SAUVEGARDE="${DIR_SAUVEGARDE:-$DIR_PROJET/backups}"
RETENTION_JOURS="${RETENTION_JOURS:-14}"
COMPOSE="docker compose -f $DIR_PROJET/docker-compose.prod.yml"

mkdir -p "$DIR_SAUVEGARDE"
HORODATAGE="$(date +%Y%m%d-%H%M%S)"
FICHIER="$DIR_SAUVEGARDE/convivio-$HORODATAGE.sql.gz"

echo "[$(date)] Sauvegarde -> $FICHIER"
$COMPOSE exec -T db pg_dump -U convivio convivio | gzip > "$FICHIER"

# Vérifie que le fichier n'est pas vide.
if [ ! -s "$FICHIER" ]; then
  echo "ERREUR : sauvegarde vide, on conserve quand même mais à vérifier." >&2
fi

# --- Volume de stockage (photos, gabarits, invitations générées) ---
# Sans lui, une restauration rend l'app incohérente : la base référence des
# fichiers qui n'existent plus. On archive /data/storage depuis le backend.
FICHIER_STORAGE="$DIR_SAUVEGARDE/convivio-storage-$HORODATAGE.tgz"
echo "[$(date)] Sauvegarde du stockage -> $FICHIER_STORAGE"
$COMPOSE exec -T backend tar -czf - -C /data storage > "$FICHIER_STORAGE"
if [ ! -s "$FICHIER_STORAGE" ]; then
  echo "ERREUR : archive de stockage vide — à vérifier." >&2
fi

# Purge des sauvegardes plus vieilles que la rétention.
find "$DIR_SAUVEGARDE" -name "convivio-*.sql.gz" -mtime +"$RETENTION_JOURS" -delete
find "$DIR_SAUVEGARDE" -name "convivio-storage-*.tgz" -mtime +"$RETENTION_JOURS" -delete

# Copie hors-site (Backblaze B2, Cloudflare R2…) si RCLONE_DEST est défini.
# Exemple : RCLONE_DEST="b2backup:mon-bucket/convivio-backups"
if [ -n "${RCLONE_DEST:-}" ]; then
  echo "[$(date)] Copie hors-site -> $RCLONE_DEST"
  rclone copy "$FICHIER" "$RCLONE_DEST" \
    && rclone copy "$FICHIER_STORAGE" "$RCLONE_DEST" \
    && echo "[$(date)] Copie hors-site OK"
fi
echo "[$(date)] Sauvegarde terminée."
