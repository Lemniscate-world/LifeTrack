/**
 * Supplements module (v0.6.3) — intake tracking + observed effects.
 *
 * supplementEffectReport is the analytical core: for one supplement, compare
 * energy/mood/concentration on days TAKEN vs days NOT taken, inside the
 * observation window only (creation → today). Welch test (via
 * leverInsights.welchTwoSample) gives p + Cohen's d; under 3 values per side
 * the report flags needMoreData instead of pretending to conclude.
 * Store tests cover CRUD, the (supplement, date) toggle dedupe, sanitize
 * repair, and import/merge (the emotions-lesson: nothing survives without it).
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  resetStore,
  addSupplement,
  getSupplements,
  updateSupplement,
  deleteSupplement,
  toggleSupplementLog,
  isSupplementTaken,
  getSupplementLogs,
  exportAllData,
  setEnergy,
  setConcentration,
  setMood,
} from '../store';
import { supplementEffectReport, componentEffectReport, normalizeComponentName } from '../supplementEffects';
import type { Supplement, SupplementLog } from '../types';

beforeEach(() => { localStorage.clear(); resetStore(); });
afterEach(() => { vi.useRealTimers(); cleanup(); });

function dkey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Date key `ago` days before today (relative so tests never drift). */
function dayKeyAgo(ago: number): string {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return dkey(d);
}

function makeSupp(overrides: Partial<Supplement> = {}): Supplement {
  return {
    id: 's1',
    name: 'Magnésium B2',
    createdAt: new Date().toISOString(),
    archived: false,
    ...overrides,
  };
}

function makeLog(supplementId: string, ago: number): SupplementLog {
  return {
    id: `l-${supplementId}-${ago}`,
    supplementId,
    date: dayKeyAgo(ago),
    createdAt: new Date().toISOString(),
  };
}

// --- supplementEffectReport (pure) ------------------------------------------

describe('supplementEffectReport', () => {
  it('computes with/without means and a positive delta when taken days score higher', () => {
    // Created 20 days ago so the window covers taken (0-7) AND baseline (10-17).
    // Slight variance on both sides: a zero-variance Welch (se=0) is undefined.
    const logs: SupplementLog[] = [];
    const energies: Record<string, number> = {};
    for (let i = 0; i < 8; i++) {
      logs.push(makeLog('s1', i));
      energies[dayKeyAgo(i)] = 80 + (i % 3);       // ~80-82
      energies[dayKeyAgo(10 + i)] = 50 + (i % 3);  // ~50-52
    }
    const report = supplementEffectReport(
      makeSupp({ createdAt: new Date(Date.now() - 20 * 86400000).toISOString() }),
      logs,
      { energies },
      new Date(),
    );

    const energy = report.effects.find((e) => e.metric === 'energy')!;
    expect(energy.meanWith).toBeGreaterThan(80);
    expect(energy.meanWithout).toBeGreaterThan(50);
    expect(energy.meanWith - energy.meanWithout).toBeCloseTo(30, 5);
    expect(energy.delta).toBeCloseTo(30, 5);
    expect(energy.nWith).toBe(8);
    expect(energy.nWithout).toBe(8);
    expect(energy.significant).toBe(true);
    expect(report.daysTaken).toBe(8);
    expect(report.needMoreData).toBe(false);
  });

  it('excludes days BEFORE the supplement existed from the baseline', () => {
    // Energy 10 for 20 days before creation — must NOT count as "not taken".
    const energies: Record<string, number> = {};
    for (let i = 30; i > 5; i--) energies[dayKeyAgo(i)] = 10;
    for (let i = 0; i < 5; i++) energies[dayKeyAgo(i)] = 60; // taken days
    const logs = [0, 1, 2, 3, 4].map((i) => makeLog('s1', i));
    // Supplement created 6 days ago.
    const supp = makeSupp({ createdAt: new Date(Date.now() - 6 * 86400000).toISOString() });

    const report = supplementEffectReport(supp, logs, { energies }, new Date());
    const energy = report.effects.find((e) => e.metric === 'energy')!;
    // Without = days in window (6..today) that were not taken → only day-5 (energy 60? no: day-5 not in energies)
    // Window = [6 days ago … today] = 7 days. Taken = 5 (days 0-4). Not taken = days 5,6 → no energy values.
    expect(energy.nWith).toBe(5);
    expect(energy.nWithout).toBeLessThanOrEqual(2);
    expect(report.windowStart).toBe(dayKeyAgo(6));
  });

  it('flags needMoreData when fewer than 3 taken or not-taken days', () => {
    const logs = [makeLog('s1', 0)];
    const energies = { [dayKeyAgo(0)]: 70, [dayKeyAgo(1)]: 40, [dayKeyAgo(2)]: 45 };
    const report = supplementEffectReport(makeSupp(), logs, { energies }, new Date());
    expect(report.needMoreData).toBe(true);
    const energy = report.effects.find((e) => e.metric === 'energy')!;
    expect(energy.p).toBeNull(); // no Welch below the minimum
    expect(energy.significant).toBe(false);
  });

  it('converts mood ids to ordinal ranks (bad < amazing)', () => {
    // Created 9 days ago: window covers taken (0-3) + baseline (5-8).
    const logs = [0, 1, 2, 3].map((i) => makeLog('s1', i));
    const moods: Record<string, string> = {};
    for (let i = 0; i < 4; i++) {
      moods[dayKeyAgo(i)] = 'amazing';
      moods[dayKeyAgo(5 + i)] = 'bad';
    }
    const report = supplementEffectReport(
      makeSupp({ createdAt: new Date(Date.now() - 9 * 86400000).toISOString() }),
      logs,
      { moods },
      new Date(),
    );
    const mood = report.effects.find((e) => e.metric === 'mood')!;
    expect(mood.meanWith).toBe(8);
    expect(mood.meanWithout).toBe(1);
    expect(mood.delta).toBe(7);
  });

  it('handles an empty window (created today) without crashing', () => {
    const report = supplementEffectReport(makeSupp(), [], {}, new Date());
    expect(report.daysTracked).toBe(1);
    expect(report.daysTaken).toBe(0);
    expect(report.needMoreData).toBe(true);
    expect(report.effects).toHaveLength(3);
  });
});

// --- componentEffectReport (composed products, v0.6.3) -----------------------

describe('componentEffectReport', () => {
  it('aggregates a component across products (accent/case-insensitive) and flags overlap', () => {
    // Multi created 12 days ago (window = 13 days), taken on even days.
    const multi = makeSupp({
      id: 'multi',
      name: 'Multivitamine',
      createdAt: new Date(Date.now() - 12 * 86400000).toISOString(),
      components: [{ name: 'Magnésium', dose: '200 mg' }, { name: 'Zinc' }],
    });
    // Isolated magnesium, declared with a lowercase accent variant, taken on
    // odd days: the union of both sources is what "magnesium present" means.
    const isolated = makeSupp({
      id: 'mg',
      name: 'Magnésium B2',
      createdAt: new Date(Date.now() - 12 * 86400000).toISOString(),
      components: [{ name: 'magnésium' }],
    });
    const logs: SupplementLog[] = [];
    const energies: Record<string, number> = {};
    for (const i of [0, 2, 4, 6, 8, 10]) {        // multi days
      logs.push(makeLog('multi', i));
      energies[dayKeyAgo(i)] = 80 + (i % 3);
    }
    for (const i of [1, 3, 5]) {                  // isolated-only days
      logs.push(makeLog('mg', i));
      energies[dayKeyAgo(i)] = 80 + (i % 3);
    }
    for (const i of [7, 9, 11, 12]) energies[dayKeyAgo(i)] = 50 + (i % 3); // absent days

    const comps = componentEffectReport(multi, [multi, isolated], logs, { energies }, new Date());
    expect(comps.map((c) => c.label)).toEqual(['Magnésium', 'Zinc']);

    const mg = comps[0];
    expect(mg.component).toBe('magnesium');
    expect(mg.daysPresent).toBe(9); // union: multi {0,2,4,6,8,10} + isolated {1,3,5}
    expect(mg.sources).toEqual(['Multivitamine', 'Magnésium B2']);
    expect(mg.overlap).toBe(true);
    expect(mg.notMeasurable).toBe(false);
    const energy = mg.effects.find((e) => e.metric === 'energy')!;
    expect(energy.nWith).toBe(9);
    expect(energy.nWithout).toBe(4);
    expect(energy.delta).toBeGreaterThan(25);
    expect(energy.significant).toBe(true);

    // Zinc: single source, no overlap — but its "absent" days include the
    // isolated-magnesium days (high energy), so the delta shrinks, not 30.
    const zinc = comps[1];
    expect(zinc.sources).toEqual(['Multivitamine']);
    expect(zinc.overlap).toBe(false);
    expect(zinc.daysPresent).toBe(6);
  });

  it('flags notMeasurable for a daily multivitamin — zero contrast days, forever', () => {
    const multi = makeSupp({
      id: 'multi',
      name: 'Multivitamine',
      createdAt: new Date(Date.now() - 6 * 86400000).toISOString(), // window = 7 days
      components: [{ name: 'Vitamine D' }],
    });
    const logs: SupplementLog[] = [];
    const energies: Record<string, number> = {};
    for (let i = 0; i < 7; i++) {              // taken EVERY day
      logs.push(makeLog('multi', i));
      energies[dayKeyAgo(i)] = 70 + (i % 3);
    }
    const comps = componentEffectReport(multi, [multi], logs, { energies }, new Date());
    expect(comps).toHaveLength(1);
    const vd = comps[0];
    expect(vd.notMeasurable).toBe(true);
    expect(vd.daysPresent).toBe(7);
    expect(vd.daysTracked).toBe(7);
    expect(vd.overlap).toBe(false);
    const energy = vd.effects.find((e) => e.metric === 'energy')!;
    expect(energy.nWith).toBe(7);
    expect(energy.nWithout).toBe(0);
    expect(energy.p).toBeNull();
  });

  it('returns [] when the supplement declares no components', () => {
    const comps = componentEffectReport(makeSupp(), [makeSupp()], [], {}, new Date());
    expect(comps).toEqual([]);
  });

  it('normalizeComponentName folds accents, case and punctuation', () => {
    expect(normalizeComponentName('Magnésium B2')).toBe('magnesium b2');
    expect(normalizeComponentName('  OMEGA-3 ')).toBe('omega 3');
    expect(normalizeComponentName('Magnésium')).toBe(normalizeComponentName('magnésium'));
  });
});

// --- Store CRUD + toggle -----------------------------------------------------

describe('supplement store', () => {
  it('adds a supplement with dose and lists it sorted', () => {
    const s = addSupplement('Magnésium B2', '400 mg le matin');
    expect(s.id).toBeTruthy();
    const list = getSupplements();
    expect(list).toHaveLength(1);
    expect(list[0].dose).toBe('400 mg le matin');
    expect(list[0].archived).toBe(false);
  });

  it('rejects an empty name', () => {
    expect(() => addSupplement('   ')).toThrow();
  });

  it('toggle adds then removes the same (supplement, date) — one record per day', () => {
    const s = addSupplement('Vitamine D');
    expect(toggleSupplementLog(s.id, '2026-10-10')).toBe(true);
    expect(isSupplementTaken(s.id, '2026-10-10')).toBe(true);
    expect(getSupplementLogs(s.id)).toHaveLength(1);
    expect(toggleSupplementLog(s.id, '2026-10-10')).toBe(false);
    expect(isSupplementTaken(s.id, '2026-10-10')).toBe(false);
    expect(getSupplementLogs(s.id)).toHaveLength(0);
  });

  it('updates dose/name and clears dose with an empty string', () => {
    const s = addSupplement('Créatine');
    updateSupplement(s.id, { dose: '5 g' });
    expect(getSupplements()[0].dose).toBe('5 g');
    updateSupplement(s.id, { dose: '' });
    expect(getSupplementLogs); // sanity
    expect(getSupplements()[0].dose).toBeUndefined();
  });

  it('deleting a supplement removes its logs too', () => {
    const s = addSupplement('Caféine');
    toggleSupplementLog(s.id, '2026-10-01');
    toggleSupplementLog(s.id, '2026-10-02');
    deleteSupplement(s.id);
    expect(getSupplements()).toHaveLength(0);
    expect(getSupplementLogs()).toHaveLength(0);
  });

  it('persists supplements + logs through exportAllData', () => {
    const s = addSupplement('Zinc', '15 mg');
    toggleSupplementLog(s.id, '2026-10-05');
    const d = exportAllData();
    expect((d.supplements ?? []).some((x) => x.id === s.id)).toBe(true);
    expect((d.supplementLogs ?? []).some((l) => l.supplementId === s.id && l.date === '2026-10-05')).toBe(true);
  });

  it('wires daily scales: setEnergy/setConcentration/setMood feed the report', () => {
    const s = addSupplement('Ashwagandha');
    // 4 taken days (high) + 4 not-taken days (low)
    for (let i = 0; i < 4; i++) {
      toggleSupplementLog(s.id, dayKeyAgo(i));
      setEnergy(dayKeyAgo(i), 85);
      setConcentration(dayKeyAgo(i), 90);
      setMood(dayKeyAgo(i), 'great');
      setEnergy(dayKeyAgo(6 + i), 40);
      setConcentration(dayKeyAgo(6 + i), 35);
      setMood(dayKeyAgo(6 + i), 'bad');
    }
    const d = exportAllData();
    // Backdate creation so the window covers both the taken and baseline days
    // (supplementEffectReport is pure — it takes the object as given).
    const supp: Supplement = {
      ...(d.supplements ?? [])[0],
      createdAt: new Date(Date.now() - 10 * 86400000).toISOString(),
    };
    const logs = (d.supplementLogs ?? []).filter((l) => l.supplementId === supp.id);
    const report = supplementEffectReport(supp, logs, {
      energies: d.energies ?? {},
      moods: d.moods ?? {},
      concentrations: d.concentrations ?? {},
    }, new Date());
    expect(report.effects.find((e) => e.metric === 'energy')!.delta).toBeCloseTo(45, 5);
    expect(report.effects.find((e) => e.metric === 'concentration')!.delta).toBeCloseTo(55, 5);
    expect(report.effects.find((e) => e.metric === 'mood')!.delta).toBeGreaterThan(0);
  });

  it('stores a trimmed component list and drops empties (multivitamin)', () => {
    const s = addSupplement('Multivitamine', '1 cp', undefined, [
      { name: ' Magnésium ', dose: ' 200 mg ' },
      { name: '   ' },            // dropped
      { name: 'Zinc' },
    ]);
    expect(s.components).toEqual([
      { name: 'Magnésium', dose: '200 mg' },
      { name: 'Zinc' },
    ]);
  });

  it('keeps components absent when the list is empty or not an array', () => {
    const a = addSupplement('Simple', undefined, undefined, []);
    expect(a.components).toBeUndefined();
    const b = addSupplement('Simple 2', undefined, undefined, 'pas-un-tableau');
    expect(b.components).toBeUndefined();
  });

  it('replaces components via update and clears them with an empty list', () => {
    const s = addSupplement('Multi');
    updateSupplement(s.id, { components: [{ name: 'Zinc' }] });
    expect(getSupplements()[0].components).toEqual([{ name: 'Zinc' }]);
    updateSupplement(s.id, { components: [] });
    expect(getSupplements()[0].components).toBeUndefined();
  });
});

// --- Sanitize + import/merge (the emotions lesson) ---------------------------

describe('supplements persistence (sanitize + merge)', () => {
  it('drops malformed supplements/logs and dedupes (supplement, date) on load', async () => {
    const { mergeImportedData } = await import('../store');
    const d = exportAllData();
    d.supplements = [
      { id: 'ok', name: 'Magnésium', createdAt: new Date().toISOString(), archived: false },
      { id: '', name: 'bad — empty id', createdAt: new Date().toISOString() },        // dropped
      { id: 'x2', name: '', createdAt: new Date().toISOString() },                    // dropped (no name)
      'not-an-object',                                                                  // dropped
    ] as unknown as typeof d.supplements;
    d.supplementLogs = [
      { id: 'l1', supplementId: 'ok', date: '2026-10-01', createdAt: new Date().toISOString() },
      { id: 'l2', supplementId: 'ok', date: '2026-10-01', createdAt: new Date().toISOString() }, // dup date → dropped
      { id: 'l3', supplementId: 'ok', date: '2026-99-99', createdAt: new Date().toISOString() }, // invalid date → dropped
      { id: 'l4', supplementId: 'ghost', date: '2026-10-02', createdAt: new Date().toISOString() }, // orphan → dropped by merge (unknown id)
    ] as unknown as typeof d.supplementLogs;
    const result = mergeImportedData(d);
    expect(result.supplementsImported).toBe(1);
    expect(getSupplements().map((s) => s.id)).toEqual(['ok']);
    // l4 references 'ghost' which does not exist → not imported.
    expect(getSupplementLogs().map((l) => l.id)).toEqual(['l1']);
    expect(result.supplementLogsImported).toBe(1);
  });

  it('merge is idempotent — importing twice does not duplicate', async () => {
    const { mergeImportedData } = await import('../store');
    const payload = {
      ...exportAllData(),
      supplements: [{ id: 's9', name: 'Oméga-3', createdAt: new Date().toISOString(), archived: false }],
      supplementLogs: [{ id: 'l9', supplementId: 's9', date: '2026-10-03', createdAt: new Date().toISOString() }],
    };
    const first = mergeImportedData(payload);
    const second = mergeImportedData(payload);
    expect(first.supplementsImported).toBe(1);
    expect(second.supplementsImported).toBe(0);
    expect(getSupplements()).toHaveLength(1);
    expect(getSupplementLogs()).toHaveLength(1);
  });

  it('keeps components through merge (trims them, drops a malformed record)', async () => {
    const { mergeImportedData } = await import('../store');
    const d = exportAllData();
    d.supplements = [
      {
        id: 'multi', name: 'Multivitamine', createdAt: new Date().toISOString(), archived: false,
        components: [{ name: ' Magnésium ', dose: ' 200 mg ' }, { name: 'Zinc' }],
      },
      {
        id: 'bad', name: 'Compo cassée', createdAt: new Date().toISOString(), archived: false,
        components: 'pas-un-tableau', // malformed → the whole record is dropped
      },
    ] as unknown as typeof d.supplements;
    d.supplementLogs = [];
    const result = mergeImportedData(d);
    expect(result.supplementsImported).toBe(1);
    const multi = getSupplements().find((s) => s.id === 'multi');
    expect(multi?.components).toEqual([{ name: 'Magnésium', dose: '200 mg' }, { name: 'Zinc' }]);
    expect(getSupplements().some((s) => s.id === 'bad')).toBe(false);
  });
});

// --- View --------------------------------------------------------------------

describe('SupplementsView', () => {
  it('renders the today strip, toggles intake, and shows the effect card', async () => {
    const { default: SupplementsView } = await import('../SupplementsView');
    const s = addSupplement('Magnésium B2', '400 mg');

    render(<SupplementsView />);
    expect(screen.getByText('Magnésium B2')).toBeTruthy();
    expect(screen.getByText('400 mg')).toBeTruthy();

    // 30-day strip: one dot per day.
    const dots = document.querySelectorAll('.supp-dot');
    expect(dots).toHaveLength(30);

    // Toggle "taken today" → chip flips to active.
    const btn = screen.getByRole('button', { name: /pris aujourd/i });
    fireEvent.click(btn);
    expect(isSupplementTaken(s.id, dkey(new Date()))).toBe(true);
    expect(screen.getByRole('button', { name: /✓ pris aujourd/i })).toBeTruthy();

    // A supplement with enough data shows its effect rows.
    for (let i = 0; i < 4; i++) {
      toggleSupplementLog(s.id, dayKeyAgo(i));
      setEnergy(dayKeyAgo(i), 85);
      setEnergy(dayKeyAgo(6 + i), 40);
    }
    render(<SupplementsView />);
    expect(screen.getAllByText(/Énergie/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Humeur/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Concentration/).length).toBeGreaterThan(0);
  });

  it('adds a supplement from the form AND renders it immediately', async () => {
    const { default: SupplementsView } = await import('../SupplementsView');
    render(<SupplementsView />);
    fireEvent.change(screen.getByPlaceholderText(/Nom/), { target: { value: 'Créatine' } });
    fireEvent.change(screen.getByPlaceholderText(/Dose/), { target: { value: '5 g' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ Ajouter/ }));
    expect(getSupplements().map((x) => x.name)).toContain('Créatine');
    expect(getSupplements()[0].dose).toBe('5 g');
    // Regression guard: the list must re-render after a store notification
    // (a useMemo keyed on the setState setter never recomputes → empty list).
    expect(screen.getByText('Créatine')).toBeTruthy();
    expect(screen.getByText('5 g')).toBeTruthy();
    expect(document.querySelectorAll('.supp-dot').length).toBeGreaterThan(0);
    expect(document.querySelector('.supp-empty')).toBeNull();
  });

  it('edits the composition and renders component rows (multivitamin)', async () => {
    const { default: SupplementsView } = await import('../SupplementsView');
    addSupplement('Multivitamine', '1 cp', undefined, [{ name: 'Magnésium', dose: '200 mg' }]);

    render(<SupplementsView />);
    // Pre-declared component shows in the report's per-component section.
    expect(screen.getByText(/🧬 Magnésium/)).toBeTruthy();
    expect(screen.getByText(/présent \d+\/\d+ j/)).toBeTruthy();

    // Add a component through the per-card editor; store AND DOM update.
    fireEvent.change(screen.getByPlaceholderText(/Composant/), { target: { value: 'Zinc' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ ajouter/ }));
    const multi = getSupplements().find((x) => x.name === 'Multivitamine')!;
    expect(multi.components?.map((c) => c.name)).toEqual(['Magnésium', 'Zinc']);
    expect(screen.getByText(/🧬 Zinc/)).toBeTruthy();
  });
});
