// deepInsights — psychological & scientific depth detectors.
import { describe, it, expect } from 'vitest';
import { generateDeepInsights } from '../deepInsights';
import type { Habit, CheckIn } from '../types';

const TODAY = new Date('2026-08-20T12:00:00Z');

const habit = (id: string, name: string, extra: Partial<Habit> = {}): Habit => ({
  id, name, color: '#000', order: 0, archived: false,
  createdAt: '2026-01-01', goal: 30, ...extra,
} as unknown as Habit);

function ci(date: string, habitId: string, completed: boolean): CheckIn {
  return { date, habitId, completed };
}

function pastDate(backDays: number): string {
  const d = new Date('2026-08-20T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - backDays);
  return d.toISOString().slice(0, 10);
}

describe('automaticity (Lally 2009)', () => {
  it('crowns a 70-day run as automatic', () => {
    const habits = [habit('gym', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let back = 69; back >= 0; back--) checkIns.push(ci(pastDate(back), 'gym', true));
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    const card = cards.find((x) => x.id === 'auto|gym');
    expect(card).toBeDefined();
    expect(card!.title).toContain('automatique');
    expect(card!.body).toContain('Lally');
  });

  it('flags a 30-day run as under construction', () => {
    const habits = [habit('gym', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let back = 29; back >= 0; back--) checkIns.push(ci(pastDate(back), 'gym', true));
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    const card = cards.find((x) => x.id === 'auto|gym');
    expect(card).toBeDefined();
    expect(card!.title).toContain('chantier');
  });

  it('stays silent on short runs', () => {
    const habits = [habit('gym', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let back = 9; back >= 0; back--) checkIns.push(ci(pastDate(back), 'gym', true));
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    expect(cards.find((x) => x.id === 'auto|gym')).toBeUndefined();
  });
});

describe('fresh-start effect (Dai & Milkman 2014)', () => {
  it('detects restarts clustered on Mondays', () => {
    const habits = [habit('gym', 'Gym')];
    const checkIns: CheckIn[] = [];
    // 8 weeks: done Mon+Tue, dead rest of the week → 8 Monday restarts.
    for (let back = 60; back >= 0; back--) {
      const d = new Date('2026-08-20T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - back);
      const dow = d.getUTCDay();
      const date = d.toISOString().slice(0, 10);
      if (dow === 1 || dow === 2) checkIns.push(ci(date, 'gym', true));
    }
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    const card = cards.find((x) => x.id === 'fresh');
    expect(card).toBeDefined();
    expect(card!.title).toContain('lundis');
  });
});

describe('abstinence mastery (Marlatt)', () => {
  it('celebrates a 10-day clean run on an avoid habit', () => {
    const habits = [habit('pmo', 'No PMO')];
    const checkIns: CheckIn[] = [];
    for (let back = 9; back >= 0; back--) checkIns.push(ci(pastDate(back), 'pmo', true));
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    const card = cards.find((x) => x.id === 'clean|pmo');
    expect(card).toBeDefined();
    expect(card!.title).toContain('clean');
  });

  it('ignores do-habits', () => {
    const habits = [habit('gym', 'Gym')];
    const checkIns: CheckIn[] = [];
    for (let back = 9; back >= 0; back--) checkIns.push(ci(pastDate(back), 'gym', true));
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    expect(cards.find((x) => x.id.startsWith('clean|'))).toBeUndefined();
  });
});

describe('implementation-intention leverage (Gollwitzer 1999)', () => {
  it('measures the si-alors edge from your own rates', () => {
    const habits = [
      habit('med', 'Meditation', { ifThen: [{ cue: 'stressé', action: 'respirer 2 min' }] }),
      habit('lec', 'Lecture'),
    ];
    const checkIns: CheckIn[] = [];
    // 60 days: med 90% (miss every 10th), lec 50% (even days).
    for (let back = 60; back >= 1; back--) {
      const date = pastDate(back);
      checkIns.push(ci(date, 'med', back % 10 !== 0));
      checkIns.push(ci(date, 'lec', back % 2 === 0));
    }
    const cards = generateDeepInsights(habits, checkIns, {}, {}, TODAY);
    const card = cards.find((x) => x.id === 'ifthen-lev');
    expect(card).toBeDefined();
    expect(card!.body).toContain('Gollwitzer');
  });
});
