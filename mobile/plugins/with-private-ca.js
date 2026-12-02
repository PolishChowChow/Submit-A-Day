/**
 * Expo config plugin: lets the Android app trust a private certificate authority, for given
 * domains only. Android apps ignore user-installed CAs, so a server with a certificate from your
 * own PKI fails in the app even when the phone's browser accepts it.
 *
 * app.json:
 *   ["./plugins/with-private-ca", {
 *     "domains": ["vps-enchanted-forrest.com"],
 *     "certificates": ["./certs/root-ca.pem"]
 *   }]
 *
 * At prebuild it copies each certificate to android/app/src/main/res/raw/, writes
 * res/xml/network_security_config.xml (main: HTTPS only; debug: also plain HTTP, for Metro) and
 * points the manifest at it. The certificate files are git-ignored (*.pem): each machine that
 * builds the app needs its own copy in certs/. Never put a private key there.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const { buildNetworkSecurityConfig, readCertificate, resourceName } = require('./private-ca');

const CONFIG_NAME = 'network_security_config';

function withPrivateCa(config, { domains = [], certificates = [] } = {}) {
  if (domains.length === 0 || certificates.length === 0) {
    throw new Error('with-private-ca: set both "domains" and "certificates" in app.json');
  }

  config = withDangerousMod(config, [
    'android',
    (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const appSrc = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src');
      const names = certificates.map((_, index) => resourceName(index));

      const rawDir = path.join(appSrc, 'main', 'res', 'raw');
      fs.mkdirSync(rawDir, { recursive: true });
      certificates.forEach((file, index) => {
        const pem = readCertificate(path.resolve(projectRoot, file));
        fs.writeFileSync(path.join(rawDir, `${names[index]}.pem`), pem);
      });

      // Debug resources override main ones with the same name, so only debug allows plain HTTP.
      for (const [variant, allowCleartext] of [
        ['main', false],
        ['debug', true],
      ]) {
        const xmlDir = path.join(appSrc, variant, 'res', 'xml');
        fs.mkdirSync(xmlDir, { recursive: true });
        fs.writeFileSync(
          path.join(xmlDir, `${CONFIG_NAME}.xml`),
          buildNetworkSecurityConfig({ domains, certificates: names, allowCleartext })
        );
      }
      return cfg;
    },
  ]);

  return withAndroidManifest(config, (cfg) => {
    const application = cfg.modResults.manifest.application?.[0];
    if (!application) throw new Error('with-private-ca: AndroidManifest has no <application>');
    application.$['android:networkSecurityConfig'] = `@xml/${CONFIG_NAME}`;
    return cfg;
  });
}

module.exports = withPrivateCa;
