// GraphsView: rolling 90-day curves per habit.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GraphsView, { habitSeries, buildNetwork } from '../GraphsView';
import { addHabit, resetStore, getHabits } from '../store';
import type { Habit, CheckIn } from '../types';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

const habit = (id: string, color = ''): Habit => ({
  id, name: id, color, goal: 1, createdAt: '2026-01-01', archived: false, order: 0,
});

function pastKey(backDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() - backDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('habitSeries', () => {
  it('computes a trailing-7d completion pct per day', () => {
    const done = new Set(['gym|' + pastKey(0), 'gym|' + pastKey(1), 'gym|' + pastKey(2)]);
    const pts = habitSeries('gym', done, new Date());
    expect(pts).toHaveLength(90);
    // Today: 3/7 done → 43%.
    expect(pts[pts.length - 1].pct).toBe(43);
    // 30 days ago: window empty → 0%.
    expect(pts[0].pct).toBe(0);
  });
});

describe('buildNetwork', () => {
  it('scales layout to the requested canvas size', () => {
    const habits = [habit('a'), habit('b'), habit('c')];
    const { nodes } = buildNetwork(habits, [], () => '#fff', { w: 900, h: 620 });
    expect(nodes).toHaveLength(3);
    for (const n of nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(900);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(620);
    }
  });
});

describe('GraphsView network canvas', () => {
  it('zooms in and out', async () => {
    const user = userEvent.setup();
    render(<GraphsView habits={[habit('gym')]} checkIns={[]} />);
    expect(screen.getByText('100%')).toBeInTheDocument();
    await user.click(screen.getByTitle(/Zoom avant/));
    expect(screen.getByText('125%')).toBeInTheDocument();
    await user.click(screen.getByTitle(/Zoom arrière/));
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('selects a node and edits its causes (persisted in the store)', async () => {
    const user = userEvent.setup();
    const real = addHabit('gym');
    const { rerender } = render(<GraphsView habits={getHabits()} checkIns={[]} />);
    const circle = document.querySelector('.net-node circle');
    expect(circle).not.toBeNull();
    await user.click(circle as Element);
    expect(screen.getByText(/Causes \(0\/5\)/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Cause pour gym/), 'stress');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(getHabits().find((h) => h.id === real.id)?.causes).toEqual(['stress']);
    // Refresh props from the store (like App does on notify), then dedupe.
    rerender(<GraphsView habits={getHabits()} checkIns={[]} />);
    expect(screen.getByText(/Causes \(1\/5\)/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Cause pour gym/), 'STRESS');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(getHabits().find((h) => h.id === real.id)?.causes).toEqual(['stress']);
    await user.click(screen.getByRole('button', { name: /Retirer la cause stress/ }));
    expect(getHabits().find((h) => h.id === real.id)?.causes ?? []).toEqual([]);
  });
});

describe('GraphsView network (default)', () => {
  it('renders one node per habit and solid edges for linked stacks', () => {
    const habits = [
      habit('coffee'),
      { ...habit('med'), stackParent: 'coffee' },
    ];
    render(<GraphsView habits={habits} checkIns={[]} />);
    expect(document.querySelectorAll('.net-node')).toHaveLength(2);
    expect(document.querySelectorAll('line.net-edge')).toHaveLength(1);
    expect(document.querySelectorAll('line.net-edge-suggested')).toHaveLength(0);
  });

  it('shows dashed edges for detected pairs', () => {
    const habits = [habit('coffee'), habit('read')];
    const checkIns: CheckIn[] = [];
    for (let back = 0; back < 30; back++) {
      checkIns.push({ habitId: 'coffee', date: pastKey(back), completed: true, count: 1 });
      if (back % 3 !== 0) checkIns.push({ habitId: 'read', date: pastKey(back), completed: true, count: 1 });
    }
    render(<GraphsView habits={habits} checkIns={checkIns} />);
    expect(document.querySelectorAll('.net-node')).toHaveLength(2);
    expect(document.querySelectorAll('line.net-edge-suggested').length).toBeGreaterThanOrEqual(1);
  });
});

describe('GraphsView curves', () => {
  async function toCurves(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('tab', { name: /Courbes/ }));
  }

  it('renders one curve per selected habit', async () => {
    const user = userEvent.setup();
    const habits = [habit('gym', '#10b981'), habit('read', '#8b5cf6')];
    const checkIns: CheckIn[] = [];
    for (let back = 0; back < 10; back++) {
      checkIns.push({ habitId: 'gym', date: pastKey(back), completed: true, count: 1 });
      if (back % 2 === 0) checkIns.push({ habitId: 'read', date: pastKey(back), completed: true, count: 1 });
    }
    render(<GraphsView habits={habits} checkIns={checkIns} />);
    await toCurves(user);
    expect(document.querySelectorAll('polyline.graph-line')).toHaveLength(2);
    expect(screen.getByText('📊 Graphes')).toBeInTheDocument();
  });

  it('toggling a legend chip removes its curve', async () => {
    const user = userEvent.setup();
    const habits = [habit('gym'), habit('read')];
    const checkIns: CheckIn[] = [{ habitId: 'gym', date: pastKey(0), completed: true, count: 1 }];
    render(<GraphsView habits={habits} checkIns={checkIns} />);
    await toCurves(user);
    expect(document.querySelectorAll('polyline.graph-line')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'gym' }));
    expect(document.querySelectorAll('polyline.graph-line')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'gym' }));
    expect(document.querySelectorAll('polyline.graph-line')).toHaveLength(2);
  });

  it('shows an empty state with no habits', () => {
    render(<GraphsView habits={[]} checkIns={[]} />);
    expect(screen.getByText(/Pas de courbes/)).toBeInTheDocument();
  });

  it('ignores archived habits', () => {
    const habits = [{ ...habit('gym'), archived: true }];
    render(<GraphsView habits={habits} checkIns={[]} />);
    expect(screen.getByText(/Pas de courbes/)).toBeInTheDocument();
  });
});
