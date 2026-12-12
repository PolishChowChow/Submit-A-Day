#!/usr/bin/env bash
# Validates the deployment configuration before deploy.yml connects anywhere.
# Reports every problem in one run (GitHub ::error:: annotations), then exits 1 if there were any.
#
# Secrets are checked for presence and shape only: their values are never printed.
# Variables and inputs are not secret, so an invalid one is shown as-is to make it easy to fix.
#
# Reads (from the environment):
#   secrets:   TS_OAUTH_CLIENT_ID TS_OAUTH_SECRET DEPLOY_SSH_KEY DEPLOY_SSH_KNOWN_HOSTS
#   variables: DEPLOY_HOST DEPLOY_USER DEPLOY_PATH, optional DEPLOY_SSH_PORT (default 22)
#   inputs:    SERVICE IMAGE
set -uo pipefail

errors=0
error() {
  echo "::error::$*"
  errors=$((errors + 1))
}
warning() { echo "::warning::$*"; }

SECRETS_WHERE='Settings → Environments → production → Environment secrets'
VARS_WHERE='Settings → Environments → production → Environment variables'

# --- Secrets: set? (values never printed) ------------------------------------------------------
for name in TS_OAUTH_CLIENT_ID TS_OAUTH_SECRET DEPLOY_SSH_KEY DEPLOY_SSH_KNOWN_HOSTS; do
  if [ -z "${!name:-}" ]; then
    error "Secret $name is not set ($SECRETS_WHERE)."
  fi
done

# --- Secrets: right shape? ---------------------------------------------------------------------
if [ -n "${TS_OAUTH_SECRET:-}" ] && [[ "$TS_OAUTH_SECRET" != tskey-client-* ]]; then
  error "Secret TS_OAUTH_SECRET is not a Tailscale OAuth client secret (those start with 'tskey-client-'). An auth key ('tskey-auth-') or API key won't work here."
fi

if [ -n "${DEPLOY_SSH_KEY:-}" ]; then
  if ! grep -Eq -- '-----BEGIN [A-Z ]*PRIVATE KEY-----' <<<"$DEPLOY_SSH_KEY" ||
     ! grep -Eq -- '-----END [A-Z ]*PRIVATE KEY-----' <<<"$DEPLOY_SSH_KEY"; then
    if grep -Eq '^(ssh-|ecdsa-)' <<<"$DEPLOY_SSH_KEY"; then
      error "Secret DEPLOY_SSH_KEY holds a public key. Paste the private key file (deploy_key, not deploy_key.pub)."
    else
      error "Secret DEPLOY_SSH_KEY is not a private key: it must contain the whole file, including the '-----BEGIN … PRIVATE KEY-----' and '-----END … PRIVATE KEY-----' lines."
    fi
  else
    # Passphrase-protected? Old PEM keys say ENCRYPTED in a header. New OpenSSH keys hide it in the
    # base64 body: "openssh-key-v1" followed by the cipher name, which is "none" when unprotected.
    encrypted=false
    if grep -q 'ENCRYPTED' <<<"$DEPLOY_SSH_KEY"; then
      encrypted=true
    elif grep -q -- '-----BEGIN OPENSSH PRIVATE KEY-----' <<<"$DEPLOY_SSH_KEY"; then
      header="$(sed '/-----/d' <<<"$DEPLOY_SSH_KEY" | tr -d ' \r\n' | base64 -d 2>/dev/null | head -c 48 | tr -c '[:alnum:]-' ' ')"
      if grep -q 'openssh-key-v1' <<<"$header" && ! grep -qw 'none' <<<"$header"; then
        encrypted=true
      fi
    fi
    if $encrypted; then
      error "Secret DEPLOY_SSH_KEY is protected by a passphrase; CI can't type it. Generate the deploy key with: ssh-keygen -t ed25519 -f deploy_key -N \"\""
    fi
  fi
fi

# --- Variables: set and valid? (shown when invalid) --------------------------------------------
for name in DEPLOY_HOST DEPLOY_USER DEPLOY_PATH; do
  if [ -z "${!name:-}" ]; then
    error "Variable $name is not set ($VARS_WHERE)."
  fi
done

host_ok=false
if [ -n "${DEPLOY_HOST:-}" ]; then
  # Tailscale addresses: 100.64.0.0/10 = 100.64.0.0 – 100.127.255.255.
  if [[ "$DEPLOY_HOST" =~ ^100\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] &&
     (( BASH_REMATCH[1] >= 64 && BASH_REMATCH[1] <= 127 &&
        BASH_REMATCH[2] <= 255 && BASH_REMATCH[3] <= 255 )); then
    host_ok=true
  else
    error "Variable DEPLOY_HOST='$DEPLOY_HOST' is not a Tailscale address (100.64.0.0 – 100.127.255.255). Use the server's address from 'tailscale ip -4'."
  fi
fi

if [ -n "${DEPLOY_USER:-}" ]; then
  if [[ ! "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]]; then
    error "Variable DEPLOY_USER='$DEPLOY_USER' is not a valid Linux user name (lower-case letters, digits, '_' or '-')."
  elif [ "$DEPLOY_USER" = root ]; then
    warning "Variable DEPLOY_USER=root: prefer a dedicated user in the docker group."
  fi
fi

if [ -n "${DEPLOY_PATH:-}" ]; then
  if [[ ! "$DEPLOY_PATH" =~ ^/[A-Za-z0-9._/-]+$ ]] || [ "$DEPLOY_PATH" = / ]; then
    error "Variable DEPLOY_PATH='$DEPLOY_PATH' must be an absolute folder path such as /srv/submit-a-day (letters, digits, '.', '_', '-', '/'; no spaces)."
  fi
fi

# --- SSH port (optional variable, default 22; shown when invalid) ------------------------------
port_ok=true
SSH_PORT="${DEPLOY_SSH_PORT:-22}"
if [[ ! "$SSH_PORT" =~ ^[0-9]{1,5}$ ]] || (( 10#$SSH_PORT < 1 || 10#$SSH_PORT > 65535 )); then
  error "Variable DEPLOY_SSH_PORT='$SSH_PORT' must be a port number from 1 to 65535 (leave it unset for 22)."
  port_ok=false
else
  SSH_PORT=$((10#$SSH_PORT))   # "0022" → 22
fi

# --- known_hosts must match the host and port (value never printed) -----------------------------
# ssh names a host on port 22 "100.x.y.z" (or "[100.x.y.z]:22"), and on any other port
# "[100.x.y.z]:<port>" — which is what `ssh-keyscan -p <port>` prints.
if [ -n "${DEPLOY_SSH_KNOWN_HOSTS:-}" ]; then
  if [ "$SSH_PORT" = 22 ]; then keyscan="ssh-keyscan -t ed25519 ${DEPLOY_HOST:-<DEPLOY_HOST>}"
  else keyscan="ssh-keyscan -t ed25519 -p $SSH_PORT ${DEPLOY_HOST:-<DEPLOY_HOST>}"; fi

  if ! awk 'NF >= 3 && $2 ~ /^(ssh-|ecdsa-)/ { found = 1 } END { exit !found }' <<<"$DEPLOY_SSH_KNOWN_HOSTS"; then
    error "Secret DEPLOY_SSH_KNOWN_HOSTS has no host key line ('<host> <key type> <key>'). Get it with: $keyscan"
  elif $host_ok && $port_ok; then
    # Prints: "match" (key for this host+port), "hashed" (unreadable names, accepted),
    # "port:<n>" (key for this host but another port), or "none".
    result="$(awk -v h="$DEPLOY_HOST" -v p="$SSH_PORT" '
      $1 ~ /^\|1\|/ { hashed = 1; next }
      {
        n = split($1, names, ",")
        for (i = 1; i <= n; i++) {
          name = names[i]
          if ((p == 22 && (name == h || name == "[" h "]:22")) || name == "[" h "]:" p) match_ = 1
          else if (name == h) other = 22
          else if (index(name, "[" h "]:") == 1) other = substr(name, length(h) + 4)
        }
      }
      END { if (match_) print "match"; else if (hashed) print "hashed"; else if (other != "") print "port:" other; else print "none" }
    ' <<<"$DEPLOY_SSH_KNOWN_HOSTS")"
    case "$result" in
      match | hashed) ;;
      port:*)
        error "Secret DEPLOY_SSH_KNOWN_HOSTS has a key for $DEPLOY_HOST on port ${result#port:}, but DEPLOY_SSH_PORT is $SSH_PORT. Run '$keyscan' and paste its output (or fix DEPLOY_SSH_PORT)." ;;
      *)
        error "Secret DEPLOY_SSH_KNOWN_HOSTS has no key for DEPLOY_HOST=$DEPLOY_HOST. Run '$keyscan' and paste its output." ;;
    esac
  fi
fi

# --- Inputs from the calling workflow (shown when invalid) --------------------------------------
case "${SERVICE:-}" in
  api | web) ;;
  *) error "Input service='${SERVICE:-}' must be 'api' or 'web'." ;;
esac

if [[ ! "${IMAGE:-}" =~ ^[a-z0-9.-]+(:[0-9]+)?/[a-z0-9._/-]+:[A-Za-z0-9._-]+$ ]]; then
  error "Input image='${IMAGE:-}' is not a full image reference like ghcr.io/<owner>/<name>:sha-<commit>."
fi

# --- Result ------------------------------------------------------------------------------------
if [ "$errors" -gt 0 ]; then
  echo "::error::Deployment configuration has $errors problem(s); nothing was deployed. See the messages above."
  exit 1
fi
echo "Deployment configuration OK: service=$SERVICE host=$DEPLOY_HOST port=$SSH_PORT user=$DEPLOY_USER path=$DEPLOY_PATH image=$IMAGE"
