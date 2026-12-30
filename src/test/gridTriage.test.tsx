// Grid triage: filters + bulk check for users with too many habits.
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit, toggleCheckIn, updateHabit, updatePreferences, addCheckInNote, incrementCheckInCount, setDepression } from '../store';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { vi.useRealTimers(); });

function todayKey(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function habitRows(): string[] {
  return Array.from(document.querySelectorAll('td.col-habits .habit-name')).map((c) => c.textContent ?? '');
}

describe('Grid triage bar', () => {
  it('renders a single compact header (zero-count pills hidden)', () => {
    addHabit('Sport');
    render(<App />);
    // Core actions always visible…
    expect(screen.getByTitle(/non cochées aujourd/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Auto-ordre/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tout cocher/ })).toBeInTheDocument();
    // …noise pills hidden at zero.
    expect(screen.queryByTitle('Focus du mois')).toBeNull();
    expect(screen.queryByTitle(/protéger/)).toBeNull();
    expect(screen.queryByTitle(/archiver ou réduire/)).toBeNull();
  });



  it('todo filter sinks checked dimmed to the bottom, order alive', async () => {
    const user = userEvent.setup();
    const a = addHabit('Sport');
    addHabit('Lecture');
    toggleCheckIn(a.id, todayKey());
    render(<App />);
    expect(habitRows()).toHaveLength(2);
    await user.click(screen.getByTitle(/non cochées aujourd/));
    // Nothing vanishes: Lecture first, Sport sunk dimmed at the bottom.
    const rows = habitRows();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Lecture');
    expect(rows[1]).toContain('Sport');
    expect(document.querySelectorAll('tr.done-today')).toHaveLength(1);
  });

  it('calm grid hooks: colorbar, habit-color var, weekend rhythm', () => {
    addHabit('Sport');
    addHabit('Lecture');
    render(<App />);
    // One identity bar per row, in the habit's own color.
    const bars = document.querySelectorAll('.habit-colorbar');
    expect(bars.length).toBe(2);
    // Rows carry --habit-color for the checked wash.
    const rows = document.querySelectorAll('tbody tr');
    expect(rows.length).toBeGreaterThan(0);
    expect((rows[0] as HTMLElement).style.getPropertyValue('--habit-color')).not.toBe('');
    // Weekends are marked (Sat+Sun headers of the shown month).
    expect(document.querySelectorAll('th.col-day.weekend').length).toBeGreaterThanOrEqual(8);
  });

  it('minimal mode hides banners at 12+ habits, toggle restores them', async () => {
    const user = userEvent.setup();
    for (let i = 0; i < 12; i++) addHabit(`Hab${i}`);
    setDepression(todayKey(), 80);
    render(<App />);
    // Low-mood banner exists in the data but stays hidden in minimal mode.
    expect(document.querySelector('.doux-banner')).toBeNull();
    expect(screen.getByRole('button', { name: /Épuré/ }).className).toContain('btn-primary');
    await user.click(screen.getByRole('button', { name: /Épuré/ }));
    expect(document.querySelector('.doux-banner')).not.toBeNull();
  });

  it('small lists keep the full UI (no minimal) and never show removed banners', () => {
    addHabit('Sport');
    render(<App />);
    expect(screen.getByRole('button', { name: /Épuré/ }).className).not.toContain('btn-primary');
    // Discovery ("Nouveautés installées") and self-compassion banners were removed.
    expect(document.querySelector('.discovery-banner')).toBeNull();
    expect(document.querySelector('.compassion-banner')).toBeNull();
  });

  it('minimal mode keeps multi-click counts (state, not decoration)', async () => {
    addHabit('Solo');
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(addHabit(`Hab${i}`).id);
    updateHabit(ids[0], { multiClick: true });
    incrementCheckInCount(ids[0], todayKey());
    incrementCheckInCount(ids[0], todayKey());
    render(<App />);
    // Minimal auto-on (13 actives) yet the count badge stays visible…
    expect(document.querySelector('.day-cell-count')).not.toBeNull();
    // …while pure decorations stay hidden.
    expect(document.querySelector('.day-cell-note-dot')).toBeNull();
  });

  it('minimal mode strips cell adornments, toggle brings them back', async () => {
    const user = userEvent.setup();
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(addHabit(`Hab${i}`).id);
    updateHabit(ids[0], { multiClick: true }); // counts only show in multi-click mode
    addCheckInNote(ids[0], todayKey(), 'soirée difficile');
    incrementCheckInCount(ids[0], todayKey());
    incrementCheckInCount(ids[0], todayKey());
    render(<App />);
    // Unfilter first (auto-todo hides the checked row) — minimal still on.
    await user.click(screen.getByRole('button', { name: /Voir tout/ }));
    expect(document.querySelector('.day-cell-note-dot')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Épuré/ }));
    expect(document.querySelector('.day-cell-note-dot')).not.toBeNull();
  });

  it('renders one day column per day of the shown month', () => {
    addHabit('Sport');
    render(<App />);
    const now = new Date();
    const expected = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    expect(document.querySelectorAll('thead th.col-day').length).toBe(expected);
  });

  it('today column is marked for auto-scroll landing', () => {
    addHabit('Sport');
    render(<App />);
    // The scroll effect anchors on this header cell.
    expect(document.querySelector('th.col-day.today')).not.toBeNull();
  });

  it('tout cocher is visible with no filter and checks all', async () => {
    const user = userEvent.setup();
    addHabit('Sport');
    addHabit('Lecture');
    render(<App />);
    // No pill clicked: the button is there straight away.
    await user.click(screen.getByRole('button', { name: /Tout cocher/ }));
    const checkedToday = document.querySelectorAll('td.col-day.today .day-cell.checked');
    expect(checkedToday.length).toBeGreaterThanOrEqual(2);
  });

  it('bulk check checks everything left todo', async () => {
    const user = userEvent.setup();
    addHabit('Sport');
    addHabit('Lecture');
    render(<App />);
    await user.click(screen.getByTitle(/non cochées aujourd/));
    await user.click(screen.getByRole('button', { name: /Tout cocher/ }));
    // Everything is now checked → both rows sunk dimmed, none hidden.
    expect(habitRows()).toHaveLength(2);
    expect(document.querySelectorAll('tr.done-today')).toHaveLength(2);
    // Reset to the full grid: both today cells must be checked.
    // (Only habit cells can be 'checked' — the today column also holds
    // mood/energy display cells, so count checked cells instead.)
    await user.click(screen.getByRole('button', { name: /Voir tout/ }));
    const checkedToday = document.querySelectorAll('td.col-day.today .day-cell.checked');
    expect(checkedToday.length).toBeGreaterThanOrEqual(2);
  });

  it('focus filter shows only the focus habit', async () => {
    const user = userEvent.setup();
    const a = addHabit('Sport');
    addHabit('Lecture');
    const n = new Date();
    updateHabit(a.id, { focusMonth: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}` });
    render(<App />);
    await user.click(screen.getByTitle('Focus du mois'));
    const rows = habitRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Sport');
  });

  it('streaks filter keeps series >= 3 days', async () => {
    const user = userEvent.setup();
    const a = addHabit('Sport');
    addHabit('Lecture');
    for (let d = 0; d < 3; d++) {
      const dt = new Date(); dt.setDate(dt.getDate() - d);
      toggleCheckIn(a.id, dt.toISOString().slice(0, 10));
    }
    render(<App />);
    await user.click(screen.getByTitle(/protéger/));
    const rows = habitRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Sport');
  });

  it('auto-triage opens filtered with 12+ habits', async () => {
    const user = userEvent.setup();
    let first: ReturnType<typeof addHabit> | null = null;
    for (let i = 0; i < 13; i++) {
      const h = addHabit(`Hab${i}`);
      if (i === 0) first = h;
    }
    toggleCheckIn(first!.id, todayKey());
    render(<App />);
    // 13 actives → opens straight into todo: the checked one is sunk dimmed last.
    expect(habitRows()).toHaveLength(13);
    expect(habitRows()[12]).toContain('Hab0');
    expect(document.querySelectorAll('tr.done-today')).toHaveLength(1);
    expect(screen.getByText(/✨ auto/)).toBeInTheDocument();
    // Explicit reset shows the wall again.
    await user.click(screen.getByRole('button', { name: /Voir tout/ }));
    expect(habitRows()).toHaveLength(13);
  });

  it('no auto-triage with a small list', () => {
    addHabit('Sport');
    addHabit('Lecture');
    render(<App />);
    expect(habitRows()).toHaveLength(2);
    expect(screen.queryByText(/✨ auto/)).toBeNull();
  });

  it('grand ménage banner archives a ghost in 1 click', async () => {
    const user = userEvent.setup();
    updatePreferences({ autoArchiveGhosts: false }); // isolate the manual path
    for (let i = 0; i < 11; i++) addHabit(`Hab${i}`);
    const ghost = addHabit('VieuxTruc');
    const sixtyAgo = new Date(); sixtyAgo.setDate(sixtyAgo.getDate() - 60);
    updateHabit(ghost.id, { createdAt: sixtyAgo.toISOString() });
    // 12 tracked misses in the last 30 days → 0% rate → ghost.
    for (let d = 1; d <= 12; d++) {
      const dt = new Date(); dt.setDate(dt.getDate() - d);
      const key = dt.toISOString().slice(0, 10);
      toggleCheckIn(ghost.id, key);
      toggleCheckIn(ghost.id, key);
    }
    render(<App />);
    expect(screen.getByText(/Grand ménage/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Archiver' }));
    // Undoable, ghost gone from the grid.
    expect(screen.getByText(/VieuxTruc.*archivée/)).toBeInTheDocument();
    expect(habitRows().some((r) => r.includes('VieuxTruc'))).toBe(false);
  });

  it('auto-order sorts by learned check time (morning first)', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(addHabit(`Hab${i}`).id);
    // Hab11 checked ~07:05, Hab0 ~19:20, on 3 past days (fake clock, real dates).
    vi.useFakeTimers();
    const seed = (habitId: string, hour: number, minute: number) => {
      for (let back = 1; back <= 3; back++) {
        const dt = new Date(); dt.setDate(dt.getDate() - back);
        vi.setSystemTime(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), hour, minute));
        toggleCheckIn(habitId, dt.toISOString().slice(0, 10));
      }
    };
    seed(ids[11], 7, 5);
    seed(ids[0], 19, 20);
    vi.useRealTimers();
    render(<App />);
    const rows = habitRows();
    expect(rows[0]).toContain('Hab11');
    expect(rows[1]).toContain('Hab0');
    // Learning is visible + toggle engaged.
    expect(screen.getByText('~07:05')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Auto-ordre/ }).className).toContain('btn-primary');
  });

  it('auto-order toggle restores manual order', async () => {
    const user = userEvent.setup();
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(addHabit(`Hab${i}`).id);
    vi.useFakeTimers();
    for (let back = 1; back <= 3; back++) {
      const dt = new Date(); dt.setDate(dt.getDate() - back);
      vi.setSystemTime(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 19, 0));
      toggleCheckIn(ids[11], dt.toISOString().slice(0, 10));
    }
    vi.useRealTimers();
    render(<App />);
    expect(habitRows()[0]).toContain('Hab11');
    await user.click(screen.getByRole('button', { name: /Auto-ordre/ }));
    expect(habitRows()[0]).toContain('Hab0');
  });

  it('ménage banner catches a 60-day dormant habit with 1-click archive', async () => {
    const user = userEvent.setup();
    updatePreferences({ autoArchiveGhosts: false }); // isolate the manual path
    for (let i = 0; i < 11; i++) addHabit(`Hab${i}`);
    const ghost = addHabit('VieuxTruc');
    const sixtyAgo = new Date(); sixtyAgo.setDate(sixtyAgo.getDate() - 60);
    updateHabit(ghost.id, { createdAt: sixtyAgo.toISOString() });
    // Zero check-ins ever → 60 missed days.
    render(<App />);
    expect(screen.getByText(/Grand ménage/)).toBeInTheDocument();
    const archivers = screen.getAllByRole('button', { name: 'Archiver' });
    expect(archivers.length).toBeGreaterThanOrEqual(1);
    await user.click(archivers[0]);
    expect(screen.getByText(/VieuxTruc.*archivée/)).toBeInTheDocument();
    expect(habitRows().some((r) => r.includes('VieuxTruc'))).toBe(false);
  });

  it('todo filter never empties: checked rows stay visible dimmed', async () => {
    const user = userEvent.setup();
    const h = addHabit('Sport');
    toggleCheckIn(h.id, todayKey());
    render(<App />);
    await user.click(screen.getByTitle(/non cochées aujourd/));
    expect(habitRows()).toHaveLength(1);
    expect(document.querySelectorAll('tr.done-today')).toHaveLength(1);
    // Reset keeps the row (nothing was hidden in the first place).
    await user.click(screen.getByRole('button', { name: /Voir tout/ }));
    expect(habitRows()).toHaveLength(1);
  });
});
