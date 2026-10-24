// insightsHub : le hub unifié (refonte Insights) + focus auto du jour.
import { describe, it, expect } from 'vitest';
import { buildHubCards, pickDailyFocus } from '../insightsHub';
import type { DeepInsight } from '../deepInsights';
import type { Recommendation } from '../recommendations';

function habit(id: string, name: string) {
  return { id, name, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0 };
}

describe('buildHubCards', () => {
  it('range en 3 sections avec 1 phrase simple par carte', () => {
    const deep: DeepInsight[] = [
      { id: 'streakrisk|h1', icon: '⚠️', title: 'Série fragile', body: 'Tes lundis historiques : 20% de complétion. Sans parade, la série casse.', stat: 'série 12j · lundi 1/5=20%', action: { label: 'Voir la grille', view: 'grid' } },
      { id: 'chain|h1|h2', icon: '⛓️', title: 'Chaîne', body: 'Quand tu fais A, tu enchaînes B le lendemain 2× plus souvent.', stat: '8/10 jours · ×2.0 · p=0.01' },
    ];
    const recos: Recommendation[] = [
      { kind: 'NEGLECTED', title: '« Journal » n\'a encore jamais été coché', detail: 'Commence à suivre cette habitude pour créer l\'élan.', habitIds: ['h3'], strength: 60, actionLabel: 'Cocher' },
    ];
    const cards = buildHubCards({ deep, recos, today: new Date('2026-09-22') });
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(cards.every((c) => c.simple.length > 0 && c.title.length > 0)).toBe(true);
    expect(cards.some((c) => c.section === 'vigilance')).toBe(true);
    expect(cards.some((c) => c.section === 'action')).toBe(true);
    // La reco garde son bouton d'action vers la grille (compat tests App).
    const reco = cards.find((c) => c.id.startsWith('reco:'));
    expect(reco?.actionLabel).toBe('Cocher');
    expect(reco?.actionView).toBe('grid');
  });

  it('priorise le plan du jour en action', () => {
    const deep: DeepInsight[] = [
      {
        id: 'goalcal|h1', icon: '🎯', title: 'Plan', body: 'Plan progressif.', stat: 'médiane 50%',
        action: { label: 'Voir la grille', view: 'grid' },
        plan: { label: 'Plan', dates: ['2026-09-22'], kind: 'go' },
      },
    ];
    const cards = buildHubCards({ deep, recos: [], today: new Date('2026-09-22') });
    expect(cards[0].section).toBe('action');
  });

  it('retourne vide sans données', () => {
    expect(buildHubCards({ deep: [], recos: [] })).toEqual([]);
  });
});

describe('pickDailyFocus', () => {
  it('retourne max 5 prios, plans du jour d’abord', () => {
    const habits = [habit('h1', 'Sport'), habit('h2', 'Lecture'), habit('h3', 'Méditation'), habit('h4', 'Journal'), habit('h5', 'Guitare'), habit('h6', 'Code'), habit('h7', 'Marche')];
    const deep: DeepInsight[] = [
      {
        id: 'goalcal|h2', icon: '🎯', title: 'Plan Lecture', body: 'Jour planifié.', stat: 'x',
        action: { label: 'Voir', view: 'grid' }, plan: { label: 'P', dates: ['2026-09-22'], kind: 'go' },
      },
    ];
    const picks = pickDailyFocus({ habits: habits as never, checkIns: [], deep, today: new Date('2026-09-22'), max: 5 });
    expect(picks).toHaveLength(5);
    expect(picks[0].habitId).toBe('h2');
    expect(picks[0].urgent).toBe(true);
  });

  it('retourne tout si ≤5 habitudes', () => {
    const habits = [habit('h1', 'Sport'), habit('h2', 'Lecture')];
    const picks = pickDailyFocus({ habits: habits as never, checkIns: [], deep: [], today: new Date('2026-09-22') });
    expect(picks).toHaveLength(2);
  });

  it('ne priorise pas les habitudes déjà cochées', () => {
    const habits = [habit('h1', 'A'), habit('h2', 'B'), habit('h3', 'C'), habit('h4', 'D'), habit('h5', 'E'), habit('h6', 'F')];
    const checkIns = [{ habitId: 'h1', date: '2026-09-22', completed: true }];
    const picks = pickDailyFocus({ habits: habits as never, checkIns: checkIns as never, deep: [], today: new Date('2026-09-22'), max: 5 });
    expect(picks.some((p) => p.habitId === 'h1')).toBe(false);
  });
});
