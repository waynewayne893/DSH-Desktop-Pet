#!/usr/bin/env node
// scan-secrets.mjs — zero-dependency pre-commit secret/path scanner (GOAL-01 D4, AUDIT-01 F02).
// Scans git candidate files (untracked+modified, honoring .gitignore) for credential-like
// patterns and personal absolute paths. Exit 0 = clean, 1 = findings, 2 = internal error.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const REPO = process.cwd();

function git(args) {
  return execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

let files;
try {
  files = git(['ls-files', '--cached', '--others', '--exclude-standard'])
    .split('\n').map((s) => s.trim()).filter(Boolean);
} catch (err) {
  console.error('[scan-secrets] git failed:', err.message);
  process.exit(2);
}

// Value-level secret patterns (avoid flagging prose words alone).
const PATTERNS = [
  [/sk-[A-Za-z0-9_-]{16,}/, 'openai-style api key'],
  [/gh[pousr]_[A-Za-z0-9]{20,}/, 'github token'],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, 'slack token'],
  [/AKIA[0-9A-Z]{16}/, 'aws access key id'],
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'jwt'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/npm_[A-Za-z0-9]{30,}/, 'npm granular token'],
  [/\b(AAAAC3NzaC1lZDI1NTE5|ssh-rsa AAAA)[A-Za-z0-9+/=]{40,}/, 'ssh key material'],
  [/password\s*[:=]\s*['"][^'"\s]{6,}/i, 'hardcoded password literal'],
  [/api[_-]?key\s*[:=]\s*['"][A-Za-z0-9_-]{12,}/i, 'hardcoded api key literal'],
  [/bearer\s+[A-Za-z0-9_.\-]{20,}/i, 'bearer token literal'],
];

// Personal-identity path patterns (must never enter the repo).
const PATH_PATTERNS = [
  [/Users[/\\]86191/, 'personal user path'],
  [/HuaweiMoveData/, 'personal data root'],
  [/\b86191\b/, 'personal user id'],
];

const findings = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // binary or unreadable — skipped
  }
  // This rule file itself defines the path patterns; PATH rules are self-exempted here
  // (documented in GOAL_01_DECISION_LOG D4). Secret-value rules still apply to it.
  const applyPathRules = file.replace(/\\/g, '/') !== 'scripts/scan-secrets.mjs';
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const [re, label] of PATTERNS) {
      if (re.test(line)) findings.push({ file, line: i + 1, label, snippet: line.slice(0, 80) });
    }
    if (applyPathRules) {
      for (const [re, label] of PATH_PATTERNS) {
        if (re.test(line)) findings.push({ file, line: i + 1, label, snippet: line.slice(0, 80) });
      }
    }
  });
}

if (findings.length === 0) {
  console.log(`[scan-secrets] clean: ${files.length} candidate files, 0 findings`);
  process.exit(0);
}
for (const f of findings) {
  console.log(`[scan-secrets] FINDING ${f.label} — ${f.file}:${f.line} :: ${f.snippet}`);
}
console.log(`[scan-secrets] FAILED: ${findings.length} finding(s) across ${files.length} files`);
process.exit(1);
