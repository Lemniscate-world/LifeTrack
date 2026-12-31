// Auto-archive transparency: dead habits archived at boot announce
// themselves in a persistent banner (restore-all + opt-out), never silently.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit, updateHabit, updatePreferences, getPreferences } from '../store';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });

function seedOldHabit(name: string) {
  const h = addHabit(name);
  const sixtyAgo = new Date();
  sixtyAgo.setDate(sixtyAgo.getDate() - 60);
  updateHabit(h.id, { createdAt: sixtyAgo.toISOString() });
  return h;
}

describe('auto-archive banner', () => {
  it('announces boot-time auto-archives with restore-all', async () => {
    const user = userEvent.setup();
    addHabit('Vivant');
    seedOldHabit('Fantome');
    render(<App />);
    // Persistent banner names the habit (not an 8s toast).
    expect(screen.getByText(/archivée.*auto/)).toBeInTheDocument();
    expect(screen.getByText(/Fantome/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tout restaurer' }));
    expect(screen.getByText(/restaurées/)).toBeInTheDocument();
    expect(document.querySelector('tr.is-archived')).toBeNull();
  });

  it('opt-out disables future auto-archives (setting survives)', async () => {
    const user = userEvent.setup();
    addHabit('Vivant');
    seedOldHabit('Fantome');
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Ne plus auto-archiver/ }));
    expect(getPreferences().autoArchiveGhosts).toBe(false);
    expect(screen.queryByText(/archivée.*auto/)).toBeNull();
  });

  it('does nothing when disabled upfront', () => {
    updatePreferences({ autoArchiveGhosts: false });
    addHabit('Vivant');
    seedOldHabit('Fantome');
    render(<App />);
    expect(screen.queryByText(/archivée.*auto/)).toBeNull();
    // The ghost stays active → ménage suggestion path, not silent archive.
    expect(screen.queryByText('Fantome')).not.toBeNull();
  });
});
