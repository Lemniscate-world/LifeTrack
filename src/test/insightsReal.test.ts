// src/test/insightsReal.test.ts
// Tests du moteur Insights réel (src/insightsReal.ts).
// Chaque chiffre affiché doit venir des données, avec des dénominateurs exacts
// (jours suivis, fenêtres fermées à hier) et aucun faux 0 % ni lien non fiable.

import { describe, it, expect } from 'vitest';
import type { CapacityRating, CheckIn, CorrelationResult, Habit } from '../types';
import { shiftDateKey } from '../dates';
import {
  computeInsights,
  __test,
  formatFrDateKey,
  formatFrShortDateKey,
  formatFrWeekdayDateKey,
  formatPValue,
  formatCoef,
  MIN_WEEKDAY_OPPS,
  MIN_TIMESTAMP_N,
  MIN_TREND_WEEKS,
  MIN_LINK_N,
  MIN_PACE_OPPS,
  PACE_DELTA_PTS,
  WATCH_DAYS,
  FR_WEEKDAY_SHORT,
  FR_WEEKDAY_LONG,
  type InsightsInput,
  type InsightsReport,
} from '../insightsReal';

// --- Fabriques de fixtures (100 % déterministes, aucune horloge réelle) ---

/** Jeudi 24 décembre 2026, 12 h locales → aujourd'hui = 2026-12-24, hier = 2026-12-23. */
const NOW = new Date(2026, 11, 24, 12, 0, 0);
/** Lundi 28 décembre 2026 → hier = dimanche 2026-12-27 (semaines complètes nettes). */
const MONDAY_NOW = new Date(2026, 11, 28, 12, 0, 0);

function mkHabit(
  id: string,
  name: string,
  createdAt = '2026-11-01T08:00:00',
  extra: Partial<Habit> = {},
): Habit {
  return {
    id,
    name,
    color: '#6366f1',
    goal: 1,
    createdAt,
    archived: false,
    order: 0,
    ...extra,
  };
}

function ci(habitId: string, date: string, completed: boolean, checkedAt?: string): CheckIn {
  return { habitId, date, completed, ...(checkedAt ? { checkedAt } : {}) };
}

function done(habitId: string, dates: string[], checkedAt?: (date: string) => string | undefined): CheckIn[] {
  return dates.map((date) => ci(habitId, date, true, checkedAt?.(date)));
}

/** Clé locale d'un horodatage construit en heure locale (indépendant du fuseau de la CI). */
function localIso(y: number, m: number, d: number, h: number, min = 0): string {
  return new Date(y, m - 1, d, h, min).toISOString();
}

/** Liste inclusive de clés entre start et end. */
function span(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 5000) {
    out.push(cur);
    cur = shiftDateKey(cur, 1);
    guard++;
  }
  return out;
}

function report(input: Partial<InsightsInput> & { habits: Habit[] }): InsightsReport {
  return computeInsights({
    habits: input.habits,
    checkIns: input.checkIns ?? [],
    moods: input.moods,
    energies: input.energies,
    concentrations: input.concentrations,
    depressions: input.depressions,
    capacities: input.capacities,
    capacityRatings: input.capacityRatings,
    now: input.now ?? NOW,
  });
}

// ============================================================================
// 1. Formatage & seuils
// ============================================================================

describe('insightsReal — formatage français et seuils', () => {
  it('formate les dates en français sans dépendre de la locale système', () => {
    expect(formatFrDateKey('2026-12-01')).toBe('1 décembre 2026');
    expect(formatFrDateKey('2026-01-05')).toBe('5 janvier 2026');
    expect(formatFrShortDateKey('2026-01-05')).toBe('5 janv.');
    expect(formatFrShortDateKey('2026-08-15')).toBe('15 août');
    expect(formatFrWeekdayDateKey('2026-12-24')).toBe('jeudi 24 décembre 2026');
    expect(formatFrWeekdayDateKey('2026-12-21')).toBe('lundi 21 décembre 2026');
  });

  it('formate les p-values et coefficients (virgule, < 0,001, signe)', () => {
    expect(formatPValue(0.0004)).toBe('p < 0,001');
    expect(formatPValue(0.0234)).toBe('p = 0,023');
    expect(formatPValue(0.05)).toBe('p = 0,050');
    expect(formatPValue(0.2, 'q')).toBe('q = 0,200');
    expect(formatPValue(Number.NaN)).toBe('p = n/a');
    expect(formatPValue(Number.POSITIVE_INFINITY)).toBe('p = n/a');
    expect(formatCoef(0.672)).toBe('+0,67');
    expect(formatCoef(-1.2)).toBe('−1,20');
    expect(formatCoef(0)).toBe('+0,00');
  });

  it('expose les seuils et les libellés de jours', () => {
    expect(MIN_WEEKDAY_OPPS).toBe(5);
    expect(MIN_TIMESTAMP_N).toBe(20);
    expect(MIN_TREND_WEEKS).toBe(10);
    expect(MIN_LINK_N).toBe(8);
    expect(MIN_PACE_OPPS).toBe(10);
    expect(PACE_DELTA_PTS).toBe(15);
    expect(WATCH_DAYS).toBe(3);
    expect(FR_WEEKDAY_SHORT).toEqual(['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']);
    expect(FR_WEEKDAY_LONG[4]).toBe('jeudi');
  });
});

// ============================================================================
// 2. Rapport vide : zéro invention, tout est null / vide / « aucune donnée »
// ============================================================================

describe('insightsReal — rapport vide', () => {
  const r = report({ habits: [] });

  it('horodate et résume la journée sans aucune habitude', () => {
    expect(r.generatedAt).toBe(NOW.toISOString());
    expect(r.today).toBe('2026-12-24');
    expect(r.todaySummary).toEqual({
      date: '2026-12-24',
      weekdayLabel: 'jeudi',
      activeCount: 0,
      doneCount: 0,
      allDone: false,
      active: [],
    });
  });

  it('remplit la couverture de zéros et de null (pas de dates inventées)', () => {
    expect(r.coverage).toEqual({
      habitCount: 0,
      activeCount: 0,
      archivedCount: 0,
      checkInCount: 0,
      completedCount: 0,
      explicitMissCount: 0,
      trackedDays: 0,
      firstDate: null,
      lastDate: null,
      timestampedCount: 0,
      timestampedFirstDate: null,
      moodDays: 0,
      energyDays: 0,
      concentrationDays: 0,
      depressionDays: 0,
      capacityRatingCount: 0,
    });
  });

  it('laisse tous les taux à null (aucune opportunité → aucun 0 % trompeur)', () => {
    expect(r.summary).toEqual({
      rate7: null,
      rate30: null,
      ratePrev30: null,
      delta30: null,
      done7: 0,
      opp7: 0,
      done30: 0,
      opp30: 0,
      donePrev30: 0,
      oppPrev30: 0,
      perfectDays7: 0,
      perfectDays30: 0,
      trackedDays7: 0,
      trackedDays30: 0,
      bestCurrentStreak: null,
    });
  });

  it('trace 30 jours vides et aucune série, aucun test, aucun constat', () => {
    expect(r.evolution30).toHaveLength(30);
    expect(r.evolution30[0].date).toBe('2026-11-24');
    expect(r.evolution30[29].date).toBe('2026-12-23');
    expect(r.evolution30.every((p) => p.opportunities === 0 && p.pct === null && p.done === 0)).toBe(true);
    expect(r.weekly).toEqual([]);
    expect(r.trend).toBeNull();
    expect(r.shift).toBeNull();
    expect(r.timeOfDay).toBeNull();
    expect(r.links).toEqual([]);
    expect(r.findings).toEqual([]);
    expect(r.habits).toEqual([]);
    expect(r.activeHabits).toEqual([]);
    expect(r.archivedHabits).toEqual([]);
  });

  it('décrit le rythme hebdomadaire comme non testé', () => {
    expect(r.weekday.days.map((d) => d.label)).toEqual(['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.']);
    expect(r.weekday.days.map((d) => d.longLabel)).toEqual([
      'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche',
    ]);
    expect(r.weekday.days.every((d) => d.done === 0 && d.opportunities === 0 && d.rate === null)).toBe(true);
    expect(r.weekday.chi2).toBeNull();
    expect(r.weekday.p).toBeNull();
    expect(r.weekday.significant).toBe(false);
    expect(r.weekday.best).toBeNull();
    expect(r.weekday.worst).toBeNull();
    expect(r.weekday.totalOpportunities).toBe(0);
    expect(r.weekday.totalDone).toBe(0);
    expect(r.weekday.trackedDays).toBe(0);
  });

  it('liste la disponibilité des données avec les seuils minimaux', () => {
    expect(r.readiness.map((x) => x.key)).toEqual([
      'checkins', 'timestamps', 'mood', 'energy', 'concentration', 'depression', 'capacities',
    ]);
    expect(r.readiness.map((x) => x.minCount)).toEqual([14, 20, 15, 15, 15, 15, 10]);
    for (const row of r.readiness) {
      expect(row.count).toBe(0);
      expect(row.firstDate).toBeNull();
      expect(row.lastDate).toBeNull();
      expect(row.status).toBe('empty');
      expect(row.note).toBe('aucune donnée');
    }
  });
});

// ============================================================================
// 3. Fenêtres fermées, dénominateurs, ratés explicites et aujourd'hui
// ============================================================================

describe('insightsReal — fenêtres de jours complets et dénominateurs', () => {
  // Habitude suivie depuis le 25 nov. 2026 ; maintenant = 24 déc. 2026.
  // Période fermée : 25 nov. → 23 déc. = 29 jours.
  const habit = mkHabit('a', 'Lecture', '2026-11-25T08:00:00');
  const checkIns: CheckIn[] = [
    ci('a', '2026-12-01', true), // dans les 30 j et les 30 j précédents
    ci('a', '2026-12-10', false), // raté explicite
    ci('a', '2026-12-17', true), // dans les 7 j
    ci('a', '2026-12-23', true), // hier
    ci('a', '2026-12-24', true), // aujourd'hui : hors fenêtres fermées, compte pour la série
  ];
  const r = report({ habits: [habit], checkIns });
  const h = r.habits[0];

  it('démarre le dénominateur au début du suivi et l’arrête hier', () => {
    expect(h.startDate).toBe('2026-11-25');
    expect(h.endDate).toBe('2026-12-23');
    expect(h.trackedDays).toBe(29);
    expect(h.completedDays).toBe(3);
    expect(h.explicitMisses).toBe(1);
    expect(h.lifetimeRate).toBe(10); // 3/29 = 10,34 → 10 %
    expect(r.coverage.trackedDays).toBe(29);
  });

  it('compte les fenêtres 7 j et 30 j avec leurs propres dénominateurs', () => {
    expect(h.opp7).toBe(7);
    expect(h.done7).toBe(2); // 17 et 23 déc. (aujourd'hui exclu)
    expect(h.rate7).toBe(29);
    expect(h.opp30).toBe(29); // intersection 25 nov. → 23 déc.
    expect(h.done30).toBe(3);
    expect(h.rate30).toBe(10);
    // 30 jours précédents (25 oct. → 23 nov.) : aucun jour suivi avant le 25 nov.
    expect(h.oppPrev30).toBe(0);
    expect(h.donePrev30).toBe(0);
    expect(h.ratePrev30).toBeNull();
    expect(h.delta30).toBeNull();
  });

  it('compte la coche d’aujourd’hui pour la série et le record, pas pour les taux fermés', () => {
    expect(h.doneToday).toBe(true);
    expect(h.lastDone).toBe('2026-12-24');
    expect(h.daysSinceLastDone).toBe(0);
    expect(h.currentStreak).toBe(2); // 24 + 23 déc.
    expect(h.bestStreak).toBe(2);
    expect(h.bestStreakEnd).toBe('2026-12-24');
  });

  it('décrit les 30 derniers jours fermés (fait / raté ou non fait / hors suivi)', () => {
    expect(h.last30).toHaveLength(30);
    expect(h.last30[0]).toBe('off'); // 24 nov., avant le début du suivi
    expect(h.last30[1]).toBe('missed'); // 25 nov.
    expect(h.last30[29]).toBe('done'); // 23 déc.
    // 1er déc. (index 7), 17 déc. (index 23) et 23 déc. (index 29) cochés ; 1 seul jour hors suivi.
    expect(h.last30[7]).toBe('done');
    expect(h.last30[23]).toBe('done');
    expect(h.last30.filter((s) => s === 'done')).toHaveLength(3);
    expect(h.last30.filter((s) => s === 'missed')).toHaveLength(26);
    expect(h.last30.filter((s) => s === 'off')).toHaveLength(1);
  });

  it('calcule les opportunités par jour de semaine sur la période de suivi', () => {
    // 29 jours du mercredi 25 nov. au mercredi 23 déc. : 5 mercredis, 4 autres jours.
    const byLabel = Object.fromEntries(h.weekday.map((d) => [d.label, d]));
    expect(h.weekday.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(byLabel['mer.']).toMatchObject({ done: 1, opportunities: 5, rate: 20 });
    expect(byLabel['mar.']).toMatchObject({ done: 1, opportunities: 4, rate: 25 });
    expect(byLabel['jeu.']).toMatchObject({ done: 1, opportunities: 4, rate: 25 });
    expect(byLabel['lun.']).toMatchObject({ done: 0, opportunities: 4, rate: 0 });
    expect(h.weekday.reduce((s, d) => s + d.opportunities, 0)).toBe(29);
  });

  it('résume la couverture, les coches et les ratés de tout l’historique', () => {
    expect(r.coverage).toMatchObject({
      habitCount: 1,
      activeCount: 1,
      archivedCount: 0,
      checkInCount: 5,
      completedCount: 4,
      explicitMissCount: 1,
      firstDate: '2026-12-01',
      lastDate: '2026-12-24',
    });
  });

  it('résume les KPI globaux sur les habitudes actives', () => {
    expect(r.summary).toMatchObject({
      done7: 2,
      opp7: 7,
      rate7: 29,
      done30: 3,
      opp30: 29,
      rate30: 10,
      ratePrev30: null,
      delta30: null,
      trackedDays7: 7,
      trackedDays30: 29,
      perfectDays7: 2, // 17 et 23 déc. : seule habitude active suivie, cochée ces jours-là
      perfectDays30: 3, // + 1er déc.
    });
    expect(r.summary.bestCurrentStreak).toEqual({ habitId: 'a', name: 'Lecture', days: 2, best: 2 });
  });
});

describe('insightsReal — journée d’aujourd’hui, grâce et raté explicite', () => {
  it('accorde la grâce du jour quand aujourd’hui n’est pas coché', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({ habits: [h], checkIns: done('a', ['2026-12-22', '2026-12-23']) });
    expect(r.habits[0].doneToday).toBe(false);
    expect(r.habits[0].currentStreak).toBe(2);
    expect(r.todaySummary).toMatchObject({ activeCount: 1, doneCount: 0, allDone: false });
  });

  it('casse la série quand aujourd’hui est explicitement marqué non fait', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [...done('a', ['2026-12-22', '2026-12-23']), ci('a', '2026-12-24', false)],
    });
    expect(r.habits[0].doneToday).toBe(false);
    expect(r.habits[0].currentStreak).toBe(0);
    expect(r.habits[0].bestStreak).toBe(2); // le record reste acquis
    expect(r.habits[0].explicitMisses).toBe(0); // raté du jour hors période fermée
    expect(r.coverage.explicitMissCount).toBe(1);
  });

  it('ne prolonge pas la série à travers un jour manqué', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({ habits: [h], checkIns: done('a', ['2026-12-22', '2026-12-24']) });
    expect(r.habits[0].doneToday).toBe(true);
    expect(r.habits[0].currentStreak).toBe(1); // 23 déc. manqué → série repart à 1
    expect(r.habits[0].bestStreak).toBe(1);
    // À égalité de longueur, le record garde la première série atteinte.
    expect(r.habits[0].bestStreakEnd).toBe('2026-12-22');
  });

  it('ne compte jamais de série en cours pour une habitude archivée', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00', { archived: true });
    const r = report({ habits: [h], checkIns: done('a', ['2026-12-22', '2026-12-23', '2026-12-24']) });
    expect(r.habits[0].doneToday).toBe(true);
    expect(r.habits[0].currentStreak).toBe(0);
    expect(r.habits[0].bestStreak).toBe(2); // 22–23 déc. ; la coche du jour sort de la période archivée
    expect(r.todaySummary.active).toEqual([]);
    expect(r.todaySummary.activeCount).toBe(0);
  });

  it('détaille les habitudes actives du jour et allDone', () => {
    const h1 = mkHabit('a', 'A', '2026-12-01T08:00:00', { order: 0, color: '#111111' });
    const h2 = mkHabit('b', 'B', '2026-12-01T08:00:00', { order: 1, color: '#222222' });
    const h3 = mkHabit('c', 'C', '2026-12-01T08:00:00', { archived: true });
    const r = report({
      habits: [h1, h2, h3],
      checkIns: [...done('a', ['2026-12-24']), ...done('c', ['2026-12-24'])],
    });
    expect(r.todaySummary).toEqual({
      date: '2026-12-24',
      weekdayLabel: 'jeudi',
      activeCount: 2,
      doneCount: 1,
      allDone: false,
      active: [
        { id: 'a', name: 'A', color: '#111111', done: true },
        { id: 'b', name: 'B', color: '#222222', done: false },
      ],
    });
    // Les deux actives cochées → allDone
    const r2 = report({
      habits: [h1, h2],
      checkIns: [...done('a', ['2026-12-24']), ...done('b', ['2026-12-24'])],
    });
    expect(r2.todaySummary.allDone).toBe(true);
    expect(r2.todaySummary.doneCount).toBe(2);
  });

  it('utilise le libellé et la clé du jour fourni par now', () => {
    const r = report({ habits: [], now: MONDAY_NOW });
    expect(r.today).toBe('2026-12-28');
    expect(r.todaySummary.date).toBe('2026-12-28');
    expect(r.todaySummary.weekdayLabel).toBe('lundi');
  });
});

describe('insightsReal — habitude sans période fermée', () => {
  it('retourne des taux null (—) quand l’habitude vient d’être créée', () => {
    const h = mkHabit('a', 'Nouvelle', '2026-12-24T09:00:00');
    const r = report({ habits: [h] });
    const s = r.habits[0];
    expect(s.startDate).toBe('2026-12-24');
    expect(s.endDate).toBeNull();
    expect(s.trackedDays).toBe(0);
    expect(s.lifetimeRate).toBeNull();
    expect(s.rate7).toBeNull();
    expect(s.rate30).toBeNull();
    expect(s.ratePrev30).toBeNull();
    expect(s.delta30).toBeNull();
    expect([s.opp7, s.opp30, s.oppPrev30]).toEqual([0, 0, 0]);
    expect(s.last30.every((x) => x === 'off')).toBe(true);
    expect(s.weekday.every((d) => d.opportunities === 0 && d.rate === null)).toBe(true);
    expect(r.summary.rate7).toBeNull();
    expect(r.summary.rate30).toBeNull();
    expect(r.evolution30.every((p) => p.pct === null)).toBe(true);
  });

  it('compte quand même la coche du jour dans la série et le record', () => {
    const h = mkHabit('a', 'Nouvelle', '2026-12-24T09:00:00');
    const r = report({ habits: [h], checkIns: done('a', ['2026-12-24']) });
    expect(r.habits[0].doneToday).toBe(true);
    expect(r.habits[0].currentStreak).toBe(1);
    expect(r.habits[0].bestStreak).toBe(1);
    expect(r.habits[0].lastDone).toBe('2026-12-24');
    expect(r.habits[0].rate7).toBeNull(); // fenêtre fermée : rien à mesurer
    expect(r.summary.rate7).toBeNull();
  });
});

// ============================================================================
// 4. Habitudes archivées : fin à la dernière coche, jamais pénalisées après
// ============================================================================

describe('insightsReal — habitudes archivées', () => {
  it('arrête le dénominateur à la dernière coche (avant hier)', () => {
    const h = mkHabit('arch', 'Ancienne', '2026-11-01T08:00:00', { archived: true });
    const r = report({ habits: [h], checkIns: done('arch', span('2026-11-01', '2026-11-05')) });
    const s = r.archivedHabits[0];
    expect(s.archived).toBe(true);
    expect(s.endDate).toBe('2026-11-05');
    expect(s.trackedDays).toBe(5);
    expect(s.completedDays).toBe(5);
    expect(s.lifetimeRate).toBe(100);
    expect(s.opp7).toBe(0);
    expect(s.rate7).toBeNull();
    expect(s.opp30).toBe(0); // fenêtre 24 nov. → 23 déc. : hors période
    expect(s.rate30).toBeNull();
    // 30 jours précédents (25 oct. → 23 nov.) : recoupe nov. 1 → 5.
    expect(s.oppPrev30).toBe(5);
    expect(s.donePrev30).toBe(5);
    expect(s.ratePrev30).toBe(100);
    expect(s.delta30).toBeNull(); // rate30 null → pas de delta inventé
    expect(r.activeHabits).toEqual([]);
    expect(r.archivedHabits).toHaveLength(1);
  });

  it('inclut un raté explicite final dans la période fermée', () => {
    const h = mkHabit('arch', 'Ancienne', '2026-11-01T08:00:00', { archived: true });
    const r = report({
      habits: [h],
      checkIns: [
        ...done('arch', span('2026-11-01', '2026-11-05')),
        ci('arch', '2026-11-10', false),
      ],
    });
    const s = r.archivedHabits[0];
    expect(s.endDate).toBe('2026-11-10');
    expect(s.trackedDays).toBe(10);
    expect(s.completedDays).toBe(5);
    expect(s.lifetimeRate).toBe(50);
    expect(s.explicitMisses).toBe(1);
  });

  it('plafonne la fin à hier même si une coche existe aujourd’hui', () => {
    const h = mkHabit('arch', 'Ancienne', '2026-11-01T08:00:00', { archived: true });
    const r = report({
      habits: [h],
      checkIns: [...done('arch', ['2026-12-22', '2026-12-23', '2026-12-24'])],
    });
    const s = r.archivedHabits[0];
    expect(s.endDate).toBe('2026-12-23');
    expect(s.trackedDays).toBe(53); // 1er nov. → 23 déc. inclus
    expect(s.completedDays).toBe(2); // 22 et 23 déc. (24 exclu de la période fermée)
    expect(s.rate7).toBe(29); // 2/7
    expect(s.currentStreak).toBe(0);
    expect(s.bestStreak).toBe(2);
  });

  it('gère une archive sans aucune coche (période inconnue, taux null)', () => {
    const h = mkHabit('arch', 'Vide', '2026-11-01T08:00:00', { archived: true });
    const r = report({ habits: [h] });
    const s = r.archivedHabits[0];
    expect(s.startDate).toBe('2026-11-01');
    expect(s.endDate).toBeNull();
    expect(s.trackedDays).toBe(0);
    expect(s.lifetimeRate).toBeNull();
    expect(s.rate7).toBeNull();
    expect(s.rate30).toBeNull();
    expect(r.coverage.archivedCount).toBe(1);
    expect(r.coverage.trackedDays).toBe(0);
  });

  it('trie les archives par jours cochés décroissants puis par nom', () => {
    const a = mkHabit('a', 'Alpha', '2026-11-01T08:00:00', { archived: true });
    const b = mkHabit('b', 'Beta', '2026-11-01T08:00:00', { archived: true });
    const c = mkHabit('c', 'Gamma', '2026-11-01T08:00:00', { archived: true });
    const r = report({
      habits: [a, b, c],
      checkIns: [
        ...done('a', ['2026-11-01', '2026-11-02']),
        ...done('b', ['2026-11-01', '2026-11-02', '2026-11-03']),
        ...done('c', ['2026-11-01', '2026-11-02']),
      ],
    });
    expect(r.archivedHabits.map((x) => x.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
  });

  it('trie les actives par ordre et exclut les archives des séries/KPI', () => {
    const z = mkHabit('z', 'Z', '2026-12-01T08:00:00', { order: 2 });
    const a = mkHabit('a', 'A', '2026-12-01T08:00:00', { order: 0 });
    const m = mkHabit('m', 'M', '2026-12-01T08:00:00', { order: 1 });
    const r = report({ habits: [z, a, m] });
    expect(r.activeHabits.map((x) => x.name)).toEqual(['A', 'M', 'Z']);
    expect(r.habits.map((x) => x.name)).toEqual(['A', 'M', 'Z']); // archives vides
  });
});

// ============================================================================
// 5. Doublons, dates invalides et cohérence des coches
// ============================================================================

describe('insightsReal — robustesse des check-ins', () => {
  it('une coche effectuée prime sur un raté explicite le même jour', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [ci('a', '2026-12-20', true), ci('a', '2026-12-20', false)],
    });
    const s = r.habits[0];
    expect(s.done7).toBe(1);
    expect(s.explicitMisses).toBe(0);
    expect(s.lifetimeRate).toBe(4); // 1/23 (1er → 23 déc.)
    expect(r.coverage.checkInCount).toBe(2);
    expect(r.coverage.completedCount).toBe(1);
    expect(r.coverage.explicitMissCount).toBe(1);
  });

  it('ne compte qu’une fois par jour les coches dupliquées dans les taux', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [ci('a', '2026-12-20', true), ci('a', '2026-12-20', true)],
    });
    expect(r.habits[0].done7).toBe(1);
    expect(r.habits[0].rate7).toBe(14);
    expect(r.habits[0].lifetimeRate).toBe(4);
    expect(r.coverage.completedCount).toBe(2); // la couverture compte les lignes brutes
  });

  it('ignore les dates invalides dans les habitudes et la couverture', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [
        ci('a', '2026-12-20', true),
        ci('a', '2026-02-30', true),
        ci('a', '2026-13-01', true),
        ci('a', '2026-12-1', true),
        ci('a', 'pas-une-date', true),
      ],
    });
    expect(r.habits[0].done7).toBe(1);
    expect(r.habits[0].lifetimeRate).toBe(4);
    expect(r.coverage.checkInCount).toBe(1);
    expect(r.coverage.firstDate).toBe('2026-12-20');
    expect(r.coverage.lastDate).toBe('2026-12-20');
  });

  it('ignore les check-ins orphelins (habitude inexistante) dans les stats mais pas la couverture', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [ci('a', '2026-12-20', true), ci('inconnue', '2026-12-21', true)],
    });
    expect(r.habits[0].done7).toBe(1);
    expect(r.coverage.checkInCount).toBe(2);
    expect(r.coverage.lastDate).toBe('2026-12-21');
  });

  it('ne mute pas les entrées et reste déterministe', () => {
    const habits = [mkHabit('a', 'A', '2026-12-01T08:00:00')];
    const checkIns = done('a', ['2026-12-20', '2026-12-21']);
    const snapshotHabits = JSON.stringify(habits);
    const snapshotCheckIns = JSON.stringify(checkIns);
    const r1 = computeInsights({ habits, checkIns, now: NOW });
    const r2 = computeInsights({ habits, checkIns, now: NOW });
    expect(JSON.stringify(habits)).toBe(snapshotHabits);
    expect(JSON.stringify(checkIns)).toBe(snapshotCheckIns);
    expect(r1).toEqual(r2);
  });
});

// ============================================================================
// 6. Rythme hebdomadaire (chi² d'homogénéité + seuils d'effectifs)
// ============================================================================

describe('insightsReal — profil hebdomadaire et chi²', () => {
  it('calcule un χ² significatif quand chaque jour a assez d’opportunités et d’effectifs attendus', () => {
    // 8 semaines complètes (lun. 2 nov. → dim. 27 déc.) × 2 habitudes = 16 jours-habitudes/jour.
    const h1 = mkHabit('h1', 'H1', '2026-11-02T08:00:00');
    const h2 = mkHabit('h2', 'H2', '2026-11-02T08:00:00');
    const dates = span('2026-11-02', '2026-12-27').filter((d) => {
      const dow = new Date(d + 'T12:00:00').getDay();
      return dow >= 1 && dow <= 4; // lundi → jeudi cochés, vendredi → dimanche non
    });
    const r = report({
      habits: [h1, h2],
      checkIns: [...done('h1', dates), ...done('h2', dates)],
      now: MONDAY_NOW,
    });
    const wd = r.weekday;
    expect(wd.days.map((d) => d.opportunities)).toEqual([16, 16, 16, 16, 16, 16, 16]);
    expect(wd.days.map((d) => d.done)).toEqual([16, 16, 16, 16, 0, 0, 0]);
    expect(wd.days.map((d) => d.rate)).toEqual([100, 100, 100, 100, 0, 0, 0]);
    expect(wd.totalOpportunities).toBe(112);
    expect(wd.totalDone).toBe(64);
    expect(wd.trackedDays).toBe(56);
    expect(wd.best?.label).toBe('lun.');
    expect(wd.worst?.label).toBe('dim.');
    expect(wd.significant).toBe(true);
    expect(wd.chi2).not.toBeNull();
    expect(wd.chi2!).toBeGreaterThan(100);
    expect(wd.p).not.toBeNull();
    expect(wd.p!).toBeLessThan(0.001);

    const wf = r.findings.find((f) => f.kind === 'weekday');
    expect(wf).toBeDefined();
    expect(wf!.evidence).toBe('significatif');
    expect(wf!.title).toBe('Rythme hebdomadaire marqué');
    expect(wf!.body).toContain('lundi 100 % contre dimanche 0 % (100 pts d’écart)');
    expect(wf!.proof).toContain('ddl = 6');
    expect(wf!.proof).toContain('n = 16 et 16 jours-habitudes');
    expect(wf!.proof).toContain('p < 0,001');
  });

  it('ne calcule pas de χ² sous le minimum de 5 jours-habitudes par jour', () => {
    // 4 semaines (lun. 30 nov. → dim. 27 déc.) × 1 habitude = 4 opportunités/jour < 5.
    const h = mkHabit('h', 'H', '2026-11-30T08:00:00');
    const dates = span('2026-11-30', '2026-12-27').filter((d) => new Date(d + 'T12:00:00').getDay() === 1);
    const r = report({ habits: [h], checkIns: done('h', dates), now: MONDAY_NOW });
    const wd = r.weekday;
    expect(wd.days.every((d) => d.opportunities === 4)).toBe(true);
    expect(wd.days.find((d) => d.label === 'lun.' )?.rate).toBe(100);
    expect(wd.chi2).toBeNull();
    expect(wd.p).toBeNull();
    expect(wd.significant).toBe(false);
    expect(r.findings.some((f) => f.kind === 'weekday')).toBe(false);
  });

  it('refuse le χ² quand un effectif attendu est inférieur à 5 même avec 5 opportunités/jour', () => {
    // 5 semaines (lun. 23 nov. → dim. 27 déc.) × 1 habitude = 5 opportunités/jour (≥ MIN_WEEKDAY_OPPS).
    // Une seule coche sur 35 : le taux global (2,9 %) rend l'effectif attendu « fait » ≈ 0,14 < 5.
    const h = mkHabit('h', 'H', '2026-11-23T08:00:00');
    const r = report({ habits: [h], checkIns: done('h', ['2026-11-23']), now: MONDAY_NOW });
    expect(MIN_WEEKDAY_OPPS).toBe(5);
    expect(r.weekday.days.every((d) => d.opportunities === 5)).toBe(true);
    expect(r.weekday.totalDone).toBe(1);
    expect(r.weekday.totalOpportunities).toBe(35);
    expect(r.weekday.chi2).toBeNull();
    expect(r.weekday.p).toBeNull();
    expect(r.weekday.significant).toBe(false);
  });

  it('accepte un effectif attendu exactement égal à 5 (borne incluse)', () => {
    // 5 semaines (lun. 23 nov. → dim. 27 déc.) × 2 habitudes = 10 opportunités/jour.
    // H1 cochée lun.–ven. (25), H2 lun.–mar. (10) → 35/70 = 50 % → attendu 5 fait / 5 raté partout.
    const h1 = mkHabit('h1', 'H1', '2026-11-23T08:00:00');
    const h2 = mkHabit('h2', 'H2', '2026-11-23T08:00:00');
    const all = span('2026-11-23', '2026-12-27');
    const h1Dates = all.filter((d) => [1, 2, 3, 4, 5].includes(new Date(d + 'T12:00:00').getDay()));
    const h2Dates = all.filter((d) => [1, 2].includes(new Date(d + 'T12:00:00').getDay()));
    const r = report({
      habits: [h1, h2],
      checkIns: [...done('h1', h1Dates), ...done('h2', h2Dates)],
      now: MONDAY_NOW,
    });
    expect(r.weekday.days.every((d) => d.opportunities === 10)).toBe(true);
    expect(r.weekday.totalDone).toBe(35);
    expect(r.weekday.totalOpportunities).toBe(70);
    expect(r.weekday.chi2).not.toBeNull();
    expect(r.weekday.p).not.toBeNull();
    expect(r.weekday.significant).toBe(true);
  });

  it('refuse le χ² dès qu’un effectif attendu passe sous 5 malgré ≥ 5 opportunités/jour', () => {
    // 5 semaines × 2 habitudes = 10 opportunités/jour ; H1 lun.–jeu. (20 coches), H2 jamais.
    // Taux global 20/70 = 28,6 % → attendu fait = 2,86 < 5.
    const h1 = mkHabit('h1', 'H1', '2026-11-23T08:00:00');
    const h2 = mkHabit('h2', 'H2', '2026-11-23T08:00:00');
    const all = span('2026-11-23', '2026-12-27');
    const h1Dates = all.filter((d) => [1, 2, 3, 4].includes(new Date(d + 'T12:00:00').getDay()));
    const r = report({
      habits: [h1, h2],
      checkIns: done('h1', h1Dates),
      now: MONDAY_NOW,
    });
    expect(r.weekday.days.every((d) => d.opportunities === 10)).toBe(true);
    expect(r.weekday.chi2).toBeNull();
    expect(r.weekday.p).toBeNull();
    expect(r.weekday.significant).toBe(false);
  });

  it('compte les archives jusqu’à leur dernière coche dans le profil global', () => {
    const active = mkHabit('a', 'Active', '2026-11-02T08:00:00');
    const arch = mkHabit('b', 'Archivée', '2026-11-02T08:00:00', { archived: true });
    const r = report({
      habits: [active, arch],
      checkIns: [...done('a', ['2026-11-02']), ...done('b', ['2026-11-02', '2026-11-03'])],
      now: MONDAY_NOW,
    });
    // Active : 2 nov. → 27 déc. = 56 j ; archivée : 2 → 3 nov. = 2 j (fin à la dernière coche).
    // Jours uniques suivis : 56 (les 2 jours de l'archive sont déjà dans la période active) ;
    // opportunités cumulées : 56 + 2 = 58.
    expect(r.weekday.trackedDays).toBe(56);
    expect(r.weekday.totalOpportunities).toBe(58);
    expect(r.weekday.totalDone).toBe(3);
  });
});

// ============================================================================
// 7. Heures de coche (horodatages locaux des coches effectuées uniquement)
// ============================================================================

describe('insightsReal — heures de coche', () => {
  it('répartit les coches horodatées par tranche et trouve le pic', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const checkIns: CheckIn[] = [
      ci('a', '2026-12-20', true, localIso(2026, 12, 20, 18, 30)), // soir
      ci('a', '2026-12-21', true, localIso(2026, 12, 21, 5, 10)), // nuit
      ci('a', '2026-12-21', true, localIso(2026, 12, 21, 6, 0)), // matin (borne incluse)
      ci('a', '2026-12-21', true, localIso(2026, 12, 21, 12, 0)), // après-midi (borne incluse)
      ci('a', '2026-12-21', true, localIso(2026, 12, 21, 17, 59)), // après-midi
      ci('a', '2026-12-22', true, localIso(2026, 12, 22, 23, 59)), // soir
      ci('a', '2026-12-23', true, localIso(2026, 12, 23, 18, 0)), // soir
      ci('a', '2026-12-23', false, localIso(2026, 12, 23, 10, 0)), // RATÉ explicite → exclu
      ci('a', '2026-12-23', true, 'pas-un-timestamp'), // timestamp invalide → exclu
    ];
    const r = report({ habits: [h], checkIns });
    const t = r.timeOfDay!;
    expect(t).not.toBeNull();
    expect(t.total).toBe(7); // 7 coches completed=true avec timestamp valide
    expect(t.slots.map((s) => s.key)).toEqual(['night', 'morning', 'afternoon', 'evening']);
    expect(t.slots.map((s) => s.range)).toEqual(['0 h – 6 h', '6 h – 12 h', '12 h – 18 h', '18 h – 24 h']);
    expect(t.slots.map((s) => s.count)).toEqual([1, 1, 2, 3]);
    expect(t.slots.map((s) => s.share)).toEqual([14, 14, 29, 43]);
    expect(t.peakHour).toBe(18);
    expect(t.peakHourCount).toBe(2);
    expect(t.firstDate).toBe('2026-12-20');
    expect(t.lastDate).toBe('2026-12-23');
    // Couverture : seules les coches effectuées horodatées valides
    expect(r.coverage.timestampedCount).toBe(7);
    expect(r.coverage.timestampedFirstDate).toBe('2026-12-20');
  });

  it('retourne null sans aucune coche horodatée', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [
        ci('a', '2026-12-20', true),
        ci('a', '2026-12-21', false, localIso(2026, 12, 21, 9, 0)),
        ci('a', '2026-12-22', true, 'invalid'),
      ],
    });
    expect(r.timeOfDay).toBeNull();
    expect(r.coverage.timestampedCount).toBe(0);
  });

  it('exclut les ratés explicites horodatés même si un timestamp valide existe', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [
        ci('a', '2026-12-20', false, localIso(2026, 12, 20, 20, 0)),
        ci('a', '2026-12-21', true, localIso(2026, 12, 21, 8, 0)),
      ],
    });
    expect(r.timeOfDay?.total).toBe(1);
    expect(r.timeOfDay?.slots.map((s) => s.count)).toEqual([0, 1, 0, 0]);
    expect(r.timeOfDay?.peakHour).toBe(8);
    expect(r.coverage.timestampedCount).toBe(1);
  });

  it('départage le pic par la première heure rencontrée', () => {
    const h = mkHabit('a', 'A', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      checkIns: [
        ci('a', '2026-12-20', true, localIso(2026, 12, 20, 21, 0)),
        ci('a', '2026-12-21', true, localIso(2026, 12, 21, 9, 0)),
      ],
    });
    expect(r.timeOfDay?.peakHour).toBe(9); // 9 h avant 21 h
    expect(r.timeOfDay?.peakHourCount).toBe(1);
  });
});

// ============================================================================
// 8. Séries journalières, semaines complètes, tendance et rupture
// ============================================================================

describe('insightsReal — évolution 30 jours, semaines, tendance et rupture', () => {
  it('calcule les opportunités et jours parfaits quand les habitudes démarrent en cours de fenêtre', () => {
    const a = mkHabit('a', 'A', '2026-11-25T08:00:00', { order: 0 });
    const b = mkHabit('b', 'B', '2026-12-10T08:00:00', { order: 1 });
    const r = report({
      habits: [a, b],
      checkIns: [...done('a', span('2026-11-25', '2026-12-23')), ...done('b', span('2026-12-10', '2026-12-23'))],
    });
    const evo = r.evolution30;
    expect(evo).toHaveLength(30);
    expect(evo[0]).toMatchObject({ date: '2026-11-24', done: 0, opportunities: 0, pct: null });
    expect(evo[1]).toMatchObject({ date: '2026-11-25', done: 1, opportunities: 1, pct: 100 });
    expect(evo[15]).toMatchObject({ date: '2026-12-09', done: 1, opportunities: 1, pct: 100 });
    expect(evo[16]).toMatchObject({ date: '2026-12-10', done: 2, opportunities: 2, pct: 100 });
    expect(evo[29]).toMatchObject({ date: '2026-12-23', done: 2, opportunities: 2, pct: 100 });

    expect(r.summary).toMatchObject({
      done7: 14,
      opp7: 14,
      rate7: 100,
      done30: 43, // A : 29 jours + B : 14 jours
      opp30: 43,
      rate30: 100,
      oppPrev30: 0,
      ratePrev30: null,
      delta30: null,
      trackedDays7: 7,
      trackedDays30: 29,
      perfectDays7: 7,
      perfectDays30: 29, // 25 nov. → 9 déc. (A seule, cochée) puis 10 → 23 déc. (A + B cochées)
    });
    // A : 29 jours d'affilée (grâce du jour : aujourd'hui non coché),
    // record limité aux jours fermés = 29 ; B : 14.
    expect(r.summary.bestCurrentStreak).toEqual({ habitId: 'a', name: 'A', days: 29, best: 29 });
    expect(r.habits.find((h) => h.id === 'a')!.daysSinceLastDone).toBe(1);
    expect(r.habits.find((h) => h.id === 'b')!.daysSinceLastDone).toBe(1);
  });

  it('ne compte un jour parfait que si toutes les habitudes actives suivies ce jour-là sont cochées', () => {
    const a = mkHabit('a', 'A', '2026-12-15T08:00:00', { order: 0 });
    const b = mkHabit('b', 'B', '2026-12-15T08:00:00', { order: 1 });
    // 21 déc. : A seulement ; 22 déc. : A + B ; 23 déc. : B seulement.
    const r = report({
      habits: [a, b],
      checkIns: [
        ci('a', '2026-12-21', true),
        ci('a', '2026-12-22', true),
        ci('b', '2026-12-22', true),
        ci('b', '2026-12-23', true),
      ],
    });
    expect(r.summary.perfectDays7).toBe(1);
    expect(r.summary.perfectDays30).toBe(1);
    expect(r.summary.rate7).toBe(29); // 4/14
    expect(r.summary.done7).toBe(4);
    expect(r.summary.opp7).toBe(14);
  });

  it('ne construit des semaines complètes qu’à partir du premier lundi entier suivant le début', () => {
    // Début mercredi 4 nov. 2026 → la 1re semaine complète commence lundi 9 nov.
    const h = mkHabit('h', 'H', '2026-11-04T08:00:00');
    const r = report({ habits: [h], now: MONDAY_NOW });
    expect(r.weekly.length).toBe(7); // 9 nov. → 27 déc. = 7 semaines
    expect(r.weekly[0]).toMatchObject({
      weekStart: '2026-11-09',
      done: 0,
      opportunities: 7, // 7 jours suivis (4 → 8 nov. exclus de la semaine partielle)
      pct: 0,
    });
    expect(r.weekly[6].weekStart).toBe('2026-12-21');
  });

  it('n’inclut aucune semaine partielle en cours ni semaine avant le début', () => {
    // Habitude créée dimanche 27 déc. : la semaine du 21 déc. n'est pas complète dans le suivi.
    const h = mkHabit('h', 'H', '2026-12-27T08:00:00');
    const r = report({ habits: [h], now: MONDAY_NOW });
    expect(r.weekly).toEqual([]);
    expect(r.trend).toBeNull();
    expect(r.shift).toBeNull();
  });

  it('exige 10 semaines complètes pour tester tendance et rupture', () => {
    // 9 semaines : lun. 26 oct. → dim. 27 déc. 2026.
    const h = mkHabit('h', 'H', '2026-10-26T08:00:00');
    const r = report({ habits: [h], checkIns: done('h', span('2026-10-26', '2026-12-27')), now: MONDAY_NOW });
    expect(r.weekly).toHaveLength(9);
    expect(r.weekly.every((w) => w.pct === 100)).toBe(true);
    expect(r.trend).toBeNull();
    expect(r.shift).toBeNull();
    expect(r.findings.some((f) => f.kind === 'trend' || f.kind === 'shift')).toBe(false);
  });

  it('tendances : série constante → pas de tendance significative', () => {
    // 10 semaines : lun. 19 oct. → dim. 27 déc. 2026.
    const h = mkHabit('h', 'H', '2026-10-19T08:00:00');
    const r = report({ habits: [h], checkIns: done('h', span('2026-10-19', '2026-12-27')), now: MONDAY_NOW });
    expect(r.weekly).toHaveLength(10);
    expect(r.weekly[0].weekStart).toBe('2026-10-19');
    expect(r.trend).toEqual({
      nWeeks: 10,
      slopePerWeek: 0,
      tau: 0,
      p: 1,
      significant: false,
      direction: 'stable',
      firstAvg: 100,
      lastAvg: 100,
    });
    // Série constante : CUSUM ne trouve aucune rupture significative (delta 0).
    expect(r.shift?.significant).toBe(false);
    expect(r.shift?.delta).toBe(0);
    expect(r.findings.some((f) => f.kind === 'trend' || f.kind === 'shift')).toBe(false);
  });

  it('tendances : 6 semaines à 0 % puis 6 semaines à 100 % → tendance haussière significative', () => {
    // 12 semaines : lun. 5 oct. → dim. 27 déc. 2026.
    const h = mkHabit('h', 'H', '2026-10-05T08:00:00');
    const r = report({
      habits: [h],
      checkIns: done('h', span('2026-11-16', '2026-12-27')),
      now: MONDAY_NOW,
    });
    expect(r.weekly).toHaveLength(12);
    expect(r.weekly.map((w) => w.pct)).toEqual([0, 0, 0, 0, 0, 0, 100, 100, 100, 100, 100, 100]);
    expect(r.trend).not.toBeNull();
    const t = r.trend!;
    expect(t.nWeeks).toBe(12);
    expect(t.tau).toBe(1);
    expect(t.direction).toBe('up');
    expect(t.significant).toBe(true);
    expect(t.p).toBeLessThan(0.01);
    expect(t.slopePerWeek).toBeGreaterThan(0);
    expect(t.firstAvg).toBe(0);
    expect(t.lastAvg).toBe(100);

    // Rupture : la semaine du 16 nov. 2026 marque le changement de régime.
    expect(r.shift).not.toBeNull();
    const s = r.shift!;
    expect(s.weekStart).toBe('2026-11-16');
    expect(s.beforePct).toBe(0);
    expect(s.afterPct).toBe(100);
    expect(s.delta).toBe(100);
    expect(s.significant).toBe(true);
    expect(s.nWeeks).toBe(12);
    // Une permutation sur 1 000 atteint le maximum observé → p = (1 + 1) / 1 001.
    expect(s.p).toBeCloseTo(2 / 1001, 10);
  });

  it('orchestre les constats d’évolution : rupture > tendance > ralentissement/accélération > série', () => {
    const h = mkHabit('h', 'H', '2026-10-05T08:00:00');
    const r = report({
      habits: [h],
      checkIns: done('h', span('2026-11-16', '2026-12-27')),
      now: MONDAY_NOW,
    });
    expect(r.findings.map((f) => f.kind)).toEqual(['shift', 'trend', 'pace', 'streak']);

    const [shift, trend, pace, streak] = r.findings;
    expect(shift).toMatchObject({
      id: 'finding:shift',
      tone: 'positive',
      evidence: 'significatif',
      title: 'Rupture de rythme',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(shift.body).toBe(
      'Le rythme a progressé autour de la semaine du 16 novembre 2026 : 0 % de complétion avant, 100 % après (+100 pts).',
    );
    expect(shift.proof).toBe('test CUSUM + 1 000 permutations · 12 semaines complètes · p = 0,002');

    expect(trend).toMatchObject({
      id: 'finding:trend',
      kind: 'trend',
      tone: 'positive',
      evidence: 'significatif',
      title: 'Tendance à la hausse',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(trend.body).toMatch(/^Sur 12 semaines, le taux hebdomadaire monte de \d+,\d pt\/semaine : 0 % en début de période → 100 % sur les 4 dernières semaines\.$/);
    expect(trend.proof).toMatch(/^Mann-Kendall τ = 1,00 · p = 0,004 · pente Theil-Sen = \+\d+,\d+ pt\/semaine$/);

    expect(pace).toMatchObject({
      id: 'finding:pace:h',
      kind: 'pace',
      tone: 'positive',
      evidence: 'mesure',
      title: 'Accélération : H',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(pace.body).toBe(
      '« H » : 100 % sur les 30 derniers jours contre 40 % sur les 30 jours précédents (+60 pts).',
    );
    expect(pace.proof).toBe('30 j : 30/30 jours cochés · 30 j précédents : 12/30');

    expect(streak).toMatchObject({
      id: 'finding:streak:h',
      kind: 'streak',
      tone: 'positive',
      evidence: 'fait',
      title: 'Série en cours : H',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(streak.body).toBe('« H » est coché depuis 42 jours d’affilée — c’est sa meilleure série.');
    expect(streak.proof).toBe('dernière coche : 27 décembre 2026 · série actuelle 42 j · record 42 j');
  });

  it('tendances : baisse significative → titre, ton et corps négatifs', () => {
    // Inverse : 6 semaines pleines puis plus rien.
    const h = mkHabit('h', 'H', '2026-10-05T08:00:00');
    const r = report({
      habits: [h],
      checkIns: done('h', span('2026-10-05', '2026-11-15')),
      now: new Date(2026, 11, 14, 12, 0, 0), // lundi 14 déc. → hier = dim. 13 déc.
    });
    // 10 semaines : 5 oct. → 13 déc. = 10 semaines ; 6 premières pleines, 4 dernières vides.
    expect(r.weekly).toHaveLength(10);
    expect(r.weekly.map((w) => w.pct)).toEqual([100, 100, 100, 100, 100, 100, 0, 0, 0, 0]);
    expect(r.trend).not.toBeNull();
    expect(r.trend!.direction).toBe('down');
    expect(r.trend!.significant).toBe(true);
    expect(r.trend!.firstAvg).toBe(100);
    expect(r.trend!.lastAvg).toBe(0);
    const f = r.findings.find((x) => x.kind === 'trend')!;
    expect(f.title).toBe('Tendance à la baisse');
    expect(f.tone).toBe('negative');
    expect(f.body).toContain('le taux hebdomadaire baisse de');
    expect(f.body).toContain('100 % en début de période → 0 % sur les 4 dernières semaines');
  });
});

// ============================================================================
// 9. Points de vigilance, ralentissement/accélération, séries
// ============================================================================

describe('insightsReal — constats de vigilance, rythme et séries', () => {
  it('signale une habitude jamais cochée après 3 jours suivis seulement', () => {
    const never = mkHabit('n', 'Never', '2026-12-01T08:00:00'); // 23 jours suivis
    const tooNew = mkHabit('t', 'TooNew', '2026-12-22T08:00:00'); // 2 jours suivis (< 3)
    const r = report({ habits: [never, tooNew] });
    const watch = r.findings.filter((f) => f.kind === 'watch');
    expect(watch).toHaveLength(1);
    expect(watch[0]).toMatchObject({
      id: 'finding:watch:n',
      tone: 'negative',
      evidence: 'fait',
      title: 'À surveiller : Never',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(watch[0].body).toBe('« Never » n’a jamais été coché sur 23 jours suivis.');
    expect(watch[0].proof).toBe('aucune coche enregistrée · 23 jours suivis');
  });

  it('signale une dernière coche il y a ≥ 3 jours avec le taux 30 j, et épargne 2 jours', () => {
    const old = mkHabit('o', 'Old', '2026-11-01T08:00:00');
    const recent = mkHabit('r', 'Recent', '2026-11-01T08:00:00');
    const twoDays = mkHabit('t', 'TwoDays', '2026-11-01T08:00:00');
    const r = report({
      habits: [old, recent, twoDays],
      checkIns: [...done('o', ['2026-12-21']), ...done('r', ['2026-12-21']), ...done('t', ['2026-12-22'])],
    });
    const watch = r.findings.filter((f) => f.kind === 'watch');
    expect(watch.map((f) => f.title)).toEqual(['À surveiller : Old', 'À surveiller : Recent']);
    expect(watch[0].body).toBe('« Old » n’a pas été coché depuis 3 jours (3 % sur les 30 derniers jours).');
    expect(watch[0].proof).toBe('dernière coche : 21 décembre 2026 · 1/30 jours cochés sur 30');
    expect(r.habits.find((h) => h.id === 't')!.daysSinceLastDone).toBe(2);
    expect(r.habits.find((h) => h.id === 'o')!.daysSinceLastDone).toBe(3);
  });

  it('trie les vigilances par ancienneté et n’en garde que deux', () => {
    const never = mkHabit('n', 'Never', '2026-12-01T08:00:00');
    const older = mkHabit('o', 'Older', '2026-11-01T08:00:00');
    const middle = mkHabit('m', 'Middle', '2026-11-01T08:00:00');
    const recent = mkHabit('r', 'Recent', '2026-11-01T08:00:00');
    const r = report({
      habits: [never, older, middle, recent],
      checkIns: [
        ...done('o', ['2026-12-10']), // 14 jours
        ...done('m', ['2026-12-19']), // 5 jours
        ...done('r', ['2026-12-21']), // 3 jours
      ],
    });
    const watch = r.findings.filter((f) => f.kind === 'watch');
    expect(watch.map((f) => f.title)).toEqual(['À surveiller : Never', 'À surveiller : Older']);
    expect(watch[0].body).toContain('jamais été coché sur 23 jours suivis');
    expect(watch[1].body).toContain('depuis 14 jours');
  });

  it('détecte accélération et ralentissement sur 30 j vs 30 j précédents', () => {
    const up = mkHabit('up', 'Up', '2026-10-01T08:00:00');
    const down = mkHabit('down', 'Down', '2026-10-01T08:00:00');
    // Fenêtre 30 j = 24 nov. → 23 déc. (30 jours), fenêtre précédente = 25 oct. → 23 nov. (30 jours).
    const w30 = span('2026-11-24', '2026-12-23');
    const wPrev = span('2026-10-25', '2026-11-23');
    const r = report({
      habits: [up, down],
      checkIns: [
        // Up : 0 sur wPrev, 15 jours sur w30 (un jour sur deux)
        ...done('up', w30.filter((_, i) => i % 2 === 0)),
        // Down : 15 jours sur wPrev, 0 sur w30
        ...done('down', wPrev.filter((_, i) => i % 2 === 0)),
      ],
    });
    expect(w30).toHaveLength(30);
    expect(wPrev).toHaveLength(30);
    const rUp = r.habits.find((h) => h.id === 'up')!;
    const rDown = r.habits.find((h) => h.id === 'down')!;
    expect(rUp).toMatchObject({ done30: 15, opp30: 30, rate30: 50, donePrev30: 0, oppPrev30: 30, ratePrev30: 0, delta30: 50 });
    expect(rDown).toMatchObject({ done30: 0, opp30: 30, rate30: 0, donePrev30: 15, oppPrev30: 30, ratePrev30: 50, delta30: -50 });

    const pace = r.findings.filter((f) => f.kind === 'pace');
    expect(pace).toHaveLength(2);
    const acc = pace.find((f) => f.title === 'Accélération : Up')!;
    const dec = pace.find((f) => f.title === 'Ralentissement : Down')!;
    expect(acc).toMatchObject({ tone: 'positive', evidence: 'mesure', action: { label: 'Ouvrir la grille', view: 'grid' } });
    expect(acc.body).toBe('« Up » : 50 % sur les 30 derniers jours contre 0 % sur les 30 jours précédents (+50 pts).');
    expect(acc.proof).toBe('30 j : 15/30 jours cochés · 30 j précédents : 0/30');
    expect(dec).toMatchObject({ tone: 'negative', evidence: 'mesure' });
    expect(dec.body).toBe('« Down » : 0 % sur les 30 derniers jours contre 50 % sur les 30 jours précédents (−50 pts).');
    expect(dec.proof).toBe('30 j : 0/30 jours cochés · 30 j précédents : 15/30');
  });

  it('n’affiche ni accélération ni ralentissement sous le seuil de 15 points', () => {
    const h = mkHabit('h', 'H', '2026-10-01T08:00:00');
    const w30 = span('2026-11-24', '2026-12-23');
    const r = report({ habits: [h], checkIns: done('h', w30.slice(0, 3)) }); // 3/30 = 10 % vs 0 % → +10 pts
    expect(r.habits[0].rate30).toBe(10);
    expect(r.habits[0].ratePrev30).toBe(0);
    expect(r.habits[0].delta30).toBe(10);
    expect(r.findings.some((f) => f.kind === 'pace')).toBe(false);
  });

  it('exige au moins 10 opportunités dans chaque fenêtre pour parler de changement de rythme', () => {
    const h = mkHabit('h', 'H', '2026-11-20T08:00:00'); // recoupe la fenêtre précédente sur 4 jours seulement
    const w30 = span('2026-11-24', '2026-12-23');
    const r = report({ habits: [h], checkIns: done('h', span('2026-12-16', '2026-12-23')) });
    expect(w30).toHaveLength(30);
    const s = r.habits[0];
    expect(s.oppPrev30).toBe(4); // 20 → 23 nov.
    expect(s.oppPrev30).toBeLessThan(MIN_PACE_OPPS);
    expect(s.ratePrev30).toBe(0); // 0/4
    expect(s.rate30).toBe(27); // 8/30
    expect(s.delta30).toBe(27);
    expect(r.findings.some((f) => f.kind === 'pace')).toBe(false);
  });

  it('signale une série en cours ≥ 3 jours et distingue record personnel', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    // Série actuelle : 21, 22, 23 déc. (+ grâce du jour) = 3 ; record antérieur : 1 → 5 déc. = 5.
    const r = report({
      habits: [h],
      checkIns: done('h', ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-21', '2026-12-22', '2026-12-23']),
    });
    const streak = r.findings.find((f) => f.kind === 'streak');
    expect(streak).toBeDefined();
    expect(streak).toMatchObject({
      id: 'finding:streak:h',
      tone: 'positive',
      evidence: 'fait',
      title: 'Série en cours : H',
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
    expect(streak!.body).toBe('« H » est coché depuis 3 jours d’affilée (record personnel : 5 j).');
    expect(streak!.proof).toBe('dernière coche : 23 décembre 2026 · série actuelle 3 j · record 5 j');
  });

  it('n’affiche aucun constat de série sous 3 jours', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    const r = report({ habits: [h], checkIns: done('h', ['2026-12-22', '2026-12-23']) });
    expect(r.habits[0].currentStreak).toBe(2);
    expect(r.findings.some((f) => f.kind === 'streak')).toBe(false);
  });

  it('ajoute le constat d’heure dominante uniquement à partir de 20 coches horodatées', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    // 19 puis 20 coches horodatées le même jour que leur date de coche, à 20 h locales.
    const nineteenDates = span('2026-12-01', '2026-12-19');
    const nineteen = nineteenDates.map((d, i) => ci('h', d, true, localIso(2026, 12, 1 + i, 20, 0)));
    const r19 = report({ habits: [h], checkIns: nineteen });
    expect(r19.timeOfDay?.total).toBe(19);
    expect(r19.findings.some((f) => f.kind === 'time')).toBe(false);

    const twenty = [...nineteen, ci('h', '2026-12-20', true, localIso(2026, 12, 20, 20, 0))];
    const r20 = report({ habits: [h], checkIns: twenty });
    expect(r20.timeOfDay?.total).toBe(20);
    const f = r20.findings.find((x) => x.kind === 'time')!;
    expect(f).toMatchObject({
      id: 'finding:time',
      tone: 'neutral',
      evidence: 'mesure',
      title: 'Heure de coche dominante',
    });
    expect(f.body).toBe(
      'Tu coches surtout soir : 20 sur 20 coches horodatées (100 %), avec un pic à 20 h (20 coches).',
    );
    expect(f.proof).toBe('n = 20 coches avec horodatage · du 1 déc. au 20 déc.');
  });
});

// ============================================================================
// 10. Liens fiables, phrases et constats
// ============================================================================

function fakeResult(
  metricA: string,
  metricB: string,
  coefficient: number,
  lag = 0,
  method: 'pearson' | 'spearman' = 'pearson',
): CorrelationResult {
  return { metricA, metricB, coefficient, lag, method } as CorrelationResult;
}

describe('insightsReal — phrases des liens fiables', () => {
  const none = new Set<string>();
  const withFocus = new Set(['Focus']);
  const sentence = (a: string, b: string, r: number, lag = 0, method: 'pearson' | 'spearman' = 'pearson', caps = none) =>
    __test.buildLinkSentence(fakeResult(a, b, r, lag, method), caps);

  it('habitude → habitude : même jour, lag et négation', () => {
    expect(sentence('Gym', 'Work', 0.67, 2)).toBe('Faire « Gym » est associé à faire « Work » 2 jours plus tard.');
    expect(sentence('Gym', 'Work', 0.5, 1)).toBe('Faire « Gym » est associé à faire « Work » le lendemain.');
    expect(sentence('Gym', 'Work', 0.5, 0)).toBe('Faire « Gym » et faire « Work » vont ensemble le même jour.');
    expect(sentence('Gym', 'Read', -0.5, 1)).toBe('Faire « Gym » est associé à faire « Read » moins souvent le lendemain.');
    expect(sentence('Gym', 'Read', -0.5, 7)).toBe('Faire « Gym » est associé à faire « Read » moins souvent 7 jours plus tard.');
    expect(sentence('Gym', 'Read', -0.5, 0)).toBe('Faire « Gym » et faire « Read » vont rarement ensemble le même jour.');
    expect(sentence('Gym', 'Work', 0.4, 3)).toBe('Faire « Gym » est associé à faire « Work » 3 jours plus tard.');
    expect(sentence('Gym', 'Work', 0.4, 10)).toBe('Faire « Gym » est associé à faire « Work » 10 jours plus tard.');
  });

  it('habitude → état : possessif et accord corrects (humeur, énergie, concentration)', () => {
    expect(sentence('Gym', 'Mood', 0.5, 0, 'spearman')).toBe(
      'Quand tu fais « Gym », ton humeur est meilleure le même jour.',
    );
    expect(sentence('Gym', 'Mood', -0.5, 1, 'spearman')).toBe(
      'Quand tu fais « Gym », ton humeur est moins bonne le lendemain.',
    );
    expect(sentence('Gym', 'Énergie', 0.4, 0)).toBe(
      'Quand tu fais « Gym », ton énergie est plus élevée le même jour.',
    );
    expect(sentence('Gym', 'Concentration', -0.4, 2)).toBe(
      'Quand tu fais « Gym », ta concentration est plus basse 2 jours plus tard.',
    );
    expect(sentence('Gym', 'Dépression', 0.4, 3)).toBe(
      'Quand tu fais « Gym », ta dépression est plus élevée 3 jours plus tard.',
    );
  });

  it('état → habitude : sujet indéfini accordé (Une meilleure humeur…)', () => {
    expect(sentence('Mood', 'Gym', 0.4, 2, 'spearman')).toBe(
      'Une meilleure humeur est associée à faire « Gym » 2 jours plus tard.',
    );
    expect(sentence('Mood', 'Gym', -0.4, 0, 'spearman')).toBe(
      'Une moins bonne humeur est associée à faire « Gym » le même jour.',
    );
    expect(sentence('Énergie', 'Gym', 0.4, 1)).toBe(
      'Une énergie plus élevée est associée à faire « Gym » le lendemain.',
    );
    expect(sentence('Concentration', 'Gym', -0.4, 0)).toBe(
      'Une concentration plus basse est associée à faire « Gym » le même jour.',
    );
    expect(sentence('Dépression', 'Gym', 0.4, 0)).toBe(
      'Une dépression plus élevée est associée à faire « Gym » le même jour.',
    );
  });

  it('état → état : même sens ou sens opposé', () => {
    expect(sentence('Mood', 'Énergie', 0.6, 0, 'spearman')).toBe(
      'Ton humeur et ton énergie évoluent dans le même sens le même jour.',
    );
    expect(sentence('Concentration', 'Dépression', -0.5, 1)).toBe(
      'Ta concentration et ta dépression évoluent en sens opposé le lendemain.',
    );
    expect(sentence('Mood', 'Concentration', 0.5, 7, 'spearman')).toBe(
      'Ton humeur et ta concentration évoluent dans le même sens 7 jours plus tard.',
    );
  });

  it('capacités : « Une capacité "Focus" plus élevée », « ta capacité "Focus" »', () => {
    expect(sentence('Focus', 'Gym', 0.5, 0, 'pearson', withFocus)).toBe(
      'Une capacité « Focus » plus élevée est associée à faire « Gym » le même jour.',
    );
    expect(sentence('Gym', 'Focus', 0.5, 0, 'pearson', withFocus)).toBe(
      'Quand tu fais « Gym », ta capacité « Focus » est plus élevée le même jour.',
    );
    expect(sentence('Focus', 'Mood', 0.5, 0, 'spearman', withFocus)).toBe(
      'Ta capacité « Focus » et ton humeur évoluent dans le même sens le même jour.',
    );
    // Un label inconnu reste traité comme une habitude.
    expect(sentence('Hydration', 'Gym', 0.5, 0, 'pearson', withFocus)).toBe(
      'Faire « Hydration » et faire « Gym » vont ensemble le même jour.',
    );
  });
});

describe('insightsReal — extraction des liens fiables', () => {
  /** Deux habitudes Gym → Work avec Work(t+2) = Gym(t) (bruit déterministe 1 jour sur 17). */
  function linkFixture() {
    const start = '2026-09-01';
    const dates = span(start, '2026-12-23'); // 114 jours
    const pattern = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1];
    const gym = dates.map((_, i) => pattern[i % 12] as 0 | 1);
    const work: (0 | 1)[] = dates.map((_, i) => {
      if (i < 2) return 0;
      let v = gym[i - 2];
      if ((i - 2) % 17 === 0) v = v ? 0 : 1; // bruit
      return v;
    });
    const checkIns: CheckIn[] = [];
    dates.forEach((date, i) => {
      checkIns.push(ci('gym', date, gym[i] === 1));
      checkIns.push(ci('work', date, work[i] === 1));
    });
    const gymHabit = mkHabit('gym', 'Gym', '2026-09-01T08:00:00', { order: 0 });
    const workHabit = mkHabit('work', 'Work', '2026-09-01T08:00:00', { order: 1 });
    return { habits: [gymHabit, workHabit], checkIns, dates };
  }

  it('remonte le lien Gym → Work (J+2) avec preuve complète', () => {
    const { habits, checkIns, dates } = linkFixture();
    expect(dates).toHaveLength(114);
    const r = report({ habits, checkIns });
    expect(r.links.length).toBeGreaterThanOrEqual(1);
    const link = r.links[0];
    expect(link).toMatchObject({
      id: 'link:Gym|Work:lag2',
      metricA: 'Gym',
      metricB: 'Work',
      method: 'pearson',
      lag: 2,
      direction: 'positive',
      label: 'Gym → Work (J+2)',
      sentence: 'Faire « Gym » est associé à faire « Work » 2 jours plus tard.',
      n: 112, // 114 jours − 2 jours sans cible
    });
    expect(link.coefficient).toBeGreaterThan(0.8);
    expect(link.coefficient).toBeLessThanOrEqual(1);
    expect(link.p).toBeLessThan(0.001);
    expect(link.q).toBeGreaterThanOrEqual(link.p);
    expect(link.q).toBeLessThan(0.05);
    expect(link.stability).not.toBeNull();
    expect(link.stability!).toBeGreaterThanOrEqual(0.7);
    expect(link.stability!).toBeLessThanOrEqual(1);

    const f = r.findings.find((x) => x.kind === 'link');
    expect(f).toBeDefined();
    expect(f).toMatchObject({
      id: 'finding:link:Gym|Work:lag2',
      kind: 'link',
      tone: 'positive',
      evidence: 'fiable',
      title: 'Lien fiable : Gym → Work (J+2)',
      body: 'Faire « Gym » est associé à faire « Work » 2 jours plus tard.',
      action: { label: 'Voir l’analyse', view: 'correlations' },
    });
    expect(f!.proof).toContain('r = +0,');
    expect(f!.proof).toContain('n = 112 jours appariés');
    expect(f!.proof).toContain('q < 0,001');
    expect(f!.proof).toContain('stabilité');
    expect(f!.method).toContain('Benjamini–Hochberg');
    expect(f!.method).toContain('Une association n’est pas une causalité');
    // Un lien fiable passe toujours avant les autres constats.
    expect(r.findings[0].kind).toBe('link');
  });

  it('n’invente aucun lien quand les jours appariés sont trop peu nombreux', () => {
    const gymHabit = mkHabit('gym', 'Gym', '2026-09-01T08:00:00');
    const workHabit = mkHabit('work', 'Work', '2026-09-01T08:00:00');
    // 5 jours appariés seulement (< MIN_LINK_N = 8 et < 6 paires minimales du moteur).
    const dates = span('2026-12-15', '2026-12-19');
    const checkIns = [
      ...dates.map((d, i) => ci('gym', d, i % 2 === 0)),
      ...dates.map((d, i) => ci('work', d, i % 2 === 0)),
    ];
    const r = report({ habits: [gymHabit, workHabit], checkIns });
    expect(MIN_LINK_N).toBe(8);
    expect(r.links).toEqual([]);
    expect(r.findings.some((f) => f.kind === 'link')).toBe(false);
  });

  it('ne remonte pas un lien non fiable (bruit indépendant)', () => {
    const gymHabit = mkHabit('gym', 'Gym', '2026-09-01T08:00:00');
    const workHabit = mkHabit('work', 'Work', '2026-09-01T08:00:00');
    const dates = span('2026-09-01', '2026-12-23');
    // Deux motifs premiers entre eux (7 et 9) sans relation de décalage : corrélations nulles.
    const checkIns: CheckIn[] = [];
    dates.forEach((d, i) => {
      checkIns.push(ci('gym', d, i % 7 < 3));
      checkIns.push(ci('work', d, i % 9 < 4));
    });
    const r = report({ habits: [gymHabit, workHabit], checkIns });
    // Aucun lien ne doit franchir tous les garde-fous ; s'il y en a, ils doivent être marqués fiables.
    for (const l of r.links) {
      expect(l.q).toBeLessThan(0.05);
      expect(l.stability === null || l.stability >= 0.7).toBe(true);
    }
    expect(r.links.length).toBeLessThanOrEqual(3);
  });

  it('respecte le plafond de 3 liens et déduplique par paire', () => {
    const { habits, checkIns } = linkFixture();
    const r = report({ habits, checkIns });
    expect(r.links.length).toBeLessThanOrEqual(3);
    const pairs = r.links.map((l) => `${l.metricA}|${l.metricB}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });
});

// ============================================================================
// 11. Qualité des données (readiness)
// ============================================================================

describe('insightsReal — readiness et valeurs invalides', () => {
  it('calcule les compteurs, plages et statuts de chaque source', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    const checkDates = span('2026-12-01', '2026-12-20'); // 20 jours
    const checkIns = checkDates.map((d, i) => ci('h', d, true, localIso(2026, 12, 1 + i, 9, 0)));

    const moods: Record<string, string> = {};
    for (let i = 1; i <= 15; i++) moods[`2026-11-${String(i).padStart(2, '0')}`] = 'great';
    moods['2026-02-30'] = 'great'; // date invalide
    moods['2026-12-01'] = ''; // valeur vide
    (moods as Record<string, unknown>)['2026-12-02'] = null; // null
    moods['2026-12-03'] = 'ok'; // valide → 16e jour
    // On retire le 3 déc. pour rester à 15 jours valides exactement.
    delete moods['2026-12-03'];

    const energies: Record<string, number> = {};
    for (let i = 1; i <= 14; i++) energies[`2026-11-${String(i).padStart(2, '0')}`] = 60 + i;
    energies['bad-key'] = 50;
    (energies as Record<string, unknown>)['2026-11-20'] = Number.NaN;

    const concentrations: Record<string, number> = {};
    for (let i = 1; i <= 15; i++) concentrations[`2026-10-${String(i).padStart(2, '0')}`] = 70;
    (concentrations as Record<string, unknown>)['2026-10-20'] = Number.POSITIVE_INFINITY;

    const ratings: CapacityRating[] = [
      ...span('2026-12-01', '2026-12-09').map((date, i) => ({
        id: `r${i}`,
        capacityId: 'c1',
        date,
        rating: 5,
      })),
      { id: 'r9', capacityId: 'c1', date: '2026-12-10', note: 'bonne séance' },
      { id: 'bad1', capacityId: 'c1', date: '2026-02-30', rating: 3 }, // date invalide
      { id: 'bad2', capacityId: 'c1', date: '2026-12-11' }, // ni note ni rating
      { id: 'bad3', capacityId: 'c1', date: '2026-12-12', note: '' }, // note vide
    ];

    const r = report({
      habits: [h],
      checkIns,
      moods,
      energies,
      concentrations,
      depressions: {},
      capacityRatings: ratings,
    });

    expect(r.coverage).toMatchObject({
      checkInCount: 20,
      completedCount: 20,
      timestampedCount: 20,
      timestampedFirstDate: '2026-12-01',
      capacityRatingCount: 10,
      moodDays: 15,
      energyDays: 14,
      concentrationDays: 15,
      depressionDays: 0,
    });

    const rows = Object.fromEntries(r.readiness.map((x) => [x.key, x]));
    expect(rows.checkins).toEqual({
      key: 'checkins',
      label: 'Jours renseignés',
      count: 20,
      firstDate: '2026-12-01',
      lastDate: '2026-12-20',
      minCount: 14,
      status: 'ok',
      note: 'assez de données',
    });
    expect(rows.timestamps).toMatchObject({
      label: 'Coches horodatées',
      count: 20,
      firstDate: '2026-12-01',
      lastDate: '2026-12-20',
      minCount: 20,
      status: 'ok',
      note: 'assez de données',
    });
    expect(rows.mood).toMatchObject({
      label: 'Humeur',
      count: 15,
      firstDate: '2026-11-01',
      lastDate: '2026-11-15',
      minCount: 15,
      status: 'ok',
    });
    expect(rows.energy).toMatchObject({
      label: 'Énergie',
      count: 14,
      firstDate: '2026-11-01',
      lastDate: '2026-11-14',
      minCount: 15,
      status: 'low',
      note: 'échantillon limité',
    });
    expect(rows.concentration).toMatchObject({
      label: 'Concentration',
      count: 15,
      firstDate: '2026-10-01',
      lastDate: '2026-10-15',
      status: 'ok',
    });
    expect(rows.depression).toEqual({
      key: 'depression',
      label: 'Dépression',
      count: 0,
      firstDate: null,
      lastDate: null,
      minCount: 15,
      status: 'empty',
      note: 'aucune donnée',
    });
    expect(rows.capacities).toMatchObject({
      label: 'Notes de capacité',
      count: 10,
      firstDate: '2026-12-01',
      lastDate: '2026-12-10',
      minCount: 10,
      status: 'ok',
      note: 'assez de données',
    });
  });

  it('passe checkins en « limité » à 13 jours et capacités à 9 notes', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    const dates = span('2026-12-01', '2026-12-13'); // 13 jours
    const ratings: CapacityRating[] = span('2026-12-01', '2026-12-09').map((date, i) => ({
      id: `r${i}`,
      capacityId: 'c1',
      date,
      rating: 4,
    }));
    const r = report({
      habits: [h],
      checkIns: dates.map((d) => ci('h', d, true)),
      capacityRatings: ratings,
    });
    const rows = Object.fromEntries(r.readiness.map((x) => [x.key, x]));
    expect(rows.checkins).toMatchObject({ count: 13, status: 'low', note: 'échantillon limité' });
    expect(rows.capacities).toMatchObject({ count: 9, status: 'low', note: 'échantillon limité' });
    expect(rows.timestamps).toMatchObject({ count: 0, status: 'empty' }); // aucun checkedAt
  });

  it('classe les valeurs d’humeur par date valide sans compter les clés NaN', () => {
    const h = mkHabit('h', 'H', '2026-12-01T08:00:00');
    const r = report({
      habits: [h],
      moods: {
        '2026-12-05': 'great',
        '2026-12-01': 'tired',
        '2026-12-03': 'ok',
        '2026-02-31': 'bad',
        'foo': 'great',
      },
    });
    const mood = r.readiness.find((x) => x.key === 'mood')!;
    expect(mood.count).toBe(3);
    expect(mood.firstDate).toBe('2026-12-01');
    expect(mood.lastDate).toBe('2026-12-05');
    expect(mood.status).toBe('low');
  });
});
