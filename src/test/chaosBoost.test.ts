// Chaos boosts : actions uniques qui soulagent une dimension 7 jours (Vitest).
import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetStore, getChaosDimensions, addChaosBoost, toggleChaosBoost,
  deleteChaosBoost, getChaosBoosts, boostReliefForDimension,
  computeChaosReport, addChaosTrigger, toggleChaosTrigger,
  flushSave, exportAllData, mergeImportedData,
} from '../store';
import { CHAOS_BOOST_RELIEF_DAYS } from '../types';

function daysAgoKey(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

beforeEach(() => { localStorage.clear(); resetStore(); });

describe('addChaosBoost', () => {
  it('crée un boost en attente sur une dimension connue', () => {
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15);
    expect(b).not.toBeNull();
    expect(b!.doneAt).toBeUndefined();
    expect(getChaosBoosts('selfesteem')).toHaveLength(1);
  });

  it('refuse dimension inconnue, label vide et relief nul', () => {
    expect(addChaosBoost('nope', 'X', 10)).toBeNull();
    expect(addChaosBoost('selfesteem', '   ', 10)).toBeNull();
    expect(addChaosBoost('selfesteem', 'X', 0)).toBeNull();
  });
});

describe('toggleChaosBoost + relief 7 jours', () => {
  it('cocher applique le relief, décocher l’annule', () => {
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15)!;
    expect(boostReliefForDimension('selfesteem')).toBe(0);
    expect(toggleChaosBoost(b.id)).toBe(true);
    expect(boostReliefForDimension('selfesteem')).toBe(15);
    expect(toggleChaosBoost(b.id)).toBe(true);
    expect(boostReliefForDimension('selfesteem')).toBe(0);
  });

  it('le relief expire après CHAOS_BOOST_RELIEF_DAYS', () => {
    expect(CHAOS_BOOST_RELIEF_DAYS).toBe(7);
    const b = addChaosBoost('selfesteem', 'Vieux boost', 20)!;
    toggleChaosBoost(b.id, daysAgoKey(6));
    expect(boostReliefForDimension('selfesteem')).toBe(20);
    toggleChaosBoost(b.id); // retour en attente
    toggleChaosBoost(b.id, daysAgoKey(7));
    expect(boostReliefForDimension('selfesteem')).toBe(0);
  });

  it('toggle/delete sur id inconnu = false', () => {
    expect(toggleChaosBoost('xxx')).toBe(false);
    expect(deleteChaosBoost('xxx')).toBe(false);
  });
});

describe('computeChaosReport avec boosts', () => {
  it('soustrait le relief du pct, plancher à 0', () => {
    getChaosDimensions(); // amorce les dimensions
    const t = addChaosTrigger('selfesteem', 'Se rabaisser', 10)!;
    toggleChaosTrigger('selfesteem', t.id); // violé → +10%
    let report = computeChaosReport().dimensions.find((d) => d.id === 'selfesteem')!;
    expect(report.pct).toBe(10);
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15)!;
    toggleChaosBoost(b.id);
    report = computeChaosReport().dimensions.find((d) => d.id === 'selfesteem')!;
    expect(report.reliefPct).toBe(15);
    expect(report.pct).toBe(0); // 10 − 15 plancher à 0
    expect(report.activeReliefs).toHaveLength(1);
  });

  it('expose les boosts en attente sans toucher au pct', () => {
    addChaosBoost('selfesteem', 'Bijou', 20);
    const report = computeChaosReport().dimensions.find((d) => d.id === 'selfesteem')!;
    expect(report.boosts).toHaveLength(1);
    expect(report.reliefPct).toBe(0);
  });
});

describe('persistance des boosts', () => {
  it('un boost ajouté puis coché survit à un redémarrage (reload localStorage)', () => {
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15)!;
    expect(b).toBeTruthy();
    toggleChaosBoost(b.id, '2026-12-20');
    flushSave();
    resetStore();
    const restored = getChaosBoosts('selfesteem');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({
      id: b.id,
      label: 'Acheter une veste',
      relief: 15,
      doneAt: '2026-12-20',
    });
  });

  it('un boost ajouté seul (sans habitude) est quand même sauvegardé', () => {
    getChaosDimensions();
    addChaosBoost('energy', 'Sieste 20 min', 10);
    flushSave();
    resetStore();
    expect(getChaosBoosts('energy').map((b) => b.label)).toEqual(['Sieste 20 min']);
  });

  it('mergeImportedData restaure les boosts absents (import/backup/réinstallation)', () => {
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15)!;
    toggleChaosBoost(b.id, '2026-12-20');
    const backup = exportAllData();
    localStorage.clear();
    resetStore();
    expect(getChaosBoosts()).toHaveLength(0);
    const result = mergeImportedData(backup);
    expect(result.miscRestored).toBeGreaterThanOrEqual(1);
    const restored = getChaosBoosts('selfesteem');
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ id: b.id, doneAt: '2026-12-20' });
  });
});

describe('refaire un boost expiré', () => {
  it('expiré → visible en historique → toggle le remet en attente', () => {
    const b = addChaosBoost('selfesteem', 'Acheter une veste', 15)!;
    toggleChaosBoost(b.id, daysAgoKey(10)); // fait il y a 10 jours = expiré
    let report = computeChaosReport().dimensions.find((d) => d.id === 'selfesteem')!;
    expect(report.activeReliefs).toHaveLength(0);
    expect(report.reliefPct).toBe(0);
    expect(report.pastBoosts.map((p) => p.id)).toEqual([b.id]);
    // Refaire sans réécrire : repasse en attente, même id/label/relief.
    expect(toggleChaosBoost(b.id)).toBe(true);
    report = computeChaosReport().dimensions.find((d) => d.id === 'selfesteem')!;
    expect(report.boosts.map((p) => p.id)).toEqual([b.id]);
    expect(report.pastBoosts).toHaveLength(0);
    expect(report.boosts[0]).toMatchObject({ label: 'Acheter une veste', relief: 15 });
  });
});
