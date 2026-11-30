# certs/

Public CA certificates the Android app trusts, for the domains listed in `app.json` →
`plugins` → `./plugins/with-private-ca` only.

- `root-ca.pem`: currently the **intermediate** CA "PolishChowChow Lab Intermediate CA" (expires
  2031-10-15), which signs `*.vps-enchanted-forrest.com`. Android accepts an intermediate as the
  trust anchor, so the app trusts only what it signs, even if the server leaves it out of the
  chain. If the intermediate is replaced, put the new one here (or the root CA, which outlives
  it) and rebuild. PEM, starts with `-----BEGIN CERTIFICATE-----`.

Not committed: `*.pem` is git-ignored, so every machine that builds the app (including EAS Build)
needs its own copy here. Without it, prebuild stops with "certificate not found".

Only public certificates go here, never a private key: the plugin refuses a file that contains one.
They're compiled into the app, so after changing a file here run `npx expo prebuild -p android`
and rebuild the app.
