// checkOrder: learned routine order from checkedAt timestamps.
import { describe, it, expect } from 'vitest';
import {
  checkMinutesOf,
  medianCheckMinutes,
  orderHabitsByCheckTime,
  formatCheckTime,
} from '../checkOrder';
import type { CheckIn, Habit } from '../types';

const NOW = new Date(2026, 8, 22, 12, 0, 0); // local noon, Sep 22

function habit(id: string): Habit {
  return { id, name: id, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0 };
}

function ci(habitId: string, date: string, hour: number, minute = 0, completed = true): CheckIn {
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(y, m - 1, d, hour, minute, 0);
  return { habitId, date, completed, checkedAt: at.toISOString() };
}

describe('checkMinutesOf', () => {
  it('parses local time-of-day', () => {
    expect(checkMinutesOf(new Date(2026, 0, 1, 7, 30).toISOString())).toBe(450);
  });
  it('rejects garbage', () => {
    expect(checkMinutesOf('not-a-date')).toBeNull();
  });
});

describe('medianCheckMinutes', () => {
  it('returns the median over recent completed check-ins', () => {
    const list = [
      ci('gym', '2026-09-20', 7), ci('gym', '2026-09-19', 8), ci('gym', '2026-09-18', 7, 30),
    ];
    expect(medianCheckMinutes(list, 'gym', NOW)).toBe(450); // 07:30
  });
  it('needs 3 samples', () => {
    const list = [ci('gym', '2026-09-20', 7), ci('gym', '2026-09-19', 8)];
    expect(medianCheckMinutes(list, 'gym', NOW)).toBeNull();
  });
  it('ignores uncompleted and dateless check-ins', () => {
    const list = [
      ci('gym', '2026-09-20', 7), ci('gym', '2026-09-19', 7),
      { habitId: 'gym', date: '2026-09-18', completed: true } as CheckIn,
      ci('gym', '2026-09-17', 23, 0, false),
      ci('gym', '2026-09-16', 7),
    ];
    expect(medianCheckMinutes(list, 'gym', NOW)).toBe(420); // 07:00
  });
  it('ignores samples older than 30 days (routine can move)', () => {
    const list = [
      ci('gym', '2026-09-20', 19), ci('gym', '2026-09-19', 19), ci('gym', '2026-09-18', 19),
      ci('gym', '2026-06-01', 7), ci('gym', '2026-06-02', 7), ci('gym', '2026-06-03', 7),
    ];
    expect(medianCheckMinutes(list, 'gym', NOW)).toBe(1140); // 19:00, old mornings forgotten
  });
});

describe('orderHabitsByCheckTime', () => {
  it('sorts morning-first, unlearned last in manual order', () => {
    const habits = [habit('soir'), habit('neuf'), habit('matin')];
    const list = [
      ci('soir', '2026-09-20', 21), ci('soir', '2026-09-19', 22), ci('soir', '2026-09-18', 21),
      ci('matin', '2026-09-20', 7), ci('matin', '2026-09-19', 7), ci('matin', '2026-09-18', 8),
    ];
    expect(orderHabitsByCheckTime(habits, list, NOW).map((h) => h.id)).toEqual(['matin', 'soir', 'neuf']);
  });
  it('is stable on ties', () => {
    const habits = [habit('b'), habit('a')];
    const list = [
      ci('b', '2026-09-20', 8), ci('b', '2026-09-19', 8), ci('b', '2026-09-18', 8),
      ci('a', '2026-09-20', 8), ci('a', '2026-09-19', 8), ci('a', '2026-09-18', 8),
    ];
    expect(orderHabitsByCheckTime(habits, list, NOW).map((h) => h.id)).toEqual(['b', 'a']);
  });
  it('returns manual order with no data at all', () => {
    const habits = [habit('x'), habit('y')];
    expect(orderHabitsByCheckTime(habits, [], NOW).map((h) => h.id)).toEqual(['x', 'y']);
  });
});

describe('formatCheckTime', () => {
  it('formats HH:MM', () => {
    expect(formatCheckTime(450)).toBe('07:30');
    expect(formatCheckTime(5)).toBe('00:05');
  });
});
