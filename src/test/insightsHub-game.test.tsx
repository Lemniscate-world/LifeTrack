// InsightsHub game strip: combo, boss, sweeps visible where decisions happen.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import InsightsHubView from '../InsightsHubView';
import type { Habit, CheckIn } from '../types';

const habit = (id: string): Habit => ({
  id, name: id, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0,
});

function pastKey(backDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() - backDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('InsightsHub game strip', () => {
  it('shows combo, boss and sweep money', () => {
    const habits = [habit('gym'), habit('run')];
    const checkIns: CheckIn[] = [];
    for (let back = 6; back >= 0; back--) {
      for (const id of ['gym', 'run']) {
        checkIns.push({ habitId: id, date: pastKey(back), completed: true, count: 1 });
      }
    }
    render(
      <InsightsHubView
        habits={habits}
        checkIns={checkIns}
        deepInsights={[]}
        recommendations={[
          { kind: 'NEGLECTED', title: '« Gym » — point noir', detail: 'x', habitIds: ['gym'], strength: 60, actionLabel: 'Reprendre' },
        ]}
        corrTop={[]}
        todayDirective={null}
        onView={vi.fn()}
      />,
    );
    expect(screen.getByText(/Combo 7j/)).toBeInTheDocument();
    expect(screen.getByText(/Boss/)).toBeInTheDocument();
    expect(screen.getByText(/fortes/)).toBeInTheDocument();
  });
});
