import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetStore,
  flushSave,
  addHabit,
  updateHabit,
  archiveHabit,
  unarchiveHabit,
  deleteHabit,
  getHabits,
  toggleCheckIn,
  getMonthCheckIns,
  getCheckIn,
  getCompletionForMonth,
  addNote,
  deleteNote,
  getNotes,
  exportAllData,
  undoLastToggle,
  redoLastUndo,
  getStorageStatus,
  getChaosDimensions,
  addChaosTrigger,
  setTriggerIfThen,
  maybeResetDailyPrinciples,
  toggleChaosTrigger,
  resetChaos,
  getChaosTriggersForDimension,
  getChaosPercentageForDimension,
  computeAutoChaos,
  computeChaosReport,
  mergeImportedData,
  recomputeHabitRecords,
  deduplicateDataInPlace,
  getMantras,
  addMantra,
  deleteMantra,
  getMantraSettings,
  updateMantraSettings,
  setEnergy,
  getEnergy,
  getMonthEnergies,
  getAverageEnergy,
  setConcentration,
  getConcentration,
  getMonthConcentrations,
  getAverageConcentration,
  importObsidianNotes,
  getObsidianNotes,
  removeObsidianNote,
  clearObsidianNotes,
  addMission,
  updateMission,
  deleteMission,
  archiveMission,
  getMissions,
  getPreferences,
  updatePreferences,
} from '../store';

// Reset store state between tests for full isolation
beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('Habits CRUD', () => {
  it('adds a habit with a name and auto-assigned color', () => {
    const habit = addHabit('Exercise');
    expect(habit.name).toBe('Exercise');
    expect(habit.color).toBeTruthy();
    expect(habit.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(habit.archived).toBe(false);
    expect(habit.order).toBeGreaterThanOrEqual(0);
  });

  it('lists only non-archived habits sorted by order', () => {
    addHabit('First');
    addHabit('Second');
    const habits = getHabits();
    expect(habits).toHaveLength(2);
    expect(habits[0].name).toBe('First');
    expect(habits[1].name).toBe('Second');
  });

  it('updates a habit name', () => {
    const habit = addHabit('Old Name');
    updateHabit(habit.id, { name: 'New Name' });
    const habits = getHabits();
    expect(habits[0].name).toBe('New Name');
  });

  it('archives a habit so it no longer appears in getHabits', () => {
    const habit = addHabit('To Archive');
    archiveHabit(habit.id);
    expect(getHabits()).toHaveLength(0);
  });

  it('unarchives a habit', () => {
    const habit = addHabit('To Unarchive');
    archiveHabit(habit.id);
    unarchiveHabit(habit.id);
    expect(getHabits()).toHaveLength(1);
  });

  it('deletes a habit and its check-ins and notes', () => {
    const habit = addHabit('To Delete');
    toggleCheckIn(habit.id, '2026-06-01');
    addNote('some note');
    deleteHabit(habit.id);
    expect(getHabits()).toHaveLength(0);
    // Check-ins are cleaned up
    const checks = getMonthCheckIns(habit.id, 2026, 5); // June = month 5 (0-indexed)
    expect(checks.size).toBe(0);
  });
});

describe('Check-ins', () => {
  it('toggles a check-in on and off', () => {
    const habit = addHabit('Read');
    const ci1 = toggleCheckIn(habit.id, '2026-06-15');
    expect(ci1.completed).toBe(true);

    const ci2 = toggleCheckIn(habit.id, '2026-06-15');
    expect(ci2.completed).toBe(false);
  });

  it('getMonthCheckIns returns only days for the given month', () => {
    const habit = addHabit('Meditate');
    toggleCheckIn(habit.id, '2026-06-05');
    toggleCheckIn(habit.id, '2026-06-20');
    toggleCheckIn(habit.id, '2026-07-01'); // Different month

    const juneChecks = getMonthCheckIns(habit.id, 2026, 5); // 5 = June
    expect(juneChecks.get(5)).toBe(true);
    expect(juneChecks.get(20)).toBe(true);
    expect(juneChecks.get(1)).toBeUndefined(); // July 1 not in June
  });

  it('getCompletionForMonth returns percentage completed vs goal', () => {
    const habit = addHabit('Water');
    updateHabit(habit.id, { goal: 10 });
    // June has 30 days, check in 5 days
    for (let d = 1; d <= 5; d++) {
      toggleCheckIn(habit.id, `2026-06-${String(d).padStart(2, '0')}`);
    }
    const pct = getCompletionForMonth(habit.id, 2026, 5);
    // 5/10 = 50%
    expect(pct).toBe(50);
  });
});

describe('Notes CRUD', () => {
  it('adds and retrieves notes', () => {
    addNote('My first note');
    const notes = getNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].content).toBe('My first note');
  });

  it('deletes a note', () => {
    const note = addNote('To delete');
    deleteNote(note.id);
    expect(getNotes()).toHaveLength(0);
  });

  it('sorts notes by most recent first', async () => {
    addNote('Old note');
    // Ensure distinct timestamps for reliable sort order
    await new Promise((r) => setTimeout(r, 5));
    addNote('New note');
    const notes = getNotes();
    expect(notes[0].content).toBe('New note');
    expect(notes[1].content).toBe('Old note');
  });
});

describe('Export', () => {
  it('exportAllData returns all habits, check-ins, and notes', () => {
    const habit = addHabit('Gym');
    toggleCheckIn(habit.id, '2026-06-15');
    addNote('Test note');

    const exported = exportAllData();
    expect(exported.habits).toHaveLength(1);
    expect(exported.habits[0].name).toBe('Gym');
    expect(exported.checkIns).toHaveLength(1);
    expect(exported.checkIns[0].date).toBe('2026-06-15');
    expect(exported.notes).toHaveLength(1);
    expect(exported.notes[0].content).toBe('Test note');
  });

  it('exportAllData returns a deep clone (mutations do not affect store)', () => {
    addHabit('Read');
    const exported = exportAllData();
    exported.habits[0].name = 'HACKED';
    exported.habits.push({} as never);

    const habits = getHabits();
    expect(habits).toHaveLength(1);
    expect(habits[0].name).toBe('Read');
  });
});

describe('Persistence and fallbacks', () => {
  // Helper: build a valid envelope for test manipulation
  function makeEnvelope(d: unknown, hash?: string): string {
    const json = JSON.stringify(d);
    return JSON.stringify({ v: 1, d, h: hash ?? fnv1a(json) });
  }
  // Import the hash function for test use (same algorithm)
  function fnv1a(str: string): string {
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  }

  it('survives page reload simulation (data written to localStorage)', () => {
    addHabit('Gym');
    const habitId = getHabits()[0].id;
    toggleCheckIn(habitId, '2026-06-23');
    addNote('Persistent note');

    // Flush debounced save before simulating reload
    flushSave();
    resetStore();

    const habits = getHabits();
    expect(habits).toHaveLength(1);
    expect(habits[0].name).toBe('Gym');

    const checks = getMonthCheckIns(habits[0].id, 2026, 5); // June
    expect(checks.get(23)).toBe(true);

    const notes = getNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0].content).toBe('Persistent note');
  });

  it('recovers from backup when primary checksum is wrong', () => {
    addHabit('Read');
    flushSave();

    // Write a corrupted primary (valid JSON but wrong checksum)
    const primaryRaw = localStorage.getItem('lifetrack-data');
    if (primaryRaw) {
      const env = JSON.parse(primaryRaw);
      env.h = 'deadbeef'; // wrong hash
      localStorage.setItem('lifetrack-data', JSON.stringify(env));
    }

    resetStore();

    // Should recover from backup (which has correct checksum)
    const habits = getHabits();
    expect(habits).toHaveLength(1);
    expect(habits[0].name).toBe('Read');
  });

  it('returns empty state when both primary and backup are missing', () => {
    localStorage.removeItem('lifetrack-data');
    localStorage.removeItem('lifetrack-data-backup');
    resetStore();

    expect(getHabits()).toHaveLength(0);
    expect(getNotes()).toHaveLength(0);
  });

  it('handles malformed JSON gracefully', () => {
    localStorage.setItem('lifetrack-data', '{broken!!!');
    localStorage.removeItem('lifetrack-data-backup');
    resetStore();

    expect(getHabits()).toHaveLength(0);
  });

  it('filters out invalid entries but keeps valid ones (with valid checksum)', () => {
    const goodData = {
      habits: [
        { id: '1', name: 'Valid', color: '#FFF', goal: 0, createdAt: '', archived: false, order: 0 },
      ],
      checkIns: [],
      notes: [],
    };
    const badData = {
      habits: [
        { id: '1', name: 'Valid', color: '#FFF', goal: 0, createdAt: '', archived: false, order: 0 },
        { notAHabit: true },
        null,
        'garbage',
      ],
      checkIns: [{ notACheckIn: true }],
      notes: [{ notANote: true }],
    };
    localStorage.setItem('lifetrack-data', makeEnvelope(goodData));
    // Write bad backup — should not be used since primary is valid
    localStorage.setItem('lifetrack-data-backup', makeEnvelope(badData));
    resetStore();

    const habits = getHabits();
    expect(habits).toHaveLength(1);
    expect(habits[0].name).toBe('Valid');
  });

  it('filters invalid stored check-in dates and completed values on load', () => {
    const rawData = {
      habits: [{ id: 'h1', name: 'Gym', color: '#FFF', goal: 0, createdAt: '', archived: false, order: 0 }],
      checkIns: [
        { habitId: 'h1', date: '2026-06-15', completed: true },
        { habitId: 'h1', date: '2026-06-31', completed: true },
        { habitId: 'h1', date: 'oops', completed: true },
        { habitId: 'h1', date: '2026-06-16', completed: 'yes' },
      ],
      notes: [],
    };
    localStorage.setItem('lifetrack-data', makeEnvelope(rawData));
    resetStore();

    const habit = getHabits()[0];
    const checks = getMonthCheckIns(habit.id, 2026, 5);
    expect(checks.size).toBe(1);
    expect(checks.get(15)).toBe(true);
  });

  it('restores a duplicated backup by mapping repeated habit names to one habit', () => {
    const result = mergeImportedData({
      habits: [
        { id: 'old-gym-1', name: 'Gym', color: '#fff', goal: 20, createdAt: '', archived: false, order: 0 },
        { id: 'old-gym-2', name: 'Gym', color: '#fff', goal: 20, createdAt: '', archived: false, order: 1 },
        { id: 'old-fast', name: 'Fasting', color: '#fff', goal: 15, createdAt: '', archived: false, order: 2 },
      ],
      checkIns: [
        { habitId: 'old-gym-1', date: '2026-06-01', completed: true },
        { habitId: 'old-gym-2', date: '2026-06-02', completed: true },
        { habitId: 'old-fast', date: '2026-06-03', completed: true },
      ],
      notes: [],
    });

    expect(result.habitsCreated).toBe(2);
    expect(result.habitsMapped).toBe(3);
    expect(result.checkInsRestored).toBe(3);

    const habits = getHabits();
    expect(habits.map((habit) => habit.name)).toEqual(['Gym', 'Fasting']);

    const gym = habits.find((habit) => habit.name === 'Gym');
    const fasting = habits.find((habit) => habit.name === 'Fasting');
    expect(gym).toBeDefined();
    expect(fasting).toBeDefined();
    expect(getCheckIn(gym!.id, '2026-06-01')?.completed).toBe(true);
    expect(getCheckIn(gym!.id, '2026-06-02')?.completed).toBe(true);
    expect(getCheckIn(fasting!.id, '2026-06-03')?.completed).toBe(true);
  });

  it('restores check-ins onto an existing same-name habit without duplicating it', () => {
    const existing = addHabit('Gym');

    const result = mergeImportedData({
      habits: [
        { id: 'old-gym', name: 'Gym', color: '#fff', goal: 20, createdAt: '', archived: false, order: 0 },
      ],
      checkIns: [
        { habitId: 'old-gym', date: '2026-06-01', completed: true },
      ],
      notes: [],
    });

    expect(result.habitsCreated).toBe(0);
    expect(result.habitsMapped).toBe(1);
    expect(result.checkInsRestored).toBe(1);
    expect(getHabits()).toHaveLength(1);
    expect(getCheckIn(existing.id, '2026-06-01')?.completed).toBe(true);
  });

  it('merges a richer imported check-in into an existing completed check-in', () => {
    const existing = addHabit('Gym');
    toggleCheckIn(existing.id, '2026-06-01');

    const result = mergeImportedData({
      habits: [{ id: 'old-gym', name: 'Gym', color: '#fff', goal: 20, createdAt: '', archived: false, order: 0 }],
      checkIns: [{ habitId: 'old-gym', date: '2026-06-01', completed: true, count: 3, note: 'Three sets' }],
      notes: [],
    });

    expect(result.checkInsRestored).toBe(1);
    expect(getCheckIn(existing.id, '2026-06-01')).toMatchObject({ completed: true, count: 3, notes: ['Three sets'] });
  });

  it('restores imported concentration values and reports the count', () => {
    const result = mergeImportedData({
      habits: [],
      checkIns: [],
      notes: [],
      concentrations: { '2026-07-05': 92, '2026-07-06': -10, '2026-07-07': 150, '2026-07-08': 'x' },
    });
    expect(result.concentrationsRestored).toBe(1);
    expect(getConcentration('2026-07-05')).toBe(92);
    expect(getConcentration('2026-07-06')).toBeUndefined();
    expect(getConcentration('2026-07-07')).toBeUndefined();
    expect(getConcentration('2026-07-08')).toBeUndefined();
  });

  it('rejects invalid imported check-in dates', () => {
    const result = mergeImportedData({
      habits: [{ id: 'old-gym', name: 'Gym', color: '#fff', goal: 0, createdAt: '', archived: false, order: 0 }],
      checkIns: [
        { habitId: 'old-gym', date: '2026-02-29', completed: true }, // invalid: 2026 is not leap year
        { habitId: 'old-gym', date: '2026-06-31', completed: true }, // invalid June day
        { habitId: 'old-gym', date: 'not-a-date', completed: true },
        { habitId: 'old-gym', date: '2026-06-30', completed: true },
      ],
      notes: [],
    });

    const habit = getHabits()[0];
    expect(result.checkInsRestored).toBe(1);
    expect(result.skippedCheckIns).toBe(3);
    expect(getCheckIn(habit.id, '2026-06-30')?.completed).toBe(true);
    expect(getMonthCheckIns(habit.id, 2026, 5).size).toBe(1);
  });

  it('persists metadata merged into an existing habit even without check-ins', () => {
    addHabit('Gym');

    const result = mergeImportedData({
      habits: [{ id: 'old-gym', name: 'Gym', color: '#fff', goal: 20, createdAt: '', archived: false, order: 0 }],
      checkIns: [],
      notes: [],
    });
    expect(result.habitsCreated).toBe(0);
    expect(getHabits()[0].goal).toBe(20);

    flushSave();
    resetStore();
    expect(getHabits()[0].goal).toBe(20);
  });
});

describe('Undo / Redo', () => {
  it('undo reverses the last toggle', () => {
    const habit = addHabit('Read');
    toggleCheckIn(habit.id, '2026-06-23');
    expect(getMonthCheckIns(habit.id, 2026, 5).get(23)).toBe(true);

    const result = undoLastToggle();
    expect(result).not.toBeNull();
    expect(getMonthCheckIns(habit.id, 2026, 5).get(23)).toBeFalsy();
  });

  it('redo restores an undone toggle', () => {
    const habit = addHabit('Read');
    toggleCheckIn(habit.id, '2026-06-23');
    undoLastToggle();
    // Now redo
    const result = redoLastUndo();
    expect(result).not.toBeNull();
    expect(getMonthCheckIns(habit.id, 2026, 5).get(23)).toBe(true);
  });

  it('redo stack is cleared when a new toggle happens', () => {
    const habit = addHabit('Read');
    toggleCheckIn(habit.id, '2026-06-23');
    undoLastToggle();
    // Now redo stack has 1 entry. New action should clear it.
    toggleCheckIn(habit.id, '2026-06-24');
    expect(redoLastUndo()).toBeNull();
  });

  it('undo returns null when stack is empty', () => {
    expect(undoLastToggle()).toBeNull();
  });

  it('redo returns null when stack is empty', () => {
    expect(redoLastUndo()).toBeNull();
  });

  it('getStorageStatus returns ok for fresh data', () => {
    expect(getStorageStatus()).toBe('ok');
  });
});

describe('Chaos Tracker', () => {
  it('seeds 10 default dimensions on a fresh store', () => {
    const dims = getChaosDimensions();
    expect(dims).toHaveLength(10);
    const ids = dims.map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining(['physical', 'financial', 'social', 'structural', 'spiritual', 'emotional', 'energy', 'selfesteem', 'desire']));
  });

  it('toggles a non-existent trigger gracefully (no manual triggers by default)', () => {
    // Default chaos has no manual triggers — toggleChaosTrigger should handle gracefully
    const dim = getChaosDimensions()[0];
    expect(dim.triggers).toHaveLength(0);
    // Toggling a non-existent trigger should not throw
    expect(() => toggleChaosTrigger(dim.id, 'nonexistent')).not.toThrow();
  });

  it('addHabit accepts optional chaos config (dimension, impact, threshold)', () => {
    const h = addHabit('Gym', {
      chaosDimension: 'physical',
      chaosImpact: 50,
      chaosThresholdDays: 2,
    });
    expect(h.chaosDimension).toBe('physical');
    expect(h.chaosImpact).toBe(50);
    expect(h.chaosThresholdDays).toBe(2);
  });

  it('addHabit without chaos config leaves fields undefined', () => {
    const h = addHabit('Read');
    expect(h.chaosDimension).toBeUndefined();
    expect(h.chaosImpact).toBeUndefined();
    expect(h.chaosThresholdDays).toBeUndefined();
  });

  it('computes auto chaos when habit missed beyond threshold', () => {
    const h = addHabit('Gym', {
      chaosDimension: 'physical',
      chaosImpact: 50,
      chaosThresholdDays: 2,
    });
    // Backdate creation so streak can accumulate
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    // No check-ins → 25+ days missed >= threshold 2 → trigger
    const auto = computeAutoChaos();
    const physTriggers = auto.get('physical') ?? [];
    expect(physTriggers.length).toBeGreaterThan(0);
    expect(physTriggers[0].trigger.weight).toBe(50);
    expect(physTriggers[0].habitName).toBe('Gym');
  });

  it('does NOT trigger chaos if habit is checked today', () => {
    const h = addHabit('Meditate', {
      chaosDimension: 'spiritual',
      chaosImpact: 30,
      chaosThresholdDays: 2,
    });
    // Mark today as completed
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    toggleCheckIn(h.id, dateStr);
    const auto = computeAutoChaos();
    const spiritual = auto.get('spiritual') ?? [];
    expect(spiritual).toHaveLength(0);
  });

  it('does NOT trigger chaos if habit is checked today (streak starts at 0)', () => {
    const h = addHabit('Stretch', {
      chaosDimension: 'physical',
      chaosImpact: 50,
      chaosThresholdDays: 3,
    });
    // Mark today as completed → 0-day streak → no auto chaos
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    toggleCheckIn(h.id, dateStr);
    const auto = computeAutoChaos();
    const physTriggers = auto.get('physical') ?? [];
    expect(physTriggers).toHaveLength(0);
  });

  it('REAL USER SCENARIO: brand new habit does NOT trigger chaos immediately', () => {
    // User opens app for the first time, creates a habit
    // They haven't checked anything yet
    // The habit was just created TODAY
    // Threshold 2: need 2 consecutive missed days YESTERDAY-1, YESTERDAY-2
    // But YESTERDAY-2 < creation date → break
    // So only YESTERDAY-1 counts → 1 < 2 → NO chaos
    addHabit('Gym', {
      chaosDimension: 'physical',
      chaosImpact: 50,
      chaosThresholdDays: 2,
    });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0); // brand new habit, shouldn't trigger immediately
  });

  it('REAL USER SCENARIO: created habit 3 days ago, no check-ins → chaos triggers', () => {
    // User created habit June 23, today is June 26
    // No check-ins → streak: YESTERDAY (1), YESTERDAY-1 (2), YESTERDAY-2 (3) = 3 >= threshold 2
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-23T00:00:00.000Z' });

    const asOf = new Date(2026, 5, 26); // June 26
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.label).toContain('missed 3d');
    expect(phys[0].trigger.weight).toBe(50);
  });

  it('REAL USER SCENARIO: checked yesterday only → streak of 1 (today not counted)', () => {
    // User created habit 5 days ago, checked in yesterday
    // Today is still in progress, NOT counted as missed
    // Yesterday checked → streak = 0 → no chaos
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });

    const asOf = new Date(2026, 5, 26); // June 26
    toggleCheckIn(h.id, '2026-06-25'); // checked yesterday
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0); // yesterday was checked, no streak
  });

  it('REAL USER SCENARIO: missed yesterday and the day before → chaos triggers', () => {
    // User created habit 5 days ago, last check was June 24
    // Missed: June 25 (1), June 26-as-yesterday-not-counted
    // Actually: today is June 26, so yesterday is June 25 (missed), day before is June 24 (checked)
    // → streak = 1 → below threshold 2 → NO chaos
    // For chaos, must have missed June 25 AND June 24 (or earlier un-checked)
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });

    const asOf = new Date(2026, 5, 26);
    toggleCheckIn(h.id, '2026-06-23'); // last check 3 days ago
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    // Streak: YESTERDAY (June 25 missed=1), YESTERDAY-1 (June 24 missed=2), YESTERDAY-2 (June 23 checked=break)
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.label).toContain('missed 2d');
  });

  it('REAL USER SCENARIO: missed 3 consecutive days (threshold 2) → +50%', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });

    const asOf = new Date(2026, 5, 26);
    toggleCheckIn(h.id, '2026-06-22'); // last check 4 days ago
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.weight).toBe(50);
    expect(phys[0].trigger.label).toContain('missed 3d');
  });

  it('auto triggers appear for dimension when habit is linked', () => {
    const dims = getChaosDimensions();
    const physical = dims.find((d) => d.id === 'physical')!;
    // No manual triggers by default
    expect(physical.triggers).toHaveLength(0);
    const triggersBefore = getChaosTriggersForDimension('physical');
    expect(triggersBefore.length).toBe(0);

    // Add a gym habit linked to physical → auto trigger appears
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const triggersAfter = getChaosTriggersForDimension('physical');
    expect(triggersAfter.length).toBe(1); // one auto trigger
    const auto = triggersAfter.find((t) => t.id.startsWith('auto_'));
    expect(auto).toBeDefined();
  });

  it('caps dimension percentage at 100', () => {
    // Add two habits each contributing 60% to physical, threshold 2
    const h1 = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 60, chaosThresholdDays: 2 });
    const h2 = addHabit('Run', { chaosDimension: 'physical', chaosImpact: 60, chaosThresholdDays: 2 });
    updateHabit(h1.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(h2.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const pct = getChaosPercentageForDimension('physical');
    expect(pct).toBeLessThanOrEqual(100);
    expect(pct).toBeGreaterThan(0);
  });

  it('does not include archived habits in chaos computation', () => {
    const habit = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    archiveHabit(habit.id);
    const auto = computeAutoChaos();
    const physTriggers = auto.get('physical') ?? [];
    expect(physTriggers).toHaveLength(0);
  });

  it('resetChaos restores defaults (empty triggers)', () => {
    // After reset, all dimensions have empty triggers — except `startup` and
    // `energy`, whose seeded principles are re-added once by migration.
    resetChaos();
    const fresh = getChaosDimensions();
    expect(fresh).toHaveLength(10);
    for (const d of fresh) {
      if (d.id === 'startup') expect(d.triggers.map(t => t.label)).toEqual(['No LLM or models with 55+ Intelligence']);
      else if (d.id === 'energy') expect(d.triggers.map(t => t.label)).toEqual(['Pas de café après 14h']);
      else expect(d.triggers).toEqual([]);
    }
  });

  it('auto trigger ignores today\'s missing if habit checked once ever (streak counts from today)', () => {
    // If habit is checked today, streak of missed days = 0, no chaos trigger
    const h = addHabit('Read', { chaosDimension: 'spiritual', chaosImpact: 30, chaosThresholdDays: 1 });
    // Direct insert a CheckIn for today via toggleCheckIn
    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    toggleCheckIn(h.id, dateStr);
    const auto = computeAutoChaos();
    expect(auto.get('spiritual') ?? []).toHaveLength(0);
  });

  it('multiple habits contribute independently to their dimension', () => {
    const h1 = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    const h2 = addHabit('Sleep7h', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 1 });
    updateHabit(h1.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(h2.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const phys = getChaosTriggersForDimension('physical');
    const autoTriggers = phys.filter((t) => t.id.startsWith('auto_'));
    expect(autoTriggers.length).toBe(2);
  });

  it('habit without check-ins in past 90 days stops counting streak', () => {
    // Threshold is 2; even with 90 days missed, only 1 auto trigger should be emitted (not infinite)
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-01-01T00:00:00.000Z' });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys.length).toBe(1); // one auto trigger for this single habit
  });

  it('getChaosPercentageForDimension returns 0 when no triggers active', () => {
    // Fresh store: no manual triggers held-violated, no habits linked → 0%
    const pct = getChaosPercentageForDimension('financial');
    expect(pct).toBe(0);
  });

  it('getChaosPercentageForDimension returns correct auto chaos sum', () => {
    // Two missed habits in the same dimension → sum of their impacts
    const h1 = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    const h2 = addHabit('Run', { chaosDimension: 'physical', chaosImpact: 40, chaosThresholdDays: 2 });
    updateHabit(h1.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(h2.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const pct = getChaosPercentageForDimension('physical');
    expect(pct).toBe(70); // 30 + 40
  });

  it('toggleChaosTrigger on non-existent dimension does nothing', () => {
    const before = getChaosDimensions();
    toggleChaosTrigger('nonexistent', 'p1');
    const after = getChaosDimensions();
    expect(after).toEqual(before);
  });

  it('toggleChaosTrigger on non-existent trigger does nothing', () => {
    const before = getChaosDimensions();
    toggleChaosTrigger('physical', 'nonexistent');
    const after = getChaosDimensions();
    expect(after).toEqual(before);
  });

  it('computeAutoChaos accepts asOf date parameter', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    // Check in yesterday (relative to asOf) → 1 day missed (asOf day), then break → 1 < threshold 2
    const asOf = new Date(2026, 5, 15); // June 15, 2026
    const checkedDate = '2026-06-14'; // checked the day before asOf
    toggleCheckIn(h.id, checkedDate);
    // Streak: June 15 missed (1), June 14 checked → break → 1 < threshold 2 → no trigger
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0);
  });

  it('computeAutoChaos with asOf: missed streak >= threshold triggers', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    // Check in 5 days before asOf → 4 consecutive missed days (threshold 2 → trigger)
    const asOf = new Date(2026, 5, 15); // June 15
    const checkedDate = '2026-06-10';
    toggleCheckIn(h.id, checkedDate);
    const auto = computeAutoChaos(asOf);
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.weight).toBe(50);
    expect(phys[0].trigger.label).toContain('missed');
  });

  it('auto trigger label includes missed days and threshold', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 3 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.label).toContain('Gym');
    expect(phys[0].trigger.label).toContain('missed');
  });

  it('getChaosTriggersForDimension returns empty array for non-existent dimension', () => {
    const triggers = getChaosTriggersForDimension('nonexistent');
    expect(triggers).toEqual([]);
  });

  it('auto triggers have distinct IDs per habit', () => {
    const h1 = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    const h2 = addHabit('Run', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    updateHabit(h1.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(h2.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const phys = getChaosTriggersForDimension('physical');
    const autoIds = phys.filter((t) => t.id.startsWith('auto_')).map((t) => t.id);
    expect(autoIds).toContain(`auto_${h1.id}`);
    expect(autoIds).toContain(`auto_${h2.id}`);
    expect(new Set(autoIds).size).toBe(2); // distinct
  });

  it('habit with chaosImpact=0 is skipped by computeAutoChaos', () => {
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 0, chaosThresholdDays: 2 });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0);
  });

  it('habit with chaosThresholdDays=0 is skipped by computeAutoChaos', () => {
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 0 });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0);
  });

  it('habit without chaosDimension is skipped', () => {
    addHabit('Gym', { chaosImpact: 50, chaosThresholdDays: 2 }); // no dimension
    const auto = computeAutoChaos();
    expect(auto.size).toBe(0);
  });

  it('consecutive missed days break on first completed check-in going backward', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 3 });
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const dayBefore = new Date(today);
    dayBefore.setDate(dayBefore.getDate() - 2);

    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Check in yesterday → streak is: today missed (1), yesterday checked → break → 1 day missed
    toggleCheckIn(h.id, fmt(yesterday));
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0); // threshold 3, only 1 day missed
  });

  it('streak of 3 missed with threshold 3 triggers chaos', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 3 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    const today = new Date();
    const fourDaysAgo = new Date(today);
    fourDaysAgo.setDate(fourDaysAgo.getDate() - 4);

    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Last check 4 days ago → with NEW algo (starts from yesterday):
    // YESTERDAY (1), YESTERDAY-1 (2), YESTERDAY-2 (3) = 3 missed >= threshold 3 → trigger
    toggleCheckIn(h.id, fmt(fourDaysAgo));
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
  });

  it('resetChaos does not affect habits with chaos config', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    resetChaos();
    const habit = getHabits().find((x) => x.id === h.id);
    expect(habit).toBeDefined();
    expect(habit!.chaosDimension).toBe('physical');
    expect(habit!.chaosImpact).toBe(50);
  });

  it('getChaosDimensions returns same reference (mutable, not cloned)', () => {
    const a = getChaosDimensions();
    const b = getChaosDimensions();
    expect(a).toBe(b); // same reference — by design, for reactivity
  });

  it('all 10 default dimensions exist with empty triggers (auto-only)', () => {
    const dims = getChaosDimensions();
    expect(dims).toHaveLength(10);
    for (const d of dims) {
      if (d.id === 'startup') expect(d.triggers.map(t => t.label)).toEqual(['No LLM or models with 55+ Intelligence']);
      else if (d.id === 'energy') expect(d.triggers.map(t => t.label)).toEqual(['Pas de café après 14h']);
      else expect(d.triggers).toEqual([]);
    }
  });

  it('auto chaos map returns empty for dimensions with no linked habits', () => {
    const auto = computeAutoChaos();
    // No habits linked → all dimensions should be absent from the map
    expect(auto.get('social')).toBeUndefined();
    expect(auto.get('financial')).toBeUndefined();
  });

  // ── End-to-end workflow tests ──

  it('E2E: habit with backdated creation triggers chaos after 2 missed days', () => {
    // Simulate: habit created June 23, last check June 24, missed June 25-26
    // Today is June 26. Yesterday (June 25) missed → 1. June 24 checked → break.
    // So actually NO chaos with new algo (only 1 day missed from yesterday).
    // For chaos we need a check earlier than 2 days ago.
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });

    // Last check June 23 → YESTERDAY(25) missed(1), YESTERDAY-1(24) missed(2), YESTERDAY-2(23) checked=break
    toggleCheckIn(h.id, '2026-06-23');

    const auto = computeAutoChaos(new Date(2026, 5, 26)); // June 26, 2026
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.label).toContain('missed');
    expect(phys[0].trigger.weight).toBe(50);
  });

  it('E2E: checking in today clears the chaos trigger', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    // With NEW algo: chaos depends on YESTERDAY, not today.
    // If no check-ins for 5+ days, chaos triggers from yesterday's streak.
    // After backdating creation, chaos is triggered by yesterday's missed streak.
    // Today being checked does NOT change yesterday's status.
    // To "clear" the chaos we need to check in YESTERDAY.
    const before = computeAutoChaos(new Date(2026, 5, 26));
    expect((before.get('physical') ?? []).length).toBeGreaterThan(0);

    // Check in YESTERDAY → breaks the streak at yesterday
    toggleCheckIn(h.id, '2026-06-25');
    const after = computeAutoChaos(new Date(2026, 5, 26));
    expect(after.get('physical') ?? []).toHaveLength(0);
  });

  it('E2E: two habits in different dimensions tracked independently', () => {
    const gym = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    const budget = addHabit('Budget', { chaosDimension: 'financial', chaosImpact: 40, chaosThresholdDays: 3 });
    updateHabit(gym.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(budget.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    const auto = computeAutoChaos(new Date(2026, 5, 26));
    expect((auto.get('physical') ?? []).length).toBeGreaterThan(0);
    expect((auto.get('financial') ?? []).length).toBeGreaterThan(0);
    expect(auto.get('social') ?? []).toHaveLength(0);
  });

  it('E2E: check-in with completed=false still counts as missed', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });

    // Toggle creates completed=true, toggle again makes it false
    toggleCheckIn(h.id, '2026-06-26');
    toggleCheckIn(h.id, '2026-06-26'); // now completed=false

    const auto = computeAutoChaos(new Date(2026, 5, 26));
    const phys = auto.get('physical') ?? [];
    expect(phys.length).toBeGreaterThan(0); // still counts as missed
  });

  it('E2E: habit created today with threshold 2 does NOT immediately trigger', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-26T10:00:00.000Z' }); // created today
    // createdAt = now, so only today can be counted → 1 < 2

    const auto = computeAutoChaos(new Date(2026, 5, 26));
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0);
  });

  it('E2E: habit created 2 days ago with threshold 2 triggers (2 missed days)', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-24T00:00:00.000Z' }); // 2 days before asOf

    // No check-ins → June 26 (missed), June 25 (missed), June 24 (creation day → missed), June 23 (< createdAt → break)
    // 3 missed days >= threshold 2 → trigger
    const auto = computeAutoChaos(new Date(2026, 5, 26));
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(1);
    expect(phys[0].trigger.label).toContain('missed');
  });

  it('E2E: getChaosPercentageForDimension reflects active auto triggers', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    const pct = getChaosPercentageForDimension('physical');
    expect(pct).toBe(50);
  });

  it('E2E: getChaosTriggersForDimension returns auto triggers for linked habits only', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    const triggers = getChaosTriggersForDimension('physical');
    const autoTriggers = triggers.filter((t) => t.id.startsWith('auto_'));
    expect(autoTriggers).toHaveLength(1);
    expect(autoTriggers[0].active).toBe(true);
  });

  it('E2E: dimension with no linked habits returns 0% and empty triggers', () => {
    const pct = getChaosPercentageForDimension('social');
    expect(pct).toBe(0);
    const triggers = getChaosTriggersForDimension('social');
    expect(triggers).toHaveLength(0);
  });

  // ── Bug regression tests ──

  it('BUG FIX: updateHabit with chaosDimension="" clears all chaos fields', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    expect(h.chaosDimension).toBe('physical');

    // Simulate "None" selection
    updateHabit(h.id, { chaosDimension: '' });
    const updated = getHabits().find((x) => x.id === h.id);
    expect(updated!.chaosDimension).toBeUndefined();
    expect(updated!.chaosImpact).toBeUndefined();
    expect(updated!.chaosThresholdDays).toBeUndefined();
  });

  it('BUG FIX: updateHabit with chaosDimension=null clears all chaos fields', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { chaosDimension: null as unknown as undefined });
    const updated = getHabits().find((x) => x.id === h.id);
    expect(updated!.chaosDimension).toBeUndefined();
    expect(updated!.chaosImpact).toBeUndefined();
  });

  it('BUG FIX: updateHabit clamps chaosImpact to [0,100]', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { chaosImpact: 9999 });
    const updated = getHabits().find((x) => x.id === h.id);
    expect(updated!.chaosImpact).toBe(100);

    updateHabit(h.id, { chaosImpact: -50 });
    const updated2 = getHabits().find((x) => x.id === h.id);
    expect(updated2!.chaosImpact).toBe(0);
  });

  it('BUG FIX: updateHabit rejects NaN for chaos fields', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { chaosImpact: NaN });
    const updated = getHabits().find((x) => x.id === h.id);
    expect(updated!.chaosImpact).toBeUndefined();
  });

  it('BUG FIX: updateHabit clamps chaosThresholdDays to [1,90]', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { chaosThresholdDays: 999 });
    const updated = getHabits().find((x) => x.id === h.id);
    expect(updated!.chaosThresholdDays).toBe(90);

    updateHabit(h.id, { chaosThresholdDays: 0 });
    const updated2 = getHabits().find((x) => x.id === h.id);
    expect(updated2!.chaosThresholdDays).toBe(1); // clamped to min
  });

  it('BUG FIX: habit with chaosDimension="" but chaosImpact=50 does NOT trigger chaos', () => {
    // After "None" cleanup, all three fields must be gone
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-01-01T00:00:00.000Z' });
    updateHabit(h.id, { chaosDimension: '' });
    const auto = computeAutoChaos();
    const phys = auto.get('physical') ?? [];
    expect(phys).toHaveLength(0); // unlinked → no trigger
  });

  it('BUG FIX: parseImportedHabit clamps chaos fields on import', () => {
    const result = mergeImportedData({
      habits: [{
        id: 'h1',
        name: 'Test',
        chaosDimension: 'physical',
        chaosImpact: 9999,  // out of range
        chaosThresholdDays: -5, // out of range
      }],
    });
    expect(result.habitsCreated).toBe(1);
    const habits = exportAllData().habits;
    const imported = habits.find((h) => h.name === 'Test');
    expect(imported!.chaosImpact).toBe(100); // clamped
    expect(imported!.chaosThresholdDays).toBe(1); // clamped
  });

  it('BUG FIX: parseImportedHabit rejects non-string chaosDimension', () => {
    const result = mergeImportedData({
      habits: [{
        id: 'h1',
        name: 'Test',
        chaosDimension: 42, // number, not string
        chaosImpact: 50,
        chaosThresholdDays: 2,
      }],
    });
    expect(result.habitsCreated).toBe(1);
    const habits = exportAllData().habits;
    const imported = habits.find((h) => h.name === 'Test');
    // Non-string dimension should result in undefined
    expect(imported!.chaosDimension).toBeUndefined();
  });

  // ── computeChaosReport: full dashboard picture (linked + on-track habits) ──

  it('computeChaosReport lists a linked habit even when it is on-track', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    // Checked yesterday → not triggered, but must still appear in the report
    toggleCheckIn(h.id, '2026-06-25');

    const report = computeChaosReport(new Date(2026, 5, 26));
    expect(report.linkedHabitCount).toBe(1);
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.habits).toHaveLength(1);
    expect(phys.habits[0].habitName).toBe('Gym');
    expect(phys.habits[0].triggered).toBe(false);
    expect(phys.pct).toBe(0);
  });

  it('computeChaosReport marks a habit triggered past its threshold', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    const report = computeChaosReport(new Date(2026, 5, 26));
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.habits[0].triggered).toBe(true);
    expect(phys.habits[0].missedStreak).toBeGreaterThanOrEqual(2);
    expect(phys.pct).toBe(50);
  });

  it('computeChaosReport excludes unlinked and archived habits', () => {
    addHabit('Read'); // unlinked
    const archived = addHabit('Run', { chaosDimension: 'physical', chaosImpact: 40, chaosThresholdDays: 2 });
    archiveHabit(archived.id);

    const report = computeChaosReport(new Date(2026, 5, 26));
    expect(report.linkedHabitCount).toBe(0);
  });

  it('computeChaosReport overall % averages only dimensions with linked habits', () => {
    const gym = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    const budget = addHabit('Budget', { chaosDimension: 'financial', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(gym.id, { createdAt: '2026-06-01T00:00:00.000Z' }); // triggered → 50%
    updateHabit(budget.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    toggleCheckIn(budget.id, '2026-06-25'); // on-track → 0%

    const report = computeChaosReport(new Date(2026, 5, 26));
    // Two dimensions have linked habits: 50% and 0% → average 25%.
    // The three empty dimensions are ignored.
    expect(report.overallPct).toBe(25);
  });

  it('computeChaosReport caps a dimension at 100%', () => {
    const h1 = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 70, chaosThresholdDays: 2 });
    const h2 = addHabit('Run', { chaosDimension: 'physical', chaosImpact: 70, chaosThresholdDays: 2 });
    updateHabit(h1.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    updateHabit(h2.id, { createdAt: '2026-06-01T00:00:00.000Z' });

    const report = computeChaosReport(new Date(2026, 5, 26));
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.habits).toHaveLength(2);
    expect(phys.pct).toBe(100);
  });

  it('computeChaosReport heats a dimension from a violated principle alone (no habits)', () => {
    getChaosDimensions(); // amorce les dimensions par défaut
    const t = addChaosTrigger('energy', 'No Eggs', 30)!;
    // Fresh principle starts held → no heat.
    expect(computeChaosReport(new Date(2026, 5, 26)).dimensions.find((d) => d.id === 'energy')!.pct).toBe(0);
    toggleChaosTrigger('energy', t.id); // uncheck = violated

    const report = computeChaosReport(new Date(2026, 5, 26));
    const en = report.dimensions.find((d) => d.id === 'energy')!;
    expect(en.habits).toHaveLength(0);
    expect(en.principles).toHaveLength(1);
    expect(en.principles[0].label).toBe('No Eggs');
    expect(en.principlePct).toBe(30);
    expect(en.pct).toBe(30);
    // A dimension with only violated principles joins the overall average.
    expect(report.overallPct).toBe(30);
  });

  it('computeChaosReport stacks principles on top of habits and caps at 100%', () => {
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 70, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-01T00:00:00.000Z' }); // triggered → 70%
    getChaosDimensions(); // amorce les dimensions par défaut
    const t = addChaosTrigger('physical', 'No excuses', 50)!;
    toggleChaosTrigger('physical', t.id); // uncheck = violated

    const report = computeChaosReport(new Date(2026, 5, 26));
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.principlePct).toBe(50);
    expect(phys.pct).toBe(100); // 70 + 50 capped
  });

  it('maybeResetDailyPrinciples unchecks held principles on day change', () => {
    getChaosDimensions(); // amorce + tamponne le jour courant
    const t = addChaosTrigger('energy', 'No Eggs', 30)!;
    // Fresh principle starts held (active=true) — morning reset unchecks it.
    updatePreferences({ lastPrincipleResetDay: '2000-01-01' });

    expect(maybeResetDailyPrinciples()).toBe(true);
    const en = getChaosDimensions().find((d) => d.id === 'energy')!;
    expect(en.triggers.find((x) => x.id === t.id)!.active).toBe(false);
    // Idempotent le même jour : second appel ne touche à rien.
    expect(maybeResetDailyPrinciples()).toBe(false);
  });

  it('setTriggerIfThen stores, trims and clears a principle shield', () => {
    getChaosDimensions();
    const t = addChaosTrigger('energy', 'No Eggs', 30)!;
    expect(setTriggerIfThen('energy', 'nope', { cue: 'x', action: 'y' })).toBe(false);
    expect(setTriggerIfThen('energy', t.id, { cue: '  on me propose des œufs  ', action: '  je dis non merci  ' })).toBe(true);
    expect(getChaosDimensions().find((d) => d.id === 'energy')!.triggers.find((x) => x.id === t.id)!.ifThen)
      .toEqual({ cue: 'on me propose des œufs', action: 'je dis non merci' });
    expect(setTriggerIfThen('energy', t.id, null)).toBe(true);
    expect(getChaosDimensions().find((d) => d.id === 'energy')!.triggers.find((x) => x.id === t.id)!.ifThen).toBeUndefined();
  });

  // ── BUG FIX: marking recent days as missed must drive chaos even for a habit
  // created "today". Previously the streak broke at any day before createdAt, so
  // a freshly-created habit could never go into chaos no matter what you unchecked.

  it('computeChaosReport: unchecking recent days triggers chaos for a habit created today', () => {
    const today = new Date(2026, 5, 26); // asOf
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    // Habit created TODAY (the failing real-world case)
    updateHabit(h.id, { createdAt: '2026-06-26T08:00:00.000Z' });

    // User marks the two prior days as missed: check then uncheck → completed:false
    for (const day of ['2026-06-24', '2026-06-25']) {
      toggleCheckIn(h.id, day); // true
      toggleCheckIn(h.id, day); // false (missed)
    }

    const report = computeChaosReport(today);
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.habits[0].triggered).toBe(true);
    expect(phys.habits[0].missedStreak).toBeGreaterThanOrEqual(2);
    expect(phys.pct).toBe(50);
  });

  it('computeChaosReport: a brand-new untouched habit is NOT in chaos', () => {
    const today = new Date(2026, 5, 26);
    const h = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    updateHabit(h.id, { createdAt: '2026-06-26T08:00:00.000Z' }); // created today, no check-ins

    const report = computeChaosReport(today);
    const phys = report.dimensions.find((d) => d.id === 'physical')!;
    expect(phys.habits[0].triggered).toBe(false);
    expect(phys.habits[0].missedStreak).toBe(0);
  });
});



describe('Persistent habit records (bestStreak, longestGap, totalCompleted)', () => {
  it('stores bestStreak on a habit after a streak', () => {
    const habit = addHabit('Read');
    updateHabit(habit.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    for (let d = 23; d <= 25; d++) {
      const dateStr = `2026-06-${String(d).padStart(2, '0')}`;
      toggleCheckIn(habit.id, dateStr);
    }
    const h = getHabits().find((x) => x.id === habit.id)!;
    expect(h.bestStreak).toBe(3);
    expect(h.totalCompleted).toBe(3);
  });

  it('bestStreak survives a current-streak break (the Habitica gap)', () => {
    const habit = addHabit('Meditate');
    updateHabit(habit.id, { createdAt: '2026-06-01T00:00:00.000Z' });
    for (let d = 1; d <= 10; d++) {
      const dateStr = `2026-06-${String(d).padStart(2, '0')}`;
      toggleCheckIn(habit.id, dateStr);
    }
    toggleCheckIn(habit.id, '2026-06-26');
    toggleCheckIn(habit.id, '2026-06-27');
    const h = getHabits().find((x) => x.id === habit.id)!;
    expect(h.bestStreak).toBeGreaterThanOrEqual(10);
  });

  it('longestGap is populated and persisted on the habit', () => {
    const habit = addHabit('Gym');
    updateHabit(habit.id, { createdAt: '2026-06-19T00:00:00.000Z' });
    toggleCheckIn(habit.id, '2026-06-20');
    toggleCheckIn(habit.id, '2026-06-21');
    const h = getHabits().find((x) => x.id === habit.id)!;
    expect(h.longestGap).toBeGreaterThanOrEqual(6);
    // The gap ends at "today" (whatever the real date is when the test runs).
    // We just assert it's a valid YYYY-MM-DD string equal to today's local date.
    const today = new Date();
    const expectedToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(h.longestGapAt).toBe(expectedToday);
  });

  it('totalCompleted reflects lifetime completions', () => {
    const habit = addHabit('Water');
    updateHabit(habit.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    for (let d = 23; d <= 27; d++) {
      const dateStr = `2026-06-${String(d).padStart(2, '0')}`;
      toggleCheckIn(habit.id, dateStr);
    }
    const h = getHabits().find((x) => x.id === habit.id)!;
    expect(h.totalCompleted).toBe(5);
  });

  it('records are updated on every check-in toggle', () => {
    const habit = addHabit('Stretch');
    updateHabit(habit.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    toggleCheckIn(habit.id, '2026-06-25');
    const h1 = getHabits().find((x) => x.id === habit.id)!;
    expect(h1.bestStreak).toBe(1);
    toggleCheckIn(habit.id, '2026-06-26');
    toggleCheckIn(habit.id, '2026-06-27');
    const h2 = getHabits().find((x) => x.id === habit.id)!;
    expect(h2.bestStreak).toBe(3);
  });

  it('archived habits are NOT recalculated', () => {
    const active = addHabit('Active');
    const archived = addHabit('Archived');
    updateHabit(active.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    updateHabit(archived.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    toggleCheckIn(active.id, '2026-06-25');
    toggleCheckIn(archived.id, '2026-06-25');
    toggleCheckIn(archived.id, '2026-06-26');
    toggleCheckIn(archived.id, '2026-06-27');
    archiveHabit(archived.id);
    const h = getHabits().find((x) => x.id === active.id)!;
    expect(h.bestStreak).toBe(1);
  });

  it('recomputeHabitRecords() fixes corrupted cached records', () => {
    const habit = addHabit('Read');
    updateHabit(habit.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    toggleCheckIn(habit.id, '2026-06-25');
    const h = getHabits().find((x) => x.id === habit.id)!;
    h.bestStreak = 999;
    expect(h.bestStreak).toBe(999);
    recomputeHabitRecords(habit.id);
    const fixed = getHabits().find((x) => x.id === habit.id)!;
    expect(fixed.bestStreak).toBe(1);
  });

  it('recomputeHabitRecords() handles unknown habit IDs gracefully', () => {
    expect(() => recomputeHabitRecords('does-not-exist')).not.toThrow();
  });

  it('records survive a save and reload cycle', () => {
    const habit = addHabit('Gym');
    updateHabit(habit.id, { createdAt: '2026-06-20T00:00:00.000Z' });
    for (let d = 23; d <= 27; d++) {
      const dateStr = `2026-06-${String(d).padStart(2, '0')}`;
      toggleCheckIn(habit.id, dateStr);
    }
    flushSave();
    const before = getHabits().find((x) => x.id === habit.id)!;
    expect(before.bestStreak).toBe(5);
    resetStore();
    const after = getHabits().find((x) => x.id === habit.id)!;
    expect(after.bestStreak).toBe(5);
    expect(after.totalCompleted).toBe(5);
  });

  it('backfill works for legacy data without persisted records', () => {
    const legacy = {
      habits: [{
        id: 'legacy-1',
        name: 'Legacy Habit',
        color: '#FFF',
        goal: 0,
        createdAt: '2026-06-20T00:00:00.000Z',
        archived: false,
        order: 0,
      }],
      checkIns: [
        { habitId: 'legacy-1', date: '2026-06-25', completed: true },
        { habitId: 'legacy-1', date: '2026-06-26', completed: true },
        { habitId: 'legacy-1', date: '2026-06-27', completed: true },
      ],
      notes: [],
    };
    const json = JSON.stringify(legacy);
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < json.length; i++) {
      hash ^= json.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const envelope = JSON.stringify({
      v: 1, d: legacy,
      h: hash.toString(16).padStart(8, '0'),
    });
    localStorage.setItem('lifetrack-data', envelope);
    localStorage.removeItem('lifetrack-data-backup');
    resetStore();
    const h = getHabits().find((x) => x.id === 'legacy-1');
    expect(h).toBeDefined();
    expect(h!.bestStreak).toBeGreaterThanOrEqual(3);
  });
});

describe('deduplicateDataInPlace', () => {
  it('keeps a single habit untouched', () => {
    const data = {
      habits: [
        { id: 'h1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
      ],
      checkIns: [],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },};
    const result = deduplicateDataInPlace(data);
    expect(result.removed).toBe(0);
    expect(data.habits).toHaveLength(1);
    expect(data.habits[0].id).toBe('h1');
  });

  it('removes duplicate habits by normalized name', () => {
    const data = {
      habits: [
        { id: 'gym-1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'gym-2', name: 'gym', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1 },
        { id: 'gym-3', name: ' GYM ', color: '#fff', goal: 0, createdAt: '2026-01-03T00:00:00.000Z', archived: false, order: 2 },
        { id: 'run-1', name: 'Run', color: '#fff', goal: 0, createdAt: '2026-01-04T00:00:00.000Z', archived: false, order: 3 },
      ],
      checkIns: [],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },};
    const result = deduplicateDataInPlace(data);
    expect(result.removed).toBe(2);
    expect(data.habits).toHaveLength(2);
    // First by order wins (gym-1)
    expect(data.habits.find((h) => h.id === 'gym-1')).toBeDefined();
    expect(data.habits.find((h) => h.id === 'gym-2')).toBeUndefined();
    expect(data.habits.find((h) => h.id === 'gym-3')).toBeUndefined();
  });

  it('remaps check-ins from duplicate habit IDs to the surviving primary', () => {
    const data = {
      habits: [
        { id: 'gym-1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'gym-2', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1 },
        { id: 'run-1', name: 'Run', color: '#fff', goal: 0, createdAt: '2026-01-03T00:00:00.000Z', archived: false, order: 2 },
      ],
      checkIns: [
        { habitId: 'gym-2', date: '2026-06-15', completed: true },
        { habitId: 'gym-2', date: '2026-06-16', completed: false },
        { habitId: 'gym-1', date: '2026-06-14', completed: true },
        { habitId: 'run-1', date: '2026-06-15', completed: true },
      ],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },};
    const result = deduplicateDataInPlace(data);
    expect(result.removed).toBe(1);
    expect(result.remappedCheckIns).toBe(2);
    // All Gym check-ins should now point to gym-1
    const gymCheckIns = data.checkIns.filter((c) => c.habitId === 'gym-1');
    expect(gymCheckIns).toHaveLength(3);
    expect(data.checkIns.find((c) => c.date === '2026-06-15' && c.habitId === 'gym-1')).toBeDefined();
  });

  it('remaps notes from duplicate habit IDs to the surviving primary', () => {
    const data = {
      habits: [
        { id: 'h1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'h2', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1 },
      ],
      checkIns: [],
      notes: [
        { id: 'n1', habitId: 'h2', content: 'note on duplicate', createdAt: '2026-06-01' },
        { id: 'n2', habitId: 'h1', content: 'note on primary', createdAt: '2026-06-02' },
        { id: 'n3', habitId: 'orphan', content: 'orphan note', createdAt: '2026-06-03' },
      ],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },};
    const result = deduplicateDataInPlace(data);
    expect(result.remappedNotes).toBe(1);
    expect(result.orphanNotes).toBe(1);
    // n1 remapped to h1
    expect(data.notes.find((n) => n.id === 'n1')!.habitId).toBe('h1');
    // n3 kept but flagged as orphan
    expect(data.notes.find((n) => n.id === 'n3')).toBeDefined();
  });

  it('counts but keeps orphan check-ins referencing missing habits', () => {
    const data = {
      habits: [
        { id: 'h1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
      ],
      checkIns: [
        { habitId: 'h1', date: '2026-06-15', completed: true },
        { habitId: 'ghost-1', date: '2026-06-16', completed: true },
        { habitId: 'ghost-2', date: '2026-06-17', completed: false },
      ],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },};
    const result = deduplicateDataInPlace(data);
    expect(result.orphanCheckIns).toBe(2);
    // Orphans are preserved (not destroyed)
    expect(data.checkIns.find((c) => c.habitId === 'ghost-1')).toBeDefined();
    expect(data.checkIns.find((c) => c.habitId === 'ghost-2')).toBeDefined();
  });

  it('handles a realistic corrupt backup: 326 habits -> 9 survivors', () => {
    // Simulate the real-world corruption from the production backup file
    const names = ['Sprint', 'No PMO', 'Coffee Control', 'Fasting', 'Gym', 'Deload', 'Meditation', 'Training In The Rain', 'Saving Routine'];
    const habits: { id: string; name: string; color: string; goal: number; createdAt: string; archived: boolean; order: number }[] = [];
    let order = 0;
    for (const name of names) {
      const copies = (name === 'Sprint') ? 66 : (name === 'Deload' || name === 'Meditation' || name === 'Training In The Rain' || name === 'Saving Routine') ? 1 : 64;
      for (let i = 0; i < copies; i++) {
        habits.push({ id: `${name.toLowerCase().replace(/\s+/g, '-')}-${i}`, name, color: '#fff', goal: 0, createdAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`, archived: false, order: order++ });
      }
    }
    const data = { habits, checkIns: [], notes: [], chaosDimensions: [], achievementCategories: [], moods: {}, mantras: [], mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' }, skills: [], capacities: [], capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' } };
    expect(data.habits).toHaveLength(326);

    const result = deduplicateDataInPlace(data);
    expect(data.habits).toHaveLength(9);
    expect(result.removed).toBe(317);
    // Each name appears exactly once
    for (const name of names) {
      expect(data.habits.filter((h) => h.name === name)).toHaveLength(1);
    }
  });

  it('handles empty data without throwing', () => {
    const data = { habits: [], checkIns: [], notes: [], chaosDimensions: [], achievementCategories: [], moods: {}, mantras: [], mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' }, skills: [], capacities: [], capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' } };
    const result = deduplicateDataInPlace(data);
    expect(result.removed).toBe(0);
    expect(data.habits).toHaveLength(0);
  });

  it('clears stackParent links whose parent no longer exists (orphaned stacks)', () => {
    const data = {
      habits: [
        { id: 'h1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'h2', name: 'Meditation', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1, stackParent: 'ghost-parent', stackWhen: 'after' as const },
        { id: 'h3', name: 'Podcast', color: '#fff', goal: 0, createdAt: '2026-01-03T00:00:00.000Z', archived: false, order: 2 },
      ],
      checkIns: [],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },
    };
    deduplicateDataInPlace(data);
    // Orphaned link cleared so the child no longer silently vanishes from Stacks.
    expect(data.habits.find((h) => h.id === 'h2')!.stackParent).toBeUndefined();
    expect(data.habits.find((h) => h.id === 'h2')!.stackWhen).toBeUndefined();
  });

  it('preserves stackParent links that reference an existing habit', () => {
    const data = {
      habits: [
        { id: 'h1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'h2', name: 'Meditation', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1, stackParent: 'h1', stackWhen: 'after' as const },
      ],
      checkIns: [],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },
    };
    const result = deduplicateDataInPlace(data);
    expect(result.removed).toBe(0);
    expect(data.habits.find((h) => h.id === 'h2')!.stackParent).toBe('h1');
    expect(data.habits.find((h) => h.id === 'h2')!.stackWhen).toBe('after');
  });

  it('remaps stackParent to the surviving primary after dedupe merge', () => {
    const data = {
      habits: [
        { id: 'gym-1', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0 },
        { id: 'gym-2', name: 'Gym', color: '#fff', goal: 0, createdAt: '2026-01-02T00:00:00.000Z', archived: false, order: 1 },
        { id: 'c1', name: 'Stretch', color: '#fff', goal: 0, createdAt: '2026-01-03T00:00:00.000Z', archived: false, order: 2, stackParent: 'gym-2', stackWhen: 'after' as const },
      ],
      checkIns: [],
      notes: [],
      chaosDimensions: [], achievementCategories: [],
      mantras: [],
      moods: {},
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [], experiments: [], urges: [], customUrgeTypes: [], journalEntries: [], challenges: [], personas: [], levers: [], preferences: { darkMode: false, theme: '' },
    };
    const result = deduplicateDataInPlace(data);
    // gym-2 merged into gym-1; Stretch's stackParent should follow to gym-1.
    expect(data.habits.find((h) => h.id === 'c1')!.stackParent).toBe('gym-1');
    expect(result.removed).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================
// Mantras — fresh install & migration
// ============================================================
describe('Mantras in store', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('loads 60 default mantras on fresh install', () => {
    const mantras = getMantras();
    expect(mantras).toHaveLength(60);
    expect(mantras.every((m) => m.isDefault)).toBe(true);
    // All 6 domains have 10 mantras each
    const domains = [...new Set(mantras.map((m) => m.domain))];
    expect(domains).toHaveLength(6);
    for (const domain of domains) {
      expect(mantras.filter((m) => m.domain === domain)).toHaveLength(10);
    }
  });

  it('has default settings on fresh install', () => {
    const settings = getMantraSettings();
    expect(settings.morningEnabled).toBe(true);
    expect(settings.eveningEnabled).toBe(true);
    expect(settings.showOnEntry).toBe(true);
    expect(settings.morningTime).toBe('08:00');
    expect(settings.eveningTime).toBe('20:00');
    expect(settings.lastMorningDate).toBe('');
    expect(settings.lastEveningDate).toBe('');
    expect(settings.lastEntryDate).toBe('');
  });

  it('preserves user mantras across reloads', () => {
    addMantra('My custom mantra', 'life');
    // Force save before reloading
    flushSave();
    // Simulate reload by resetting store
    resetStore();
    const mantras = getMantras();
    const custom = mantras.filter((m) => !m.isDefault);
    expect(custom).toHaveLength(1);
    expect(custom[0].text).toBe('My custom mantra');
    expect(custom[0].domain).toBe('life');
  });

  it('does not allow deleting default mantras', () => {
    const mantras = getMantras();
    const defaultMantra = mantras.find((m) => m.isDefault);
    expect(defaultMantra).toBeDefined();
    deleteMantra(defaultMantra!.id);
    // Default mantra should still exist
    const after = getMantras();
    expect(after.find((m) => m.id === defaultMantra!.id)).toBeDefined();
  });

  it('allows deleting user-created mantras', () => {
    const mantra = addMantra('Delete me', 'health');
    expect(getMantras().find((m) => m.id === mantra.id)).toBeDefined();
    deleteMantra(mantra.id);
    expect(getMantras().find((m) => m.id === mantra.id)).toBeUndefined();
  });

  it('updates mantra settings correctly', () => {
    updateMantraSettings({ morningEnabled: false, morningTime: '07:30' });
    const settings = getMantraSettings();
    expect(settings.morningEnabled).toBe(false);
    expect(settings.morningTime).toBe('07:30');
    // Other settings unchanged
    expect(settings.eveningEnabled).toBe(true);
    expect(settings.eveningTime).toBe('20:00');
  });
});

// ============================================================
// Energy tracking (% 0-100)
// ============================================================
describe('Energy tracking', () => {
  it('stores a rounded 0-100 value per day and clears on null', () => {
    setEnergy('2026-07-01', 72.4);
    setEnergy('2026-07-02', 40);
    expect(getEnergy('2026-07-01')).toBe(72);
    expect(getEnergy('2026-07-02')).toBe(40);
    setEnergy('2026-07-01', null);
    expect(getEnergy('2026-07-01')).toBeUndefined();
  });

  it('clamps values outside 0-100', () => {
    setEnergy('2026-07-03', -5);
    setEnergy('2026-07-04', 250);
    expect(getEnergy('2026-07-03')).toBe(0);
    expect(getEnergy('2026-07-04')).toBe(100);
  });

  it('getMonthEnergies returns only the days of the requested month', () => {
    setEnergy('2026-06-30', 90);
    setEnergy('2026-07-01', 80);
    setEnergy('2026-07-31', 20);
    const map = getMonthEnergies(2026, 6); // July = month index 6
    expect(map.get(1)).toBe(80);
    expect(map.get(31)).toBe(20);
    expect(map.size).toBe(2);
    expect(map.get(30)).toBeUndefined();
  });

  it('getAverageEnergy averages the given days or all days', () => {
    setEnergy('2026-07-01', 100);
    setEnergy('2026-07-02', 50);
    setEnergy('2026-07-03', 75);
    expect(getAverageEnergy(['2026-07-01', '2026-07-02'])).toBe(75);
    expect(getAverageEnergy()).toBe(75);
    expect(getAverageEnergy(['2026-07-01', '2099-01-01'])).toBe(100);
    resetStore();
    expect(getAverageEnergy()).toBeNull();
  });

  it('survives a reload (persisted)', () => {
    setEnergy('2026-07-10', 65);
    flushSave();
    resetStore();
    expect(getEnergy('2026-07-10')).toBe(65);
  });

  it('sanitizes corrupt energy maps on load', () => {
    localStorage.setItem('lifetrack-data', JSON.stringify({
      habits: [],
      checkIns: [],
      notes: [],
      chaosDimensions: [],
      achievementCategories: [],
      mantras: [],
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [],
      moods: {},
      energies: { '2026-07-01': 80, '2026-07-02': -5, '2026-07-03': 200, '2026-07-04': 'high', 'not-a-date': 50 },
      experiments: [],
      urges: [],
      customUrgeTypes: [],
      journalEntries: [],
      journalThreads: [],
      challenges: [],
      personas: [],
      levers: [],
      patternTracks: [],
      reflections: [],
      preferences: { darkMode: false, theme: '' },
    }));
    resetStore();
    expect(getEnergy('2026-07-01')).toBe(80);
    expect(getEnergy('2026-07-02')).toBeUndefined();
    expect(getEnergy('2026-07-03')).toBeUndefined();
    expect(getEnergy('2026-07-04')).toBeUndefined();
    expect(getEnergy('not-a-date')).toBeUndefined();
  });
});

describe('Concentration tracking', () => {
  it('stores a rounded 0-100 value per day and clears on null', () => {
    setConcentration('2026-07-01', 88.6);
    setConcentration('2026-07-02', 40);
    expect(getConcentration('2026-07-01')).toBe(89);
    expect(getConcentration('2026-07-02')).toBe(40);
    setConcentration('2026-07-01', null);
    expect(getConcentration('2026-07-01')).toBeUndefined();
  });

  it('clamps values outside 0-100', () => {
    setConcentration('2026-07-03', -5);
    setConcentration('2026-07-04', 250);
    expect(getConcentration('2026-07-03')).toBe(0);
    expect(getConcentration('2026-07-04')).toBe(100);
  });

  it('getMonthConcentrations returns only the days of the requested month', () => {
    setConcentration('2026-06-30', 90);
    setConcentration('2026-07-01', 80);
    setConcentration('2026-07-31', 20);
    const map = getMonthConcentrations(2026, 6); // July = month index 6
    expect(map.get(1)).toBe(80);
    expect(map.get(31)).toBe(20);
    expect(map.size).toBe(2);
    expect(map.get(30)).toBeUndefined();
  });

  it('getAverageConcentration averages the given days or all days', () => {
    setConcentration('2026-07-01', 100);
    setConcentration('2026-07-02', 50);
    setConcentration('2026-07-03', 75);
    expect(getAverageConcentration(['2026-07-01', '2026-07-02'])).toBe(75);
    expect(getAverageConcentration()).toBe(75);
    resetStore();
    expect(getAverageConcentration()).toBeNull();
  });

  it('survives a reload (persisted)', () => {
    setConcentration('2026-07-10', 65);
    flushSave();
    resetStore();
    expect(getConcentration('2026-07-10')).toBe(65);
  });

  it('sanitizes corrupt concentration maps on load', () => {
    localStorage.setItem('lifetrack-data', JSON.stringify({
      habits: [],
      checkIns: [],
      notes: [],
      chaosDimensions: [],
      achievementCategories: [],
      mantras: [],
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [],
      moods: {},
      concentrations: { '2026-07-01': 80, '2026-07-02': -5, '2026-07-03': 200, '2026-07-04': 'high', 'not-a-date': 50 },
      experiments: [],
      urges: [],
      customUrgeTypes: [],
      journalEntries: [],
      journalThreads: [],
      challenges: [],
      personas: [],
      levers: [],
      patternTracks: [],
      reflections: [],
      preferences: { darkMode: false, theme: '' },
    }));
    resetStore();
    expect(getConcentration('2026-07-01')).toBe(80);
    expect(getConcentration('2026-07-02')).toBeUndefined();
    expect(getConcentration('2026-07-03')).toBeUndefined();
    expect(getConcentration('2026-07-04')).toBeUndefined();
    expect(getConcentration('not-a-date')).toBeUndefined();
  });
});

describe('Obsidian notes in store', () => {
  it('imports new notes and replaces duplicates by fileName', () => {
    const r1 = importObsidianNotes([
      { fileName: 'a.md', content: 'fatigue', importedAt: '2026-08-01T00:00:00Z' },
      { fileName: 'b.md', content: 'victoire', importedAt: '2026-08-01T00:00:00Z' },
    ]);
    expect(r1.added).toBe(2);
    expect(r1.replaced).toBe(0);

    const r2 = importObsidianNotes([
      { fileName: 'a.md', content: 'fatigue stress', importedAt: '2026-08-02T00:00:00Z' },
      { fileName: 'c.md', content: 'focus', importedAt: '2026-08-02T00:00:00Z' },
    ]);
    expect(r2.added).toBe(1);
    expect(r2.replaced).toBe(1);

    const notes = getObsidianNotes();
    expect(notes.length).toBe(3);
    expect(notes.find((n) => n.fileName === 'a.md')?.content).toBe('fatigue stress');
    expect(notes.find((n) => n.fileName === 'c.md')).toBeDefined();
  });

  it('skips notes already present with identical content', () => {
    importObsidianNotes([{ fileName: 'a.md', content: 'hello', importedAt: '2026-08-01T00:00:00Z' }]);
    const r = importObsidianNotes([{ fileName: 'a.md', content: 'hello', importedAt: '2026-08-01T00:00:00Z' }]);
    expect(r.added).toBe(0);
    expect(r.replaced).toBe(0);
  });

  it('removes and clears notes', () => {
    importObsidianNotes([
      { fileName: 'a.md', content: 'x', importedAt: '2026-08-01T00:00:00Z' },
      { fileName: 'b.md', content: 'y', importedAt: '2026-08-01T00:00:00Z' },
    ]);
    const id = getObsidianNotes()[0].id;
    removeObsidianNote(id);
    expect(getObsidianNotes().length).toBe(1);
    clearObsidianNotes();
    expect(getObsidianNotes()).toEqual([]);
  });

  it('sanitizes corrupt obsidianNotes on load and caps note size', () => {
    localStorage.setItem('lifetrack-data', JSON.stringify({
      habits: [],
      checkIns: [],
      notes: [],
      chaosDimensions: [],
      achievementCategories: [],
      mantras: [],
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [],
      moods: {},
      energies: {},
      experiments: [],
      urges: [],
      customUrgeTypes: [],
      journalEntries: [],
      journalThreads: [],
      challenges: [],
      personas: [],
      levers: [],
      patternTracks: [],
      reflections: [],
      preferences: { darkMode: false, theme: '' },
      obsidianNotes: [
        { id: 'n1', fileName: 'ok.md', content: 'valid'.repeat(50_000), importedAt: '2026-08-01T00:00:00Z' },
        { id: 'n2', fileName: 'bad-no-content.md', importedAt: '2026-08-01T00:00:00Z' },
        'not-an-object',
      ],
    }));
    resetStore();
    const notes = getObsidianNotes();
    expect(notes.length).toBe(1);
    expect(notes[0].id).toBe('n1');
    expect(notes[0].content.length).toBeLessThanOrEqual(200_000);
  });
});

describe('Missions in store', () => {
  it('adds, updates, archives and deletes missions', () => {
    const m = addMission({
      name: 'Sport dans le Bélier',
      habitIds: ['h1'],
      window: { kind: 'fixed', startDate: '2026-07-01', endDate: '2026-07-31' },
      quota: 10,
    });
    expect(m.id).toBeTruthy();
    expect(getMissions().length).toBe(1);

    updateMission(m.id, { quota: 12 });
    expect(getMissions()[0].quota).toBe(12);

    archiveMission(m.id);
    expect(getMissions()[0].archived).toBe(true);

    deleteMission(m.id);
    expect(getMissions().length).toBe(0);
  });

  it('persists missions through a reload', () => {
    addMission({
      name: 'Transit',
      habitIds: ['h2'],
      window: { kind: 'transit', body: 'mars', signIndex: 0, startDate: '2026-05-01', endDate: '2026-06-15' },
    });
    flushSave();
    resetStore();
    const missions = getMissions();
    expect(missions.length).toBe(1);
    expect(missions[0].window.kind).toBe('transit');
    if (missions[0].window.kind === 'transit') {
      expect(missions[0].window.body).toBe('mars');
    }
  });

  it('sanitizes corrupt missions on load', () => {
    localStorage.setItem('lifetrack-data', JSON.stringify({
      habits: [],
      checkIns: [],
      notes: [],
      chaosDimensions: [],
      achievementCategories: [],
      mantras: [],
      mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [],
      capacities: [],
      capacityRatings: [],
      moods: {},
      energies: {},
      experiments: [],
      urges: [],
      customUrgeTypes: [],
      journalEntries: [],
      journalThreads: [],
      challenges: [],
      personas: [],
      levers: [],
      patternTracks: [],
      reflections: [],
      preferences: { darkMode: false, theme: '' },
      missions: [
        { id: 'ok', name: 'Bonne mission', habitIds: ['h1'], window: { kind: 'fixed', startDate: '2026-07-01', endDate: '2026-07-31' }, quota: 5, createdAt: '2026-06-01T00:00:00Z' },
        { id: 'bad-window', name: 'Sans fenêtre', habitIds: [] },
        { id: 'bad-name', window: { kind: 'fixed', startDate: '2026-07-01', endDate: '2026-07-31' }, habitIds: [], createdAt: '2026-06-01T00:00:00Z' },
      ],
    }));
    resetStore();
    const missions = getMissions();
    expect(missions.length).toBe(1);
    expect(missions[0].id).toBe('ok');
    expect(missions[0].quota).toBe(5);
  });
});

describe('Knowledge engine defaults (zero-touch)', () => {
  it('defaults every automation switch to ON except opt-in ones', () => {
    resetStore();
    const prefs = getPreferences();
    expect(prefs.autoIngestEnabled).not.toBe(false);
    expect(prefs.autostartEnabled).not.toBe(false);
    expect(prefs.ingestAiEnabled).not.toBe(false);
    expect(prefs.knowledgeAutoSuggest).not.toBe(false);
    expect(prefs.missionAutoEnabled).not.toBe(false);
    // knowledgeAutoAdopt is opt-in (default OFF): never auto-create habits.
    expect(prefs.knowledgeAutoAdopt).not.toBe(true);
  });

  it('keeps explicit opt-outs when stored', () => {
    localStorage.setItem('lifetrack-data', JSON.stringify({
      habits: [], checkIns: [], notes: [], chaosDimensions: [], achievementCategories: [],
      mantras: [], mantraSettings: { morningEnabled: true, eveningEnabled: true, morningTime: '08:00', eveningTime: '20:00', showOnEntry: true, lastMorningDate: '', lastEveningDate: '', lastEntryDate: '' },
      skills: [], capacities: [], capacityRatings: [], moods: {}, experiments: [], urges: [],
      customUrgeTypes: [], journalEntries: [], journalThreads: [], challenges: [], personas: [],
      levers: [], patternTracks: [], reflections: [],
      preferences: { darkMode: false, theme: '', autoIngestEnabled: false, autostartEnabled: false, ingestAiEnabled: false, missionAutoEnabled: false, knowledgeAutoAdopt: false },
    }));
    resetStore();
    const prefs = getPreferences();
    expect(prefs.autoIngestEnabled).toBe(false);
    expect(prefs.autostartEnabled).toBe(false);
    expect(prefs.ingestAiEnabled).toBe(false);
    expect(prefs.missionAutoEnabled).toBe(false);
    expect(prefs.knowledgeAutoAdopt).toBe(false);
  });
});
