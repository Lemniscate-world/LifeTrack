// Anti-doublons chaos : migration idempotente + dedupe par label (Vitest).
import { describe, it, expect, beforeEach } from 'vitest';
import {
  resetStore, getChaosDimensions, addChaosTrigger, deleteChaosTrigger,
  addRoutine, getRoutinesForTrigger, exportAllData, flushSave,
  normalizeTriggerLabel, dedupeChaosTriggers,
} from '../store';

beforeEach(() => { localStorage.clear(); resetStore(); });

describe('normalizeTriggerLabel', () => {
  it('ignore casse et espaces', () => {
    expect(normalizeTriggerLabel('  No   LLM ')).toBe('no llm');
  });
});

describe('migration Startup idempotente', () => {
  it('seed une fois avec un id fixe, jamais de doublon', () => {
    const first = getChaosDimensions().find((d) => d.id === 'startup')!;
    expect(first.triggers.filter((t) => normalizeTriggerLabel(t.label).includes('no llm'))).toHaveLength(1);
    expect(first.triggers[0].id).toBe('startup-no-llm-55');
    const second = getChaosDimensions().find((d) => d.id === 'startup')!;
    expect(second.triggers.filter((t) => normalizeTriggerLabel(t.label).includes('no llm'))).toHaveLength(1);
  });

  it('nettoie un doublon legacy (meme label, id different)', () => {
    const dims = getChaosDimensions();
    const startup = dims.find((d) => d.id === 'startup')!;
    startup.triggers.push({ id: 'vieux-id-aleatoire', label: 'no llm OR MODELS with 55+ intelligence', weight: 75, active: true });
    const cleaned = getChaosDimensions().find((d) => d.id === 'startup')!;
    expect(cleaned.triggers.filter((t) => normalizeTriggerLabel(t.label).includes('no llm'))).toHaveLength(1);
  });
});

describe('suppression des principes seedés (jamais ressuscités)', () => {
  it('supprimer "Pas de café après 14h" le retire définitivement', () => {
    const before = getChaosDimensions().find((d) => d.id === 'energy')!;
    const coffee = before.triggers.find((t) => t.label === 'Pas de café après 14h')!;
    expect(coffee).toBeTruthy();
    addRoutine({ triggerId: coffee.id, name: 'Rituel café', steps: [] });
    expect(deleteChaosTrigger('energy', coffee.id)).toBe(true);
    // Plusieurs lectures : le seed ne doit jamais revenir.
    expect(getChaosDimensions().find((d) => d.id === 'energy')!.triggers.some((t) => t.id === coffee.id)).toBe(false);
    expect(getChaosDimensions().find((d) => d.id === 'energy')!.triggers.some((t) => t.label === 'Pas de café après 14h')).toBe(false);
    expect(getRoutinesForTrigger(coffee.id)).toHaveLength(0);
  });

  it('un principe seedé supprimé reste supprimé après export/import', () => {
    const startup = getChaosDimensions().find((d) => d.id === 'startup')!;
    const seed = startup.triggers.find((t) => t.id === 'startup-no-llm-55')!;
    expect(deleteChaosTrigger('startup', seed.id)).toBe(true);
    const exported = exportAllData();
    expect(exported.preferences.principleSeedsSeeded).toBe(true);
    expect(exported.chaosDimensions!.find((d) => d.id === 'startup')!.triggers.some((t) => t.id === seed.id)).toBe(false);
    // Reload from persisted storage (simule un redémarrage de l'app).
    flushSave();
    resetStore();
    expect(getChaosDimensions().find((d) => d.id === 'startup')!.triggers.some((t) => t.id === seed.id)).toBe(false);
  });
});

describe('addChaosTrigger', () => {
  it('refuse un doublon de label et retourne existant', () => {
    getChaosDimensions(); // amorce les dimensions par defaut comme l'UI
    const a = addChaosTrigger('social', 'Ne pas scroller', 20)!;
    const b = addChaosTrigger('social', '  NE PAS   scroller ', 50)!;
    expect(b.id).toBe(a.id);
    const dims = getChaosDimensions().find((d) => d.id === 'social')!;
    expect(dims.triggers.filter((t) => normalizeTriggerLabel(t.label) === 'ne pas scroller')).toHaveLength(1);
  });

  it('accepte un label different', () => {
    getChaosDimensions(); // amorce les dimensions par defaut comme l'UI
    addChaosTrigger('social', 'Ne pas scroller', 20);
    addChaosTrigger('social', 'Appeler maman', 10);
    expect(getChaosDimensions().find((d) => d.id === 'social')!.triggers).toHaveLength(2);
  });
});

describe('dedupeChaosTriggers', () => {
  it('garde le premier et preserve le reste', () => {
    const out = dedupeChaosTriggers([
      { id: 'a', label: 'X' },
      { id: 'b', label: 'x ' },
      { id: 'c', label: 'Y' },
    ]);
    expect(out.map((t) => t.id)).toEqual(['a', 'c']);
  });
});
