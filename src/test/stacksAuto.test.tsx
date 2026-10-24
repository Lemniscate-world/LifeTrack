// Stacks auto-links: pairs moving together get 1-click Lier.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StacksView } from '../StacksView';
import type { Habit, CheckIn } from '../types';

const habit = (id: string, name: string): Habit => ({
  id, name, color: '#fff', goal: 1, createdAt: '2026-01-01', archived: false, order: 0,
});

function pastKey(backDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() - backDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('Stacks auto-links', () => {
  it('suggests anchoring read after coffee and links in 1 click', async () => {
    const user = userEvent.setup();
    const onSetParent = vi.fn();
    const habits = [habit('coffee', 'Coffee'), habit('read', 'Read')];
    const checkIns: CheckIn[] = [];
    // 30 days: coffee always, read 20/30 coffee days (miss every 3rd).
    for (let back = 0; back < 30; back++) {
      checkIns.push({ habitId: 'coffee', date: pastKey(back), completed: true, count: 1 });
      if (back % 3 !== 0) checkIns.push({ habitId: 'read', date: pastKey(back), completed: true, count: 1 });
    }
    render(<StacksView habits={habits} checkIns={checkIns} onSetParent={onSetParent} />);
    expect(screen.getByText(/Détectés tout seuls/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Lier/ }));
    expect(onSetParent).toHaveBeenCalledWith('read', 'coffee', 'after');
  });

  it('stays silent with no linkable pairs', () => {
    const habits = [habit('solo', 'Solo')];
    render(<StacksView habits={habits} checkIns={[]} />);
    expect(screen.queryByText(/Détectés tout seuls/)).toBeNull();
  });
});
