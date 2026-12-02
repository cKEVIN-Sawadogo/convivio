#!/usr/bin/env bash
# LA SÉCURITÉ DU SERVEUR LUI-MÊME (audit de sécurité du 2026-11-22, §5).
#
# Ce que les tests du dépôt ne peuvent pas voir : le VPS. Ce script ne
# MODIFIE RIEN ; il lit et dit ✓ ou ✗, avec la commande qui corrige.
#
#   cd /root/convivio && sudo ./scripts/verifier_serveur.sh
#
# Points : pare-feu, SSH, mises à jour de sécurité, fail2ban, ports ouverts,
# sauvegarde quotidienne (cron, âge, taille), droits du .env, disque,
# conteneurs.
set -u
OK=0; KO=0
vert()  { printf '  \033[32m✓\033[0m %s\n' "$1"; OK=$((OK+1)); }
rouge() { printf '  \033[31m✗\033[0m %s\n      → %s\n' "$1" "$2"; KO=$((KO+1)); }
titre() { printf '\n── %s ──\n' "$1"; }
RACINE="${RACINE:-/root/convivio}"

titre "Pare-feu"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  vert "ufw actif"
  AUTRES=$(ufw status | awk '/ALLOW/ {print $1}' | grep -vE '^(22|80|443)(/tcp)?$|^OpenSSH$' | sort -u | tr '\n' ' ')
  [ -z "$AUTRES" ] && vert "seuls 22, 80 et 443 sont ouverts" || rouge "ports ouverts en plus : $AUTRES" "ufw delete allow <port>"
else
  rouge "pare-feu inactif" "ufw default deny incoming && ufw allow 22,80,443/tcp && ufw enable"
fi

titre "SSH"
SSHD=$(sshd -T 2>/dev/null)
echo "$SSHD" | grep -qi '^passwordauthentication no' && vert "connexion par mot de passe interdite (clés seulement)" \
  || rouge "SSH accepte les mots de passe" "PasswordAuthentication no dans /etc/ssh/sshd_config, puis systemctl reload ssh"
echo "$SSHD" | grep -qiE '^permitrootlogin (no|prohibit-password|without-password)' && vert "root ne se connecte pas par mot de passe" \
  || rouge "root peut se connecter par mot de passe" "PermitRootLogin prohibit-password"
command -v fail2ban-client >/dev/null && fail2ban-client status sshd >/dev/null 2>&1 && vert "fail2ban protège SSH" \
  || rouge "fail2ban absent ou sans prison sshd" "apt install fail2ban (la prison sshd est active par défaut)"

titre "Mises à jour du système"
if dpkg -l unattended-upgrades 2>/dev/null | grep -q '^ii'; then
  vert "mises à jour de sécurité automatiques installées"
else
  rouge "pas de mises à jour automatiques" "apt install unattended-upgrades && dpkg-reconfigure -plow unattended-upgrades"
fi
EN_ATTENTE=$(apt-get -s upgrade 2>/dev/null | grep -c '^Inst.*security' || true)
[ "${EN_ATTENTE:-0}" -eq 0 ] && vert "aucune mise à jour de sécurité en attente" \
  || rouge "$EN_ATTENTE mise(s) à jour de sécurité en attente" "apt-get upgrade (puis redémarrer si le noyau change)"
[ -f /var/run/reboot-required ] && rouge "un redémarrage est demandé (noyau mis à jour)" "planifier un redémarrage hors jour de fête" || vert "aucun redémarrage en attente"

titre "Ports à l'écoute (hors Docker interne)"
# Toute la boucle locale 127.0.0.0/8 est écartée, pas seulement 127.0.0.1 :
# le 2026-11-22, le premier passage sur le VPS a signalé « 53 » à tort —
# c'était le résolveur de systemd-resolved, sur 127.0.0.53 et 127.0.0.54,
# injoignable du dehors.
EXPOSES=$(ss -tlnH 2>/dev/null | awk '{print $4}' | grep -vE '^127\.|^\[::1\]|%lo:' | sed 's/.*://' | sort -un | tr '\n' ' ')
echo "      à l'écoute : $EXPOSES"
INATTENDUS=$(echo "$EXPOSES" | tr ' ' '\n' | grep -vE '^(22|80|443)?$' | tr '\n' ' ')
[ -z "$INATTENDUS" ] && vert "rien d'autre que 22, 80, 443 n'écoute dehors" || rouge "ports exposés en plus : $INATTENDUS" "vérifier docker-compose.prod.yml (seul caddy publie des ports)"

titre "Sauvegardes"
crontab -l 2>/dev/null | grep -q 'backup.sh' && vert "la sauvegarde est au cron" || rouge "aucune sauvegarde au cron" "crontab -e (voir docs/RUNBOOK_OPS.md, 3 h du matin)"
DERNIERE=$(ls -t "$RACINE"/backups/*.sql.gz 2>/dev/null | head -1)
if [ -n "$DERNIERE" ]; then
  AGE=$(( ( $(date +%s) - $(stat -c %Y "$DERNIERE") ) / 3600 ))
  TAILLE=$(stat -c %s "$DERNIERE")
  [ "$AGE" -le 26 ] && vert "dernière sauvegarde il y a ${AGE} h ($((TAILLE/1024)) Ko)" || rouge "dernière sauvegarde il y a ${AGE} h" "lancer scripts/backup.sh et vérifier le cron"
  [ "$TAILLE" -gt 1024 ] || rouge "sauvegarde suspecte ($TAILLE octets)" "scripts/backup.sh, puis scripts/test_restauration.sh"
else
  rouge "aucune sauvegarde trouvée dans $RACINE/backups" "scripts/backup.sh"
fi
# La copie HORS-SITE (2026-12-01) : une sauvegarde locale récente ne dit rien
# de Backblaze. Le bucket plein a refusé les envois sans que ce contrôle le
# voie. backup.sh écrit la date de la dernière copie réussie dans
# backups/.hors-site-ok ; on la lit ici.
# Le témoin est exigé quelle que soit la façon dont RCLONE_DEST est fourni au
# cron : en production, une sauvegarde qui ne quitte pas le VPS n'en est pas une.
TEMOIN="$RACINE/backups/.hors-site-ok"
if [ -s "$TEMOIN" ]; then
  AGE_HS=$(( ( $(date +%s) - $(cat "$TEMOIN") ) / 3600 ))
  [ "$AGE_HS" -le 26 ] && vert "dernière copie hors-site réussie il y a ${AGE_HS} h" \
    || rouge "dernière copie hors-site réussie il y a ${AGE_HS} h" "grep ERREUR /var/log/convivio-backup.log ; quota et cycle de vie Backblaze (RUNBOOK_OPS §3)"
else
  rouge "aucune copie hors-site réussie enregistrée" "RCLONE_DEST est-il donné au cron ? lancer scripts/backup.sh et lire sa sortie (RUNBOOK_OPS §3)"
fi
echo "      la restauration se vérifie avec : ./scripts/test_restauration.sh (à faire une fois par mois)"

titre "Secrets et disque"
if [ -f "$RACINE/.env" ]; then
  DROITS=$(stat -c %a "$RACINE/.env")
  [ "$DROITS" = "600" ] || [ "$DROITS" = "400" ] && vert ".env lisible par son seul propriétaire ($DROITS)" || rouge ".env en $DROITS" "chmod 600 $RACINE/.env"
fi
PLEIN=$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')
[ "$PLEIN" -lt 85 ] && vert "disque rempli à ${PLEIN} %" || rouge "disque rempli à ${PLEIN} %" "docker system prune ; vieilles sauvegardes"

titre "Conteneurs"
cd "$RACINE" 2>/dev/null && for svc in db backend frontend caddy; do
  docker compose -f docker-compose.prod.yml ps --status running --services 2>/dev/null | grep -qx "$svc" && vert "$svc tourne" || rouge "$svc ne tourne pas" "docker compose -f docker-compose.prod.yml up -d $svc"
done

printf '\n══ %d bons · %d à corriger ══\n' "$OK" "$KO"
[ "$KO" -eq 0 ]
