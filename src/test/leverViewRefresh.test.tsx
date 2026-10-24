/**
 * Regression guards for the "frozen list" bug class (v0.6.3).
 *
 * useMemo keyed on the setState SETTER never recomputes — its identity is
 * stable across renders — so the memo froze at mount: a lever added while the
 * view was open stayed invisible until a view switch (remount). The store DID
 * persist it, only the display was stale. These tests assert the DOM reflects
 * a store notification immediately, in the two views that had the bug.
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { resetStore, addLever, getLevers, subscribe } from '../store';

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { vi.useRealTimers(); cleanup(); });

describe('LeversView — list updates on store change', () => {
  it('shows a lever added while the view is mounted (no remount needed)', async () => {
    const { default: LeversView } = await import('../LeversView');
    render(<LeversView />);
    expect(screen.queryByText('Même pas au montage')).toBeNull();

    // Add via the store while the view is already mounted — notify() must
    // re-render with fresh data (memo keyed on the stable setter would not).
    // act() flushes the resulting re-render before we read the DOM.
    act(() => { addLever('Même pas au montage', '+10 énergie'); });
    expect(screen.getByText('Même pas au montage')).toBeTruthy();
  });

  it('shows a lever added through the form immediately', async () => {
    const { default: LeversView } = await import('../LeversView');
    render(<LeversView />);
    fireEvent.change(screen.getAllByPlaceholderText(/facteur/i)[0], {
      target: { value: 'Levier via formulaire' },
    });
    const form = document.querySelector('.lever-form') as HTMLFormElement;
    fireEvent.submit(form);
    expect(getLevers().map((l) => l.content)).toContain('Levier via formulaire');
    expect(screen.getByText('Levier via formulaire')).toBeTruthy();
    // Empty-state message must be gone once a lever exists.
    expect(screen.queryByText(/Aucun levier enregistré/)).toBeNull();
  });
});

describe('subscribe-driven re-render', () => {
  it('notifies subscribers on addLever (the mechanism the views rely on)', async () => {
    let calls = 0;
    const unsub = subscribe(() => { calls += 1; });
    addLever('signal');
    unsub();
    expect(calls).toBeGreaterThan(0);
  });
});
