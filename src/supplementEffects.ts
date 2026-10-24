// src/supplementEffects.ts
// The analytical core of the Supplements module: for one supplement, compare
// the daily scales (energy, mood, concentration) on days it was TAKEN vs days
// it was NOT taken, inside its observation window only (creation → today).
//
// Pure module, no store access — unit-testable in isolation. Statistics come
// from leverInsights.welchTwoSample (Welch t-test + Cohen's d), mood is
// converted to an ordinal rank via correlations.moodRank (bad=1 … amazing=8).

import type { Supplement, SupplementLog } from './types';
import { welchTwoSample } from './leverInsights';
import { moodRank } from './correlations';
import { toDateKey } from './dates';

export type EffectMetric = 'energy' | 'mood' | 'concentration';

export interface MetricEffect {
  metric: EffectMetric;
  meanWith: number;      // mean on days taken
  meanWithout: number;   // mean on days not taken
  delta: number;         // meanWith - meanWithout (signed; positive = better)
  nWith: number;
  nWithout: number;
  p: number | null;      // Welch p-value, null when under-powered
  d: number | null;      // Cohen's d, null when under-powered
  significant: boolean;  // p < 0.05
}

export interface SupplementEffectReport {
  supplementId: string;
  windowStart: string;     // YYYY-MM-DD (creation date)
  windowEnd: string;       // YYYY-MM-DD (today)
  daysTracked: number;     // window length in days (inclusive)
  daysTaken: number;       // intake days inside the window
  effects: MetricEffect[];
  /** True when the sample can't support a conclusion (too few taken/not-taken days). */
  needMoreData: boolean;
}

/** A metric series (date → numeric value) for one daily scale. */
type Series = Record<string, number>;

const MIN_PER_SIDE = 3; // below this, a Welch comparison is meaningless

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0;
}

/** Dates (YYYY-MM-DD) the supplement was taken, as a Set. */
function takenDates(supplementId: string, logs: SupplementLog[]): Set<string> {
  const out = new Set<string>();
  for (const log of logs) {
    if (log.supplementId === supplementId) out.add(log.date);
  }
  return out;
}

/** Inclusive day list between two YYYY-MM-DD keys (guard-capped). */
function windowDays(windowStart: string, windowEnd: string): string[] {
  const days: string[] = [];
  const start = new Date(`${windowStart}T12:00:00`);
  const end = new Date(`${windowEnd}T12:00:00`);
  let guard = 0;
  for (let d = new Date(start); d <= end && guard < 3700; d.setDate(d.getDate() + 1)) {
    days.push(toDateKey(d));
    guard++;
  }
  return days;
}

/** Split a metric's values into present-vs-absent days, skipping missing data. */
function collectByPresence(
  days: string[],
  present: Set<string>,
  read: (date: string) => number | undefined,
): { withV: number[]; withoutV: number[] } {
  const withV: number[] = [];
  const withoutV: number[] = [];
  for (const date of days) {
    const v = read(date);
    if (v === undefined || Number.isNaN(v)) continue;
    (present.has(date) ? withV : withoutV).push(v);
  }
  return { withV, withoutV };
}

/** Welch + Cohen's d for one metric; under-powered samples yield nulls. */
function buildMetricEffect(metric: EffectMetric, withV: number[], withoutV: number[]): MetricEffect {
  const meanWith = mean(withV);
  const meanWithout = mean(withoutV);
  const under = withV.length < MIN_PER_SIDE || withoutV.length < MIN_PER_SIDE;
  const welch = under ? null : welchTwoSample(withoutV, withV); // delta = meanWith - meanWithout
  return {
    metric,
    meanWith,
    meanWithout,
    delta: meanWith - meanWithout,
    nWith: withV.length,
    nWithout: withoutV.length,
    p: welch ? welch.p : null,
    d: welch ? welch.d : null,
    significant: welch ? welch.p < 0.05 : false,
  };
}

/**
 * Normalized component key for cross-product matching: lowercase, accents and
 * punctuation-insensitive, whitespace-collapsed. "Magnésium" ≡ "magnésium".
 */
export function normalizeComponentName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Effect report for one supplement over its observation window
 * (creation date → today). Days before creation are excluded: the supplement
 * did not exist, so those "not taken" days would poison the baseline.
 */
export function supplementEffectReport(
  supplement: Supplement,
  logs: SupplementLog[],
  series: { energies?: Series; moods?: Record<string, string>; concentrations?: Series },
  today: Date = new Date(),
): SupplementEffectReport {
  const todayKey = toDateKey(today);
  const createdAt = new Date(supplement.createdAt);
  const windowStart = toDateKey(
    Number.isNaN(createdAt.getTime()) ? today : createdAt,
  );
  const taken = takenDates(supplement.id, logs);

  // Day list of the window (inclusive); each metric split into taken/not-taken.
  const days = windowDays(windowStart, todayKey);

  const moodValue = (date: string): number | undefined => {
    const moodId = series.moods?.[date];
    return moodId ? moodRank(moodId) : undefined;
  };

  const build = (metric: EffectMetric, read: (date: string) => number | undefined): MetricEffect => {
    const { withV, withoutV } = collectByPresence(days, taken, read);
    return buildMetricEffect(metric, withV, withoutV);
  };

  const effects: MetricEffect[] = [
    build('energy', (date) => series.energies?.[date]),
    build('mood', moodValue),
    build('concentration', (date) => series.concentrations?.[date]),
  ];

  const daysTaken = days.filter((d) => taken.has(d)).length;
  // "Too early" only when NO metric can conclude — a single well-sampled
  // metric (e.g. energy tracked daily, mood never) still yields a verdict.
  const needMoreData = effects.every((e) => e.nWith < MIN_PER_SIDE || e.nWithout < MIN_PER_SIDE);

  return {
    supplementId: supplement.id,
    windowStart,
    windowEnd: todayKey,
    daysTracked: days.length,
    daysTaken,
    effects,
    needMoreData,
  };
}

// --- Component-level report (v0.6.3 — composed products) -------------------
// A multivitamin's components are taken as a block: while every source stays
// in lockstep their effects are perfectly confounded and NO method can split
// them. The honest reading: aggregate each component's "present" days across
// ALL products declaring it (the multivitamin + any isolated product), measure
// present-vs-absent like a product, and flag the confounded cases explicitly.

export interface ComponentEffect {
  component: string;      // normalized key (accent/case-insensitive match)
  label: string;          // display name as first seen
  sources: string[];      // product names declaring it (may include archived)
  daysPresent: number;    // window days where ANY source was taken
  daysTracked: number;    // window length
  effects: MetricEffect[];// component-level Welch (present vs absent days)
  overlap: boolean;       // declared by more than one product
  /** Present every day of the window → no contrast exists (or ever can). */
  notMeasurable: boolean;
  /** True when the sample can't support a conclusion (too few present/absent days). */
  needMoreData: boolean;
}

/**
 * Component-level effects for the DECLARED components of one supplement, over
 * the same observation window as the product report (creation → today). The
 * window is this supplement's: components from products that no longer exist
 * before it simply contribute their logged days inside it.
 */
export function componentEffectReport(
  supplement: Supplement,
  allSupplements: Supplement[],
  allLogs: SupplementLog[],
  series: { energies?: Series; moods?: Record<string, string>; concentrations?: Series },
  today: Date = new Date(),
): ComponentEffect[] {
  const components = supplement.components ?? [];
  if (components.length === 0) return [];

  const todayKey = toDateKey(today);
  const createdAt = new Date(supplement.createdAt);
  const windowStart = toDateKey(Number.isNaN(createdAt.getTime()) ? today : createdAt);
  const days = windowDays(windowStart, todayKey);

  const moodValue = (date: string): number | undefined => {
    const moodId = series.moods?.[date];
    return moodId ? moodRank(moodId) : undefined;
  };

  // Dedupe declared components that share a normalized key (keep first label).
  const byKey = new Map<string, { label: string }>();
  for (const comp of components) {
    const key = normalizeComponentName(comp.name);
    if (key && !byKey.has(key)) byKey.set(key, { label: comp.name.trim() });
  }

  const out: ComponentEffect[] = [];
  for (const [key, { label }] of byKey) {
    // Every product (archived included — past confounding still counts) that
    // declares this component, and the union of their logged intake days.
    const sources: string[] = [];
    const present = new Set<string>();
    for (const other of allSupplements) {
      const declares = (other.components ?? []).some(
        (c) => normalizeComponentName(c.name) === key,
      );
      if (!declares) continue;
      sources.push(other.name);
      for (const date of takenDates(other.id, allLogs)) present.add(date);
    }

    const daysPresent = days.filter((d) => present.has(d)).length;
    const build = (metric: EffectMetric, read: (date: string) => number | undefined): MetricEffect => {
      const { withV, withoutV } = collectByPresence(days, present, read);
      return buildMetricEffect(metric, withV, withoutV);
    };
    const effects: MetricEffect[] = [
      build('energy', (date) => series.energies?.[date]),
      build('mood', moodValue),
      build('concentration', (date) => series.concentrations?.[date]),
    ];

    out.push({
      component: key,
      label,
      sources,
      daysPresent,
      daysTracked: days.length,
      effects,
      overlap: sources.length > 1,
      notMeasurable: days.length > 0 && daysPresent >= days.length,
      needMoreData: effects.every(
        (e) => e.nWith < MIN_PER_SIDE || e.nWithout < MIN_PER_SIDE,
      ),
    });
  }
  return out;
}
