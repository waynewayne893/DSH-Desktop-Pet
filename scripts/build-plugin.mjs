#!/usr/bin/env node
/**
 * Build a self-contained DSH plugin tarball that includes:
 *   - Cordis adapter (src/plugin)
 *   - Electron pet engine (src/pet-engine + src/shared)
 *   - Six released skins + placeholder (characters/)
 *
 * Output: releases/dsh-desktop-pet-plugin-<ver>.tgz (+ .sha256)
 * Install: dsh plugin --profile <name> add ./dsh-desktop-pet-plugin-<ver>.tgz
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VER = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const NAME = `dsh-desktop-pet-plugin-${VER}`;
const OUT = join(ROOT, 'releases', NAME);
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// Layout matches launcher PACKAGE_ROOT resolution:
//   <pkg>/src/plugin/src/launcher.js -> PACKAGE_ROOT = <pkg>
const copies = [
  ['src/plugin/src', 'src/plugin/src'],
  ['src/pet-engine', 'src/pet-engine'],
  ['src/shared', 'src/shared'],
  ['characters', 'characters'],
  ['LICENSE', 'LICENSE'],
  ['ASSET_RIGHTS.md', 'ASSET_RIGHTS.md'],
];
for (const [from, to] of copies) {
  const src = join(ROOT, from);
  if (!existsSync(src)) { console.error(`[build-plugin] missing ${from}`); process.exit(1); }
  cpSync(src, join(OUT, to), { recursive: true });
}

writeFileSync(join(OUT, 'index.js'), `import { applyPlugin } from './src/plugin/src/plugin.js';

export const name = '@local/dsh-desktop-pet';
export const inject = ['webServer'];

export function apply(ctx, config) {
  return applyPlugin(ctx, config);
}
`, 'utf8');

writeFileSync(join(OUT, 'cordis.patch.yml'), `# @local/dsh-desktop-pet — bundled disabled by default (safe install).
# Enable via Web Plugins page or a profile-patch row (see docs/guides/DSH_PLUGIN_INSTALL.md).
- insert:
    - id: dsh-desktop-pet
      name: '@local/dsh-desktop-pet'
      disabled: true
      config:
        enabled: false
        launchPet: true
        routePrefix: '/dsh-desktop-pet'
        stateSource: 'MOCK'
        agentEvents: true
`, 'utf8');

writeFileSync(join(OUT, 'package.json'), JSON.stringify({
  name: '@local/dsh-desktop-pet',
  version: VER,
  private: true,
  type: 'module',
  description: 'DSH Desktop Pet — Cordis plugin that exposes agent state and auto-launches the bundled Electron pet engine with six Asuka/Rei skins.',
  main: 'index.js',
  exports: { '.': './index.js', './package.json': './package.json' },
  files: [
    'index.js',
    'cordis.patch.yml',
    'LICENSE',
    'ASSET_RIGHTS.md',
    'README.md',
    'src/**',
    'characters/**',
  ],
  dsh: { bundle: { patch: './cordis.patch.yml' } },
  dependencies: {
    electron: '45.5.0',
  },
  engines: { node: '>=20', dsh: '>=0.2.0-rc.1 <0.3.0-0' },
}, null, 2) + '\n', 'utf8');

writeFileSync(join(OUT, 'README.md'), `# @local/dsh-desktop-pet ${VER}

DSH Cordis plugin + bundled Electron desktop pet + six released Asuka/Rei skins.

Install into your own DSH profile — see the repository guide:
https://github.com/waynewayne893/DSH-Desktop-Pet/blob/main/docs/guides/DSH_PLUGIN_INSTALL.md

Fan-made, non-commercial; rights unverified; takedown on request — ASSET_RIGHTS.md.
`, 'utf8');

// SHA256 of staged tree
const hashes = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else hashes.push(`${sha256(readFileSync(full))}  ${full.slice(OUT.length + 1).replace(/\\\\/g, '/')}`);
  }
}
walk(OUT);
writeFileSync(join(OUT, 'SHA256SUMS.txt'), hashes.sort().join('\n') + '\n');

const tgz = join(ROOT, 'releases', `${NAME}.tgz`);
rmSync(tgz, { force: true });
execFileSync('tar', ['-czf', `${NAME}.tgz`, NAME], { cwd: join(ROOT, 'releases') });
const tgzHash = sha256(readFileSync(tgz));
writeFileSync(join(ROOT, 'releases', `${NAME}.tgz.sha256`), `${tgzHash}  ${NAME}.tgz\n`);
console.log(`[build-plugin] OK ${NAME} (${hashes.length} files)`);
console.log(`[build-plugin] archive: ${NAME}.tgz sha256=${tgzHash}`);
