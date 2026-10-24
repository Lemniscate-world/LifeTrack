// autoAchievements: extended ladders (streaks, volumes, quests, reflection).
import { describe, it, expect } from 'vitest';
import { computeAutoAchievements } from '../autoAchievements';
import type { CheckIn, Habit, Project } from '../types';

const habit = (id: string, name: string = id): Habit => ({
  id, name, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0,
});

// All seeds relative to the REAL now: computeAutoAchievements judges the
// boss week against the live clock, so fixed 2026 dates would rot in weeks.
const NOW = new Date();

function day(offsetDaysAgo: number, base: Date = NOW): string {
  const d = new Date(base);
  d.setDate(d.getDate() - offsetDaysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mondayOf(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return out;
}

function c(habitId: string, date: string): CheckIn {
  return { habitId, date, completed: true, count: 1 };
}

const BASE = { habits: [] as Habit[], notes: [], challenges: [], experiments: [], urges: [], journalEntries: [], projects: [] as Project[] };

describe('autoAchievements tiers', () => {
  it('unlocks streak ladders up to a full year', () => {
    const habits = [habit('h1', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let back = 399; back >= 0; back--) checkIns.push(c('h1', day(back)));
    const ids = computeAutoAchievements({ ...BASE, habits, checkIns }).map((a) => a.id);
    for (const id of ['auto-streak-7', 'auto-streak-14', 'auto-streak-30', 'auto-streak-60', 'auto-streak-100', 'auto-streak-365']) {
      expect(ids).toContain(id);
    }
  });

  it('keeps a single highest volume milestone (extended to 1500)', () => {
    const habits = [habit('h1', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let i = 0; i < 1500; i++) checkIns.push({ habitId: 'h1', date: day(i % 400), completed: true, count: 1 });
    const ids = computeAutoAchievements({ ...BASE, habits, checkIns }).map((a) => a.id);
    expect(ids).toContain('auto-1500');
    expect(ids).not.toContain('auto-100');
    expect(ids).not.toContain('auto-500');
  });

  it('rewards sweeps, boss kill, journal, reflection, levers, moods, tasks', () => {
    const habits = [habit('a'), habit('b'), habit('c'), habit('d'), habit('e')];
    const list: CheckIn[] = [];
    // 10 strong days (4/5) + 2 perfect days.
    for (let back = 11; back >= 2; back--) {
      for (const h of ['a', 'b', 'c', 'd']) list.push(c(h, day(back)));
    }
    for (let back = 1; back >= 0; back--) {
      for (const h of ['a', 'b', 'c', 'd', 'e']) list.push(c(h, day(back)));
    }
    // Slain last week: 4 prior weeks × 12, last week × 15.
    const monday = mondayOf(NOW);
    for (let w = 1; w <= 5; w++) {
      const target = w === 1 ? 15 : 12;
      let placed = 0;
      for (let i = 0; i < 7 && placed < target; i++) {
        for (let k = 0; k < 3 && placed < target; k++) {
          const d = new Date(monday);
          d.setDate(d.getDate() - 7 * w + i);
          list.push(c('a', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`));
          placed++;
        }
      }
    }
    const journalEntries = Array.from({ length: 30 }, (_, i) => ({
      id: `j${i}`, content: 'x', createdAt: '2026-09-01T10:00:00Z', personality: 'coach' as const, response: '',
    }));
    const tasks = Array.from({ length: 25 }, (_, i) => ({ id: `t${i}`, title: 't', done: true, createdAt: '2026-09-01' }));
    const projects: Project[] = [{ id: 'p1', name: 'P', status: 'active', habitIds: [], tasks, createdAt: '2026-09-01' }];
    const ids = computeAutoAchievements({
      ...BASE, habits, checkIns: list, journalEntries, projects,
      moodDays: 70, leversCount: 6, reflectionsAnswered: 5,
      experiments: [
        { id: 'e1', title: 'a', hypothesis: 'h', startDate: '2026-01-01', endDate: '2026-01-14', linkedHabits: [], linkedMetrics: [], status: 'completed', createdAt: '2026-01-01', conclusion: 'ok' },
        { id: 'e2', title: 'b', hypothesis: 'h', startDate: '2026-01-01', endDate: '2026-01-14', linkedHabits: [], linkedMetrics: [], status: 'completed', createdAt: '2026-01-01', conclusion: 'ok' },
        { id: 'e3', title: 'c', hypothesis: 'h', startDate: '2026-01-01', endDate: '2026-01-14', linkedHabits: [], linkedMetrics: [], status: 'completed', createdAt: '2026-01-01', conclusion: 'ok' },
      ],
      urges: Array.from({ length: 10 }, (_, i) => ({ id: `u${i}`, type: 'x', intensity: 5, startTime: '2026-09-01T10:00:00Z', outcome: 'surfed' as const })),
    }).map((a) => a.id);
    for (const id of [
      'auto-sweep-10', 'auto-perfect-2', 'auto-boss-slay', 'auto-journal-25',
      'auto-mood-60', 'auto-levers-5', 'auto-reflection-1', 'auto-reflection-5',
      'auto-tasks-25', 'auto-exp-3', 'auto-urge-10',
    ]) {
      expect(ids).toContain(id);
    }
  });
});
