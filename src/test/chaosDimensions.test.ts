import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  resetStore,
  exportAllData,
  restoreUpgradeBackup,
  getChaosDimensions,
  addChaosDimension,
  renameChaosDimension,
  removeChaosDimension,
  restoreChaosDimension,
  getHiddenChaosDimensions,
  addChaosTrigger,
  getRoutinesForTrigger,
  addRoutine,
  addChaosBoost,
  addChaosEvent,
  getChaosEventMemory,
  deleteChaosEventMemory,
  deleteChaosEvent,
  getChaosEvents,
} from '../store';

const TEST_KEY = 'lifetrack-upgrade-backup-2099-05-05T00-00';

function seedUpgradeBackup(d: unknown): void {
  localStorage.setItem(TEST_KEY, JSON.stringify({ v: 1, d, h: 'test' }));
}

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

afterEach(() => {
  localStorage.removeItem(TEST_KEY);
});

describe('dimensions Chaos modifiables', () => {
  it('renomme une dimension par défaut et un doublon est refusé', () => {
    getChaosDimensions();
    expect(renameChaosDimension('emotional', '  Émotions & humeur  ')).toBe(true);
    expect(getChaosDimensions().find((d) => d.id === 'emotional')!.name).toBe('Émotions & humeur');
    // doublon (ou casse différente) refusé
    expect(renameChaosDimension('social', 'émotions & humeur')).toBe(false);
    expect(renameChaosDimension('emotional', '   ')).toBe(false);
    expect(renameChaosDimension('nope', 'X')).toBe(false);
  });

  it('ajoute, renomme et supprime une dimension personnalisée avec son contenu', () => {
    getChaosDimensions();
    const custom = addChaosDimension('Créativité')!;
    expect(custom).not.toBeNull();
    expect(custom.id.startsWith('custom-')).toBe(true);
    expect(addChaosDimension('Créativité')).toBeNull();
    expect(addChaosDimension('   ')).toBeNull();
    expect(getChaosDimensions().some((d) => d.id === custom.id)).toBe(true);
    expect(renameChaosDimension(custom.id, 'Création')).toBe(true);
    expect(getChaosDimensions().find((d) => d.id === custom.id)!.name).toBe('Création');

    const trigger = addChaosTrigger(custom.id, 'Ne pas écrire', 30)!;
    addRoutine({ triggerId: trigger.id, name: 'Rituel', steps: [] });
    addChaosBoost(custom.id, 'Session de dessin', 20);
    addChaosEvent(custom.id, 'Rejet créatif', 40, '2026-01-05');
    expect(removeChaosDimension(custom.id)).toBe(true);
    expect(getChaosDimensions().some((d) => d.id === custom.id)).toBe(false);
    expect(getRoutinesForTrigger(trigger.id)).toHaveLength(0);
    const data = exportAllData();
    expect(data.chaosBoosts?.some((b) => b.dimensionId === custom.id)).toBe(false);
    expect(data.chaosEvents?.some((e) => e.dimensionId === custom.id)).toBe(false);
  });

  it('masque une dimension par défaut puis la restaure', () => {
    getChaosDimensions();
    expect(removeChaosDimension('financial')).toBe(true);
    expect(getChaosDimensions().some((d) => d.id === 'financial')).toBe(false);
    expect(getHiddenChaosDimensions().map((d) => d.id)).toEqual(['financial']);
    expect(restoreChaosDimension('financial')).toBe(true);
    expect(restoreChaosDimension('financial')).toBe(false);
    expect(getChaosDimensions().some((d) => d.id === 'financial')).toBe(true);
    expect(getHiddenChaosDimensions()).toHaveLength(0);
  });

  it('survit au sanitize/restore : nom personnalisé et dimensions masquées', () => {
    seedUpgradeBackup({
      chaosDimensions: [{ id: 'emotional', name: 'Émotions', triggers: [] }],
      preferences: { darkMode: false, theme: '', hiddenChaosDimensionIds: ['financial'] },
      habits: [],
      checkIns: [],
    });
    expect(restoreUpgradeBackup(TEST_KEY)).toBe(true);
    const dims = getChaosDimensions();
    expect(dims.find((d) => d.id === 'emotional')!.name).toBe('Émotions');
    expect(dims.some((d) => d.id === 'financial')).toBe(false);
    expect(getHiddenChaosDimensions().map((d) => d.id)).toEqual(['financial']);
  });
});

describe('mémoire des événements passagers', () => {
  it('enregistre les événements réutilisables et incrémente les usages', () => {
    getChaosDimensions();
    addChaosEvent('emotional', 'Rejet amoureux', 40, '2026-01-05');
    addChaosEvent('social', '  rejet amoureux ', 60, '2026-01-08');
    const memory = getChaosEventMemory();
    expect(memory).toHaveLength(1);
    expect(memory[0].label).toBe('rejet amoureux');
    expect(memory[0].impact).toBe(60);
    expect(memory[0].uses).toBe(2);
    // supprimer l'événement actif ne supprime pas la mémoire
    const ev = getChaosEvents()[0];
    deleteChaosEvent(ev.id);
    expect(getChaosEventMemory()).toHaveLength(1);
    expect(deleteChaosEventMemory(memory[0].id)).toBe(true);
    expect(deleteChaosEventMemory(memory[0].id)).toBe(false);
    expect(getChaosEventMemory()).toHaveLength(0);
  });

  it('backfill la mémoire depuis les événements existants (ancienne donnée)', () => {
    seedUpgradeBackup({
      chaosDimensions: [{ id: 'emotional', name: 'Emotional', triggers: [] }],
      chaosEvents: [
        { id: 'e1', dimensionId: 'emotional', label: 'Rejet amoureux', impact: 40, date: '2026-01-01', createdAt: '2026-01-01T10:00:00.000Z' },
        { id: 'e2', dimensionId: 'emotional', label: 'Rejet amoureux', impact: 55, date: '2026-01-03', createdAt: '2026-01-03T10:00:00.000Z' },
      ],
      habits: [],
      checkIns: [],
    });
    expect(restoreUpgradeBackup(TEST_KEY)).toBe(true);
    const memory = getChaosEventMemory();
    expect(memory).toHaveLength(1);
    expect(memory[0]).toMatchObject({ label: 'Rejet amoureux', impact: 55, uses: 2 });
    expect(exportAllData().chaosEventMemory).toHaveLength(1);
  });
});
