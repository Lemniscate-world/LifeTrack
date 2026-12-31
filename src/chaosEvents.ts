// src/chaosEvents.ts
// Transient chaos events (e.g. "Rejet amoureux"): one-off shocks that add
// pressure to a dimension then decay exponentially. The half-life is learned
// from the user's own Emotional Processing check-ins when enough data exists,
// otherwise the documented literature prior is used.

import type { ChaosEvent, EmotionalCheck, EmotionalEvent } from './types';
import { DEFAULT_PRIOR_HALFLIFE_DAYS, fitDecay, learnedHalfLives } from './emotionForecast';

export const CHAOS_EVENT_MIN_CURRENT = 1; // below 1% the event is considered faded

export interface ChaosDecayInfo {
  halfLifeDays: number;
  learned: boolean;
  sampleEvents: number;
  source: 'personal' | 'prior';
}

export interface ChaosEventStatus {
  event: ChaosEvent;
  ageDays: number;
  /** Current contribution in percentage points (rounded to 0.1). */
  current: number;
  active: boolean;
  /** Approximate days until current contribution drops below 1%. */
  daysLeft: number;
  halfLifeDays: number;
}

function parseKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetweenKeys(a: string, b: string): number {
  const da = parseKey(a);
  const db = parseKey(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

/**
 * Personal half-life learned from the user's emotional events, falling back
 * to the literature prior when no reliable decay fit exists.
 */
export function computeChaosDecay(
  events: EmotionalEvent[] | undefined,
  checks: EmotionalCheck[] | undefined,
): ChaosDecayInfo {
  const evs = events ?? [];
  const allChecks = checks ?? [];
  const valid = evs.filter((e) => !e.archived);
  const checksByEvent = new Map<string, EmotionalCheck[]>();
  for (const c of allChecks) {
    const arr = checksByEvent.get(c.eventId) ?? [];
    arr.push(c);
    checksByEvent.set(c.eventId, arr);
  }

  // 1) Existing validated learner (≥4 points per event, R² ≥ 0.3).
  const learned = learnedHalfLives(
    valid
      .map((e) => ({
        emotions: (e.emotions ?? []) as string[],
        checks: (checksByEvent.get(e.id) ?? [])
          .filter((c) => typeof c.intensity === 'number' && Number.isFinite(c.intensity))
          .map((c) => ({ date: c.date, intensity: c.intensity })),
      }))
      .filter((e) => e.checks.length > 0),
  );
  if (learned.length > 0) {
    const hls = learned.map((l) => l.halfLifeDays).sort((a, b) => a - b);
    const mid = Math.floor(hls.length / 2);
    const median = hls.length % 2 ? hls[mid]! : (hls[mid - 1]! + hls[mid]!) / 2;
    const sampleEvents = learned.reduce((max, l) => Math.max(max, l.events), 0);
    return {
      halfLifeDays: Math.max(0.5, Math.min(60, Math.round(median * 10) / 10)),
      learned: true,
      sampleEvents,
      source: 'personal',
    };
  }

  // 2) Fallback learner on raw event curves (≥3 points and R² ≥ 0.3).
  const rawHls: number[] = [];
  for (const e of valid) {
    const checksEv = (checksByEvent.get(e.id) ?? [])
      .filter((c) => typeof c.intensity === 'number' && Number.isFinite(c.intensity))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (checksEv.length < 3) continue;
    const t0 = checksEv[0].date;
    const fit = fitDecay(checksEv.map((c) => ({ t: Math.max(0, daysBetweenKeys(t0, c.date)), intensity: c.intensity })));
    const hl = fit.lambda > 0 ? Math.LN2 / fit.lambda : NaN;
    if (!Number.isFinite(hl) || hl <= 0 || hl > 60) continue;
    if (fit.rSquared === null || fit.rSquared < 0.3) continue;
    rawHls.push(hl);
  }
  if (rawHls.length > 0) {
    rawHls.sort((a, b) => a - b);
    const mid = Math.floor(rawHls.length / 2);
    const median = rawHls.length % 2 ? rawHls[mid]! : (rawHls[mid - 1]! + rawHls[mid]!) / 2;
    return {
      halfLifeDays: Math.max(0.5, Math.min(60, Math.round(median * 10) / 10)),
      learned: true,
      sampleEvents: rawHls.length,
      source: 'personal',
    };
  }

  // 3) Literature prior (documented in emotionForecast.ts).
  return {
    halfLifeDays: DEFAULT_PRIOR_HALFLIFE_DAYS,
    learned: false,
    sampleEvents: 0,
    source: 'prior',
  };
}

export function computeChaosEventStatus(
  event: ChaosEvent,
  halfLifeDays: number,
  now: Date = new Date(),
): ChaosEventStatus {
  const hl = Math.max(0.25, halfLifeDays);
  const today = dayKey(now);
  const ageDays = Math.max(0, daysBetweenKeys(event.date, today));
  const rawCurrent = event.impact * Math.pow(0.5, ageDays / hl);
  const current = Math.round(rawCurrent * 10) / 10;
  const active = current >= CHAOS_EVENT_MIN_CURRENT;
  const totalLifeDays = Math.ceil(hl * Math.log2(Math.max(event.impact, 1) / CHAOS_EVENT_MIN_CURRENT));
  const daysLeft = Math.max(0, totalLifeDays - ageDays);
  return { event, ageDays, current, active, daysLeft, halfLifeDays: hl };
}
