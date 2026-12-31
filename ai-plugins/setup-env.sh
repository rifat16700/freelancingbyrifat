#!/usr/bin/env bash
# ai-plugins/setup-env.sh
# Interactive masked setup for macOS / Linux.
# Tests your key against GET <STORE_URL>/api/agent/me before saving to ~/.store-agent.env (chmod 600).
# Keeps your API key completely out of AI chat transcripts and git files.

set -euo pipefail

DEFAULT_STORE_URL="__DEFAULT_STORE_URL__"
if [[ "$DEFAULT_STORE_URL" == "__DEFAULT_STORE_URL__" ]]; then
  DEFAULT_STORE_URL=""
fi

echo ""
echo "=== Store AI Agent — Secure Local Setup (macOS / Linux) ==="
echo "Your API key will be hidden and saved only to ~/.store-agent.env (chmod 600)."
echo ""

if [[ -n "$DEFAULT_STORE_URL" ]]; then
  read -r -p "Store URL [$DEFAULT_STORE_URL]: " INPUT_URL
  STORE_URL="${INPUT_URL:-$DEFAULT_STORE_URL}"
else
  read -r -p "Store URL (e.g. https://your-store.com): " STORE_URL
fi
STORE_URL="${STORE_URL%/}"

if [[ ! "$STORE_URL" =~ ^https?:// ]]; then
  echo "ERROR: Please enter a valid http(s):// store URL."
  exit 1
fi

read -r -s -p "Paste AGENT_API_KEY (input hidden): " API_KEY
echo ""

if [[ -z "$API_KEY" ]]; then
  echo "ERROR: API key cannot be empty."
  exit 1
fi

echo "Testing connection to ${STORE_URL}/api/agent/me ..."
HTTP_CODE=$(curl -sS -o /tmp/store_agent_verify.json -w "%{http_code}" \
  -H "Authorization: Bearer ${API_KEY}" \
  "${STORE_URL}/api/agent/me" || echo "000")

if [[ "$HTTP_CODE" != "200" ]]; then
  echo "ERROR: Verification failed (HTTP ${HTTP_CODE}). Credentials were NOT saved."
  cat /tmp/store_agent_verify.json 2>/dev/null || true
  rm -f /tmp/store_agent_verify.json
  echo ""
  exit 1
fi

rm -f /tmp/store_agent_verify.json

ENV_FILE="${HOME}/.store-agent.env"
umask 077
cat > "$ENV_FILE" <<EOF
export STORE_URL="${STORE_URL}"
export STORE_AGENT_API_KEY="${API_KEY}"
EOF
chmod 600 "$ENV_FILE"

echo ""
echo "SUCCESS! Saved to ${ENV_FILE} (mode 600)."
echo "Add this line to ~/.bashrc or ~/.zshrc so all CLIs load it automatically:"
echo "  source ~/.store-agent.env"
echo ""
