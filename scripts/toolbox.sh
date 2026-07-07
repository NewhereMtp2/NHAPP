#!/usr/bin/env bash
# scripts/toolbox.sh — interactive ops "store" for the NewHere staging stack.
#
# A menu of common ops actions (logs, ps, restart, redeploy, re-seed, SSH shell…) run against the
# staging VPS. No dependency: uses `fzf` for the menu if present, else bash's built-in `select`.
#
# Extend it: add a `cmd_<name>` function, then one "Label|cmd_<name>" line to the ACTIONS array.
#
# Config (override via env): NEWHERE_SSH_KEY, NEWHERE_SSH_USER. The host is read from the staging
# inventory so there is a single source of truth.
#
#   make toolbox            # or: bash scripts/toolbox.sh
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KEY="${NEWHERE_SSH_KEY:-$HOME/.ssh/id_newhere_vm}"
SSH_USER="${NEWHERE_SSH_USER:-newhere}"
HOST="$(grep -E '^staging ' "$REPO/infra/inventory/staging.ini" 2>/dev/null \
  | grep -oE 'ansible_host=[^ ]+' | cut -d= -f2)"

# Compose invocation on the VPS (.env is 0600 → sudo). Kept in one place.
DC='cd /opt/newhere/infra && sudo docker compose --env-file .env -f compose.prod.yml'
SERVICES=(backend traefik postgres auth minio mailpit qdrant tei-embeddings tei-reranker frontend)

SSH_BASE=(ssh -i "$KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new)
run() { "${SSH_BASE[@]}" "$SSH_USER@$HOST" "$1"; }          # capture-friendly
run_tty() { "${SSH_BASE[@]}" -t "$SSH_USER@$HOST" "${1:-}"; }  # streaming / interactive (Ctrl-C ok)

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

# --- Actions -----------------------------------------------------------------------------------
cmd_logs() {           # live tail of a service (choose which)
  local svc; svc="$(pick 'service' "${SERVICES[@]}")" || return 0
  [ -z "$svc" ] && return 0
  echo "→ tail $svc (Ctrl-C pour revenir au menu)"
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
  run "$DC restart $svc"
}

cmd_health() {         # public API health
  curl -fsS https://api.staging.newhere.fr/health && echo || echo "API injoignable"
}

cmd_ssh() { echo "→ shell sur le VPS (exit pour revenir)"; run_tty; }  # interactive login shell

cmd_redeploy() {       # rebuild + restart the stack (from the control machine)
  ( cd "$REPO/infra" && ansible-playbook -i inventory/staging.ini playbooks/deploy.yml \
      -e @secrets/staging.vault.yml --vault-password-file secrets/staging.vault-pass \
      --ssh-extra-args='-o IdentitiesOnly=yes' )
}

cmd_seed() {           # re-run the demo seed (idempotent)
  ( cd "$REPO/infra" && ansible-playbook -i inventory/staging.ini playbooks/seed-demo.yml \
      -e @secrets/staging.vault.yml --vault-password-file secrets/staging.vault-pass \
      --ssh-extra-args='-o IdentitiesOnly=yes' )
}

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
)

main() {
  [ -x "$KEY" ] || [ -f "$KEY" ] || { echo "Clé SSH introuvable: $KEY (override: NEWHERE_SSH_KEY)"; exit 1; }
  [ -n "$HOST" ] || { echo "ansible_host introuvable dans infra/inventory/staging.ini"; exit 1; }
  echo "NewHere toolbox — cible: $SSH_USER@$HOST"
  local labels=() a
  for a in "${ACTIONS[@]}"; do labels+=("${a%%|*}"); done
  labels+=("Quitter")
  while true; do
    local choice; choice="$(pick 'toolbox' "${labels[@]}")" || exit 0
    { [ -z "$choice" ] || [ "$choice" = "Quitter" ]; } && exit 0
    for a in "${ACTIONS[@]}"; do
      [ "${a%%|*}" = "$choice" ] && { "${a##*|}"; break; }
    done
    echo; read -rp "↵ pour revenir au menu…" _ || exit 0
  done
}

main "$@"
