// src/checkOrder.ts
// Learned check order: the grid sorts itself by WHEN you usually check.
//
// Every check-in records `checkedAt`. The median time-of-day over the last
// 30 days (≥3 samples) is your routine slot for that habit: Gym checked
// first every morning floats to the top by itself, evening habits sink to
// the bottom — no manual reordering needed. Habits without enough data keep
// their manual order at the bottom until the routine learns them.
//
// Pure module, fully unit-tested.

import type { CheckIn, Habit } from './types';

export const CHECK_ORDER_MIN_SAMPLES = 3;
export const CHECK_ORDER_WINDOW_DAYS = 30;

/** Minutes since local midnight for an ISO timestamp, or null if invalid. */
export function checkMinutesOf(checkedAt: string): number | null {
  const d = new Date(checkedAt);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/**
 * Median check time of one habit (minutes since midnight), over completed
 * check-ins with a valid `checkedAt` inside the trailing window.
 * Null when there isn't enough evidence yet.
 */
export function medianCheckMinutes(
  checkIns: CheckIn[],
  habitId: string,
  now: Date = new Date(),
  windowDays: number = CHECK_ORDER_WINDOW_DAYS,
  minSamples: number = CHECK_ORDER_MIN_SAMPLES,
): number | null {
  const cutoff = now.getTime() - windowDays * 86400000;
  const minutes: number[] = [];
  for (const ci of checkIns) {
    if (ci.habitId !== habitId || !ci.completed || !ci.checkedAt) continue;
    const t = new Date(ci.checkedAt).getTime();
    if (Number.isNaN(t) || t < cutoff) continue;
    const m = checkMinutesOf(ci.checkedAt);
    if (m !== null) minutes.push(m);
  }
  if (minutes.length < minSamples) return null;
  return median(minutes);
}

/** Median check time for every habit with enough data. */
export function checkTimeByHabit(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): Map<string, number> {
  const out = new Map<string, number>();
  for (const h of habits) {
    const m = medianCheckMinutes(checkIns, h.id, now);
    if (m !== null) out.set(h.id, m);
  }
  return out;
}

/**
 * Sort habits by learned routine slot (earliest first). Habits without
 * enough data keep their relative manual order AFTER the learned ones.
 * Stable: ties and unlearned habits never jump around.
 */
export function orderHabitsByCheckTime(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): Habit[] {
  const med = checkTimeByHabit(habits, checkIns, now);
  return [...habits]
    .map((h, i) => ({ h, i }))
    .sort((a, b) => {
      const ma = med.get(a.h.id);
      const mb = med.get(b.h.id);
      if (ma !== undefined && mb !== undefined) return ma - mb || a.i - b.i;
      if (ma !== undefined) return -1;
      if (mb !== undefined) return 1;
      return a.i - b.i;
    })
    .map((x) => x.h);
}

/** "07:30" — shown as a chip so the user SEES the app learning. */
export function formatCheckTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
