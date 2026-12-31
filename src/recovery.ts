// src/recovery.ts
// Compassionate "never miss twice" recovery (Lally et al. 2010; Wohl et al.
// 2010; Neff 2003). Detects habits missed yesterday that are still unchecked
// today, and returns a shame-free micro-action instead of a guilt trip.

import type { CheckIn, Habit } from './types';

export interface RecoveryItem {
  habitId: string;
  habitName: string;
  color: string;
  lastDone: string;
  /** Sub-habit to check for a soft validation, when available. */
  softSubId?: string;
  softSubLabel?: string;
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftDays(now: Date, delta: number): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + delta);
  return d;
}

/**
 * Active habits with a recent success that missed yesterday and are still
 * unchecked today. Bounded to 3 items and to last successes within 14 days to
 * avoid turning old dormant habits into a guilt wall.
 */
export function findRecoveryItems(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): RecoveryItem[] {
  const today = dateKey(now);
  const yesterday = dateKey(shiftDays(now, -1));
  const cutoff = dateKey(shiftDays(now, -14));
  const out: { item: RecoveryItem; lastDone: string }[] = [];

  for (const h of habits) {
    if (h.archived) continue;
    const mine = checkIns.filter((c) => c.habitId === h.id && c.completed && c.date <= today);
    const todayCi = mine.find((c) => c.date === today);
    if (todayCi?.completed) continue;
    const doneBeforeToday = mine.filter((c) => c.date < today);
    if (doneBeforeToday.length === 0) continue;
    if (doneBeforeToday.some((c) => c.date === yesterday)) continue;
    const lastDone = doneBeforeToday.reduce((max, c) => (c.date > max ? c.date : max), '');
    if (!lastDone || lastDone < cutoff) continue;

    // Use the first unchecked sub-habit as the soft path when it exists.
    const checkedSubs = new Set(todayCi?.subIds ?? []);
    const soft = (h.subHabits ?? []).find((s) => !checkedSubs.has(s.id));
    out.push({
      lastDone,
      item: {
        habitId: h.id,
        habitName: h.name,
        color: h.color,
        lastDone,
        softSubId: soft?.id,
        softSubLabel: soft?.label,
      },
    });
  }

  out.sort((a, b) => b.lastDone.localeCompare(a.lastDone));
  return out.slice(0, 3).map((x) => x.item);
}

/** Shame-free header for the recovery banner. */
export function recoveryHeadline(items: RecoveryItem[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return `Hier a manqué pour « ${items[0].habitName} » — pas grave.`;
  return `Hier a manqué pour ${items.length} habitudes — pas grave.`;
}

/** Evidence-grounded reminder shown under the headline. */
export function recoveryMessage(item: RecoveryItem): string {
  if (item.softSubId && item.softSubLabel) {
    return `Un jour manqué n'efface pas la progression (~66 j, Lally). Coche juste « ${item.softSubLabel} » : la version douce suffit.`;
  }
  return `Un jour manqué n'efface pas la progression (~66 j, Lally). Fais la version 2 min aujourd'hui, sans culpabilité (Wohl, Neff).`;
}
