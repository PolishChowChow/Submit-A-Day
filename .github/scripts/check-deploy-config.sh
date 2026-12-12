#!/usr/bin/env bash
# Validates the deployment configuration before deploy.yml connects anywhere.
# Reports every problem in one run (GitHub ::error:: annotations), then exits 1 if there were any.
#
# Secrets are checked for presence and shape only: their values are never printed.
# Variables and inputs are not secret, so an invalid one is shown as-is to make it easy to fix.
#
# Reads (from the environment):
#   secrets:   TS_OAUTH_CLIENT_ID TS_OAUTH_SECRET DEPLOY_SSH_KEY DEPLOY_SSH_KNOWN_HOSTS
#   variables: DEPLOY_HOST DEPLOY_USER DEPLOY_PATH, optional DEPLOY_SSH_PORT (else taken from
#              the known_hosts entry, else 22)
#   writes:    SSH_PORT_RESOLVED to $GITHUB_ENV (the port the SSH steps use)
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

# --- SSH port (optional variable; shown when invalid) ------------------------------------------
# Set explicitly with DEPLOY_SSH_PORT, or taken from the known_hosts entry below; otherwise 22.
port_ok=true
port_explicit=false
SSH_PORT=22
if [ -n "${DEPLOY_SSH_PORT:-}" ]; then
  port_explicit=true
  if [[ ! "$DEPLOY_SSH_PORT" =~ ^[0-9]{1,5}$ ]] || (( 10#$DEPLOY_SSH_PORT < 1 || 10#$DEPLOY_SSH_PORT > 65535 )); then
    error "Variable DEPLOY_SSH_PORT='$DEPLOY_SSH_PORT' must be a port number from 1 to 65535 (or unset: the port then comes from DEPLOY_SSH_KNOWN_HOSTS, else 22)."
    port_ok=false
  else
    SSH_PORT=$((10#$DEPLOY_SSH_PORT))   # "0022" → 22
  fi
fi

# --- known_hosts must match the host and port (keys never printed) ------------------------------
# ssh names a host on port 22 "100.x.y.z" (or "[100.x.y.z]:22"), and on any other port
# "[100.x.y.z]:<port>", which is what `ssh-keyscan -p <port>` prints.
if [ -n "${DEPLOY_SSH_KNOWN_HOSTS:-}" ]; then
  # Windows line endings and ssh-keyscan's "# host SSH-2.0-…" comment lines are tolerated.
  known_hosts="$(tr -d '\r' <<<"$DEPLOY_SSH_KNOWN_HOSTS")"
  # One host name per output line, from every "<names> <key type> <key>" line ("|1|…" = hashed).
  names="$(awk '$1 !~ /^#/ && NF >= 3 && $2 ~ /^(ssh-|ecdsa-|sk-)/ { n = split($1, a, ","); for (i = 1; i <= n; i++) print a[i] }' <<<"$known_hosts")"

  if [ -z "$names" ]; then
    error "Secret DEPLOY_SSH_KNOWN_HOSTS has no host key line ('<host> <key type> <key>'). Get it with: ssh-keyscan -t ed25519 [-p <port>] ${DEPLOY_HOST:-<DEPLOY_HOST>}"
  elif $host_ok && $port_ok; then
    # Ports this file has a key for, for DEPLOY_HOST (bare name = port 22).
    ports="$(while IFS= read -r name; do
      if [ "$name" = "$DEPLOY_HOST" ]; then echo 22
      elif [[ "$name" == "[$DEPLOY_HOST]:"* ]]; then echo "${name#"[$DEPLOY_HOST]:"}"
      fi
    done <<<"$names" | sort -un)"
    hashed=false
    grep -q '^|1|' <<<"$names" && hashed=true
    # Host names present (not secret: addresses and ports only), to show what doesn't match.
    present="$(grep -v '^|1|' <<<"$names" | sort -u | paste -sd ' ' -)"

    if $port_explicit; then
      if grep -qx "$SSH_PORT" <<<"$ports" || { [ -z "$ports" ] && $hashed; }; then
        :
      elif [ -n "$ports" ]; then
        error "Secret DEPLOY_SSH_KNOWN_HOSTS has a key for $DEPLOY_HOST on port(s) $(paste -sd ',' - <<<"$ports"), but DEPLOY_SSH_PORT is $SSH_PORT. Fix DEPLOY_SSH_PORT, or run 'ssh-keyscan -t ed25519 -p $SSH_PORT $DEPLOY_HOST' and paste its output."
      else
        error "Secret DEPLOY_SSH_KNOWN_HOSTS has no key for $DEPLOY_HOST (found entries for: ${present:-hashed names only}). Run 'ssh-keyscan -t ed25519 -p $SSH_PORT $DEPLOY_HOST' and paste its output."
      fi
    else
      count="$(grep -c . <<<"$ports")"
      if [ "$count" = 0 ]; then
        if ! $hashed; then
          error "Secret DEPLOY_SSH_KNOWN_HOSTS has no key for $DEPLOY_HOST (found entries for: $present). Run 'ssh-keyscan -t ed25519 [-p <port>] $DEPLOY_HOST' and paste its output."
        fi
      elif grep -qx 22 <<<"$ports"; then
        SSH_PORT=22
      elif [ "$count" = 1 ]; then
        SSH_PORT="$ports"
        echo "::notice::Using SSH port $SSH_PORT from the DEPLOY_SSH_KNOWN_HOSTS entry (set DEPLOY_SSH_PORT to make it explicit)."
      else
        error "Secret DEPLOY_SSH_KNOWN_HOSTS has keys for $DEPLOY_HOST on several ports ($(paste -sd ',' - <<<"$ports")): set DEPLOY_SSH_PORT to the one to use."
      fi
    fi
  fi
fi

# The resolved port, for the SSH steps of deploy.yml.
if [ -n "${GITHUB_ENV:-}" ]; then
  echo "SSH_PORT_RESOLVED=$SSH_PORT" >> "$GITHUB_ENV"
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
