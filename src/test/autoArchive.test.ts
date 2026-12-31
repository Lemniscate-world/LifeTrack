import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetStore, addHabit, updateHabit, getHabits, getArchivedHabits, addChallenge,
  updatePreferences, getPreferences, autoArchiveGhosts,
} from '../store';

const isoDaysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function ghost(name: string, ageDays = 90) {
  const h = addHabit(name);
  updateHabit(h.id, { createdAt: isoDaysAgo(ageDays) });
  return h; // no check-ins → missed streak grows with age
}

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('autoArchiveGhosts', () => {
  it('archives a dead 90-day ghost', () => {
    addHabit('Alive');
    const h = ghost('Old');
    const done = autoArchiveGhosts();
    expect(done).toHaveLength(1);
    expect(done[0].id).toBe(h.id);
    expect(getArchivedHabits().map((x) => x.id)).toContain(h.id);
    expect(getPreferences().lastAutoArchiveDay).toBe(todayKey());
  });

  it('spares young habits', () => {
    addHabit('Alive');
    const h = ghost('New', 10);
    expect(autoArchiveGhosts()).toHaveLength(0);
    expect(getArchivedHabits().map((x) => x.id)).not.toContain(h.id);
  });

  it('spares ghosts with an active challenge', () => {
    addHabit('Alive');
    const h = ghost('Challenged');
    addChallenge(h.id, 'Reprendre', 30, 1);
    expect(autoArchiveGhosts()).toHaveLength(0);
  });

  it('never leaves zero active habits', () => {
    ghost('Only');
    expect(autoArchiveGhosts()).toHaveLength(0);
    expect(getHabits().filter((h) => !h.archived)).toHaveLength(1);
  });

  it('archives every ghost while one habit stays alive', () => {
    ghost('G1');
    ghost('G2');
    const keeper = addHabit('Alive');
    const done = autoArchiveGhosts();
    expect(done).toHaveLength(2);
    expect(getHabits().filter((h) => !h.archived).map((h) => h.id)).toContain(keeper.id);
  });

  it('runs at most once per day and respects opt-out', () => {
    addHabit('Alive');
    ghost('Old');
    expect(autoArchiveGhosts()).toHaveLength(1);
    expect(autoArchiveGhosts()).toHaveLength(0);
    updatePreferences({ autoArchiveGhosts: false, lastAutoArchiveDay: '' });
    const h2 = ghost('Old2');
    expect(autoArchiveGhosts()).toHaveLength(0);
    expect(getArchivedHabits().map((x) => x.id)).not.toContain(h2.id);
  });
});
