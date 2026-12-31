// src/insightsReal.ts
// Moteur Insights réel : chaque chiffre affiché est calculé depuis les données
// locales (check-ins, humeur, énergie, concentration, dépression, capacités).
//
// Règles d'honnêteté :
// - Les fenêtres « 7 j / 30 j » sont des fenêtres de jours COMPLETS : elles
//   s'arrêtent à hier pour ne pas pénaliser aujourd'hui avant que l'utilisateur
//   ait coché.
// - Le dénominateur d'une habitude commence au début de son suivi (createdAt
//   ou première coche) et s'arrête à hier. Pour une habitude archivée, il
//   s'arrête à sa dernière coche (on ne sait pas quand elle a été archivée).
// - Un « taux » n'existe que s'il y a au moins un jour suivi dans la fenêtre ;
//   sinon il vaut null (affiché « — ») au lieu d'un faux 0 %.
// - Les liens statistiques passent par le moteur correlations.ts (FDR,
//   stabilité jackknife, hors tendance / week-end) et ne remontent que s'ils
//   sont fiables.
// - Aucune recommandation générique : uniquement des constats chiffrés.

import type {
  Capacity,
  CapacityRating,
  CheckIn,
  CorrelationResult,
  Habit,
} from './types';
import { trackingStart, toDateKey } from './stats';
import { fromDateKey, shiftDateKey, weekdayOf } from './dates';
import { computeCorrelationAnalysis, isTrustworthy } from './correlations';
import { chiSquareUpperP, detectChangepoint, trendTest } from './timeseries';

// --- Seuils (exportés pour que l'UI et les tests parlent le même langage) ---

export const MIN_WEEKDAY_OPPS = 5;
const MIN_WEEKDAY_EXPECTED = 5;
export const MIN_TIMESTAMP_N = 20;
export const MIN_TREND_WEEKS = 10;
export const MIN_LINK_N = 8;
export const MIN_PACE_OPPS = 10;
export const PACE_DELTA_PTS = 15;
export const WATCH_DAYS = 3;

export const FR_WEEKDAY_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export const FR_WEEKDAY_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const FR_MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const FR_MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// --- Formatage (déterministe, sans dépendre de la locale système) ---

export function formatFrDateKey(key: string): string {
  const d = fromDateKey(key);
  return `${d.getDate()} ${FR_MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatFrShortDateKey(key: string): string {
  const d = fromDateKey(key);
  return `${d.getDate()} ${FR_MONTHS_SHORT[d.getMonth()]}`;
}

export function formatFrWeekdayDateKey(key: string): string {
  const d = fromDateKey(key);
  return `${FR_WEEKDAY_LONG[d.getDay()]} ${d.getDate()} ${FR_MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatPValue(p: number, symbol = 'p'): string {
  if (!Number.isFinite(p)) return `${symbol} = n/a`;
  if (p < 0.001) return `${symbol} < 0,001`;
  return `${symbol} = ${p.toFixed(3).replace('.', ',')}`;
}

export function formatCoef(v: number): string {
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2).replace('.', ',')}`;
}

function pctText(v: number): string {
  return `${v} %`;
}

function ptsText(v: number): string {
  if (v > 0) return `+${v} pts`;
  if (v < 0) return `−${Math.abs(v)} pts`;
  return '0 pt';
}

// --- Types publics ---

export type InsightsSource = 'all' | 'active';

export interface InsightsInput {
  habits: Habit[];
  checkIns: CheckIn[];
  moods?: Record<string, string>;
  energies?: Record<string, number>;
  concentrations?: Record<string, number>;
  depressions?: Record<string, number>;
  capacities?: Capacity[];
  capacityRatings?: CapacityRating[];
  now?: Date;
}

export interface WeekdayStat {
  weekday: number; // 0 = dim … 6 = sam
  label: string;   // 'lun.'
  longLabel: string;
  done: number;
  opportunities: number;
  rate: number | null; // 0-100
}

export interface WeekdayProfile {
  days: WeekdayStat[]; // ordre lun → dim
  chi2: number | null;
  p: number | null;
  significant: boolean;
  best: WeekdayStat | null;
  worst: WeekdayStat | null;
  totalOpportunities: number;
  totalDone: number;
  trackedDays: number;
}

export interface TimeOfDaySlot {
  key: 'night' | 'morning' | 'afternoon' | 'evening';
  label: string;
  range: string;
  count: number;
  share: number; // 0-100
}

export interface TimeOfDayProfile {
  total: number;
  slots: TimeOfDaySlot[];
  peakHour: number;
  peakHourCount: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface DayPoint {
  date: string;
  done: number;
  opportunities: number;
  pct: number | null;
}

export interface WeeklyPoint {
  weekStart: string; // lundi
  done: number;
  opportunities: number;
  pct: number;
}

export interface TrendSummary {
  nWeeks: number;
  slopePerWeek: number; // points de % par semaine
  tau: number;
  p: number;
  significant: boolean;
  direction: 'up' | 'down' | 'stable';
  firstAvg: number; // moyenne des 4 premières semaines
  lastAvg: number;  // moyenne des 4 dernières semaines
}

export interface ShiftSummary {
  weekStart: string;
  beforePct: number;
  afterPct: number;
  delta: number;
  p: number;
  significant: boolean;
  nWeeks: number;
}

export interface HabitStats {
  id: string;
  name: string;
  color: string;
  archived: boolean;
  category?: string;
  startDate: string | null;
  endDate: string | null; // fin de la période de suivi fermée
  trackedDays: number;
  completedDays: number; // jours cochés dans la période fermée
  explicitMisses: number; // jours marqués non faits (completed=false)
  lifetimeRate: number | null;
  rate7: number | null;
  rate30: number | null;
  ratePrev30: number | null;
  delta30: number | null; // rate30 - ratePrev30 (points)
  done7: number;
  opp7: number;
  done30: number;
  opp30: number;
  donePrev30: number;
  oppPrev30: number;
  currentStreak: number;
  bestStreak: number;
  bestStreakEnd: string | null;
  lastDone: string | null;
  daysSinceLastDone: number | null;
  doneToday: boolean;
  last30: ('done' | 'missed' | 'off')[]; // 30 jours fermés, du plus ancien au plus récent
  weekday: WeekdayStat[];
}

export interface TodaySummary {
  date: string;
  weekdayLabel: string;
  activeCount: number;
  doneCount: number;
  allDone: boolean;
  active: { id: string; name: string; color: string; done: boolean }[];
}

export interface GlobalSummary {
  rate7: number | null;
  rate30: number | null;
  ratePrev30: number | null;
  delta30: number | null;
  done7: number;
  opp7: number;
  done30: number;
  opp30: number;
  donePrev30: number;
  oppPrev30: number;
  perfectDays7: number;
  perfectDays30: number;
  trackedDays7: number;
  trackedDays30: number;
  bestCurrentStreak: { habitId: string; name: string; days: number; best: number } | null;
}

export interface LinkInsight {
  id: string;
  metricA: string;
  metricB: string;
  coefficient: number;
  method: 'pearson' | 'spearman';
  n: number;
  p: number;
  q: number;
  lag: number;
  direction: 'positive' | 'negative';
  label: string;
  sentence: string;
  stability: number | null;
}

export type FindingKind = 'link' | 'shift' | 'trend' | 'watch' | 'pace' | 'streak' | 'weekday' | 'time';
export type FindingTone = 'positive' | 'negative' | 'neutral';
export type FindingEvidence = 'fiable' | 'significatif' | 'mesure' | 'fait';

export interface Finding {
  id: string;
  kind: FindingKind;
  tone: FindingTone;
  evidence: FindingEvidence;
  title: string;
  body: string;
  proof: string;
  method?: string;
  priority: number;
  action?: { label: string; view: 'grid' | 'correlations' };
}

export interface MetricReadiness {
  key: string;
  label: string;
  count: number;
  firstDate: string | null;
  lastDate: string | null;
  minCount: number;
  status: 'ok' | 'low' | 'empty';
  note: string;
}

export interface Coverage {
  habitCount: number;
  activeCount: number;
  archivedCount: number;
  checkInCount: number;
  completedCount: number;
  explicitMissCount: number;
  trackedDays: number;
  firstDate: string | null;
  lastDate: string | null;
  timestampedCount: number;
  timestampedFirstDate: string | null;
  moodDays: number;
  energyDays: number;
  concentrationDays: number;
  depressionDays: number;
  capacityRatingCount: number;
}

export interface InsightsReport {
  generatedAt: string;
  today: string;
  coverage: Coverage;
  todaySummary: TodaySummary;
  summary: GlobalSummary;
  evolution30: DayPoint[];
  weekday: WeekdayProfile;
  timeOfDay: TimeOfDayProfile | null;
  weekly: WeeklyPoint[];
  trend: TrendSummary | null;
  shift: ShiftSummary | null;
  habits: HabitStats[];
  activeHabits: HabitStats[];
  archivedHabits: HabitStats[];
  links: LinkInsight[];
  findings: Finding[];
  readiness: MetricReadiness[];
}

// --- Helpers internes ---

function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return toDateKey(fromDateKey(key)) === key;
}

function roundPct(n: number, d: number): number | null {
  if (d <= 0) return null;
  return Math.round((n / d) * 100);
}

function dayRange(start: string, end: string): string[] {
  const out: string[] = [];
  if (!isValidDateKey(start) || !isValidDateKey(end) || start > end) return out;
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 20000) {
    out.push(cur);
    cur = shiftDateKey(cur, 1);
    guard++;
  }
  return out;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function weekdayOrdered(): { weekday: number; label: string; longLabel: string }[] {
  // Lundi → dimanche
  return [1, 2, 3, 4, 5, 6, 0].map((w) => ({
    weekday: w,
    label: FR_WEEKDAY_SHORT[w],
    longLabel: FR_WEEKDAY_LONG[w],
  }));
}

interface HabitInternal {
  habit: Habit;
  start: string | null;
  end: string | null;      // fin de période fermée (null = aucune journée fermée suivie)
  done: Set<string>;
  missed: Set<string>;
  lastDone: string | null;
  lastCheckIn: string | null;
  allDoneDates: Set<string>;
}

function buildHabitInternal(habit: Habit, checkIns: CheckIn[], closedEnd: string): HabitInternal {
  const done = new Set<string>();
  const missed = new Set<string>();
  const allDoneDates = new Set<string>();
  let lastDone: string | null = null;
  let lastCheckIn: string | null = null;

  for (const c of checkIns) {
    if (c.habitId !== habit.id || !isValidDateKey(c.date)) continue;
    if (lastCheckIn === null || c.date > lastCheckIn) lastCheckIn = c.date;
    if (c.completed) {
      allDoneDates.add(c.date);
      if (!lastDone || c.date > lastDone) lastDone = c.date;
    }
  }
  for (const c of checkIns) {
    if (c.habitId !== habit.id || !isValidDateKey(c.date)) continue;
    if (c.completed) done.add(c.date);
    else if (!allDoneDates.has(c.date)) missed.add(c.date);
  }

  const startDate = trackingStart(habit, checkIns);
  const start = startDate ? toDateKey(startDate) : null;

  let end: string | null = closedEnd;
  if (!start) end = null;
  else if (habit.archived) {
    // On ne pénalise pas une habitude archivée après sa dernière coche.
    if (!lastCheckIn) end = null;
    else end = lastCheckIn < closedEnd ? lastCheckIn : closedEnd;
  }
  if (start && end && start > end) end = null;

  return { habit, start, end, done, missed, lastDone, lastCheckIn, allDoneDates };
}

function inSpan(h: HabitInternal, day: string): boolean {
  return h.start !== null && h.end !== null && day >= h.start && day <= h.end;
}

function isDone(h: HabitInternal, day: string): boolean {
  return h.done.has(day);
}

function weekdayStatsForHabit(h: HabitInternal): WeekdayStat[] {
  const base = weekdayOrdered().map((w) => ({ ...w, done: 0, opportunities: 0, rate: null as number | null }));
  const byWd = new Map(base.map((b) => [b.weekday, b]));
  if (h.start && h.end) {
    for (const day of dayRange(h.start, h.end)) {
      const stat = byWd.get(weekdayOf(day));
      if (!stat) continue;
      stat.opportunities++;
      if (isDone(h, day)) stat.done++;
    }
  }
  for (const s of base) {
    s.rate = roundPct(s.done, s.opportunities);
  }
  return base;
}

function buildWeekdayProfile(internals: HabitInternal[]): WeekdayProfile {
  const days: WeekdayStat[] = weekdayOrdered().map((w) => ({ ...w, done: 0, opportunities: 0, rate: null }));
  const byWd = new Map(days.map((d) => [d.weekday, d]));
  const tracked = new Set<string>();
  for (const h of internals) {
    if (!h.start || !h.end) continue;
    for (const day of dayRange(h.start, h.end)) {
      tracked.add(day);
      const stat = byWd.get(weekdayOf(day));
      if (!stat) continue;
      stat.opportunities++;
      if (isDone(h, day)) stat.done++;
    }
  }
  for (const d of days) d.rate = roundPct(d.done, d.opportunities);

  const totalOpportunities = days.reduce((s, d) => s + d.opportunities, 0);
  const totalDone = days.reduce((s, d) => s + d.done, 0);
  const minOpp = days.reduce((m, d) => Math.min(m, d.opportunities), Number.POSITIVE_INFINITY);
  let chi2: number | null = null;
  let p: number | null = null;
  let significant = false;

  if (totalOpportunities > 0 && Number.isFinite(minOpp) && minOpp >= MIN_WEEKDAY_OPPS && totalDone > 0 && totalDone < totalOpportunities) {
    const globalRate = totalDone / totalOpportunities;
    const expectedOk = days.every((d) => d.opportunities * globalRate >= MIN_WEEKDAY_EXPECTED && d.opportunities * (1 - globalRate) >= MIN_WEEKDAY_EXPECTED);
    if (expectedOk) {
      let stat = 0;
      for (const d of days) {
        const e1 = d.opportunities * globalRate;
        const e0 = d.opportunities * (1 - globalRate);
        if (e1 > 0) stat += ((d.done - e1) ** 2) / e1;
        if (e0 > 0) stat += ((d.opportunities - d.done - e0) ** 2) / e0;
      }
      chi2 = stat;
      p = chiSquareUpperP(stat, 6);
      significant = p < 0.05;
    }
  }

  const observed = days.filter((d) => d.opportunities > 0 && d.rate !== null);
  const sorted = [...observed].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
  const best = sorted.length > 0 ? sorted[0] : null;
  const worst = sorted.length > 0 ? sorted[sorted.length - 1] : null;

  return {
    days,
    chi2,
    p,
    significant,
    best,
    worst,
    totalOpportunities,
    totalDone,
    trackedDays: tracked.size,
  };
}

function buildTimeOfDay(checkIns: CheckIn[]): TimeOfDayProfile | null {
  const hours = new Array<number>(24).fill(0);
  let total = 0;
  let firstDate: string | null = null;
  let lastDate: string | null = null;

  for (const c of checkIns) {
    if (!c.completed || !c.checkedAt) continue;
    const d = new Date(c.checkedAt);
    if (Number.isNaN(d.getTime())) continue;
    hours[d.getHours()]++;
    total++;
    const key = toDateKey(d);
    if (!firstDate || key < firstDate) firstDate = key;
    if (!lastDate || key > lastDate) lastDate = key;
  }
  if (total === 0) return null;

  const slots: TimeOfDaySlot[] = [
    { key: 'night', label: 'Nuit', range: '0 h – 6 h', count: 0, share: 0 },
    { key: 'morning', label: 'Matin', range: '6 h – 12 h', count: 0, share: 0 },
    { key: 'afternoon', label: 'Après-midi', range: '12 h – 18 h', count: 0, share: 0 },
    { key: 'evening', label: 'Soir', range: '18 h – 24 h', count: 0, share: 0 },
  ];
  for (let h = 0; h < 24; h++) {
    const slot = h < 6 ? slots[0] : h < 12 ? slots[1] : h < 18 ? slots[2] : slots[3];
    slot.count += hours[h];
  }
  for (const s of slots) s.share = Math.round((s.count / total) * 100);

  let peakHour = 0;
  let peakHourCount = -1;
  for (let h = 0; h < 24; h++) {
    if (hours[h] > peakHourCount) {
      peakHour = h;
      peakHourCount = hours[h];
    }
  }

  return { total, slots, peakHour, peakHourCount, firstDate, lastDate };
}

// --- Construction des stats par habitude ---

function buildHabitStats(h: HabitInternal, todayKey: string): HabitStats {
  const lastDone = h.lastDone;
  let daysSinceLastDone: number | null = null;
  if (lastDone) {
    daysSinceLastDone = Math.round((fromDateKey(todayKey).getTime() - fromDateKey(lastDone).getTime()) / 86400000);
  }

  // Fenêtres fermées : 7 jours, 30 jours, 30 jours précédents.
  const windows = [
    { days: 7, offset: 0 },
    { days: 30, offset: 0 },
    { days: 30, offset: 30 },
  ];
  const winStats = windows.map(({ days, offset }) => {
    const end = shiftDateKey(todayKey, -(1 + offset));
    const start = shiftDateKey(todayKey, -(days + offset));
    let opp = 0;
    let doneCount = 0;
    if (h.start && h.end) {
      const s = start > h.start ? start : h.start;
      const e = end < h.end ? end : h.end;
      if (s <= e) {
        for (const day of dayRange(s, e)) {
          opp++;
          if (isDone(h, day)) doneCount++;
        }
      }
    }
    return { opp, done: doneCount, rate: roundPct(doneCount, opp) };
  });
  const [w7, w30, wPrev30] = winStats;

  // Taux global sur la période de suivi fermée.
  let trackedDays = 0;
  let completedDays = 0;
  let explicitMisses = 0;
  if (h.start && h.end) {
    for (const day of dayRange(h.start, h.end)) {
      trackedDays++;
      if (isDone(h, day)) completedDays++;
      else if (h.missed.has(day)) explicitMisses++;
    }
  }
  const lifetimeRate = roundPct(completedDays, trackedDays);

  // Série actuelle : aujourd'hui non coché ne casse pas la série tant qu'il
  // n'est pas explicitement marqué « non fait » (grâce du jour).
  const doneToday = h.done.has(todayKey);
  let currentStreak = 0;
  if (!h.habit.archived && !h.missed.has(todayKey)) {
    let cursor = doneToday ? todayKey : shiftDateKey(todayKey, -1);
    const minStart = h.start ?? todayKey;
    while (cursor >= minStart && h.done.has(cursor)) {
      currentStreak++;
      cursor = shiftDateKey(cursor, -1);
    }
  }

  let bestStreak = 0;
  let bestStreakEnd: string | null = null;
  let run = 0;
  if (h.start) {
    let bestEnd = h.end;
    if (!h.habit.archived && doneToday && (bestEnd === null || todayKey > bestEnd)) {
      bestEnd = todayKey;
    }
    if (bestEnd && h.start <= bestEnd) {
      for (const day of dayRange(h.start, bestEnd)) {
        if (h.done.has(day)) {
          run++;
          if (run > bestStreak) {
            bestStreak = run;
            bestStreakEnd = day;
          }
        } else {
          run = 0;
        }
      }
    }
  }

  // 30 derniers jours fermés, du plus ancien au plus récent.
  const last30: ('done' | 'missed' | 'off')[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = shiftDateKey(todayKey, -(i + 1));
    if (isDone(h, day) && inSpan(h, day)) last30.push('done');
    else if (inSpan(h, day)) last30.push('missed');
    else last30.push('off');
  }

  const delta30 = w30.rate !== null && wPrev30.rate !== null ? w30.rate - wPrev30.rate : null;

  return {
    id: h.habit.id,
    name: h.habit.name,
    color: h.habit.color || '#64748b',
    archived: Boolean(h.habit.archived),
    category: h.habit.category,
    startDate: h.start,
    endDate: h.end,
    trackedDays,
    completedDays,
    explicitMisses,
    lifetimeRate,
    rate7: w7.rate,
    rate30: w30.rate,
    ratePrev30: wPrev30.rate,
    delta30,
    done7: w7.done,
    opp7: w7.opp,
    done30: w30.done,
    opp30: w30.opp,
    donePrev30: wPrev30.done,
    oppPrev30: wPrev30.opp,
    currentStreak,
    bestStreak,
    bestStreakEnd,
    lastDone,
    daysSinceLastDone,
    doneToday,
    last30,
    weekday: weekdayStatsForHabit(h),
  };
}

// --- Liens fiables (corrélations) ---

function stateNoun(label: string, capacities: Set<string>): string | null {
  if (label === 'Mood') return 'humeur';
  if (label === 'Énergie') return 'énergie';
  if (label === 'Concentration') return 'concentration';
  if (label === 'Dépression') return 'dépression';
  if (label === 'Capacité') return 'capacité';
  if (capacities.has(label)) return `capacité « ${label} »`;
  return null;
}

/** Possessif correct devant un nom d'état (tous féminins ; « humeur » et « énergie » commencent par une voyelle). */
function statePossessive(label: string): string {
  return label === 'Mood' || label === 'Énergie' ? 'ton' : 'ta';
}

function statePredicate(label: string, positive: boolean): string {
  if (label === 'Mood') return positive ? 'meilleure' : 'moins bonne';
  return positive ? 'plus élevée' : 'plus basse';
}

/** Groupe sujet avec article indéfini : « Une meilleure humeur », « Une énergie plus élevée »… */
function stateSubject(label: string, positive: boolean, capacities: Set<string>): string | null {
  const noun = stateNoun(label, capacities);
  if (!noun) return null;
  return `Une ${stateSubjectCore(label, noun, positive)}`;
}

function stateSubjectCore(label: string, noun: string, positive: boolean): string {
  if (label === 'Mood') return `${positive ? 'meilleure' : 'moins bonne'} ${noun}`;
  return `${noun} ${positive ? 'plus élevée' : 'plus basse'}`;
}

function lagPhrase(lag: number): string {
  if (lag === 0) return 'le même jour';
  if (lag === 1) return 'le lendemain';
  if (lag === 2) return '2 jours plus tard';
  if (lag === 3) return '3 jours plus tard';
  if (lag === 7) return '7 jours plus tard';
  return `${lag} jours plus tard`;
}

function buildLinkSentence(r: CorrelationResult, capacities: Set<string>): string {
  const aState = stateNoun(r.metricA, capacities);
  const bState = stateNoun(r.metricB, capacities);
  const positive = r.coefficient >= 0;
  const when = lagPhrase(r.lag ?? 0);

  if (!aState && !bState) {
    if ((r.lag ?? 0) > 0) {
      return positive
        ? `Faire « ${r.metricA} » est associé à faire « ${r.metricB} » ${when}.`
        : `Faire « ${r.metricA} » est associé à faire « ${r.metricB} » moins souvent ${when}.`;
    }
    return positive
      ? `Faire « ${r.metricA} » et faire « ${r.metricB} » vont ensemble ${when}.`
      : `Faire « ${r.metricA} » et faire « ${r.metricB} » vont rarement ensemble ${when}.`;
  }
  if (!aState && bState) {
    const subject = `${statePossessive(r.metricB)} ${bState}`;
    return `Quand tu fais « ${r.metricA} », ${subject} est ${statePredicate(r.metricB, positive)} ${when}.`;
  }
  if (aState && !bState) {
    const subject = stateSubject(r.metricA, positive, capacities) ?? `Une ${aState}`;
    return `${subject} est associée à faire « ${r.metricB} » ${when}.`;
  }
  const subjectA = `${statePossessive(r.metricA)} ${aState}`;
  const subjectB = `${statePossessive(r.metricB)} ${bState}`;
  const startA = `${subjectA.charAt(0).toUpperCase()}${subjectA.slice(1)}`;
  if (positive) {
    return `${startA} et ${subjectB} évoluent dans le même sens ${when}.`;
  }
  return `${startA} et ${subjectB} évoluent en sens opposé ${when}.`;
}

function extractLinks(
  habits: Habit[],
  checkIns: CheckIn[],
  input: InsightsInput,
  capacitiesMin: { id: string; name: string }[],
  capacityNames: Set<string>,
  ratings: CapacityRating[],
): LinkInsight[] {
  if (checkIns.length === 0) return [];
  let analysis;
  try {
    analysis = computeCorrelationAnalysis(
      habits,
      checkIns,
      input.moods ?? {},
      capacitiesMin,
      ratings,
      input.energies ?? {},
      input.concentrations ?? {},
      input.depressions ?? {},
    );
  } catch {
    return [];
  }
  const pool: CorrelationResult[] = [
    ...analysis.sameDay,
    ...analysis.lag1,
    ...(analysis.lag2 ?? []),
    ...(analysis.lag3 ?? []),
    ...(analysis.lag7 ?? []),
  ];
  const trustworthy = pool.filter((r) => isTrustworthy(r) && r.sampleSize >= MIN_LINK_N);
  trustworthy.sort((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));

  const seen = new Set<string>();
  const links: LinkInsight[] = [];
  for (const r of trustworthy) {
    const pairKey = `${r.metricA}|${r.metricB}`;
    if (seen.has(pairKey)) continue;
    seen.add(pairKey);
    const lag = r.lag ?? 0;
    links.push({
      id: `link:${pairKey}:lag${lag}`,
      metricA: r.metricA,
      metricB: r.metricB,
      coefficient: r.coefficient,
      method: r.method,
      n: r.sampleSize,
      p: r.pValue,
      q: r.qValue,
      lag,
      direction: r.coefficient >= 0 ? 'positive' : 'negative',
      label: `${r.metricA} → ${r.metricB}${lag > 0 ? ` (J+${lag})` : ''}`,
      sentence: buildLinkSentence(r, capacityNames),
      stability: r.stability ?? null,
    });
    if (links.length >= 3) break;
  }
  return links;
}

// --- Findings (constats) ---

function buildFindings(args: {
  habits: HabitStats[];
  weekday: WeekdayProfile;
  timeOfDay: TimeOfDayProfile | null;
  trend: TrendSummary | null;
  shift: ShiftSummary | null;
  links: LinkInsight[];
}): Finding[] {
  const { habits, weekday, timeOfDay, trend, shift, links } = args;
  const active = habits.filter((h) => !h.archived);
  const out: Finding[] = [];

  // 1. Liens fiables
  for (const l of links) {
    const coefName = l.method === 'spearman' ? 'ρ' : 'r';
    out.push({
      id: `finding:${l.id}`,
      kind: 'link',
      tone: l.direction === 'positive' ? 'positive' : 'negative',
      evidence: 'fiable',
      title: `Lien fiable : ${l.label}`,
      body: l.sentence,
      proof: `${coefName} = ${formatCoef(l.coefficient)} · n = ${l.n} jours appariés · ${formatPValue(l.q, 'q')}${l.stability !== null ? ` · stabilité ${Math.round(l.stability * 100)} %` : ''}`,
      method: 'Corrélation appariée jour par jour, corrigée pour tests multiples (Benjamini–Hochberg), stable au jackknife, hors tendance partagée et hors effet week-end. Une association n’est pas une causalité.',
      priority: 100 + Math.abs(l.coefficient) * 10,
      action: { label: 'Voir l’analyse', view: 'correlations' },
    });
  }

  // 2. Rupture de rythme
  if (shift?.significant) {
    const dir = shift.delta > 0 ? 'progressé' : 'chuté';
    out.push({
      id: 'finding:shift',
      kind: 'shift',
      tone: shift.delta > 0 ? 'positive' : 'negative',
      evidence: 'significatif',
      title: 'Rupture de rythme',
      body: `Le rythme a ${dir} autour de la semaine du ${formatFrDateKey(shift.weekStart)} : ${pctText(shift.beforePct)} de complétion avant, ${pctText(shift.afterPct)} après (${ptsText(shift.delta)}).`,
      proof: `test CUSUM + 1 000 permutations · ${shift.nWeeks} semaines complètes · ${formatPValue(shift.p)}`,
      method: 'Taux hebdomadaire des habitudes actives = jours cochés / jours suivis sur chaque semaine complète (lundi–dimanche).',
      priority: 90,
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
  }

  // 3. Tendance
  if (trend?.significant) {
    const dirLabel = trend.direction === 'up' ? 'à la hausse' : 'à la baisse';
    out.push({
      id: 'finding:trend',
      kind: 'trend',
      tone: trend.direction === 'up' ? 'positive' : 'negative',
      evidence: 'significatif',
      title: `Tendance ${dirLabel}`,
      body: `Sur ${trend.nWeeks} semaines, le taux hebdomadaire ${trend.direction === 'up' ? 'monte' : 'baisse'} de ${Math.abs(trend.slopePerWeek).toFixed(1).replace('.', ',')} pt/semaine : ${pctText(trend.firstAvg)} en début de période → ${pctText(trend.lastAvg)} sur les 4 dernières semaines.`,
      proof: `Mann-Kendall τ = ${trend.tau.toFixed(2).replace('.', ',')} · ${formatPValue(trend.p)} · pente Theil-Sen = ${formatCoef(trend.slopePerWeek)} pt/semaine`,
      method: 'Test de tendance non paramétrique sur les taux des semaines complètes des habitudes actives (minimum 10 semaines).',
      priority: 85,
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
  }

  // 4. Points de vigilance (habitude active sans coche récente)
  const watch = active
    .filter((h) => {
      if (h.daysSinceLastDone === null) return h.trackedDays >= WATCH_DAYS;
      return h.daysSinceLastDone >= WATCH_DAYS;
    })
    .sort((a, b) => {
      const da = a.daysSinceLastDone ?? Number.MAX_SAFE_INTEGER;
      const db = b.daysSinceLastDone ?? Number.MAX_SAFE_INTEGER;
      return db - da;
    })
    .slice(0, 2);
  for (const h of watch) {
    const body = h.daysSinceLastDone === null
      ? `« ${h.name} » n’a jamais été coché sur ${h.trackedDays} jour${h.trackedDays > 1 ? 's' : ''} suivi${h.trackedDays > 1 ? 's' : ''}.`
      : `« ${h.name} » n’a pas été coché depuis ${h.daysSinceLastDone} jours (${h.rate30 === null ? '—' : pctText(h.rate30)} sur les 30 derniers jours).`;
    out.push({
      id: `finding:watch:${h.id}`,
      kind: 'watch',
      tone: 'negative',
      evidence: 'fait',
      title: `À surveiller : ${h.name}`,
      body,
      proof: h.lastDone ? `dernière coche : ${formatFrDateKey(h.lastDone)} · ${h.done30}/${h.opp30} jours cochés sur 30` : `aucune coche enregistrée · ${h.trackedDays} jours suivis`,
      priority: 80,
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
  }

  // 5. Ralentissement / accélération (30 j vs 30 j précédents)
  const pace = active
    .filter((h) => h.rate30 !== null && h.ratePrev30 !== null && h.opp30 >= MIN_PACE_OPPS && h.oppPrev30 >= MIN_PACE_OPPS && h.delta30 !== null && Math.abs(h.delta30) >= PACE_DELTA_PTS)
    .sort((a, b) => Math.abs(b.delta30 ?? 0) - Math.abs(a.delta30 ?? 0))
    .slice(0, 2);
  for (const h of pace) {
    const delta = h.delta30 ?? 0;
    const up = delta > 0;
    out.push({
      id: `finding:pace:${h.id}`,
      kind: 'pace',
      tone: up ? 'positive' : 'negative',
      evidence: 'mesure',
      title: `${up ? 'Accélération' : 'Ralentissement'} : ${h.name}`,
      body: `« ${h.name} » : ${pctText(h.rate30 ?? 0)} sur les 30 derniers jours contre ${pctText(h.ratePrev30 ?? 0)} sur les 30 jours précédents (${ptsText(delta)}).`,
      proof: `30 j : ${h.done30}/${h.opp30} jours cochés · 30 j précédents : ${h.donePrev30}/${h.oppPrev30}`,
      method: 'Deux fenêtres de 30 jours complets consécutives, se terminant hier.',
      priority: 70,
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
  }

  // 6. Séries en cours
  const streaks = active
    .filter((h) => h.currentStreak >= 3)
    .sort((a, b) => b.currentStreak - a.currentStreak)
    .slice(0, 2);
  for (const h of streaks) {
    const isBest = h.currentStreak >= h.bestStreak;
    out.push({
      id: `finding:streak:${h.id}`,
      kind: 'streak',
      tone: 'positive',
      evidence: 'fait',
      title: `Série en cours : ${h.name}`,
      body: isBest
        ? `« ${h.name} » est coché depuis ${h.currentStreak} jours d’affilée — c’est sa meilleure série.`
        : `« ${h.name} » est coché depuis ${h.currentStreak} jours d’affilée (record personnel : ${h.bestStreak} j).`,
      proof: `dernière coche : ${h.lastDone ? formatFrDateKey(h.lastDone) : '—'} · série actuelle ${h.currentStreak} j · record ${h.bestStreak} j`,
      priority: 65,
      action: { label: 'Ouvrir la grille', view: 'grid' },
    });
  }

  // 7. Rythme hebdomadaire (seulement s'il est statistiquement net)
  if (
    weekday.significant &&
    weekday.best &&
    weekday.worst &&
    weekday.best.weekday !== weekday.worst.weekday &&
    weekday.best.rate !== null &&
    weekday.worst.rate !== null &&
    weekday.best.rate - weekday.worst.rate >= 10
  ) {
    out.push({
      id: 'finding:weekday',
      kind: 'weekday',
      tone: 'neutral',
      evidence: 'significatif',
      title: 'Rythme hebdomadaire marqué',
      body: `Ton taux varie selon le jour : ${weekday.best.longLabel} ${pctText(weekday.best.rate)} contre ${weekday.worst.longLabel} ${pctText(weekday.worst.rate)} (${weekday.best.rate - weekday.worst.rate} pts d’écart).`,
      proof: `χ² = ${(weekday.chi2 ?? 0).toFixed(2).replace('.', ',')} · ddl = 6 · ${formatPValue(weekday.p ?? 1)} · n = ${weekday.best.opportunities} et ${weekday.worst.opportunities} jours-habitudes`,
      method: 'Test du chi² d’homogénéité sur les 7 jours de la semaine, toutes habitudes suivies (jours avant archivage inclus).',
      priority: 60,
    });
  }

  // 8. Heure de coche
  if (timeOfDay && timeOfDay.total >= MIN_TIMESTAMP_N) {
    const top = [...timeOfDay.slots].sort((a, b) => b.count - a.count)[0];
    out.push({
      id: 'finding:time',
      kind: 'time',
      tone: 'neutral',
      evidence: 'mesure',
      title: 'Heure de coche dominante',
      body: `Tu coches surtout ${top.label.toLowerCase()} : ${top.count} sur ${timeOfDay.total} coches horodatées (${top.share} %), avec un pic à ${timeOfDay.peakHour} h (${timeOfDay.peakHourCount} coches).`,
      proof: `n = ${timeOfDay.total} coches avec horodatage · du ${timeOfDay.firstDate ? formatFrShortDateKey(timeOfDay.firstDate) : '—'} au ${timeOfDay.lastDate ? formatFrShortDateKey(timeOfDay.lastDate) : '—'}`,
      method: 'Heure locale d’enregistrement des coches effectuées (les coches sans timestamp ne sont pas comptées).',
      priority: 50,
    });
  }

  out.sort((a, b) => b.priority - a.priority);
  return out.slice(0, 8);
}

// --- Readiness (disponibilité des données) ---

function buildReadiness(args: {
  checkInDates: string[];
  timestampedCount: number;
  timestampedDates: string[];
  moodRange: { first: string | null; last: string | null };
  energyRange: { first: string | null; last: string | null };
  concentrationRange: { first: string | null; last: string | null };
  depressionRange: { first: string | null; last: string | null };
  ratingsDates: string[];
  moodDays: number;
  energyDays: number;
  concentrationDays: number;
  depressionDays: number;
  capacityRatingCount: number;
}): MetricReadiness[] {
  const range = (dates: string[]) => ({
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
  });
  const checkInRange = range(args.checkInDates);
  const timestampRange = range(args.timestampedDates);
  const ratingRange = range(args.ratingsDates);
  const rows: { key: string; label: string; count: number; minCount: number; firstDate: string | null; lastDate: string | null }[] = [
    { key: 'checkins', label: 'Jours renseignés', count: args.checkInDates.length, minCount: 14, ...checkInRange },
    { key: 'timestamps', label: 'Coches horodatées', count: args.timestampedCount, minCount: MIN_TIMESTAMP_N, ...timestampRange },
    { key: 'mood', label: 'Humeur', count: args.moodDays, minCount: 15, firstDate: args.moodRange.first, lastDate: args.moodRange.last },
    { key: 'energy', label: 'Énergie', count: args.energyDays, minCount: 15, firstDate: args.energyRange.first, lastDate: args.energyRange.last },
    { key: 'concentration', label: 'Concentration', count: args.concentrationDays, minCount: 15, firstDate: args.concentrationRange.first, lastDate: args.concentrationRange.last },
    { key: 'depression', label: 'Dépression', count: args.depressionDays, minCount: 15, firstDate: args.depressionRange.first, lastDate: args.depressionRange.last },
    { key: 'capacities', label: 'Notes de capacité', count: args.capacityRatingCount, minCount: 10, ...ratingRange },
  ];
  return rows.map((r) => {
    const status: MetricReadiness['status'] = r.count === 0 ? 'empty' : r.count >= r.minCount ? 'ok' : 'low';
    return {
      key: r.key,
      label: r.label,
      count: r.count,
      firstDate: r.firstDate,
      lastDate: r.lastDate,
      minCount: r.minCount,
      status,
      note: status === 'ok' ? 'assez de données' : status === 'low' ? 'échantillon limité' : 'aucune donnée',
    };
  });
}

function recordDateKeys(record: Record<string, unknown> | undefined): string[] {
  if (!record) return [];
  const keys: string[] = [];
  for (const [k, v] of Object.entries(record)) {
    if (v === undefined || v === null || v === '') continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    if (isValidDateKey(k)) keys.push(k);
  }
  return keys.sort();
}

function countDateKeys(record: Record<string, unknown> | undefined): number {
  return recordDateKeys(record).length;
}

function dateRangeOfRecord(record: Record<string, unknown> | undefined): { first: string | null; last: string | null } {
  const keys = recordDateKeys(record);
  return { first: keys[0] ?? null, last: keys[keys.length - 1] ?? null };
}

// --- Entrée principale ---

export function computeInsights(input: InsightsInput): InsightsReport {
  const now = input.now ?? new Date();
  const todayKey = toDateKey(now);
  const closedEnd = shiftDateKey(todayKey, -1);
  const habits = input.habits ?? [];
  const checkIns = input.checkIns ?? [];
  const ratings = input.capacityRatings ?? [];
  const capacities = input.capacities ?? [];

  const activeHabitsList = habits.filter((h) => !h.archived);
  const internals = habits.map((h) => buildHabitInternal(h, checkIns, closedEnd));
  const activeInternals = internals.filter((i) => !i.habit.archived);

  const habitStats = internals.map((h) => buildHabitStats(h, todayKey));
  const activeStats = habitStats
    .filter((h) => !h.archived)
    .sort((a, b) => {
      const oa = habits.find((x) => x.id === a.id)?.order ?? 0;
      const ob = habits.find((x) => x.id === b.id)?.order ?? 0;
      return oa - ob;
    });
  const archivedStats = habitStats
    .filter((h) => h.archived)
    .sort((a, b) => b.completedDays - a.completedDays || a.name.localeCompare(b.name));

  // --- Aujourd'hui ---
  const activeToday = activeHabitsList.map((h) => {
    const internal = internals.find((i) => i.habit.id === h.id);
    const done = internal ? internal.done.has(todayKey) : false;
    return { id: h.id, name: h.name, color: h.color || '#64748b', done };
  });
  const doneToday = activeToday.filter((h) => h.done).length;
  const todaySummary: TodaySummary = {
    date: todayKey,
    weekdayLabel: FR_WEEKDAY_LONG[weekdayOf(todayKey)],
    activeCount: activeToday.length,
    doneCount: doneToday,
    allDone: activeToday.length > 0 && doneToday === activeToday.length,
    active: activeToday,
  };

  // --- Séries journalières (habitudes actives) ---
  function activeDayCounts(day: string): { done: number; opp: number } {
    let done = 0;
    let opp = 0;
    for (const h of activeInternals) {
      if (!inSpan(h, day)) continue;
      opp++;
      if (isDone(h, day)) done++;
    }
    return { done, opp };
  }

  const evolution30: DayPoint[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = shiftDateKey(todayKey, -(i + 1));
    const { done, opp } = activeDayCounts(day);
    evolution30.push({ date: day, done, opportunities: opp, pct: roundPct(done, opp) });
  }

  function windowStats(days: number, offset = 0): { done: number; opp: number; rate: number | null; trackedDays: number } {
    let done = 0;
    let opp = 0;
    let trackedDays = 0;
    const end = shiftDateKey(todayKey, -(1 + offset));
    const start = shiftDateKey(todayKey, -(days + offset));
    for (const day of dayRange(start, end)) {
      const c = activeDayCounts(day);
      if (c.opp > 0) trackedDays++;
      done += c.done;
      opp += c.opp;
    }
    return { done, opp, rate: roundPct(done, opp), trackedDays };
  }
  const w7 = windowStats(7, 0);
  const w30 = windowStats(30, 0);
  const wPrev30 = windowStats(30, 30);

  // Jours parfaits (toutes les habitudes actives suivies ce jour-là sont cochées)
  let perfectDays7 = 0;
  let perfectDays30 = 0;
  for (let i = 29; i >= 0; i--) {
    const day = shiftDateKey(todayKey, -(i + 1));
    const c = activeDayCounts(day);
    if (c.opp > 0 && c.done === c.opp) {
      perfectDays30++;
      if (i < 7) perfectDays7++;
    }
  }

  const bestStreakHabit = [...activeStats]
    .filter((h) => h.currentStreak > 0)
    .sort((a, b) => b.currentStreak - a.currentStreak || a.name.localeCompare(b.name))[0];

  const summary: GlobalSummary = {
    rate7: w7.rate,
    rate30: w30.rate,
    ratePrev30: wPrev30.rate,
    delta30: w30.rate !== null && wPrev30.rate !== null ? w30.rate - wPrev30.rate : null,
    done7: w7.done,
    opp7: w7.opp,
    done30: w30.done,
    opp30: w30.opp,
    donePrev30: wPrev30.done,
    oppPrev30: wPrev30.opp,
    perfectDays7,
    perfectDays30,
    trackedDays7: w7.trackedDays,
    trackedDays30: w30.trackedDays,
    bestCurrentStreak: bestStreakHabit
      ? { habitId: bestStreakHabit.id, name: bestStreakHabit.name, days: bestStreakHabit.currentStreak, best: bestStreakHabit.bestStreak }
      : null,
  };

  // --- Semaines complètes (habitudes actives) ---
  const activeStarts = activeInternals.map((h) => h.start).filter((s): s is string => Boolean(s)).sort();
  const weekly: WeeklyPoint[] = [];
  if (activeStarts.length > 0) {
    const seriesStart = activeStarts[0];
    let cursor = seriesStart;
    // Avance jusqu'au lundi suivant si la période commence en milieu de semaine.
    while (weekdayOf(cursor) !== 1) cursor = shiftDateKey(cursor, 1);
    while (true) {
      const weekEnd = shiftDateKey(cursor, 6);
      if (weekEnd > closedEnd) break;
      let done = 0;
      let opp = 0;
      for (let d = 0; d < 7; d++) {
        const day = shiftDateKey(cursor, d);
        if (day < seriesStart) continue;
        const c = activeDayCounts(day);
        done += c.done;
        opp += c.opp;
      }
      if (opp > 0) {
        const pct = roundPct(done, opp) ?? 0;
        weekly.push({ weekStart: cursor, done, opportunities: opp, pct });
      }
      cursor = shiftDateKey(cursor, 7);
    }
  }

  let trend: TrendSummary | null = null;
  if (weekly.length >= MIN_TREND_WEEKS) {
    const values = weekly.map((w) => w.pct);
    const t = trendTest(values);
    if (t) {
      const k = Math.min(4, weekly.length);
      trend = {
        nWeeks: weekly.length,
        slopePerWeek: t.slope,
        tau: t.tau,
        p: t.p,
        significant: t.significant,
        direction: t.significant ? (t.tau > 0 ? 'up' : 'down') : 'stable',
        firstAvg: Math.round(mean(values.slice(0, k))),
        lastAvg: Math.round(mean(values.slice(values.length - k))),
      };
    }
  }

  let shift: ShiftSummary | null = null;
  if (weekly.length >= 10) {
    const cp = detectChangepoint(weekly.map((w) => w.pct));
    if (cp && cp.index > 0 && cp.index < weekly.length) {
      shift = {
        weekStart: weekly[cp.index].weekStart,
        beforePct: Math.round(cp.meanBefore),
        afterPct: Math.round(cp.meanAfter),
        delta: Math.round(cp.meanAfter - cp.meanBefore),
        p: cp.p,
        significant: cp.significant,
        nWeeks: weekly.length,
      };
    }
  }

  // --- Rythmes globaux ---
  const weekday = buildWeekdayProfile(internals);
  const timeOfDay = buildTimeOfDay(checkIns);

  // --- Couverture & fraîcheur ---
  const validCheckIns = checkIns.filter((c) => isValidDateKey(c.date));
  const checkInDates = [...new Set(validCheckIns.map((c) => c.date))].sort();
  // Une « coche horodatée » = check-in effectué (completed) avec un timestamp
  // valide. Les jours marqués non faits ne sont pas des coches et sont exclus
  // du profil horaire pour que couverture, disponibilité et graphique parlent
  // du même ensemble.
  const timestamped = validCheckIns.filter(
    (c) => c.completed === true && typeof c.checkedAt === 'string' && !Number.isNaN(new Date(c.checkedAt).getTime()),
  );
  const timestampedDates = timestamped
    .map((c) => toDateKey(new Date(c.checkedAt as string)))
    .sort();
  const capacitiesMin = capacities.map((c) => ({ id: c.id, name: c.name }));
  const capacityNames = new Set(capacities.map((c) => c.name));
  const validRatings = ratings.filter((r) => isValidDateKey(r.date) && (r.rating !== undefined || Boolean(r.note)));
  const ratingsDates = [...new Set(validRatings.map((r) => r.date))].sort();

  const nextMoodRange = dateRangeOfRecord(input.moods);
  const nextEnergyRange = dateRangeOfRecord(input.energies);
  const nextConcentrationRange = dateRangeOfRecord(input.concentrations);
  const nextDepressionRange = dateRangeOfRecord(input.depressions);
  const moodDays = countDateKeys(input.moods);
  const energyDays = countDateKeys(input.energies);
  const concentrationDays = countDateKeys(input.concentrations);
  const depressionDays = countDateKeys(input.depressions);

  const coverage: Coverage = {
    habitCount: habits.length,
    activeCount: activeHabitsList.length,
    archivedCount: habits.length - activeHabitsList.length,
    checkInCount: validCheckIns.length,
    completedCount: validCheckIns.filter((c) => c.completed).length,
    explicitMissCount: validCheckIns.filter((c) => !c.completed).length,
    trackedDays: weekday.trackedDays,
    firstDate: checkInDates[0] ?? null,
    lastDate: checkInDates[checkInDates.length - 1] ?? null,
    timestampedCount: timestamped.length,
    timestampedFirstDate: timestampedDates[0] ?? null,
    moodDays,
    energyDays,
    concentrationDays,
    depressionDays,
    capacityRatingCount: validRatings.length,
  };

  // --- Liens fiables ---
  const links = extractLinks(habits, checkIns, input, capacitiesMin, capacityNames, ratings);

  const readiness = buildReadiness({
    checkInDates,
    timestampedCount: timestamped.length,
    timestampedDates,
    moodRange: nextMoodRange,
    energyRange: nextEnergyRange,
    concentrationRange: nextConcentrationRange,
    depressionRange: nextDepressionRange,
    ratingsDates,
    moodDays,
    energyDays,
    concentrationDays,
    depressionDays,
    capacityRatingCount: validRatings.length,
  });

  const findings = buildFindings({
    habits: [...activeStats, ...archivedStats],
    weekday,
    timeOfDay,
    trend,
    shift,
    links,
  });

  return {
    generatedAt: now.toISOString(),
    today: todayKey,
    coverage,
    todaySummary,
    summary,
    evolution30,
    weekday,
    timeOfDay,
    weekly,
    trend,
    shift,
    habits: [...activeStats, ...archivedStats],
    activeHabits: activeStats,
    archivedHabits: archivedStats,
    links,
    findings,
    readiness,
  };
}

// Export interne pour les tests unitaires ciblés (sans refaire tout le rapport).
export const __test = {
  buildWeekdayProfile,
  buildTimeOfDay,
  buildHabitInternal,
  buildHabitStats,
  buildLinkSentence,
};
