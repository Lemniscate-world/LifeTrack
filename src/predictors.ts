// src/predictors.ts
// Success predictors: habits or sub-habits whose completion on a day is
// associated with a higher completion rate of a target habit on the same day.
// Pure, local, no storage side effects.

import type { CheckIn, Habit } from './types';

export const MIN_PREDICTOR_DAYS = 7;
export const MIN_PREDICTOR_UPLIFT = 10; // percentage points
export const MAX_SUCCESS_PREDICTORS = 5;

export interface PredictorUnit {
  /** Habit id (kind='habit') or sub-habit id (kind='sub'). */
  id: string;
  kind: 'habit' | 'sub';
  /** Parent/top-level habit id (for a habit unit, its own id). */
  habitId: string;
  subId?: string;
  /** Display label: habit name, or sub-habit label. */
  label: string;
  /** Parent habit name (for subtitles). */
  habitName: string;
  color: string;
}

export interface PredictorStat {
  unit: PredictorUnit;
  /** Number of tracked days in the paired window (from max start to yesterday). */
  days: number;
  daysWith: number;
  daysWithout: number;
  /** 0..1, null when the bucket has no day. */
  rateWith: number | null;
  rateWithout: number | null;
  /** Percentage points: (rateWith - rateWithout) * 100, rounded to 0.1. */
  upliftPct: number | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Local midnight of the habit's tracking start (createdAt, or earliest check-in). */
function startOfHabit(habit: Habit, checkIns: CheckIn[]): Date | null {
  let start: Date | null = null;
  if (habit.createdAt) {
    const d = new Date(habit.createdAt);
    if (!Number.isNaN(d.getTime())) {
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
  }
  for (const ci of checkIns) {
    if (ci.habitId !== habit.id) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ci.date)) continue;
    const [y, m, day] = ci.date.split('-').map(Number);
    if (!y || !m || !day) continue;
    const d = new Date(y, m - 1, day);
    if (!start || d < start) start = d;
  }
  return start;
}

/** All selectable predictor units for a target habit (habits + sub-habits). */
export function listPredictorUnits(habits: Habit[], targetHabitId: string): PredictorUnit[] {
  const units: PredictorUnit[] = [];
  for (const h of habits) {
    if (h.archived || h.id === targetHabitId) continue;
    units.push({
      id: h.id,
      kind: 'habit',
      habitId: h.id,
      label: h.name,
      habitName: h.name,
      color: h.color,
    });
    for (const sub of h.subHabits ?? []) {
      units.push({
        id: sub.id,
        kind: 'sub',
        habitId: h.id,
        subId: sub.id,
        label: sub.label,
        habitName: h.name,
        color: h.color,
      });
    }
  }
  return units;
}

/** Resolve stored predictor ids (habits or sub-habits) to current units. */
export function resolvePredictorUnits(ids: string[] | undefined, habits: Habit[]): PredictorUnit[] {
  if (!ids || ids.length === 0) return [];
  const all = new Map<string, PredictorUnit>();
  for (const h of habits) {
    if (h.archived) continue;
    all.set(h.id, {
      id: h.id, kind: 'habit', habitId: h.id, label: h.name, habitName: h.name, color: h.color,
    });
    for (const sub of h.subHabits ?? []) {
      all.set(sub.id, {
        id: sub.id, kind: 'sub', habitId: h.id, subId: sub.id, label: sub.label, habitName: h.name, color: h.color,
      });
    }
  }
  const out: PredictorUnit[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const unit = all.get(id);
    if (!unit) continue;
    seen.add(id);
    out.push(unit);
  }
  return out;
}

export function unitDoneOnDate(unit: PredictorUnit, checkIns: CheckIn[], key: string): boolean {
  const ci = checkIns.find((c) => c.habitId === unit.habitId && c.date === key);
  if (!ci) return false;
  if (unit.kind === 'sub') return !!unit.subId && (ci.subIds ?? []).includes(unit.subId);
  return ci.completed === true;
}

/** Today's completion status of a predictor unit (for grid chips). */
export function unitDoneToday(unit: PredictorUnit, checkIns: CheckIn[], now: Date = new Date()): boolean {
  return unitDoneOnDate(unit, checkIns, dateKey(now));
}

function buildDoneSet(checkIns: CheckIn[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const ci of checkIns) {
    if (!ci.completed) continue;
    let set = map.get(ci.habitId);
    if (!set) { set = new Set<string>(); map.set(ci.habitId, set); }
    set.add(ci.date);
  }
  return map;
}

function buildSubDoneSet(checkIns: CheckIn[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const ci of checkIns) {
    if (!ci.completed || !ci.subIds || ci.subIds.length === 0) continue;
    for (const subId of ci.subIds) {
      let set = map.get(subId);
      if (!set) { set = new Set<string>(); map.set(subId, set); }
      set.add(ci.date);
    }
  }
  return map;
}

/**
 * Same-day conditional success rate of `target` given a predictor unit.
 * Uses days from the later of the two tracking starts through yesterday
 * (today is excluded so partial days don't bias the estimate).
 */
export function computePredictorStats(
  target: Habit,
  unit: PredictorUnit,
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): PredictorStat | null {
  const parent = habits.find((h) => h.id === unit.habitId);
  if (!parent) return null;
  const targetStart = startOfHabit(target, checkIns);
  const unitStart = startOfHabit(parent, checkIns);
  if (!targetStart || !unitStart) return null;
  const start = targetStart > unitStart ? targetStart : unitStart;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (start >= today) return null;

  const done = buildDoneSet(checkIns);
  const subDone = buildSubDoneSet(checkIns);
  const targetDays = done.get(target.id) ?? new Set<string>();
  const predictorDays = unit.kind === 'sub'
    ? (subDone.get(unit.subId ?? '') ?? new Set<string>())
    : (done.get(unit.habitId) ?? new Set<string>());

  let days = 0;
  let daysWith = 0;
  let daysWithout = 0;
  let okWith = 0;
  let okWithout = 0;
  const cursor = new Date(start);
  let guard = 0;
  while (cursor < today && guard < 1500) {
    const key = dateKey(cursor);
    const targetOk = targetDays.has(key);
    const predOk = predictorDays.has(key);
    days++;
    if (predOk) {
      daysWith++;
      if (targetOk) okWith++;
    } else {
      daysWithout++;
      if (targetOk) okWithout++;
    }
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  if (days === 0) return null;
  const rateWith = daysWith > 0 ? okWith / daysWith : null;
  const rateWithout = daysWithout > 0 ? okWithout / daysWithout : null;
  const upliftPct = rateWith !== null && rateWithout !== null
    ? Math.round((rateWith - rateWithout) * 1000) / 10
    : null;
  return { unit, days, daysWith, daysWithout, rateWith, rateWithout, upliftPct };
}

/** Positive predictors worth suggesting for a target habit, strongest first. */
export function suggestPredictors(
  target: Habit,
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
  opts?: { limit?: number },
): PredictorStat[] {
  const pinned = new Set(target.successPredictors ?? []);
  const units = listPredictorUnits(habits, target.id).filter((u) => !pinned.has(u.id));
  const stats: PredictorStat[] = [];
  for (const unit of units) {
    const s = computePredictorStats(target, unit, habits, checkIns, now);
    if (!s) continue;
    if (s.days < MIN_PREDICTOR_DAYS) continue;
    if (s.daysWith < 2 || s.daysWithout < 2) continue;
    if (s.upliftPct === null || s.upliftPct < MIN_PREDICTOR_UPLIFT) continue;
    stats.push(s);
  }
  stats.sort((a, b) => (b.upliftPct ?? -Infinity) - (a.upliftPct ?? -Infinity) || b.days - a.days);
  return stats.slice(0, opts?.limit ?? 4);
}

/** Pinned predictors with their current stats (null when not enough history yet). */
export function pinnedPredictorStats(
  target: Habit,
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): { unit: PredictorUnit; stat: PredictorStat | null }[] {
  return resolvePredictorUnits(target.successPredictors, habits).map((unit) => ({
    unit,
    stat: computePredictorStats(target, unit, habits, checkIns, now),
  }));
}
