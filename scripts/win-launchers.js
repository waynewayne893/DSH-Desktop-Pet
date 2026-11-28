#!/usr/bin/env node
/**
 * GOAL-03 M1 G02-F06 — generate the hardened Windows launcher scripts for the RC.
 * All scripts: fail with NONZERO exit codes, never fake success, tolerate spaces
 * and CJK in the install path (quoted everywhere, no 8.3 shortcuts).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'releases', 'final-candidate');
mkdirSync(OUT, { recursive: true });

const INSTALL = String.raw`@echo off
setlocal EnableExtensions
set "RC_DIR=%~dp0"
cd /d "%RC_DIR%"

echo [install] dsh-desktop-pet installer (source-run package)

REM --- Node.js presence + minimum version check (F06) ---
where node >nul 2>nul
if errorlevel 1 (
  echo [install] FAIL: Node.js is required but was not found in PATH. Install Node.js ^>= 20 from https://nodejs.org
  exit /b 1
)
for /f "tokens=*" %%v in ('node -p "process.versions.node"') do set "NODE_VER=%%v"
echo [install] Node.js %NODE_VER%
node -e "const[maj]=process.versions.node.split('.').map(Number); if(maj<20){console.error('[install] FAIL: Node.js >= 20 required, found '+process.versions.node);process.exit(1)}" || exit /b 1

REM --- npm presence ---
where npm >nul 2>nul
if errorlevel 1 (
  echo [install] FAIL: npm was not found even though Node.js is installed. Reinstall Node.js with npm.
  exit /b 1
)

REM --- dependency install (locked) ---
echo [install] running npm ci (locked dependencies)...
call npm ci
if errorlevel 1 (
  echo [install] FAIL: npm ci failed. See output above. Do NOT start the pet until this succeeds.
  exit /b 1
)

REM --- Electron binary check + postinstall recovery (F06) ---
if not exist "node_modules\electron\dist\electron.exe" (
  echo [install] Electron binary missing - running its installer...
  node "node_modules\electron\install.js"
  if errorlevel 1 (
    echo [install] FAIL: Electron installer failed. Check network/proxy and re-run install.cmd.
    exit /b 1
  )
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo [install] FAIL: Electron binary still missing after install.js. Aborting.
  exit /b 1
)

echo [install] OK: dependencies installed and Electron binary verified.
echo [install] NOTE: this verifies installation only. Real runtime proof = start-pet.cmd showing the pet.
exit /b 0
`;

const START = String.raw`@echo off
setlocal EnableExtensions
set "RC_DIR=%~dp0"
cd /d "%RC_DIR%"

if not exist "node_modules\electron\dist\electron.exe" (
  echo [start] FAIL: dependencies not installed or Electron binary missing. Run install.cmd first.
  exit /b 1
)
if not exist "src\pet-engine\main.js" (
  echo [start] FAIL: src\pet-engine\main.js not found - the package looks incomplete.
  exit /b 1
)

echo [start] launching dsh-desktop-pet (Independent Mode)...
REM detached launch; the pet runs independently. Verify by seeing the pet window + tray icon.
start "" "%RC_DIR%node_modules\electron\dist\electron.exe" "%RC_DIR%src\pet-engine\main.js"
if errorlevel 1 (
  echo [start] FAIL: could not spawn the engine process.
  exit /b 1
)
REM F06: do NOT claim the pet is actually running - only that the process was spawned.
echo [start] spawn command issued. If no pet window appears within ~10 seconds, check:
echo   %%APPAPPDATA%%-like data at %%APPDATA%%\dsh-desktop-pet\logs\engine-*.jsonl
echo   (full path: %APPDATA%\dsh-desktop-pet\logs\)
exit /b 0
`;

const IMPORT_ASUKA = String.raw`@echo off
setlocal EnableExtensions
set "RC_DIR=%~dp0"
cd /d "%RC_DIR%"
if "%~1"=="" (
  echo usage: import-asuka.cmd "C:\path\to\asuka-v2_20261026"
  echo The folder must contain asuka-school\ and asuka-work\ plus SHA256SUMS.txt.
  echo Assets stay on this machine only - never redistributed.
  exit /b 1
)
where node >nul 2>nul || (echo [import] FAIL: Node.js required & exit /b 1)
node scripts\import-asuka-local.mjs "%~1"
if errorlevel 1 (
  echo [import] FAIL: import aborted - see output above (hash mismatch aborts the import).
  exit /b 1
)
echo [import] OK: Asuka dual-form imported into assets\characters\ (local only).
exit /b 0
`;

const UNINSTALL = String.raw`@echo off
setlocal EnableExtensions
set "RC_DIR=%~dp0"
cd /d "%RC_DIR%"

echo [uninstall] This removes the local program folder (source-run package).
echo [uninstall] Keep app data (settings + logs at %%APPDATA%%\dsh-desktop-pet)? Type K to keep, D to delete:
set /p ANSWER="> "
if /i "%ANSWER%"=="D" (
  if exist "%APPDATA%\dsh-desktop-pet" (
    rmdir /s /q "%APPDATA%\dsh-desktop-pet"
    echo [uninstall] app data deleted.
  ) else (
    echo [uninstall] no app data found.
  )
) else (
  echo [uninstall] app data KEPT at %APPDATA%\dsh-desktop-pet (delete manually any time).
)

echo [uninstall] deleting the program folder...
cd /d "%TEMP%"
rmdir /s /q "%RC_DIR%"
if exist "%RC_DIR%" (
  echo [uninstall] FAIL: folder could not be fully removed - close any running pet first, then delete manually.
  exit /b 1
)
echo [uninstall] OK: program removed. Rollback = re-extract the RC archive and run install.cmd again.
exit /b 0
`;

const FILES = [['install.cmd', INSTALL], ['start-pet.cmd', START], ['import-asuka.cmd', IMPORT_ASUKA], ['uninstall.cmd', UNINSTALL]];
for (const [name, body] of FILES) {
  writeFileSync(join(OUT, name), body.replace(/\n/g, '\r\n'), 'utf8');
}
console.log(`[win-launchers] wrote ${FILES.length} hardened launchers to ${OUT}`);
