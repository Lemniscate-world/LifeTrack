// src/nOf1.ts
// Single-case N-of-1 experiment evaluation (Lillie et al., 2011).
// An experiment has a pre-registered criterion and an optional numeric target.
// This module only summarizes the user's own data; it never claims causality.

import type { CheckIn, Experiment, Habit } from './types';

export interface NOf1Status {
  experimentId: string;
  totalDays: number;
  elapsedDays: number;
  daysRemaining: number;
  /** Percent of elapsed days where at least one linked habit was completed. */
  rate: number;
  targetRate: number;
  successDays: number;
  due: boolean;
  verdict: 'running' | 'reached' | 'not-reached';
  /** Pre-registered criterion, or a default reminder when absent. */
  criterion: string;
  autoConclusion: string;
}

function parseKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function keyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function evaluateNOf1(
  exp: Experiment,
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): NOf1Status {
  const start = parseKey(exp.startDate) ?? parseKey(now ? keyOf(now) : keyOf(new Date()));
  const fallbackEnd = start ? new Date(start) : new Date(now);
  fallbackEnd.setDate(fallbackEnd.getDate() + 13);
  const end = parseKey(exp.endDate) ?? fallbackEnd;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startD = start ?? today;
  const totalDays = Math.max(1, Math.round((end.getTime() - startD.getTime()) / 86400000) + 1);
  const elapsedRaw = Math.floor((today.getTime() - startD.getTime()) / 86400000) + 1;
  const elapsedDays = Math.max(0, Math.min(totalDays, elapsedRaw));
  const due = today.getTime() >= end.getTime();
  const targetRate = typeof exp.targetRate === 'number' && Number.isFinite(exp.targetRate)
    ? Math.max(0, Math.min(100, Math.round(exp.targetRate)))
    : 70;

  const linked = new Set((exp.linkedHabits ?? []).filter((id) => habits.some((h) => h.id === id)));
  const doneDays = new Set<string>();
  for (const c of checkIns) {
    if (!c.completed || !linked.has(c.habitId)) continue;
    if (c.date < exp.startDate || c.date > exp.endDate) continue;
    doneDays.add(c.date);
  }
  const successDays = doneDays.size;
  const rate = elapsedDays > 0 ? Math.round((successDays / elapsedDays) * 1000) / 10 : 0;
  const verdict: NOf1Status['verdict'] = due
    ? (rate >= targetRate ? 'reached' : 'not-reached')
    : 'running';
  const criterion = exp.successCriterion?.trim()
    || `Atteindre au moins ${targetRate} % de jours actifs sur la période.`;
  const autoConclusion = verdict === 'reached'
    ? `Critère atteint : ${successDays}/${elapsedDays} jours actifs (${rate} % ≥ ${targetRate} %). ${criterion ? `Critère : ${criterion}` : ''}`.trim()
    : verdict === 'not-reached'
      ? `Critère non atteint : ${successDays}/${elapsedDays} jours actifs (${rate} % < ${targetRate} %). ${criterion ? `Critère : ${criterion}` : ''}`.trim()
      : `En cours : ${successDays}/${elapsedDays} jours actifs (${rate} % pour l'instant, cible ${targetRate} %).`;

  return {
    experimentId: exp.id,
    totalDays,
    elapsedDays,
    daysRemaining: Math.max(0, totalDays - elapsedDays),
    rate,
    targetRate,
    successDays,
    due,
    verdict,
    criterion,
    autoConclusion,
  };
}

/** Default duration window used by the quick N-of-1 builder. */
export function nOf1Window(start: Date, days: number): { startDate: string; endDate: string } {
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const e = new Date(s);
  e.setDate(e.getDate() + Math.max(1, days) - 1);
  return { startDate: keyOf(s), endDate: keyOf(e) };
}
