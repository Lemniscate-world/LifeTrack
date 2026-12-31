// Stacks view removed — the inline stack badge in the grid still works.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { addHabit, linkHabitToParent, resetStore } from '../store';
import App from '../App';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('Stacks UI in App', () => {
  it('no longer exposes a Stacks tab', () => {
    render(<App />);
    expect(screen.queryByRole('tab', { name: /stacks/i })).toBeNull();
  });

  it('shows the stack badge in the grid when habit has a parent', () => {
    const a = addHabit('Coffee');
    const b = addHabit('Meditate');
    linkHabitToParent(b.id, a.id);
    render(<App />);
    expect(screen.getByText(/↓ Coffee/)).toBeInTheDocument();
  });
});
