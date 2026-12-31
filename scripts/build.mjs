import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const modes = ['illustrated', 'geometry'];
const ignored = new Set(['.git', '.private', '.worktrees', 'node_modules', '.DS_Store', 'tests', 'test']);

function copyImage(path, output, format) {
  const bytes = readFileSync(path);
  const correct = format === 'jpg'
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (!correct) throw new Error('Expected a ' + format.toUpperCase() + ' image: ' + basename(path));
  writeFileSync(output, bytes);
}

export function buildSite({
  sourceRoot = root, outDir = join(sourceRoot, 'dist'),
  portraitPath = '', iconPath = '', finalMode = ''
} = {}) {
  sourceRoot = resolve(sourceRoot);
  outDir = resolve(outDir);
  if (dirname(outDir) !== sourceRoot || basename(outDir) !== 'dist')
    throw new Error('Build output must be the dist directory inside the selected checkout.');
  if (finalMode && !modes.includes(finalMode)) throw new Error('Unknown final prototype: ' + finalMode);
  const availability = Object.fromEntries(modes.map(key =>
    [key, existsSync(join(sourceRoot, 'prototypes', key, 'index.html'))]));
  if (finalMode && !availability[finalMode]) throw new Error('Selected prototype is not ready.');
  if (existsSync(outDir) && lstatSync(outDir).isSymbolicLink()) throw new Error('Refusing to write through dist symlink.');
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'assets'), { recursive: true });
  for (const file of ['index.html', 'review.css', 'review.js', 'manifest.webmanifest'])
    cpSync(join(sourceRoot, file), join(outDir, file));
  cpSync(join(sourceRoot, 'assets', 'icon.png'), join(outDir, 'assets', 'icon.png'));
  for (const key of modes) {
    if (!availability[key]) continue;
    cpSync(join(sourceRoot, 'prototypes', key), join(outDir, 'prototypes', key), {
      recursive: true,
      filter: path => !ignored.has(basename(path)) && !basename(path).endsWith('.local') && !lstatSync(path).isSymbolicLink()
    });
  }
  writeFileSync(join(outDir, 'availability.json'),
    JSON.stringify({ available: availability, final: finalMode || null }) + '\n');
  if (portraitPath) copyImage(portraitPath, join(outDir, 'assets', 'portrait.jpg'), 'jpg');
  if (iconPath) copyImage(iconPath, join(outDir, 'assets', 'icon.png'), 'png');
  return { available: availability, final: finalMode || null };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = buildSite({
    portraitPath: process.env.LOCKET_PORTRAIT || '',
    iconPath: process.env.LOCKET_ICON || '',
    finalMode: process.env.LOCKET_FINAL || ''
  });
  console.log('Built static dist:', JSON.stringify(result));
}
