// src/privateCheck.ts
// Non-diagnostic summary of optional private control check-ins. Inspired by
// the six PPCS dimensions (Bőthe et al. 2018) and the ICD-11 CSBD framing
// (Kraus et al. 2018): control, priority, conflict, relapse, distress,
// functioning. Deliberately NOT a score or a diagnosis.

import type { PrivateControlCheck } from './types';

export interface PrivateCheckSummary {
  count: number;
  latest: PrivateControlCheck | null;
  /** Direction of the latest check vs the previous one (if both exist). */
  trend: 'improving' | 'worsening' | 'stable' | 'unknown';
  /** Plain-language observation, no diagnosis and no alarmist score. */
  message: string;
}

/** Higher = more difficulty on these dimensions (control is reversed). */
function difficultyScore(c: PrivateControlCheck): number {
  return (
    (6 - c.control)
    + c.priority
    + c.conflict
    + c.relapse
    + c.distress
    + c.functioning
  ) / 6;
}

export function summarizePrivateChecks(checks: PrivateControlCheck[]): PrivateCheckSummary {
  const sorted = [...checks].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) {
    return { count: 0, latest: null, trend: 'unknown', message: 'Aucun bilan pour l’instant — rien n’est obligatoire.' };
  }
  const latest = sorted[sorted.length - 1];
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  let trend: PrivateCheckSummary['trend'] = 'unknown';
  if (prev) {
    const diff = difficultyScore(prev) - difficultyScore(latest);
    trend = diff > 0.25 ? 'improving' : diff < -0.25 ? 'worsening' : 'stable';
  }
  const last = latest;
  let message: string;
  if (trend === 'improving') {
    message = 'Les derniers signaux vont vers plus de maîtrise et moins de retentissement. Continue ce qui t’aide.';
  } else if (trend === 'worsening') {
    message = 'Les signaux récents pèsent un peu plus. C’est une observation, pas un verdict : réduis les déclencheurs et parles-en à une personne de confiance ou à un professionnel si ça dure.';
  } else if (trend === 'stable') {
    message = 'Signaux stables entre les deux derniers bilans. Observe ce qui précède les moments difficiles.';
  } else if (last.control <= 2 || last.distress >= 4 || last.functioning >= 4) {
    message = 'Premier bilan : certains signaux méritent ton attention — sans jugement.';
  } else {
    message = 'Premier bilan enregistré. Compare-le aux prochains pour voir une tendance.';
  }
  return { count: sorted.length, latest, trend, message };
}
