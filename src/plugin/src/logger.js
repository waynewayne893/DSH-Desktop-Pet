import { appendFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Minimal structured JSONL logger. Writes only to an explicit log directory
 * (default: OS temp dir) — the plugin never writes outside its own log/ownership
 * directories. Best-effort: logging failures must never break the host.
 */
export function createLogger({ dir, name = 'plugin' } = {}) {
  const logDir = dir ?? join(tmpdir(), 'dsh-desktop-pet');
  const file = join(logDir, `${name}.log.jsonl`);
  let dirReady = false;

  function write(event, fields = {}) {
    const line = JSON.stringify({ ts: new Date().toISOString(), event, ...fields }) + '\n';
    try {
      if (!dirReady) {
        mkdirSync(logDir, { recursive: true });
        dirReady = true;
      }
      appendFileSync(file, line, 'utf8');
    } catch {
      /* best effort */
    }
  }

  return { write, get file() { return file; } };
}
