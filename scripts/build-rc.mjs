#!/usr/bin/env node
/**
 * Build the V0.1.0 Release Candidate staging tree + SHA256 manifest (GOAL-01 M4 T5).
 *
 * Content policy (GOAL §9 T5 / AGENTS §6):
 *  - Original placeholder character + the six RELEASED skins under characters/
 *    (byte-identical to the asuka-desktop-pet / rei-desktop-pet published packages;
 *    owner-authorized redistribution 2026-12-10, rights unverified — ASSET_RIGHTS.md).
 *  - NO locally imported assets (assets/ excluded), NO profiles/credentials/logs.
 *  - Plugin tgz + engine source + locked deps + guides + install/uninstall scripts.
 *
 * Usage: node scripts/build-rc.mjs
 * Output: releases/dsh-desktop-pet-0.1.0-rc.1/ + ../.tgz + SHA256SUMS.txt
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RC = 'dsh-desktop-pet-0.2.0-rc.3';
const OUT = join(ROOT, 'releases', RC);

// RC content whitelist — explicit, no globs that could pull local-only material
const COPY_LIST = [
  ['README.md', 'README.md'],
  ['LICENSE', 'LICENSE'],
  ['package.json', 'package.json'],
  ['package-lock.json', 'package-lock.json'],
  ['src/shared', 'src/shared'],
  ['src/pet-engine', 'src/pet-engine'],
  ['src/plugin', 'src/plugin'],
  ['tests', 'tests'],
  ['characters/placeholder', 'characters/placeholder'],
  // 0.2.0-rc.3: released skins bundled as-is (owner-authorized redistribution t36u; rights unverified, see ASSET_RIGHTS.md)
  ['characters/asuka-school', 'characters/asuka-school'],
  ['characters/asuka-work', 'characters/asuka-work'],
  ['characters/asuka-summer', 'characters/asuka-summer'],
  ['characters/rei-school', 'characters/rei-school'],
  ['characters/rei-white', 'characters/rei-white'],
  ['characters/rei-black', 'characters/rei-black'],
  ['characters/RELEASED_SKINS.json', 'characters/RELEASED_SKINS.json'],
  ['scripts/vendor-released-skins.mjs', 'scripts/vendor-released-skins.mjs'],
  ['scripts/scan-secrets.mjs', 'scripts/scan-secrets.mjs'],
  ['scripts/soak-test.mjs', 'scripts/soak-test.mjs'], // rc.3: tests/engine/soakcli.test.mjs needs it inside the RC tree
  ['scripts/import-asuka-local.mjs', 'scripts/import-asuka-local.mjs'],
  ['scripts/import-rei-local.mjs', 'scripts/import-rei-local.mjs'],
  ['scripts/compose-rei-atlas.py', 'scripts/compose-rei-atlas.py'],
  ['scripts/gen-placeholder-character.py', 'scripts/gen-placeholder-character.py'],
  ['scripts/spike-electron-capabilities.mjs', 'scripts/spike-electron-capabilities.mjs'],
  ['docs/guides/USER_GUIDE.md', 'docs/USER_GUIDE.md'],
  ['docs/guides/DEVELOPER_EXTENSION.md', 'docs/DEVELOPER_EXTENSION.md'],
  ['docs/p3/P3_REI_ADAPTER_GUIDE.md', 'docs/P3_REI_ADAPTER_GUIDE.md'],
  ['docs/goal/GOAL_01_FINAL_REPORT.md', 'docs/GOAL_01_FINAL_REPORT.md'],
];

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

mkdirSync(OUT, { recursive: true });
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const [from, to] of COPY_LIST) {
  const src = join(ROOT, from);
  if (!existsSync(src)) {
    console.error(`[build-rc] MISSING required input: ${from}`);
    process.exit(1);
  }
  const dest = join(OUT, to);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true });
}

// plugin tgz — built FRESH by this script (F06: no dependence on historical artifacts)
mkdirSync(join(ROOT, 'artifacts', 'plugin'), { recursive: true });
const packOut = execFileSync('npm', ['pack', join(ROOT, 'src', 'plugin'), '--pack-destination', join(ROOT, 'artifacts', 'plugin')], {
  encoding: 'utf8',
  cwd: ROOT,
  shell: true, // npm on Windows needs the shell shim
}).trim().split('\n').pop().trim(); // npm prints the tarball filename on the last line
const tgzName = /local-dsh-desktop-pet-[\w.-]+\.tgz/.exec(packOut)?.[0];
if (!tgzName) {
  console.error(`[build-rc] npm pack output not recognized: ${packOut}`);
  process.exit(1);
}
const tgzSrc = join(ROOT, 'artifacts', 'plugin', tgzName);
if (!existsSync(tgzSrc)) {
  console.error(`[build-rc] pack output missing: ${tgzSrc}`);
  process.exit(1);
}
mkdirSync(join(OUT, 'plugin'), { recursive: true });
cpSync(tgzSrc, join(OUT, 'plugin', tgzName));

// launcher scripts (Windows cmd, no admin rights, no global installs)
writeFileSync(join(OUT, 'install.cmd'), [
  '@echo off',
  'REM dsh-desktop-pet RC install: workspace-local dependency install (no global changes)',
  'cd /d "%~dp0"',
  'where npm >nul 2>nul || (echo [install] npm (Node.js ^>=20) is required & exit /b 1)',
  'call npm ci || (echo [install] npm ci failed & exit /b 1)',
  'echo [install] done. Use start-pet.cmd to launch.',
  'exit /b 0',
  '', '',].join('\r\n'));
writeFileSync(join(OUT, 'start-pet.cmd'), [
  '@echo off',
  'REM start the desktop pet (Independent Mode)',
  'cd /d "%~dp0"',
  'if not exist node_modules\\electron (echo [start] run install.cmd first & exit /b 1)',
  'start "" "node_modules\\electron\\dist\\electron.exe" "src\\pet-engine\\main.js"',
  'exit /b 0',
  '', '',].join('\r\n'));
writeFileSync(join(OUT, 'import-rei.cmd'), [
  '@echo off',
  'setlocal EnableExtensions',
  'set "RC_DIR=%~dp0"',
  'cd /d "%RC_DIR%"',
  'if "%~1"=="" (echo usage: import-rei.cmd "<review-center-dir>" & exit /b 1)',
  'where node >nul 2>nul || (echo [import-rei] FAIL: Node.js required & exit /b 1)',
  'where python >nul 2>nul || (echo [import-rei] FAIL: Python 3 required for atlas compositing & exit /b 1)',
  'python -c "import PIL" 2>nul || (echo [import-rei] FAIL: Pillow not available. Install Pillow into your own Python environment; this script makes no global changes. & exit /b 1)',
  'node scripts\import-rei-local.mjs "%~1"',
  'if errorlevel 1 (echo [import-rei] FAIL: see output above & exit /b 1)',
  'echo [import-rei] OK: 3 Rei forms imported (CANDIDATE material, local only).',
  'exit /b 0',
  '', '',].join(String.fromCharCode(13, 10)));


writeFileSync(join(OUT, 'import-asuka.cmd'), [
  '@echo off',
  'REM OPTIONAL: import YOUR locally owned Asuka assets (EVA derivative, private use only, never redistributed)',
  'cd /d "%~dp0"',
  'if "%~1"=="" (echo usage: import-asuka.cmd "C:\\path\\to\\asuka-v2_20261026" & exit /b 1)',
  'node scripts\\import-asuka-local.mjs "%~1"',
  'exit /b %errorlevel%',
  '', '',].join('\r\n'));

// hardened Windows launchers (GOAL-03 F06) generated straight into the RC tree
execFileSync('node', [join(ROOT, 'scripts', 'win-launchers.js'), OUT], { cwd: ROOT });

// SHA256 manifest over every RC file (Node-native walk: avoids cmd encoding issues)
const hashes = [];
function hashTree(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) hashTree(full);
    else hashes.push(`${sha256(readFileSync(full))}  ${full.slice(OUT.length + 1).replace(/\\/g, '/')}`);
  }
}
hashTree(OUT);
writeFileSync(join(OUT, 'SHA256SUMS.txt'), hashes.sort().join('\n') + '\n', 'utf8');

// archive (relative paths inside releases/ — GNU tar treats "D:" as a remote host otherwise)
const tgz = join(ROOT, 'releases', `${RC}.tgz`);
rmSync(tgz, { force: true });
execFileSync('tar', ['-czf', `${RC}.tgz`, RC], { cwd: join(ROOT, 'releases') });
const tgzHash = sha256(readFileSync(tgz));
writeFileSync(join(ROOT, 'releases', `${RC}.tgz.sha256`), `${tgzHash}  ${RC}.tgz\n`, 'utf8');
console.log(`[build-rc] OK: ${RC} (${hashes.length} files)`);
console.log(`[build-rc] archive: ${RC}.tgz sha256=${tgzHash}`);
