// Year Wrapped — pure annual recap computation (Vitest).
import { describe, it, expect, beforeEach } from 'vitest';
import type { AppData, CheckIn, Habit } from '../types';
import { computeYearWrapped, yearWrappedYears } from '../yearWrapped';
import { resetStore, exportAllData } from '../store';

function makeHabit(id: string, name: string, color = '#0e7490'): Habit {
  return {
    id,
    name,
    color,
    goal: 0,
    createdAt: '2025-01-01T00:00:00.000Z',
    archived: false,
    order: 0,
  };
}

function makeCheckIn(habitId: string, date: string, completed = true): CheckIn {
  return { date, habitId, completed };
}

function baseData(): AppData {
  return exportAllData();
}

describe('computeYearWrapped', () => {
  let data: AppData;
  beforeEach(() => {
    localStorage.clear();
    resetStore();
    data = baseData();
  });

  it('retourne un bilan vide sans données pour l’année', () => {
    const w = computeYearWrapped(data, 2024);
    expect(w.hasData).toBe(false);
    expect(w.totalCheckIns).toBe(0);
    expect(w.activeDays).toBe(0);
    expect(w.bestStreak).toBe(0);
    expect(w.bestDay).toBeNull();
    expect(w.bestMonth).toBeNull();
    expect(w.monthly).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('compte les check-ins de l’année uniquement, ignore les non-complétés et les orphelins dans les habitudes', () => {
    data.habits = [makeHabit('h1', 'Sport'), makeHabit('h2', 'Lecture')];
    data.checkIns = [
      makeCheckIn('h1', '2026-01-02'),
      makeCheckIn('h1', '2026-01-03'),
      makeCheckIn('h1', '2026-01-04'),
      makeCheckIn('h1', '2026-01-05', false),
      makeCheckIn('h2', '2026-03-10'),
      makeCheckIn('h2', '2026-03-11'),
      makeCheckIn('h2', '2026-03-12'),
      makeCheckIn('h2', '2026-03-13'),
      makeCheckIn('h1', '2025-12-31'),
      makeCheckIn('ghost', '2026-02-01'),
    ];
    const w = computeYearWrapped(data, 2026);
    expect(w.totalCheckIns).toBe(8);
    expect(w.activeDays).toBe(8);
    expect(w.activeHabits).toBe(2);
    expect(w.totalHabits).toBe(2);
    expect(w.monthly[0]).toBe(3);
    expect(w.monthly[1]).toBe(1);
    expect(w.monthly[2]).toBe(4);
    expect(w.bestMonth).toBe(2);
    // Ties on the best day are broken by the earliest date.
    expect(w.bestDay).toEqual({ date: '2026-01-02', count: 1 });
    // h2 has a 4-day streak, h1 has a 3-day streak => h2 is best
    expect(w.bestStreak).toBe(4);
    expect(w.bestStreakHabit).toBe('Lecture');
    expect(w.habits[0]).toMatchObject({ id: 'h2', name: 'Lecture', completions: 4, bestStreak: 4 });
    expect(w.habits[1]).toMatchObject({ id: 'h1', name: 'Sport', completions: 3, bestStreak: 3 });
  });

  it('trouve le jour record quand plusieurs habitudes sont cochées le même jour', () => {
    data.habits = [makeHabit('h1', 'A'), makeHabit('h2', 'B'), makeHabit('h3', 'C')];
    data.checkIns = [
      makeCheckIn('h1', '2026-05-01'),
      makeCheckIn('h2', '2026-05-01'),
      makeCheckIn('h3', '2026-05-01'),
      makeCheckIn('h1', '2026-05-02'),
    ];
    const w = computeYearWrapped(data, 2026);
    expect(w.bestDay).toEqual({ date: '2026-05-01', count: 3 });
    expect(w.activeDays).toBe(2);
  });

  it('calcule humeurs, énergies, concentration, notes, journal, émotions et boosts', () => {
    data.habits = [makeHabit('h1', 'Sport')];
    data.checkIns = [makeCheckIn('h1', '2026-06-01')];
    data.moods = { '2026-06-01': 'great', '2026-06-02': 'great', '2026-06-03': 'okay', '2025-12-01': 'bad' };
    data.energies = { '2026-06-01': 80, '2026-06-02': 60, '2025-12-01': 10 };
    data.concentrations = { '2026-06-01': 70, '2026-06-02': 50 };
    data.notes = [
      { id: 'n1', habitId: '', content: 'Win', createdAt: '2026-06-01T10:00:00.000Z', achievementCategory: 'energy' },
      { id: 'n2', habitId: '', content: 'Thought', createdAt: '2026-06-02T10:00:00.000Z' },
      { id: 'n3', habitId: '', content: 'Old', createdAt: '2025-02-02T10:00:00.000Z' },
    ];
    data.journalEntries = [
      {
        id: 'j1', content: 'Entry', personality: 'mentor', response: '',
        createdAt: '2026-07-01T10:00:00.000Z',
      },
      {
        id: 'j2', content: 'Old entry', personality: 'mentor', response: '',
        createdAt: '2024-07-01T10:00:00.000Z',
      },
    ];
    data.emotionalEvents = [
      {
        id: 'e1', title: 'Rejet', situation: '', emotions: ['Colère'],
        createdAt: '2026-08-01T10:00:00.000Z', closureNote: 'Clos',
      },
      {
        id: 'e2', title: 'Old', situation: '', emotions: ['Tristesse'],
        createdAt: '2025-08-01T10:00:00.000Z',
      },
    ];
    data.chaosBoosts = [
      { id: 'b1', dimensionId: 'energy', label: 'Sieste', relief: 10, createdAt: '2026-09-01T10:00:00.000Z', doneAt: '2026-09-02' },
      { id: 'b2', dimensionId: 'energy', label: 'Marche', relief: 10, createdAt: '2026-09-01T10:00:00.000Z' },
      { id: 'b3', dimensionId: 'energy', label: 'Ancien', relief: 10, createdAt: '2025-09-01T10:00:00.000Z', doneAt: '2025-09-02' },
    ];

    const w = computeYearWrapped(data, 2026);
    expect(w.hasData).toBe(true);
    expect(w.moodDays).toBe(3);
    expect(w.moods[0]).toEqual({ id: 'great', count: 2 });
    expect(w.moods[1]).toEqual({ id: 'okay', count: 1 });
    expect(w.avgEnergy).toBe(70);
    expect(w.avgConcentration).toBe(60);
    expect(w.notesCount).toBe(2);
    expect(w.achievementsCount).toBe(1);
    expect(w.journalCount).toBe(1);
    expect(w.emotionalEvents).toBe(1);
    expect(w.emotionalClosures).toBe(1);
    expect(w.boostsDone).toBe(1);
  });

  it('hasData vrai si seules des notes/journal/boost existent pour l’année', () => {
    data.notes = [{ id: 'n1', habitId: '', content: 'x', createdAt: '2026-01-01T00:00:00.000Z' }];
    expect(computeYearWrapped(data, 2026).hasData).toBe(true);
    expect(computeYearWrapped(data, 2025).hasData).toBe(false);
  });
});

describe('yearWrappedYears', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('inclut toujours l’année courante et liste les années de données les plus récentes d’abord', () => {
    const data = baseData();
    data.checkIns = [makeCheckIn('h1', '2024-03-01')];
    data.moods = { '2023-05-05': 'great' };
    data.notes = [{ id: 'n1', habitId: '', content: 'x', createdAt: '2022-01-01T00:00:00.000Z' }];
    data.chaosBoosts = [{ id: 'b1', dimensionId: 'energy', label: 'x', relief: 5, createdAt: '2026-01-01T00:00:00.000Z', doneAt: '2021-02-02' }];
    expect(yearWrappedYears(data, 2026)).toEqual([2026, 2024, 2023, 2022, 2021]);
  });
});
