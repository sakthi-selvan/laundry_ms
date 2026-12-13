import { appendFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

/**
 * A plain-text error log in the data folder (logs/errors-YYYY-MM.log), so a problem in the shop
 * can be looked at later. Logging must never throw: a failing log is ignored.
 */
let folder: string | null = null;

export function initErrorLog(dataDir: string) {
  folder = path.join(dataDir, 'logs');
  try {
    mkdirSync(folder, { recursive: true });
    // Keep the last 12 months.
    const files = readdirSync(folder).filter(f => /^errors-\d{4}-\d{2}\.log$/.test(f)).sort();
    for (const old of files.slice(0, Math.max(0, files.length - 12))) rmSync(path.join(folder, old), { force: true });
  } catch { /* ignore */ }
  return folder;
}

export const errorLogFolder = () => folder;

export function describeError(error: unknown) {
  if (error instanceof Error) return error.stack || `${error.name}: ${error.message}`;
  try { return typeof error === 'string' ? error : JSON.stringify(error); } catch { return String(error); }
}

export function logError(where: string, error: unknown) {
  const line = `[${new Date().toISOString()}] ${where}: ${describeError(error).replace(/\n/g, '\n    ')}\n`;
  console.error(line.trimEnd());
  if (!folder) return;
  try { appendFileSync(path.join(folder, `errors-${new Date().toISOString().slice(0, 7)}.log`), line, 'utf8'); } catch { /* ignore */ }
}
