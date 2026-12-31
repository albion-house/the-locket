import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build.mjs';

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
  assert.ok(existsSync(join(opts.sourceRoot, 'dist', manifest.icons[0].src)));
});
