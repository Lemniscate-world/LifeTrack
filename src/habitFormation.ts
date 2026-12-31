// src/habitFormation.ts
// Habit formation (Lally et al., 2010; Gardner et al., 2022) and weekly
// progress feedback (Harkin et al., 2016; Burke et al., 2011).

import type { CheckIn, Habit } from './types';

export const LALLY_MEDIAN_DAYS = 66;

export interface HabitFormationStatus {
  habitId: string;
  name: string;
  color: string;
  /** Distinct completed days (full or partial) since the habit started. */
  repetitions: number;
  /** Calendar days since the habit was created (inclusive). */
  daysSinceStart: number;
  /** 0..100 toward the ~66-day median (capped). */
  pctToMedian: number;
  stage: 'starting' | 'building' | 'window' | 'consolidated';
  stageLabel: string;
  contextCue?: string;
  last14: ('done' | 'miss' | 'future')[];
}

export interface WeeklyHabitFeedback {
  habitId: string;
  name: string;
  color: string;
  doneLast7: number;
  donePrev7: number;
  delta: number;
  /** Short non-judgmental feedback line. */
  message: string;
}

function key(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startDateOf(habit: Habit, checkIns: CheckIn[]): Date | null {
  let start: Date | null = null;
  const created = habit.createdAt?.slice(0, 10);
  if (created && /^\d{4}-\d{2}-\d{2}$/.test(created)) {
    const [y, m, d] = created.split('-').map(Number);
    start = new Date(y, m - 1, d);
  }
  for (const c of checkIns) {
    if (c.habitId !== habit.id || !c.completed) continue;
    const [y, m, d] = c.date.split('-').map(Number);
    if (!y || !m || !d) continue;
    const dt = new Date(y, m - 1, d);
    if (!start || dt < start) start = dt;
  }
  return start;
}

function stageFor(reps: number): { stage: HabitFormationStatus['stage']; label: string } {
  if (reps >= LALLY_MEDIAN_DAYS) return { stage: 'consolidated', label: 'Consolidée (~66 répétitions)' };
  if (reps >= 21) return { stage: 'window', label: 'Fenêtre d’automaticité' };
  if (reps >= 7) return { stage: 'building', label: 'En construction' };
  return { stage: 'starting', label: 'Démarrage' };
}

/** Per-habit formation curve. Uses completed days, not streaks. */
export function computeHabitFormation(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): HabitFormationStatus[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out: HabitFormationStatus[] = [];

  for (const h of habits) {
    if (h.archived) continue;
    const doneDays = new Set(
      checkIns.filter((c) => c.habitId === h.id && c.completed && c.date <= key(today)).map((c) => c.date),
    );
    const start = startDateOf(h, checkIns);
    if (!start) continue;
    const daysSinceStart = Math.max(1, Math.round((today.getTime() - start.getTime()) / 86400000) + 1);
    const repetitions = doneDays.size;
    const pctToMedian = Math.min(100, Math.round((repetitions / LALLY_MEDIAN_DAYS) * 100));
    const { stage, label } = stageFor(repetitions);

    const last14: ('done' | 'miss' | 'future')[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const k = key(d);
      if (d < start) last14.push('future');
      else last14.push(doneDays.has(k) ? 'done' : 'miss');
    }

    out.push({
      habitId: h.id,
      name: h.name,
      color: h.color,
      repetitions,
      daysSinceStart,
      pctToMedian,
      stage,
      stageLabel: label,
      contextCue: h.contextCue,
      last14,
    });
  }

  out.sort((a, b) => b.pctToMedian - a.pctToMedian || a.name.localeCompare(b.name));
  return out;
}

/** Last 7 days vs previous 7 days per active habit. */
export function computeWeeklyFeedback(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): WeeklyHabitFeedback[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const last7Keys: string[] = [];
  const prev7Keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    last7Keys.push(key(d));
  }
  for (let i = 7; i < 14; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    prev7Keys.push(key(d));
  }
  const doneSet = new Set(checkIns.filter((c) => c.completed).map((c) => `${c.habitId}|${c.date}`));

  const out: WeeklyHabitFeedback[] = [];
  for (const h of habits) {
    if (h.archived) continue;
    const doneLast7 = last7Keys.filter((k) => doneSet.has(`${h.id}|${k}`)).length;
    const donePrev7 = prev7Keys.filter((k) => doneSet.has(`${h.id}|${k}`)).length;
    const delta = doneLast7 - donePrev7;
    const message = delta > 0
      ? `+${delta} jour${delta > 1 ? 's' : ''} vs la semaine précédente — continue.`
      : delta < 0
        ? `${Math.abs(delta)} jour${Math.abs(delta) > 1 ? 's' : ''} de moins : réduis le périmètre, garde le noyau.`
        : doneLast7 > 0
          ? 'Stable — un bon socle.'
          : 'Aucune coche sur 7 jours : une version 2 min suffit pour relancer.';
    out.push({
      habitId: h.id, name: h.name, color: h.color,
      doneLast7, donePrev7, delta, message,
    });
  }
  out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || b.doneLast7 - a.doneLast7);
  return out;
}
