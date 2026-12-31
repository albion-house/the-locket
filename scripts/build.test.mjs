import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build.mjs';
import { pngInfo, iconSpecs } from './home-screen-icons.mjs';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const privateDir = join(root, '.private');
mkdirSync(privateDir, { recursive: true });

function fixture(t) {
  const sourceRoot = mkdtempSync(join(privateDir, 'fixture-'));
  t.after(() => rmSync(sourceRoot, { recursive: true, force: true }));
  for (const file of ['index.html', 'review.css', 'review.js', 'manifest.webmanifest'])
    cpSync(join(root, file), join(sourceRoot, file));
  mkdirSync(join(sourceRoot, 'assets'));
  cpSync(join(root, 'assets', 'icon.png'), join(sourceRoot, 'assets', 'icon.png'));
  return { sourceRoot };
}
function addStudy(sourceRoot, key) {
  const dir = join(sourceRoot, 'prototypes', key);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Synthetic study</title>');
}

test('missing studies are accurately labeled and no private photo is bundled by default', t => {
  const opts = fixture(t);
  const result = buildSite(opts);
  assert.deepEqual(result, {available: {illustrated: false, geometry: false}, final: null});
  assert.deepEqual(JSON.parse(readFileSync(join(opts.sourceRoot, 'dist', 'availability.json'))), result);
  assert.ok(!existsSync(join(opts.sourceRoot, 'dist', 'assets', 'portrait.jpg')));
  addStudy(opts.sourceRoot, 'geometry');
  assert.deepEqual(buildSite(opts).available, {illustrated: false, geometry: true});
  addStudy(opts.sourceRoot, 'illustrated');
  assert.deepEqual(buildSite(opts).available, {illustrated: true, geometry: true});
});

test('final mode selects an existing study and rejects missing or invalid selections', t => {
  const opts = fixture(t);
  assert.throws(() => buildSite({...opts, finalMode: 'illustrated'}), /not ready/);
  assert.throws(() => buildSite({...opts, finalMode: 'unknown'}), /Unknown final/);
  addStudy(opts.sourceRoot, 'illustrated');
  assert.equal(buildSite({...opts, finalMode: 'illustrated'}).final, 'illustrated');
});

test('private inputs only enter a build when explicitly passed; rebuild removes them', t => {
  const opts = fixture(t);
  addStudy(opts.sourceRoot, 'illustrated');
  // A deliberately minimal synthetic marker tests transfer semantics, never an actual portrait.
  const portraitPath = join(opts.sourceRoot, 'fixture.jpg');
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  writeFileSync(portraitPath, bytes);
  buildSite({...opts, portraitPath});
  const dest = join(opts.sourceRoot, 'dist', 'assets', 'portrait.jpg');
  assert.deepEqual(readFileSync(dest), bytes);
  buildSite(opts);
  assert.ok(!existsSync(dest));
});

test('build rejects output outside checkout and filters local/private files and symlinks', t => {
  const opts = fixture(t);
  addStudy(opts.sourceRoot, 'geometry');
  const geometry = join(opts.sourceRoot, 'prototypes', 'geometry');
  mkdirSync(join(geometry, '.private'));
  writeFileSync(join(geometry, '.private', 'hidden.txt'), 'fixture');
  writeFileSync(join(geometry, 'asset.local'), 'fixture');
  symlinkSync(join(opts.sourceRoot, 'assets', 'icon.png'), join(geometry, 'symbolic.png'));
  assert.throws(() => buildSite({...opts, outDir: join(opts.sourceRoot, 'different')}), /dist directory/);
  buildSite(opts);
  for (const file of ['.private', 'asset.local', 'symbolic.png'])
    assert.ok(!existsSync(join(opts.sourceRoot, 'dist', 'prototypes', 'geometry', file)));
});

test('manifest and home-screen icon exist, with matching title and local path', t => {
  const opts = fixture(t);
  buildSite(opts);
  const manifest = JSON.parse(readFileSync(join(opts.sourceRoot, 'dist', 'manifest.webmanifest')));
  assert.equal(manifest.name, 'The Locket');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'portrait');
  const dist = join(opts.sourceRoot, 'dist');
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512']);
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  for (const {path, size} of iconSpecs) {
    assert.deepEqual(pngInfo(readFileSync(join(dist, path))),
      {width:size, height:size, depth:8, colorType:2});
    if (path.startsWith('apple-touch-icon'))
      assert.ok(html.includes('href="./' + path + '?v=') && html.includes('sizes="' + size + 'x' + size + '"'));
  }
  assert.ok(html.includes('href="./manifest.webmanifest?v='));
  assert.ok(html.includes('href="./favicon-32.png?v='));
  for (const icon of manifest.icons) {
    const url = new URL(icon.src, 'https://example.test/');
    assert.equal(icon.type, 'image/png');
    assert.equal(icon.purpose, 'any');
    assert.match(url.searchParams.get('v'), /^[a-f0-9]{12}$/);
    assert.ok(existsSync(join(dist, url.pathname.slice(1))));
    const size = Number(icon.sizes.split('x')[0]);
    assert.deepEqual(pngInfo(readFileSync(join(dist, url.pathname.slice(1)))),
      {width:size, height:size, depth:8, colorType:2});
  }
});

test('all icon routes use the selected image; a stable build keeps its URL and changing art busts the cache', t => {
  const opts = fixture(t);
  const dist = join(opts.sourceRoot, 'dist');
  const chosen = join(opts.sourceRoot, 'selected-fixture.png');
  const version = () => new URL(JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'))).icons[0].src,
    'https://example.test/').searchParams.get('v');

  buildSite(opts);
  const fallbackVersion = version();
  // Original synthetic fixture; no private or real art is used in this test.
  execFileSync('magick', ['-size','256x256','xc:#b52a17',chosen]);
  buildSite({...opts, iconPath:chosen});
  const chosenVersion = version();
  assert.notEqual(chosenVersion, fallbackVersion);
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.ok(html.includes('apple-touch-icon.png?v=' + chosenVersion));
  assert.ok(html.includes('manifest.webmanifest?v=' + chosenVersion));

  for (const {path,size} of iconSpecs) {
    const pixel = execFileSync('magick', [join(dist,path), '-format',
      '%[hex:p{' + Math.floor(size/2) + ',' + Math.floor(size/2) + '}]', 'info:'], {encoding:'utf8'});
    assert.equal(pixel.toLowerCase().slice(0,6), 'b52a17');
  }
  buildSite({...opts, iconPath:chosen});
  assert.equal(version(), chosenVersion);
  execFileSync('magick', ['-size','256x256','xc:#286ba7',chosen]);
  buildSite({...opts, iconPath:chosen});
  assert.notEqual(version(), chosenVersion);
});
