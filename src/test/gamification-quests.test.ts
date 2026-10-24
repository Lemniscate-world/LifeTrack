// gamification quest layer: sweeps, runs, mornings, boss kills, new medals.
import { describe, it, expect } from 'vitest';
import {
  XP_RULES,
  computeXp,
  computeMedals,
  questSweepBonus,
  dayCompletionRates,
  habitRuns,
  morningCheckDays,
  countSlainWeeks,
} from '../gamification';
import type { CheckIn, Habit } from '../types';

const habit = (id: string, goal = 1, createdAt = '2026-01-01'): Habit => ({
  id, name: id, color: '#fff', goal, createdAt, archived: false, order: 0,
});

function ci(habitId: string, date: string, completed = true, checkedAt?: string): CheckIn {
  return { habitId, date, completed, count: 1, ...(checkedAt ? { checkedAt } : {}) };
}

/** Local date → key helper for week-shaped seeding. */
function fmt(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('questSweepBonus', () => {
  it('pays perfect days × 50 and needs ≥2 actives', () => {
    const habits = [habit('a'), habit('b')];
    const list = [ci('a', '2026-09-18'), ci('b', '2026-09-18'), ci('a', '2026-09-19'), ci('b', '2026-09-19')];
    const s = questSweepBonus(habits, list, new Date(2026, 8, 22));
    expect(s.perfectDays).toBe(2);
    expect(s.bonus).toBe(2 * XP_RULES.perfectDay);
  });

  it('pays strong days (≥80%, ≥3 actives) without double-paying perfects', () => {
    const habits = [habit('a'), habit('b'), habit('c'), habit('d'), habit('e')];
    const list: CheckIn[] = [];
    for (const d of ['2026-09-18', '2026-09-19']) {
      for (const h of ['a', 'b', 'c', 'd']) list.push(ci(h, d));
    }
    const s = questSweepBonus(habits, list, new Date(2026, 8, 22));
    expect(s.perfectDays).toBe(0);
    expect(s.strongDays).toBe(2);
    expect(s.bonus).toBe(2 * XP_RULES.strongDay);
  });

  it('refuses to farm with a single habit', () => {
    const s = questSweepBonus([habit('a')], [ci('a', '2026-09-18')], new Date(2026, 8, 22));
    expect(s).toEqual({ strongDays: 0, perfectDays: 0, bonus: 0 });
  });

  it('ignores habits created after the day', () => {
    const habits = [habit('a', 1, '2026-01-01'), habit('b', 1, '2026-09-19')];
    const list = [ci('a', '2026-09-18'), ci('b', '2026-09-19'), ci('a', '2026-09-19')];
    const rates = dayCompletionRates(habits, list, 730, new Date(2026, 8, 22));
    expect(rates.find((r) => r.date === '2026-09-18')!.total).toBe(1);
    expect(rates.find((r) => r.date === '2026-09-19')!.total).toBe(2);
  });
});

describe('computeXp quest money', () => {
  it('adds sweep bonus into the quests field and total', () => {
    const habits = [habit('a'), habit('b')];
    const list = [ci('a', '2026-09-18'), ci('b', '2026-09-18')];
    const xp = computeXp(habits, list, [], []);
    expect(xp.quests).toBe(XP_RULES.perfectDay);
    expect(xp.total).toBe(2 * XP_RULES.checkIn + 2 * XP_RULES.goalDay + XP_RULES.perfectDay);
  });
});

describe('habitRuns', () => {
  it('reports current (alive) and best runs', () => {
    const list = [
      ci('a', '2026-09-10'), ci('a', '2026-09-11'), ci('a', '2026-09-12'),
      ci('a', '2026-09-20'), ci('a', '2026-09-21'),
    ];
    const r = habitRuns('a', list, new Date(2026, 8, 22));
    expect(r.best).toBe(3);
    expect(r.current).toBe(2);
  });
  it('keeps the combo alive when today is not checked yet', () => {
    const list = [ci('a', '2026-09-20'), ci('a', '2026-09-21')];
    expect(habitRuns('a', list, new Date(2026, 8, 22)).current).toBe(2);
  });
});

describe('morningCheckDays', () => {
  it('counts days whose first check landed before 10h', () => {
    const at = (day: string, h: number) => new Date(2026, 8, Number(day.slice(8)), h, 5).toISOString();
    const list = [
      ci('a', '2026-09-18', true, at('2026-09-18', 7)),
      ci('a', '2026-09-19', true, at('2026-09-19', 12)),
      ci('a', '2026-09-20', true, at('2026-09-20', 6)),
    ];
    expect(morningCheckDays(list, 10, 90, new Date(2026, 8, 22))).toBe(2);
  });
});

describe('countSlainWeeks', () => {
  it('counts weeks slain against their own adaptive HP', () => {
    const habits = [habit('a')];
    const now = new Date(2026, 7, 19); // Wed Aug 19 2026
    const monday = new Date(2026, 7, 17);
    const list: CheckIn[] = [];
    // w=1 (last week): 30 hits. w=2..6: 20 hits each (reference).
    for (let w = 1; w <= 6; w++) {
      const target = w === 1 ? 30 : 20;
      let placed = 0;
      for (let i = 0; i < 7 && placed < target; i++) {
        for (let k = 0; k < 5 && placed < target; k++) {
          const d = new Date(monday);
          d.setDate(d.getDate() - 7 * w + i);
          list.push(ci('a', fmt(d)));
          placed++;
        }
      }
    }
    expect(countSlainWeeks(habits, list, 26, now)).toBeGreaterThanOrEqual(1);
  });
  it('returns 0 with no history', () => {
    expect(countSlainWeeks([habit('a')], [], 26, new Date(2026, 7, 19))).toBe(0);
  });
});

describe('computeMedals quest layer', () => {
  const medal = (ids: string[], m: { id: string }) => ids.includes(m.id);

  it('earns combo, morning, clean, sweep and reflection medals from real data', () => {
    // Fixed "today" → deterministic forever (no reliance on the real clock).
    const now = new Date(2026, 8, 22, 12, 0);
    const habits = [habit('gym'), { ...habit('soda'), name: 'No Soda' }, habit('p'), habit('q'), habit('r')];
    const list: CheckIn[] = [];
    // 14 consecutive days, first check 08:00. gym+soda always; p,q done on
    // 10 days (4/5 = strong), all 5 done on 4 days (perfect).
    for (let back = 13; back >= 0; back--) {
      const d = new Date(2026, 8, 22);
      d.setDate(d.getDate() - back);
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 0).toISOString();
      list.push(ci('gym', fmt(d), true, at));
      list.push(ci('soda', fmt(d), true, at));
      if (back < 10) {
        list.push(ci('p', fmt(d), true, at));
        list.push(ci('q', fmt(d), true, at));
      } else {
        list.push(ci('p', fmt(d), true, at));
        list.push(ci('q', fmt(d), true, at));
        list.push(ci('r', fmt(d), true, at));
      }
    }
    const medals = computeMedals(habits, list, [], [], 0, 1, { reflectionsAnswered: 5, now });
    const earned = medals.filter((m) => m.earned).map((m) => m.id);
    expect(medal(earned, { id: 'combo-14' })).toBe(true);
    expect(medal(earned, { id: 'morning-7' })).toBe(true);
    expect(medal(earned, { id: 'clean-7' })).toBe(true);
    expect(medal(earned, { id: 'sweep-10' })).toBe(true);
    expect(medal(earned, { id: 'perfect-3' })).toBe(true);
    expect(medal(earned, { id: 'reflection-1' })).toBe(true);
    expect(medal(earned, { id: 'reflection-5' })).toBe(true);
    expect(medal(earned, { id: 'clean-30' })).toBe(false);
  });
});
