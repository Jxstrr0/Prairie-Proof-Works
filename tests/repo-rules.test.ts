// Checks on the repo itself, so the studio rules can't slip by accident.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

/** Every file under a folder, as paths relative to the repo. */
function filesUnder(dir: string): string[] {
  const full = join(root, dir);
  if (!existsSync(full)) return [];
  const out: string[] = [];
  for (const name of readdirSync(full)) {
    const path = join(full, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(relative(root, path)));
    else out.push(relative(root, path).split('\\').join('/'));
  }
  return out;
}

describe('VERSION', () => {
  it('is a four-number version (Major.Minor.Patch.Build)', () => {
    const version = readFileSync(join(root, 'VERSION'), 'utf8').trim();
    expect(version).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
  });
});

describe('credits', () => {
  // Every outside asset needs a line in CREDITS.md naming its file.
  it('has a CREDITS.md line for every file in public/assets/', () => {
    const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8');
    const missing = filesUnder('public/assets').filter((f) => !credits.includes(f));
    expect(missing).toEqual([]);
  });
});

describe('the sim stays pure', () => {
  // See src/sim/README.md. Comments are stripped first so notes can mention the rules.
  const banned: [RegExp, string][] = [
    [/\bdocument\b|\bwindow\b|\bHTMLElement\b/, 'the DOM'],
    [/from\s+['"]three/, 'three.js'],
    [/Math\.random\s*\(/, 'Math.random()'],
    [/Date\.now\s*\(|new Date\s*\(/, 'the clock'],
  ];
  const simFiles = filesUnder('src/sim').filter((f) => f.endsWith('.ts'));

  it.each(simFiles.length ? simFiles : ['(no sim files yet)'])('%s uses no DOM, three.js, Math.random or clock', (file) => {
    if (!file.endsWith('.ts')) return;
    const code = readFileSync(join(root, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const [pattern, what] of banned) {
      expect(pattern.test(code), `${file} uses ${what}`).toBe(false);
    }
  });
});

describe('offline play', () => {
  // Studio rule: a service worker only ever deletes its own caches, so the
  // other Longlight games' offline copies stay safe.
  const sw = readFileSync(join(root, 'src/pwa/sw-template.js'), 'utf8');

  it('names its caches ppw- and deletes only those', () => {
    expect(sw).toContain('const CACHE = `ppw-${VERSION}`');
    expect(sw).toMatch(/startsWith\('ppw-'\) && n !== CACHE/);
    expect(sw).not.toMatch(/localStorage\.clear|indexedDB\.deleteDatabase/);
  });

  it('has every icon the manifest names', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8')) as { icons: { src: string }[] };
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) expect(existsSync(join(root, 'public', icon.src)), icon.src).toBe(true);
  });
});
