// src/jitai.ts
// Just-In-Time Adaptive Intervention (Nahum-Shani et al., 2018).
// Pure engine: looks at pinned success predictors and today's check-ins, then
// returns at most ONE timely micro-action. No spam: after 12:00 only, one
// suggestion, and the UI lets the user dismiss it for the day.

import type { CheckIn, Habit } from './types';
import { resolvePredictorUnits, unitDoneToday } from './predictors';

export type JitaiKind = 'protect' | 'support';

export interface JitaiAction {
  kind: 'habit' | 'sub';
  habitId: string;
  subId?: string;
  label: string;
}

export interface JitaiSuggestion {
  kind: JitaiKind;
  targetHabitId: string;
  targetHabitName: string;
  title: string;
  body: string;
  action: JitaiAction;
  actionLabel: string;
  missing: string[];
  done: string[];
  evidenceIds: string[];
}

const EXERCISE_RE = /\b(gym|sport|muscu|course|marche|mouvement|exercice|entra[iî]nement)\b/i;
const PMO_RE = /\b(no[\s-]?pmo|no[\s-]?fap|pmo|porn|abstinence|sexuel)\b/i;

function dayKey(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Build the single best JITAI nudge for right now, or null when there is
 * nothing timely/actionable (before noon, no pinned predictors, target done).
 */
export function computeJitaiSuggestion(
  habits: Habit[],
  checkIns: CheckIn[],
  now: Date = new Date(),
): JitaiSuggestion | null {
  if (now.getHours() < 12) return null;
  const active = habits.filter((h) => !h.archived);
  const today = dayKey(now);

  // Only targets that have pinned predictors and are NOT yet done today.
  let best: { suggestion: JitaiSuggestion; score: number } | null = null;

  for (const target of active) {
    const pinnedIds = target.successPredictors ?? [];
    if (pinnedIds.length === 0) continue;
    const units = resolvePredictorUnits(pinnedIds, habits);
    if (units.length === 0) continue;

    const doneChecks = checkIns.some((c) => c.habitId === target.id && c.date === today && c.completed);
    if (doneChecks) continue;

    const allDone = units.every((u) => unitDoneToday(u, checkIns, now));
    const missingUnits = units.filter((u) => !unitDoneToday(u, checkIns, now));
    const missing = missingUnits.map((u) => (u.kind === 'sub' ? `${u.habitName} · ${u.label}` : u.label));
    const done = units.filter((u) => unitDoneToday(u, checkIns, now)).map((u) => u.label);

    if (allDone) {
      const plan = target.ifThen?.[0];
      const micro = plan ? `${plan.action}` : `version 2 min de « ${target.name} »`;
      const suggestion: JitaiSuggestion = {
        kind: 'support',
        targetHabitId: target.id,
        targetHabitName: target.name,
        title: `Conditions réunies pour « ${target.name} »`,
        body: `Tes prédicteurs sont faits aujourd'hui (${done.join(', ')}). C'est le moment de passer à l'action : ${micro}.`,
        action: {
          kind: 'habit', habitId: target.id, label: target.name,
        },
        actionLabel: 'Cocher maintenant',
        missing,
        done,
        evidenceIds: ['nahum-shani-2018', 'gollwitzer-1999'],
      };
      const score = 50 + done.length;
      if (!best || score > best.score) best = { suggestion, score };
      continue;
    }

    // Protect mode: a pinned predictor is missing. Prefer a missing exercise
    // habit as a low-effort alternative when the target is an avoidance goal.
    const missingExercise = missingUnits.find((u) =>
      u.kind === 'habit' && EXERCISE_RE.test(u.label) && PMO_RE.test(target.name));
    const firstMissing = missingExercise ?? missingUnits[0];
    const plan = target.ifThen?.[0];
    const micro = plan
      ? `${plan.cue} → ${plan.action}`
      : missingExercise
        ? `10 min de mouvement suffisent pour décharger l'envie : ${firstMissing.label}.`
        : `Fais une version minimale de « ${firstMissing.label} » (2 min) pour protéger « ${target.name} ».`;
    const suggestion: JitaiSuggestion = {
      kind: 'protect',
      targetHabitId: target.id,
      targetHabitName: target.name,
      title: `Juste-à-temps : protéger « ${target.name} »`,
      body: `Il manque ${missing.join(', ')} aujourd'hui. ${micro}`,
      action: firstMissing.kind === 'sub'
        ? {
            kind: 'sub', habitId: firstMissing.habitId, subId: firstMissing.subId, label: firstMissing.label,
          }
        : {
            kind: 'habit', habitId: firstMissing.habitId, label: firstMissing.label,
          },
      actionLabel: `Faire : ${firstMissing.label}`,
      missing,
      done,
      evidenceIds: [
        'nahum-shani-2018',
        ...(missingExercise ? ['linke-2015'] : []),
        ...(plan ? ['gollwitzer-1999'] : []),
      ],
    };
    // Prefer the target with the fewest missing predictors (closest to action)
    // and a real implementation intention.
    const score = 100 - missing.length * 2 + (plan ? 5 : 0) + (missingExercise ? 3 : 0);
    if (!best || score > best.score) best = { suggestion, score };
  }

  return best?.suggestion ?? null;
}

/** Click action for the JITAI banner (pure: returns what to toggle). */
export function jitaiActionDone(
  action: JitaiAction,
  checkIns: CheckIn[],
  now: Date = new Date(),
): boolean {
  const today = dayKey(now);
  const ci = checkIns.find((c) => c.habitId === action.habitId && c.date === today);
  if (!ci || !ci.completed) return false;
  if (action.kind === 'sub' && action.subId) return (ci.subIds ?? []).includes(action.subId);
  return true;
}
