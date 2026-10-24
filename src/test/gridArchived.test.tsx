// Archived habits must never vanish: restore button + search surfacing.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit, archiveHabit } from '../store';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });

function habitRows(): string[] {
  return Array.from(document.querySelectorAll('td.col-habits .habit-name')).map((c) => c.textContent ?? '');
}

describe('archived habits recovery (No PMO case)', () => {
  it('restores an archived habit from the grid in 1 click', async () => {
    const user = userEvent.setup();
    const h = addHabit('NoPMO');
    archiveHabit(h.id);
    render(<App />);
    // All-archived dataset → grid forced open on the parked row (no dead end).
    expect(habitRows().some((r) => r.includes('NoPMO'))).toBe(true);
    expect(document.querySelector('tr.is-archived')).not.toBeNull();
    await user.click(screen.getByTitle(/Restaurer/));
    expect(screen.getByText(/restaurée/)).toBeInTheDocument();
    expect(document.querySelector('tr.is-archived')).toBeNull();
  });

  it('toggle shows archived rows next to actives', async () => {
    const user = userEvent.setup();
    addHabit('Sport');
    const h = addHabit('NoPMO');
    archiveHabit(h.id);
    render(<App />);
    expect(habitRows().some((r) => r.includes('NoPMO'))).toBe(false);
    await user.click(screen.getByRole('button', { name: /archivées/ }));
    expect(habitRows().some((r) => r.includes('NoPMO'))).toBe(true);
    expect(habitRows().some((r) => r.includes('Sport'))).toBe(true);
  });

  it('search surfaces archived matches without the toggle', async () => {
    const user = userEvent.setup();
    const h = addHabit('NoPMO');
    archiveHabit(h.id);
    render(<App />);
    await user.type(screen.getByLabelText(/Rechercher/), 'pmo');
    const rows = habitRows();
    expect(rows.some((r) => r.includes('NoPMO'))).toBe(true);
    expect(document.querySelector('tr.is-archived')).not.toBeNull();
  });
});
