import { describe, it, expect, beforeEach } from 'vitest';
import type { CheckIn, Habit } from '../types';
import {
  computePredictorStats,
  listPredictorUnits,
  resolvePredictorUnits,
  suggestPredictors,
  pinnedPredictorStats,
  MIN_PREDICTOR_DAYS,
} from '../predictors';
import { resetStore, addHabit, updateHabit, deleteHabit, getHabits } from '../store';

const NOW = new Date(2026, 11, 31, 12, 0, 0); // Dec 31 → yesterday = Dec 30

function habit(id: string, name: string, extra: Partial<Habit> = {}): Habit {
  return {
    id,
    name,
    color: '#6366f1',
    goal: 30,
    createdAt: '2026-11-01T08:00:00',
    archived: false,
    order: 0,
    ...extra,
  };
}

function dayKey(day: number): string {
  return `2026-12-${String(day).padStart(2, '0')}`;
}

function buildHistory(days = 30, createdAt = '2026-11-01T08:00:00') {
  const target = habit('pmo', 'No PMO', { goalUnit: 'days', intent: 'avoid', createdAt });
  const gym = habit('gym', 'GYM', { createdAt });
  const phone = habit('phone', 'Téléphone au bureau', {
    createdAt,
    subHabits: [{ id: 'phone-desk', label: 'Téléphone au bureau', order: 0 }],
  });
  const habits = [target, gym, phone];
  const checkIns: CheckIn[] = [];
  for (let i = 0; i < days; i++) {
    const d = dayKey(i + 1);
    const gymDone = i % 2 === 0;
    const phoneDone = i % 3 === 0;
    if (gymDone) checkIns.push({ habitId: 'gym', date: d, completed: true });
    if (phoneDone) checkIns.push({ habitId: 'phone', date: d, completed: true, subIds: ['phone-desk'], partial: true });
    // Target succeeds when gym is done (strong predictor) or phone is done.
    if (gymDone || phoneDone) checkIns.push({ habitId: 'pmo', date: d, completed: true });
  }
  return { target, gym, phone, habits, checkIns };
}

describe('predictor units', () => {
  it('lists other habits and their sub-habits, excluding the target and archived', () => {
    const { target, habits } = buildHistory();
    const archived = habit('old', 'Old', { archived: true });
    const units = listPredictorUnits([...habits, archived], target.id);
    expect(units.map((u) => u.id)).toContain('gym');
    expect(units.map((u) => u.id)).toContain('phone');
    expect(units.map((u) => u.id)).toContain('phone-desk');
    expect(units.some((u) => u.id === 'pmo')).toBe(false);
    expect(units.some((u) => u.id === 'old')).toBe(false);
    const sub = units.find((u) => u.id === 'phone-desk')!;
    expect(sub.kind).toBe('sub');
    expect(sub.habitName).toBe('Téléphone au bureau');
  });

  it('resolves pinned ids and ignores unknown ones', () => {
    const { habits } = buildHistory();
    const units = resolvePredictorUnits(['gym', 'phone-desk', 'nope', 'gym'], habits);
    expect(units.map((u) => u.id)).toEqual(['gym', 'phone-desk']);
  });
});

describe('computePredictorStats', () => {
  it('compares target success rate when a habit predictor is done vs not done', () => {
    const { target, habits, checkIns } = buildHistory(30);
    const unit = listPredictorUnits(habits, target.id).find((u) => u.id === 'gym')!;
    const stat = computePredictorStats(target, unit, habits, checkIns, NOW)!;
    expect(stat).not.toBeNull();
    expect(stat.daysWith).toBe(15);
    expect(stat.rateWith).toBe(1);
    expect(stat.rateWithout).toBeLessThan(0.2);
    expect(stat.upliftPct).toBeGreaterThan(80);
  });

  it('works with a sub-habit as predictor', () => {
    const { target, habits, checkIns } = buildHistory(30);
    const unit = listPredictorUnits(habits, target.id).find((u) => u.id === 'phone-desk')!;
    const stat = computePredictorStats(target, unit, habits, checkIns, NOW)!;
    expect(stat).not.toBeNull();
    expect(stat.daysWith).toBe(10); // every 3rd day
    expect(stat.rateWith).toBe(1);
    expect(stat.upliftPct).toBeGreaterThan(0);
  });
});

describe('suggestPredictors', () => {
  it('suggests positive predictors with enough history', () => {
    const { target, habits, checkIns } = buildHistory(30);
    const suggestions = suggestPredictors(target, habits, checkIns, NOW);
    expect(suggestions.map((s) => s.unit.id)).toContain('gym');
    expect(suggestions.map((s) => s.unit.id)).toContain('phone-desk');
    // GYM is the stronger predictor here.
    expect(suggestions[0].unit.id).toBe('gym');
  });

  it('stays silent when there is not enough history', () => {
    const target = habit('pmo', 'No PMO', { createdAt: '2026-12-28T08:00:00' });
    const gym = habit('gym', 'GYM', { createdAt: '2026-12-28T08:00:00' });
    const checkIns: CheckIn[] = [
      { habitId: 'gym', date: '2026-12-28', completed: true },
      { habitId: 'pmo', date: '2026-12-28', completed: true },
      { habitId: 'gym', date: '2026-12-29', completed: true },
      { habitId: 'pmo', date: '2026-12-29', completed: true },
      { habitId: 'gym', date: '2026-12-30', completed: true },
      { habitId: 'pmo', date: '2026-12-30', completed: true },
    ];
    expect(MIN_PREDICTOR_DAYS).toBe(7);
    expect(suggestPredictors(target, [target, gym], checkIns, NOW)).toEqual([]);
  });

  it('does not re-suggest already pinned predictors', () => {
    const { target, habits, checkIns } = buildHistory(30);
    const pinned = { ...target, successPredictors: ['gym'] };
    const suggestions = suggestPredictors(pinned, habits, checkIns, NOW);
    expect(suggestions.some((s) => s.unit.id === 'gym')).toBe(false);
  });

  it('returns pinned stats in order', () => {
    const { target, habits, checkIns } = buildHistory(30);
    const pinned = { ...target, successPredictors: ['gym', 'phone-desk'] };
    const out = pinnedPredictorStats(pinned, habits, checkIns, NOW);
    expect(out.map((x) => x.unit.id)).toEqual(['gym', 'phone-desk']);
    expect(out[0].stat?.upliftPct).toBeGreaterThan(0);
  });
});

describe('store successPredictors persistence', () => {
  beforeEach(() => { localStorage.clear(); resetStore(); });

  it('cleans, dedupes and caps predictor ids on updateHabit', () => {
    const target = addHabit('No PMO');
    const gym = addHabit('GYM');
    updateHabit(target.id, { successPredictors: [gym.id, gym.id, target.id, '  ', 'ghost'] });
    const saved = getHabits().find((h) => h.id === target.id)!;
    expect(saved.successPredictors).toEqual([gym.id, 'ghost']);
  });

  it('removes references when the predictor habit is deleted', () => {
    const target = addHabit('No PMO');
    const gym = addHabit('GYM');
    updateHabit(target.id, { successPredictors: [gym.id] });
    deleteHabit(gym.id);
    expect(getHabits().find((h) => h.id === target.id)?.successPredictors).toBeUndefined();
  });
});
