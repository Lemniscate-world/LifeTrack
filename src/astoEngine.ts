// src/missionEngine.ts
// Zero-touch mission engine: at startup (and on the ingestion heartbeat) the
// engine reads the sky — upcoming transits and planetary aspects — matches it
// to the user's weak life domains, and creates the matching missions
// automatically. No clicks. Idempotent by (body, sign) dedupe; opt-out via the
// missionAutoEnabled preference.

import {
  addMission, getMissions, getHabits, getCheckInsForHabit, exportAllData, getPreferences,
} from './store';
import { suggestMissionsFromSky } from './asto';
import { ascendantLongitude } from './astrology';
import type { AppData, Mission, MissionTransitWindow } from './types';

// Habit category → life domain (used to detect weak domains). Kept local to the
// mission engine: the former preference engine was removed in v0.7.
const CATEGORY_DOMAINS: Record<string, string[]> = {
  health: ['sleep', 'training', 'nutrition', 'energy'],
  work: ['focus', 'cognitive'],
  personal: ['mood', 'social', 'stress'],
  learning: ['cognitive', 'focus'],
};

/** Count completed days for a habit over the last `days` days. */
function recentRate(habitId: string, checkIns: AppData['checkIns'], days: number, now: Date): number {
  const start = new Date(now.getTime() - (days - 1) * 86400000);
  const prefix = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  const set = new Set<string>();
  for (const c of checkIns) {
    if (c.habitId === habitId && c.completed && c.date >= prefix) set.add(c.date);
  }
  return set.size;
}

/** Weak life domains: habits tracked but completed < 50% over the last 14 days. */
function detectWeakDomains(d: AppData, now: Date): string[] {
  const weak = new Set<string>();
  const active = (d.habits ?? []).filter((h) => !h.archived);
  const checkIns = d.checkIns ?? [];
  for (const h of active) {
    const domains = CATEGORY_DOMAINS[h.category ?? 'personal'] ?? [];
    const tracked = checkIns.some((c) => c.habitId === h.id);
    if (tracked && recentRate(h.id, checkIns, 14, now) / 14 < 0.5) {
      for (const d2 of domains) weak.add(d2);
    }
  }
  return [...weak];
}

/** Natal Ascendant longitude from the birth info stored in preferences (if any). */
function natalAscendant(): number | undefined {
  const p = getPreferences();
  if (!p.birthDate || p.birthLat === undefined || p.birthLon === undefined) return undefined;
  const date = new Date(`${p.birthDate}T${p.birthTime || '12:00'}:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  try {
    return ascendantLongitude(date, { lat: p.birthLat, lon: p.birthLon });
  } catch {
    return undefined;
  }
}

/**
 * Run one auto-mission pass. Creates at most `maxAuto` missions (weak-domain
 * transits first). Returns the number created.
 */
export function runAutoAsto(maxAuto = 2): number {
  try {
    if (getPreferences().missionAutoEnabled === false) return 0;
    const d = exportAllData() as unknown as AppData;
    const habits = getHabits();
    const checkIns = habits.flatMap((h) => getCheckInsForHabit(h.id));
    const suggestions = suggestMissionsFromSky({
      habits,
      checkIns,
      weakDomains: detectWeakDomains(d, new Date()),
      existingMissions: getMissions(),
      ascendantLon: natalAscendant(),
      now: new Date(),
    });
    const coveredBodies = new Set(
      getMissions()
        .filter((m): m is Mission & { window: MissionTransitWindow } => m.window.kind === 'transit')
        .map((m) => m.window.body),
    );
    let created = 0;
    for (const s of suggestions) {
      if (!s.autoCreate || created >= maxAuto) break;
      if (s.window.kind === 'transit') {
        if (coveredBodies.has(s.window.body)) continue;
        coveredBodies.add(s.window.body);
      }
      addMission({
        name: s.name,
        objective: s.objective,
        habitIds: s.habitIds,
        window: s.window,
        quota: s.quota,
      });
      created++;
    }
    return created;
  } catch {
    return 0;
  }
}
