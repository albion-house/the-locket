import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const iconSpecs = Object.freeze([
  { path: 'assets/icon.png', size: 512 },
  { path: 'assets/icon-192.png', size: 192 },
  { path: 'apple-touch-icon.png', size: 180 },
  { path: 'apple-touch-icon-167x167.png', size: 167 },
  { path: 'apple-touch-icon-152x152.png', size: 152 },
  { path: 'apple-touch-icon-120x120.png', size: 120 },
  { path: 'favicon-32.png', size: 32 }
]);

export function pngInfo(bytes) {
  if (!bytes.subarray(0, 8).equals(signature) || bytes.length < 33 ||
      bytes.toString('ascii', 12, 16) !== 'IHDR')
    throw new Error('Expected a PNG icon with an IHDR chunk.');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    depth: bytes[24],
    colorType: bytes[25]
  };
}

function resize(input, destination, size) {
  // Keep all home-screen icons opaque, square and color-consistent. Swift/Apple
  // clients then do not need to guess how to flatten a transparent source.
  const result = spawnSync('magick', [
    resolve(input), '-auto-orient', '-colorspace', 'sRGB',
    '-background', '#142759', '-alpha', 'remove', '-alpha', 'off',
    '-filter', 'Lanczos', '-resize', size + 'x' + size,
    '-gravity', 'center', '-extent', size + 'x' + size,
    '-strip', '-depth', '8', '-define', 'png:color-type=2',
    '-define', 'png:exclude-chunks=date,time', destination
  ], { encoding: 'utf8' });
  if (result.error?.code === 'ENOENT')
    throw new Error('ImageMagick 7 (magick) is needed to build the Home Screen icons.');
  if (result.error || result.status !== 0)
    throw new Error('Could not produce Home Screen icon: ' + (result.error?.message || result.stderr));
  const info = pngInfo(readFileSync(destination));
  if (info.width !== size || info.height !== size || info.depth !== 8 || info.colorType !== 2)
    throw new Error('Unexpected dimensions/color for Home Screen icon: ' + destination);
}

export function buildHomeScreenIcons(source, dist) {
  const info = pngInfo(readFileSync(source));
  if (info.width !== info.height || info.width < 192)
    throw new Error('Use a square PNG of at least 192×192 pixels for the Home Screen icon.');

  for (const { path, size } of iconSpecs)
    resize(source, join(dist, path), size);

  // A content-dependent URL gives Safari a fresh cache key when the owner
  // chooses a different cat, while retaining conventional root fallback paths.
  const version = createHash('sha256').update(readFileSync(join(dist, 'assets/icon.png'))).digest('hex').slice(0, 12);
  const versioned = path => path + '?v=' + version;
  const htmlPath = join(dist, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  for (const path of ['manifest.webmanifest', ...iconSpecs.map(icon => icon.path)])
    html = html.replaceAll('href="./' + path + '"', 'href="./' + versioned(path) + '"');
  writeFileSync(htmlPath, html);

  const manifestPath = join(dist, 'manifest.webmanifest');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.icons = manifest.icons.map(icon => ({...icon, src: versioned(icon.src)}));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return version;
}
