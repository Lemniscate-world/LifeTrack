// graphNet: pure network analytics (centrality, communities, links, health).
import { describe, it, expect } from 'vitest';
import {
  interferenceLinks,
  oathLinks,
  causalLinks,
  betweenness,
  detectCommunities,
  networkHealth,
  weeklyActivity,
  missGivenMiss,
  edgeActiveOn,
  fluxDates,
} from '../graphNet';
import type { CheckIn, Habit } from '../types';

const habit = (id: string, name = id, extra: Partial<Habit> = {}): Habit => ({
  id, name, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0, ...extra,
});

function ci(habitId: string, date: string, completed = true): CheckIn {
  return { habitId, date, completed, count: 1 };
}

function d(month: number, day: number): string {
  return `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

describe('interferenceLinks', () => {
  it('flags B missed far more often on A-days', () => {
    const habits = [habit('a'), habit('b')];
    const list: CheckIn[] = [];
    // 10 A-days, B tracked and missed on 8 of them (80%).
    for (let i = 1; i <= 10; i++) {
      list.push(ci('a', d(9, i), true));
      list.push(ci('b', d(9, i), i > 8));
    }
    // B baseline: 10 more tracked days, all done (base miss 8/20 = 40%).
    for (let i = 11; i <= 20; i++) {
      list.push(ci('b', d(9, i), true));
    }
    const links = interferenceLinks(habits, list);
    expect(links.length).toBeGreaterThanOrEqual(1);
    expect(links[0].a).toBe('a');
    expect(links[0].b).toBe('b');
    expect(links[0].lift).toBeGreaterThan(1.6);
  });

  it('stays silent without enough evidence', () => {
    expect(interferenceLinks([habit('a'), habit('b')], [])).toEqual([]);
  });
});

describe('oathLinks', () => {
  it('pairs each avoid habit with its top clean-day companion', () => {
    const habits = [habit('pmo', 'No Soda'), habit('gym'), habit('tv')];
    const list: CheckIn[] = [];
    for (let i = 1; i <= 8; i++) {
      list.push(ci('pmo', d(9, i), true));
      list.push(ci('gym', d(9, i), true));
      if (i <= 2) list.push(ci('tv', d(9, i), true));
    }
    const links = oathLinks(habits, list);
    expect(links).toHaveLength(1);
    expect(links[0].avoidId).toBe('pmo');
    expect(links[0].rescueId).toBe('gym');
    expect(links[0].togetherRate).toBe(1);
  });
});

describe('causalLinks', () => {
  it('links habits sharing a declared cause (case-insensitive)', () => {
    const habits = [
      habit('a', 'A', { causes: ['Stress'] }),
      habit('b', 'B', { causes: ['stress', 'x'] }),
      habit('c', 'C', { causes: ['joie'] }),
    ];
    const links = causalLinks(habits);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ cause: 'stress' });
    expect([links[0].a, links[0].b].sort()).toEqual(['a', 'b']);
  });
});

describe('betweenness', () => {
  it('crowns the bridge node of a chain', () => {
    // a—b—c—d : b and c carry the flow.
    const ids = ['a', 'b', 'c', 'd'];
    const edges: [string, string][] = [['a', 'b'], ['b', 'c'], ['c', 'd']];
    const cb = betweenness(ids, edges);
    expect(cb.get('b')).toBeGreaterThan(cb.get('a')!);
    expect(cb.get('c')).toBeGreaterThan(cb.get('d')!);
    expect(cb.get('a')).toBe(0);
  });
});

describe('detectCommunities', () => {
  it('groups two dense triangles apart (deterministic labels)', () => {
    const ids = ['a', 'b', 'c', 'x', 'y', 'z'];
    const edges: [string, string][] = [
      ['a', 'b'], ['b', 'c'], ['a', 'c'],
      ['x', 'y'], ['y', 'z'], ['x', 'z'],
    ];
    const com = detectCommunities(ids, edges);
    const left = new Set([com.get('a'), com.get('b'), com.get('c')]);
    const right = new Set([com.get('x'), com.get('y'), com.get('z')]);
    expect(left.size).toBe(1);
    expect(right.size).toBe(1);
    expect([...left][0]).not.toBe([...right][0]);
  });

  it('keeps a lone node in its own community', () => {
    const com = detectCommunities(['a', 'b', 'solo'], [['a', 'b']]);
    expect(com.get('a')).toBe(com.get('b'));
    expect(com.get('solo')).not.toBe(com.get('a'));
  });
});

describe('networkHealth', () => {
  it('scores a dense validated network high', () => {
    const h = networkHealth(4, 5, 1, 0);
    expect(h.score).toBeGreaterThan(70);
  });
  it('blames isolation when half the nodes float alone', () => {
    const h = networkHealth(6, 1, 0, 3);
    expect(h.advice).toContain('isolées');
  });
  it('handles the empty graph', () => {
    expect(networkHealth(0, 0, 0, 0).score).toBe(0);
  });
});

describe('weeklyActivity', () => {
  it('counts done days inside the selected Mon–Sun week', () => {
    // Monday 2026-09-21.
    const now = new Date(2026, 8, 23);
    const list = [ci('a', '2026-09-21'), ci('a', '2026-09-22'), ci('a', '2026-09-14')];
    const m = weeklyActivity(list, ['a', 'b'], 0, now);
    expect(m.get('a')).toBe(2);
    expect(m.get('b')).toBe(0);
    const prev = weeklyActivity(list, ['a'], 1, now);
    expect(prev.get('a')).toBe(1);
  });
});

describe('missGivenMiss', () => {
  it('measures the domino ratio on tracked days', () => {
    const list: CheckIn[] = [];
    // 12 tracked days each; every cond miss (=6) drags target down.
    for (let i = 1; i <= 12; i++) {
      const condMiss = i % 2 === 0;
      list.push(ci('cond', d(9, i), !condMiss));
      list.push(ci('tgt', d(9, i), condMiss ? i % 4 !== 0 : true));
    }
    const s = missGivenMiss(list, 'tgt', 'cond', new Date(2026, 9, 15));
    expect(s).not.toBeNull();
    expect(s!.ratio).toBeGreaterThan(1.2);
    expect(s!.n).toBeGreaterThanOrEqual(5);
  });
});

describe('edgeActiveOn + fluxDates', () => {
  it('detects a pair alive on a date and lists 7 days ending today', () => {
    const list = [ci('a', '2026-09-20'), ci('b', '2026-09-20'), ci('a', '2026-09-21')];
    expect(edgeActiveOn(list, 'a', 'b', '2026-09-20')).toBe(true);
    expect(edgeActiveOn(list, 'a', 'b', '2026-09-21')).toBe(false);
    const days = fluxDates(new Date(2026, 8, 22));
    expect(days).toHaveLength(7);
    expect(days[6]).toBe('2026-09-22');
  });
});
