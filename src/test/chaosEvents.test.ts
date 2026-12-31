import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetStore,
  getChaosDimensions,
  addChaosTrigger,
  deleteChaosTrigger,
  getRoutinesForTrigger,
  addRoutine,
  addChaosEvent,
  getChaosEvents,
  deleteChaosEvent,
  computeChaosReport,
  addEmotionalEvent,
  upsertEmotionalCheck,
  exportAllData,
} from '../store';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('deleteChaosTrigger (supprimer un principe)', () => {
  it('retire le principe et ses routines, sans toucher aux autres', () => {
    getChaosDimensions();
    const a = addChaosTrigger('selfesteem', 'Se rabaisser', 20)!;
    const b = addChaosTrigger('selfesteem', 'Tenir parole', 10)!;
    addRoutine({ triggerId: a.id, name: 'SOS', steps: [{ id: 's1', label: 'Respirer', order: 0 }] });
    addRoutine({ triggerId: b.id, name: 'Autre', steps: [] });
    expect(deleteChaosTrigger('selfesteem', a.id)).toBe(true);
    expect(deleteChaosTrigger('selfesteem', a.id)).toBe(false);
    const dim = getChaosDimensions().find((d) => d.id === 'selfesteem')!;
    expect(dim.triggers.map((t) => t.id)).toEqual([b.id]);
    expect(getRoutinesForTrigger(a.id)).toHaveLength(0);
    expect(getRoutinesForTrigger(b.id)).toHaveLength(1);
  });

  it('refuse dimension ou trigger inconnus', () => {
    expect(deleteChaosTrigger('nope', 'x')).toBe(false);
    expect(deleteChaosTrigger('selfesteem', 'x')).toBe(false);
  });
});

describe('chaos transient events + learned decay', () => {
  it('addChaosEvent valide et borne les entrées', () => {
    getChaosDimensions();
    expect(addChaosEvent('nope', 'X', 40)).toBeNull();
    expect(addChaosEvent('selfesteem', '   ', 40)).toBeNull();
    const e = addChaosEvent('selfesteem', '  Rejet amoureux  ', 140, '2026-01-03')!;
    expect(e).not.toBeNull();
    expect(e.label).toBe('Rejet amoureux');
    expect(e.impact).toBe(100);
    expect(getChaosEvents('selfesteem')).toHaveLength(1);
    expect(deleteChaosEvent(e.id)).toBe(true);
    expect(deleteChaosEvent(e.id)).toBe(false);
  });

  it('décroît exponentiellement avec la demi-vie littérature par défaut', () => {
    getChaosDimensions();
    addChaosEvent('selfesteem', 'Rejet amoureux', 40, '2026-01-03');
    const r = computeChaosReport(new Date(2026, 0, 5)); // 2 jours plus tard
    const dim = r.dimensions.find((d) => d.id === 'selfesteem')!;
    expect(r.eventHalfLifeLearned).toBe(false);
    expect(r.eventHalfLifeSource).toBe('prior');
    expect(r.eventHalfLifeDays).toBe(3);
    // 40 * 0.5^(2/3) ≈ 25.2
    expect(dim.events).toHaveLength(1);
    expect(dim.events[0].current).toBeCloseTo(25.2, 1);
    expect(dim.eventPct).toBe(Math.round(dim.events[0].current));
    expect(dim.pct).toBe(dim.eventPct);
  });

  it('s’éteint sous 1 % et disparaît du rapport actif', () => {
    getChaosDimensions();
    addChaosEvent('selfesteem', 'Vieux rejet', 20, '2026-01-01');
    const r = computeChaosReport(new Date(2026, 2, 1)); // ~59 jours plus tard
    const dim = r.dimensions.find((d) => d.id === 'selfesteem')!;
    expect(dim.events).toHaveLength(0);
    expect(dim.eventPct).toBe(0);
  });

  it('apprend la demi-vie depuis les check-ins émotionnels', () => {
    getChaosDimensions();
    const ev = addEmotionalEvent({
      title: 'Rejet', situation: 's', emotions: ['Tristesse'],
    });
    // Décroissance parfaite de demi-vie 2 jours : 1 + 9 * 0.5^(t/2)
    for (let d = 0; d <= 6; d++) {
      const date = `2026-01-0${d + 1}`;
      upsertEmotionalCheck(ev.id, date, 1 + 9 * Math.pow(0.5, d / 2));
    }
    addChaosEvent('selfesteem', 'Rejet amoureux', 40, '2026-01-07');
    const r = computeChaosReport(new Date(2026, 0, 9)); // 2 jours après
    expect(r.eventHalfLifeSource).toBe('personal');
    expect(r.eventHalfLifeLearned).toBe(true);
    expect(r.eventHalfLifeDays).toBeGreaterThanOrEqual(1.8);
    expect(r.eventHalfLifeDays).toBeLessThanOrEqual(2.2);
    const dim = r.dimensions.find((d) => d.id === 'selfesteem')!;
    expect(dim.events[0].current).toBeCloseTo(20, 0);
  });

  it('survit à l’export (sanitize/allowlist)', () => {
    getChaosDimensions();
    addChaosEvent('selfesteem', 'Rejet amoureux', 40, '2026-01-03');
    const exported = exportAllData();
    expect(exported.chaosEvents).toHaveLength(1);
    expect(exported.chaosEvents![0].label).toBe('Rejet amoureux');
  });
});
