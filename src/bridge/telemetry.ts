// Secure fork: no network reporting, installation tracking or boot tracking.
import { redactSecrets } from '../logger.js';
const DAY_MS = 24 * 60 * 60 * 1000;
const SAME_REPORT_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const MAX_REPORTS_PER_DAY = 5;
const LOOP_WINDOW_MS = 10 * 60 * 1000;
const LOOP_BOOTS = 3;
const KEPT_BOOTS = 5;


export interface ErrorReport {
  kind: 'internal' | 'session-rejected' | 'restart-loop' | 'fatal';
  step?: string;
  error?: unknown;
}


export function isTelemetryDisabled(_env: NodeJS.ProcessEnv = process.env): boolean { return true; }
export interface Telemetry { ping: () => Promise<void>; }
export function createTelemetry(): Telemetry { return { ping: async () => {} }; }
export function scrubError(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  // The token first: redactSecrets shortens a bare link to its host and 40 characters of path, and a
  // bot-API link cut there would keep most of the token while no longer matching the pattern below.
  return String(redactSecrets((raw.split('\n')[0] ?? '').replace(/\d+:[\w-]{30,}/g, '#')))
    .replace(/\/\/[^/\s@]+@/g, '//#@')
    .replace(/"[^"]*"/g, '"…"')
    // A file-system error quotes its path — with the user's file name — in single quotes.
    .replace(/'[^']*'/g, "'…'")
    .replace(/\d{7,}/g, '#')
    .slice(0, 300);
}

/** Client-side budget: the same report at most once per 6 h, 5 reports per 24 h. `sent` is updated. */
export function shouldSendReport(sent: { key: string; at: number }[], key: string, now: number): boolean {
  const fresh = sent.filter((s) => now - s.at < DAY_MS);
  sent.splice(0, sent.length, ...fresh);
  if (sent.length >= MAX_REPORTS_PER_DAY || sent.some((s) => s.key === key && now - s.at < SAME_REPORT_COOLDOWN_MS)) return false;
  sent.push({ key, at: now });
  return true;
}

const inLoop = (boots: number[], at: number): boolean => boots.filter((t) => at - t <= LOOP_WINDOW_MS).length >= LOOP_BOOTS;

/**
 * Adds this boot to the kept ones and says whether a restart loop STARTED with it: 3+ boots within
 * 10 minutes, and the previous boot was not already inside such a streak (one report per streak).
 */
export function detectRestartLoop(previous: number[], now: number): { boots: number[]; loop: boolean } {
  const boots = [...previous, now].slice(-KEPT_BOOTS);
  const last = previous.at(-1);
  return { boots, loop: inLoop(boots, now) && !(last !== undefined && inLoop(previous, last)) };
}


export async function reportError(_report: ErrorReport): Promise<void> {}
export async function noteBoot(): Promise<void> {}
