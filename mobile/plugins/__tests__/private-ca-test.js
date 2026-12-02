const { describe, expect, it } = require('@jest/globals');

const { buildNetworkSecurityConfig, readCertificate, resourceName } = require('../private-ca');

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';

describe('buildNetworkSecurityConfig', () => {
  const release = buildNetworkSecurityConfig({
    domains: ['vps-enchanted-forrest.com'],
    certificates: ['private_ca_0'],
    allowCleartext: false,
  });

  it('trusts the private CA only for the listed domains (and their subdomains)', () => {
    expect(release).toContain(
      '<domain includeSubdomains="true">vps-enchanted-forrest.com</domain>'
    );
    expect(release).toContain('<certificates src="@raw/private_ca_0" />');
    // Still trusts the public CAs for that domain, e.g. if it later moves to Let's Encrypt.
    expect(release).toMatch(
      /<domain-config[\s\S]*<certificates src="system" \/>[\s\S]*<\/domain-config>/
    );
  });

  it('leaves every other host on the system CAs only, and HTTPS-only in release', () => {
    expect(release).not.toContain('src="user"');
    expect(release).toMatch(/<base-config cleartextTrafficPermitted="false">/);
    // The private CA appears once: inside the domain-config, never in base-config.
    expect(release.match(/@raw\/private_ca_0/g)).toHaveLength(1);
    expect(release.split('<domain-config')[0]).not.toContain('@raw/');
  });

  it('allows plain HTTP in debug builds, which load JavaScript from Metro over http', () => {
    const debug = buildNetworkSecurityConfig({
      domains: ['vps-enchanted-forrest.com'],
      certificates: ['private_ca_0'],
      allowCleartext: true,
    });
    expect(debug).toMatch(/<base-config cleartextTrafficPermitted="true">/);
    expect(debug).toContain('<certificates src="@raw/private_ca_0" />');
  });

  it('escapes domain names into valid XML', () => {
    expect(() =>
      buildNetworkSecurityConfig({
        domains: ['bad<host'],
        certificates: ['x'],
        allowCleartext: false,
      })
    ).toThrow('not a valid domain');
  });
});

describe('readCertificate', () => {
  const fs = { existsSync: () => true, readFileSync: () => PEM };

  it('accepts a PEM certificate', () => {
    expect(readCertificate('certs/root.pem', fs)).toBe(PEM);
  });

  it('refuses a missing file with a hint where to put it', () => {
    expect(() => readCertificate('certs/root.pem', { ...fs, existsSync: () => false })).toThrow(
      /not found.*certs\/root\.pem/
    );
  });

  it('refuses anything that is not a certificate', () => {
    expect(() => readCertificate('x.pem', { ...fs, readFileSync: () => 'hello' })).toThrow(
      'is not a PEM certificate'
    );
  });

  it('refuses a file containing a private key, so a key never ends up inside the app', () => {
    const withKey = PEM + '-----BEGIN PRIVATE KEY-----\nAAA\n-----END PRIVATE KEY-----\n';
    expect(() => readCertificate('x.pem', { ...fs, readFileSync: () => withKey })).toThrow(
      'contains a private key'
    );
  });
});

describe('resourceName', () => {
  it('gives Android-safe raw resource names', () => {
    expect(resourceName(0)).toBe('private_ca_0');
    expect(resourceName(2)).toBe('private_ca_2');
  });
});
