/** JSONL logger — mirrors the plugin logger (one file per run, best-effort). */
import { mkdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

export function createLogger({ dir, name }) {
  try { mkdirSync(dir, { recursive: true }); } catch {}
  const file = join(dir, `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
  return {
    file,
    write(event, data = {}) {
      try {
        appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), event, ...data }) + '\n', 'utf8');
      } catch {}
    },
  };
}
