/// <reference types="node" />
// Reads files from public/ with Node (Jest runs in Node), so this test needs Node's types.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The web app's public/ folder: copied as-is into the web build by `expo export -p web`. */
const PUBLIC = join(__dirname, '..', '..', '..', '..', 'public');

type ManifestIcon = { src: string; sizes: string; type: string; purpose?: string };
type Manifest = {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: ManifestIcon[];
};

const manifest = JSON.parse(readFileSync(join(PUBLIC, 'manifest.webmanifest'), 'utf8')) as Manifest;
const indexHtml = readFileSync(join(PUBLIC, 'index.html'), 'utf8');

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string) {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('web app manifest', () => {
  it('has what browsers need to install the app', () => {
    expect(manifest.name).toBe('Submit-A-Day');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12); // fits under a home-screen icon
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('lists 192px and 512px icons, plus a maskable one (Android crops it to its own shape)', () => {
    const any = manifest.icons.filter((icon) => (icon.purpose ?? 'any') === 'any');
    expect(any.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(
      manifest.icons.some((icon) => icon.purpose === 'maskable' && icon.sizes === '512x512')
    ).toBe(true);
  });

  it.each(manifest.icons.map((icon) => [icon.src, icon] as const))(
    'icon %s exists and really is the size it claims',
    (_src, icon) => {
      const file = join(PUBLIC, icon.src);
      expect(existsSync(file)).toBe(true);
      expect(icon.type).toBe('image/png');
      const [width, height] = icon.sizes.split('x').map(Number);
      expect(pngSize(file)).toEqual({ width, height });
    }
  );
});

describe('index.html', () => {
  it('links the manifest and the iOS home-screen icon', () => {
    expect(indexHtml).toContain('<link rel="manifest" href="/manifest.webmanifest"');
    const appleIcon = indexHtml.match(/<link rel="apple-touch-icon" href="([^"]+)"/)?.[1];
    expect(appleIcon).toBeDefined();
    expect(pngSize(join(PUBLIC, appleIcon!))).toEqual({ width: 180, height: 180 });
  });

  it('keeps the placeholders Expo fills in, each exactly once and in place', () => {
    // Expo replaces only the FIRST match: a second one (e.g. in a comment) would steal it.
    for (const placeholder of ['%LANG_ISO_CODE%', '%WEB_TITLE%']) {
      expect(indexHtml.split(placeholder)).toHaveLength(2);
    }
    expect(indexHtml).toContain('<html lang="%LANG_ISO_CODE%">');
    expect(indexHtml).toContain('<title>%WEB_TITLE%</title>');
    expect(indexHtml).toContain('<div id="root"></div>');
  });

  it('colors the browser bar in light and dark mode', () => {
    expect(indexHtml).toMatch(
      /name="theme-color" content="#[0-9a-fA-F]{6}" media="\(prefers-color-scheme: light\)"/
    );
    expect(indexHtml).toMatch(
      /name="theme-color" content="#[0-9a-fA-F]{6}" media="\(prefers-color-scheme: dark\)"/
    );
  });
});
