// AI reads the habit network: causes, slots, stack + suggested edges.
import { describe, it, expect, beforeEach } from 'vitest';
import { buildAiContext } from '../aiContext';
import {
  addHabit,
  toggleCheckIn,
  updateHabit,
  linkHabitToParent,
  resetStore,
  exportAllData,
} from '../store';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

describe('buildAiContext — habit network', () => {
  it('lists nodes with causes, slots and stack edges', () => {
    const sport = addHabit('Sport');
    const lecture = addHabit('Lecture');
    updateHabit(sport.id, { causes: ['stress', 'écran tardif'] });
    linkHabitToParent(lecture.id, sport.id, 'after');
    toggleCheckIn(sport.id, isoDaysAgo(1));
    toggleCheckIn(lecture.id, isoDaysAgo(1));

    const report = buildAiContext(exportAllData());
    expect(report).toContain('## HABIT NETWORK');
    expect(report).toContain('causes: stress; écran tardif');
    expect(report).toContain('Sport → Lecture (linked stack)');
  });

  it('renders an empty section with no habits, never crashes', () => {
    const report = buildAiContext(exportAllData());
    expect(report).toContain('## HABIT NETWORK');
    expect(report).toContain('(no active habits)');
  });
});
