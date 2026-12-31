// Per-tab tutorials: every tab must have a non-empty guide.
import { describe, it, expect } from 'vitest';
import { TAB_TUTORIALS, TUTORIAL_ORDER } from '../tutorials';
import type { ViewKey } from '../components/ViewTabs';

const ALL_VIEWS: ViewKey[] = [
  'grid', 'insights', 'chaos', 'emotions', 'principles',
  'achievements', 'wrapped', 'correlations', 'settings',
];

describe('tutoriels par onglet', () => {
  it('couvre exactement tous les onglets de l’application', () => {
    expect([...TUTORIAL_ORDER].sort()).toEqual([...ALL_VIEWS].sort());
    expect(Object.keys(TAB_TUTORIALS).sort()).toEqual([...ALL_VIEWS].sort());
  });

  it('chaque onglet a un label, un emoji, une tagline, une astuce et au moins 3 étapes détaillées', () => {
    for (const key of ALL_VIEWS) {
      const t = TAB_TUTORIALS[key];
      expect(t.key, key).toBe(key);
      expect(t.label.trim().length, key).toBeGreaterThan(0);
      expect(t.emoji.trim().length, key).toBeGreaterThan(0);
      expect(t.tagline.trim().length, key).toBeGreaterThan(10);
      expect(t.tip.trim().length, key).toBeGreaterThan(10);
      expect(t.steps.length, key).toBeGreaterThanOrEqual(3);
      for (const s of t.steps) {
        expect(s.title.trim().length, key).toBeGreaterThan(0);
        expect(s.body.trim().length, key).toBeGreaterThan(30);
      }
    }
  });

  it('aucun onglet ne contient de chaîne non interpolée cassée', () => {
    for (const key of ALL_VIEWS) {
      const t = TAB_TUTORIALS[key];
      for (const s of t.steps) {
        expect(s.title).not.toContain('${');
        expect(s.body).not.toContain('${');
      }
    }
  });
});
