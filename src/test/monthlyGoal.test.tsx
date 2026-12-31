/**
 * Monthly goal unit + monthly streak — the "1 jour de no-fap par mois" feature.
 *
 * The grid's goal column is MONTHLY. Two units: 'executions' (default, sum of
 * counts) and 'days' (days with ≥1 completed check-in). 'days' + goal 1 =
 * "au moins 1 jour réussi par mois", which multi-click counts cannot express
 * (3 clicks on one day ≠ 3 days). monthlyGoalStreak counts consecutive months
 * with the goal met; the in-progress month never breaks the chain.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  resetStore,
  addHabit,
  updateHabit,
  getHabits,
  toggleCheckIn,
  incrementCheckInCount,
  exportAllData,
} from '../store';
import { computeMonthlyGoal, monthlyGoalStreak, monthlyGoalHistory } from '../stats';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { vi.useRealTimers(); });

function dkey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** First day of the month `offset` months from the current one (−1 = last month). */
function monthStart(offset: number): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth() + offset, 1);
}

function daysInMonthOf(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function snapshotChecks() {
  return exportAllData().checkIns;
}

describe('computeMonthlyGoal — unit days vs executions', () => {
  it('counts one day with 3 clicks as 1 day, 3 executions', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 2, multiClick: true });
    const today = new Date();
    incrementCheckInCount(h.id, dkey(today));
    incrementCheckInCount(h.id, dkey(today));
    incrementCheckInCount(h.id, dkey(today));
    const habit = getHabits()[0];

    const execUnit = computeMonthlyGoal(habit, snapshotChecks(), today.getFullYear(), today.getMonth());
    expect(execUnit.unit).toBe('executions');
    expect(execUnit.activeDays).toBe(1);
    expect(execUnit.executions).toBe(3);
    expect(execUnit.value).toBe(3);
    expect(execUnit.met).toBe(true); // 3 exécutions ≥ 2

    updateHabit(h.id, { goalUnit: 'days' });
    const dayUnit = computeMonthlyGoal(getHabits()[0], snapshotChecks(), today.getFullYear(), today.getMonth());
    expect(dayUnit.unit).toBe('days');
    expect(dayUnit.value).toBe(1);
    expect(dayUnit.met).toBe(false); // 1 jour < 2 — 3 clics sur un jour ≠ 3 jours
    expect(dayUnit.pct).toBe(50);
  });

  it('goal 0 falls back to "every day of the month" like the grid', () => {
    const h = addHabit('Méditation');
    toggleCheckIn(h.id, dkey(new Date()));
    const today = new Date();
    const p = computeMonthlyGoal(getHabits()[0], snapshotChecks(), today.getFullYear(), today.getMonth());
    expect(p.goal).toBe(daysInMonthOf(today));
  });
});

describe('monthlyGoalStreak — consecutive months with the goal met', () => {
  it('counts consecutive met months ending at the current one', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    for (const offset of [0, -1, -2]) {
      toggleCheckIn(h.id, dkey(new Date(monthStart(offset).getTime() + 3 * 86400000)));
    }
    expect(monthlyGoalStreak(getHabits()[0], snapshotChecks())).toBe(3);
  });

  it('a missed month breaks the chain', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    for (const offset of [0, -2]) { // −1 skipped
      toggleCheckIn(h.id, dkey(new Date(monthStart(offset).getTime() + 3 * 86400000)));
    }
    expect(monthlyGoalStreak(getHabits()[0], snapshotChecks())).toBe(1);
  });

  it('the in-progress month never breaks the chain (grace)', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    for (const offset of [-1, -2]) { // current month not done yet
      toggleCheckIn(h.id, dkey(new Date(monthStart(offset).getTime() + 3 * 86400000)));
    }
    expect(monthlyGoalStreak(getHabits()[0], snapshotChecks())).toBe(2);
  });

  it('a daily habit (goal 0) needs every day of the month to count', () => {
    const h = addHabit('Méditation');
    const prev = monthStart(-1);
    for (let d = 1; d <= daysInMonthOf(prev); d++) {
      toggleCheckIn(h.id, dkey(new Date(prev.getFullYear(), prev.getMonth(), d)));
    }
    // Current month barely started → grace, last full month counts.
    expect(monthlyGoalStreak(getHabits()[0], snapshotChecks())).toBe(1);
  });

  it('returns 0 when nothing was ever completed', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    expect(monthlyGoalStreak(getHabits()[0], snapshotChecks())).toBe(0);
  });
});

describe('monthlyGoalHistory — last months at a glance', () => {
  it('returns the last N months, most recent first, with met flags', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    for (const offset of [0, -2]) { // −1 missed
      toggleCheckIn(h.id, dkey(new Date(monthStart(offset).getTime() + 3 * 86400000)));
    }
    const hist = monthlyGoalHistory(getHabits()[0], snapshotChecks(), 4);
    expect(hist).toHaveLength(4);
    expect(hist[0].inProgress).toBe(true);
    expect(hist[0].met).toBe(true);   // current month done
    expect(hist[1].met).toBe(false);  // last month missed
    expect(hist[2].met).toBe(true);   // two months ago done
    expect(hist[0].year).toBe(new Date().getFullYear());
  });

  it('marks months before the habit existed as untracked', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days' });
    const hist = monthlyGoalHistory(getHabits()[0], snapshotChecks(), 6);
    // Habit created today: only the current month is tracked.
    expect(hist[0].tracked).toBe(true);
    expect(hist.slice(1).every((m) => !m.tracked)).toBe(true);
  });
});

describe('goalUnit persistence', () => {
  it('round-trips through updateHabit and drops invalid values', () => {
    const h = addHabit('No-fap');
    updateHabit(h.id, { goalUnit: 'days' });
    expect(getHabits()[0].goalUnit).toBe('days');
    updateHabit(h.id, { goalUnit: 'executions' });
    expect(getHabits()[0].goalUnit).toBe('executions');
    updateHabit(h.id, { goalUnit: 'weird' as never });
    expect(getHabits()[0].goalUnit).toBeUndefined();
  });
});

describe('grid — days-based monthly goal', () => {
  it('shows the days-based progress, the unit toggle and the 🌙 streak', async () => {
    const user = userEvent.setup();
    const h = addHabit('No-fap');
    updateHabit(h.id, { goal: 1, goalUnit: 'days', multiClick: true });
    incrementCheckInCount(h.id, dkey(new Date()));
    incrementCheckInCount(h.id, dkey(new Date()));
    incrementCheckInCount(h.id, dkey(new Date()));
    render(<App />);
    // 3 clicks on ONE day = 1 jour réussi → "1/1", unit says "jours".
    const achieved = document.querySelector('.achieved-number')!;
    expect(achieved.textContent).toBe('1/1');
    expect(document.querySelector('.goal-unit-toggle')!.textContent).toBe('jours');
    // Current month already met → monthly streak chip.
    expect(document.querySelector('.goal-monthly-streak')!.textContent).toContain('🌙');
    // Switch to executions: the same day now counts 3.
    await user.click(document.querySelector('.goal-unit-toggle')!);
    expect(achieved.textContent).toBe('3/1');
    expect(document.querySelector('.goal-unit-toggle')!.textContent).toBe('fois');
  });
});
