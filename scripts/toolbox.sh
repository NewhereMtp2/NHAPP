#!/usr/bin/env bash
# scripts/toolbox.sh — interactive, ENV-aware ops "store" for the NewHere stack.
#
# Pick an environment FIRST (staging | production | local), then a menu of common ops actions
# (tail logs, ps, restart, redeploy, re-seed, SSH shell…) runs against THAT env. Host/user come
# from infra/inventory/<env>.ini; ansible actions use secrets/<env>.vault{.yml,-pass}. Destructive
# actions on production ask for confirmation. No dependency: fzf if present, else bash `select`.
#
# Extend it: add a `cmd_<name>` function, then one "Label|cmd_<name>" line to the ACTIONS array.
#
#   make toolbox                 # prompts for the environment
#   make toolbox ENV=staging     # skip the prompt
#   ENV=staging bash scripts/toolbox.sh
#
# Overrides via env: NEWHERE_SSH_KEY, NEWHERE_SSH_USER.
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KEY="${NEWHERE_SSH_KEY:-$HOME/.ssh/id_newhere_vm}"

# Compose invocation on the host (.env is 0600 → sudo). Same across envs (all use compose.prod.yml).
DC='cd /opt/newhere/infra && sudo docker compose --env-file .env -f compose.prod.yml'
SERVICES=(backend traefik postgres auth minio mailpit qdrant tei-embeddings tei-reranker frontend)
ENVS=(staging production local)

SSH_BASE=(ssh -i "$KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new)

# Ctrl-C stops the current action (e.g. `logs -f`) and returns to the menu instead of quitting.
trap ':' INT

# pick "prompt" item... → echo the chosen item (fzf if available, else `select`).
pick() {
  local prompt="$1"; shift
  if command -v fzf >/dev/null 2>&1; then
    printf '%s\n' "$@" | fzf --prompt="$prompt> " --height=45% --reverse
  else
    local choice PS3="$prompt (numéro) > "
    select choice in "$@"; do
      [ -n "${choice:-}" ] && { echo "$choice"; return 0; }
    done
  fi
}

# Resolve everything env-specific into globals: HOST, SSH_USER, INV, VAULT, VAULT_PASS, API_URL.
select_env() {
  [ -n "${ENV:-}" ] || ENV="$(pick 'environnement' "${ENVS[@]}")"
  [ -n "${ENV:-}" ] || exit 0
  INV="$REPO/infra/inventory/$ENV.ini"
  [ -f "$INV" ] || { echo "Inventaire absent: $INV"; exit 1; }
  HOST="$(grep -oE 'ansible_host=[^ ]+' "$INV" | head -1 | cut -d= -f2)"
  local inv_user; inv_user="$(grep -oE 'ansible_user=[^ ]+' "$INV" | head -1 | cut -d= -f2)"
  SSH_USER="${NEWHERE_SSH_USER:-${inv_user:-newhere}}"
  VAULT="$REPO/infra/secrets/$ENV.vault.yml"
  VAULT_PASS="$REPO/infra/secrets/$ENV.vault-pass"
  case "$ENV" in
    staging) API_URL="https://api.staging.newhere.fr" ;;
    production) API_URL="https://api.newhere.fr" ;;
    *) API_URL="" ;;
  esac
  case "$HOST" in
    "" | REPLACE* | *_IP)
      echo "⚠  '$ENV' n'a pas d'hôte configuré (ansible_host=$HOST dans $INV)."
      exit 1 ;;
  esac
}

run() { "${SSH_BASE[@]}" "$SSH_USER@$HOST" "$1"; }              # capture-friendly
run_tty() { "${SSH_BASE[@]}" -t "$SSH_USER@$HOST" "${1:-}"; }   # streaming / interactive (Ctrl-C ok)

# Guard destructive actions on production (type "oui" to proceed).
confirm_prod() {
  [ "$ENV" != "production" ] && return 0
  local ans
  read -rp "⚠  Action sur PRODUCTION. Confirmer ? tape 'oui' : " ans
  [ "$ans" = "oui" ]
}

require_vault() {
  [ -f "$VAULT" ] && [ -f "$VAULT_PASS" ] && return 0
  echo "Pas de vault configuré pour '$ENV' (attendu: $VAULT + $VAULT_PASS)."
  return 1
}

# --- Actions -----------------------------------------------------------------------------------
cmd_logs() {           # live tail of a service (choose which)
  local svc; svc="$(pick 'service' "${SERVICES[@]}")" || return 0
  [ -z "$svc" ] && return 0
  echo "→ tail $svc @ $ENV (Ctrl-C pour revenir au menu)"
  run_tty "$DC logs -f --tail 100 $svc"
}

cmd_ps() { run "$DC ps"; }   # container states

cmd_errors() {         # recent errors/warnings in the backend JSON logs
  run "$DC logs --tail 800 backend | grep -iE '\"level\": \"(error|warning)\"' \
    || echo '(aucune erreur/warning dans les 800 dernières lignes)'"
}

cmd_restart() {        # restart a service
  local svc; svc="$(pick 'redémarrer' "${SERVICES[@]}")" || return 0
  [ -z "$svc" ] && return 0
  confirm_prod || { echo "annulé."; return 0; }
  run "$DC restart $svc"
}

cmd_health() {         # public API health
  [ -z "$API_URL" ] && { echo "Pas d'URL API connue pour '$ENV'."; return 0; }
  curl -fsS "$API_URL/health" && echo || echo "API injoignable ($API_URL)"
}

cmd_ssh() { echo "→ shell sur $ENV ($HOST), exit pour revenir"; run_tty; }  # interactive login shell

cmd_redeploy() {       # rebuild + restart the stack (from the control machine)
  require_vault || return 0
  confirm_prod || { echo "annulé."; return 0; }
  ( cd "$REPO/infra" && ansible-playbook -i "inventory/$ENV.ini" playbooks/deploy.yml \
      -e @"secrets/$ENV.vault.yml" --vault-password-file "secrets/$ENV.vault-pass" \
      --ssh-extra-args='-o IdentitiesOnly=yes' )
}

cmd_seed() {           # re-run the demo seed (idempotent)
  require_vault || return 0
  confirm_prod || { echo "annulé."; return 0; }
  ( cd "$REPO/infra" && ansible-playbook -i "inventory/$ENV.ini" playbooks/seed-demo.yml \
      -e @"secrets/$ENV.vault.yml" --vault-password-file "secrets/$ENV.vault-pass" \
      --ssh-extra-args='-o IdentitiesOnly=yes' )
}

cmd_switch_env() { ENV=""; select_env; }   # change the target environment

# --- Registry (the "store"): "Label|function" -------------------------------------------------
ACTIONS=(
  "Tail logs d'un service|cmd_logs"
  "État des conteneurs (ps)|cmd_ps"
  "Erreurs / warnings récents (backend)|cmd_errors"
  "Redémarrer un service|cmd_restart"
  "Health API|cmd_health"
  "Redéployer (deploy.yml)|cmd_redeploy"
  "Re-seed démo (seed-demo.yml)|cmd_seed"
  "Shell SSH sur le VPS|cmd_ssh"
  "Changer d'environnement|cmd_switch_env"
)

main() {
  [ -f "$KEY" ] || { echo "Clé SSH introuvable: $KEY (override: NEWHERE_SSH_KEY)"; exit 1; }
  select_env
  local labels=() a
  for a in "${ACTIONS[@]}"; do labels+=("${a%%|*}"); done
  labels+=("Quitter")
  while true; do
    echo "── NewHere toolbox · env=$ENV ($SSH_USER@$HOST) ──"
    local choice; choice="$(pick 'action' "${labels[@]}")" || exit 0
    { [ -z "$choice" ] || [ "$choice" = "Quitter" ]; } && exit 0
    for a in "${ACTIONS[@]}"; do
      [ "${a%%|*}" = "$choice" ] && { "${a##*|}"; break; }
    done
    echo; read -rp "↵ pour revenir au menu…" _ || exit 0
  done
}

main "$@"
