#!/usr/bin/env bash
# Lightweight secret scan for local/pre-commit use. CI uses gitleaks (.github/workflows).
# Scans tracked files for obvious credential patterns; the committed .env.example is allowed.
set -euo pipefail
cd "$(dirname "$0")/.."

patterns=(
  'sk_live_[0-9a-zA-Z]+'
  'sk_test_[0-9a-zA-Z]{16,}'
  'AKIA[0-9A-Z]{16}'
  'AIza[0-9A-Za-z_-]{35}'
  'xkeysib-[0-9a-f]{16,}'
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
)

found=0
files=$(git ls-files | grep -vE '(^|/)(\.env\.example|scripts/secret-scan\.sh)$' || true)
for pat in "${patterns[@]}"; do
  if matches=$(printf '%s\n' "$files" | xargs -r grep -nEI "$pat" 2>/dev/null); then
    echo "Potential secret (pattern: $pat):"
    echo "$matches"
    found=1
  fi
done

if [ "$found" -ne 0 ]; then
  echo "secret-scan: FAILED — remove secrets and use .env / Ansible Vault (ADR-033)."
  exit 1
fi
echo "secret-scan: OK"
