import { describe, it, expect, beforeEach } from 'vitest';
import type { CheckIn, Habit } from '../types';
import { computeJitaiSuggestion } from '../jitai';
import { findRecoveryItems, recoveryHeadline, recoveryMessage } from '../recovery';
import { computeHabitFormation, computeWeeklyFeedback } from '../habitFormation';
import { evaluateNOf1, nOf1Window } from '../nOf1';
import { summarizePrivateChecks } from '../privateCheck';
import { EVIDENCE_PAPERS } from '../evidence';
import {
  resetStore, addHabit, updateHabit, getHabits, exportAllData,
  addPrivateCheck, getPrivateChecks, deletePrivateCheck, addEmotionalEvent,
  getEmotionalEvents, addChaosEvent, computeChaosReport,
} from '../store';

function habit(partial: Partial<Habit> & { id: string; name: string }): Habit {
  return {
    color: '#0e7490', goal: 0, createdAt: '2026-01-01T00:00:00.000Z', archived: false, order: 0,
    ...partial,
  };
}

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('evidence registry', () => {
  it('contient 28 papiers vérifiés avec DOI uniques et application produit', () => {
    expect(EVIDENCE_PAPERS).toHaveLength(28);
    const dois = new Set(EVIDENCE_PAPERS.map((p) => p.doi));
    expect(dois.size).toBe(28);
    for (const p of EVIDENCE_PAPERS) {
      expect(p.doi).toMatch(/^10\./);
      expect(p.application.length).toBeGreaterThan(10);
      expect(p.finding.length).toBeGreaterThan(10);
      expect(p.authors.length).toBeGreaterThan(2);
    }
  });
});

describe('JITAI (Nahum-Shani 2018)', () => {
  it('ne propose rien avant midi', () => {
    const target = habit({ id: 't', name: 'No PMO', successPredictors: ['g'] });
    const gym = habit({ id: 'g', name: 'GYM' });
    expect(computeJitaiSuggestion([target, gym], [], new Date(2026, 0, 5, 9))).toBeNull();
  });

  it('protect : signale le prédicteur manquant et cible l’action', () => {
    const target = habit({ id: 't', name: 'No PMO', successPredictors: ['g'] });
    const gym = habit({ id: 'g', name: 'GYM' });
    const sug = computeJitaiSuggestion([target, gym], [], new Date(2026, 0, 5, 18))!;
    expect(sug).not.toBeNull();
    expect(sug.kind).toBe('protect');
    expect(sug.missing).toEqual(['GYM']);
    expect(sug.action).toMatchObject({ kind: 'habit', habitId: 'g' });
    expect(sug.body).toContain('10 min de mouvement');
    expect(sug.evidenceIds).toContain('linke-2015');
  });

  it('support : tous les prédicteurs sont done → pousse la cible', () => {
    const target = habit({ id: 't', name: 'No PMO', successPredictors: ['g'], ifThen: [{ cue: 'soir', action: 'je vais marcher' }] });
    const gym = habit({ id: 'g', name: 'GYM' });
    const checkIns: CheckIn[] = [{ habitId: 'g', date: '2026-01-05', completed: true }];
    const sug = computeJitaiSuggestion([target, gym], checkIns, new Date(2026, 0, 5, 18))!;
    expect(sug.kind).toBe('support');
    expect(sug.action).toMatchObject({ kind: 'habit', habitId: 't' });
    expect(sug.body).toContain('je vais marcher');
  });

  it('silence quand la cible est déjà faite aujourd’hui', () => {
    const target = habit({ id: 't', name: 'No PMO', successPredictors: ['g'] });
    const gym = habit({ id: 'g', name: 'GYM' });
    const checkIns: CheckIn[] = [{ habitId: 't', date: '2026-01-05', completed: true }];
    expect(computeJitaiSuggestion([target, gym], checkIns, new Date(2026, 0, 5, 18))).toBeNull();
  });
});

describe('recovery compatissante (Lally / Wohl / Neff)', () => {
  const now = new Date(2026, 0, 10);

  it('détecte une habitude manquée hier et encore non cochée aujourd’hui', () => {
    const h = habit({ id: 'h', name: 'Méditation', createdAt: '2026-01-01T00:00:00.000Z', subHabits: [{ id: 's', label: '2 min', order: 0 }] });
    const cis: CheckIn[] = [{ habitId: 'h', date: '2026-01-08', completed: true }];
    const items = findRecoveryItems([h], cis, now);
    expect(items).toHaveLength(1);
    expect(items[0].softSubId).toBe('s');
    expect(recoveryHeadline(items)).toContain('Méditation');
    expect(recoveryMessage(items[0])).toContain('2 min');
  });

  it('exclut les habitudes faites aujourd’hui, jamais commencées ou trop anciennes', () => {
    const doneToday = habit({ id: 'a', name: 'A' });
    const never = habit({ id: 'b', name: 'B' });
    const old = habit({ id: 'c', name: 'C' });
    const cis: CheckIn[] = [
      { habitId: 'a', date: '2026-01-08', completed: true },
      { habitId: 'a', date: '2026-01-10', completed: true },
      { habitId: 'c', date: '2025-12-20', completed: true },
    ];
    expect(findRecoveryItems([doneToday, never, old], cis, now)).toHaveLength(0);
  });
});

describe('formation & feedback hebdo', () => {
  it('compte les répétitions (pas les séries) et la progression vers 66', () => {
    const h = habit({ id: 'h', name: 'Écrire', createdAt: '2026-01-07T00:00:00.000Z' });
    const cis: CheckIn[] = [
      { habitId: 'h', date: '2026-01-08', completed: true },
      { habitId: 'h', date: '2026-01-10', completed: true },
    ];
    const f = computeHabitFormation([h], cis, new Date(2026, 0, 10));
    expect(f).toHaveLength(1);
    expect(f[0].repetitions).toBe(2);
    expect(f[0].daysSinceStart).toBe(4);
    expect(f[0].stage).toBe('starting');
    expect(f[0].pctToMedian).toBe(Math.round((2 / 66) * 100));
  });

  it('feedback 7 jours vs 7 précédents', () => {
    const h = habit({ id: 'h', name: 'Marche' });
    const cis: CheckIn[] = [
      { habitId: 'h', date: '2026-01-01', completed: true },
      { habitId: 'h', date: '2026-01-08', completed: true },
      { habitId: 'h', date: '2026-01-09', completed: true },
    ];
    const w = computeWeeklyFeedback([h], cis, new Date(2026, 0, 10));
    expect(w[0].doneLast7).toBe(2);
    expect(w[0].donePrev7).toBe(1);
    expect(w[0].delta).toBe(1);
    expect(w[0].message).toContain('+1');
  });
});

describe('N-of-1 (Lillie 2011)', () => {
  it('fenêtre et verdict automatique sur critère prédéfini', () => {
    const win = nOf1Window(new Date(2026, 0, 1), 7);
    expect(win).toEqual({ startDate: '2026-01-01', endDate: '2026-01-07' });
    const exp = {
      id: 'e', title: 'Test', hypothesis: 'H', startDate: win.startDate, endDate: win.endDate,
      linkedHabits: ['h'], linkedMetrics: ['mood'], status: 'active' as const, conclusion: '',
      createdAt: '2026-01-01T00:00:00.000Z', targetRate: 50, successCriterion: '≥ 50 %',
    };
    const cis: CheckIn[] = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05']
      .map((date) => ({ habitId: 'h', date, completed: true }));
    const running = evaluateNOf1(exp, [habit({ id: 'h', name: 'H' })], cis, new Date(2026, 0, 4));
    expect(running.verdict).toBe('running');
    expect(running.elapsedDays).toBe(4);
    const done = evaluateNOf1(exp, [habit({ id: 'h', name: 'H' })], cis, new Date(2026, 0, 8));
    expect(done.due).toBe(true);
    expect(done.verdict).toBe('reached');
    expect(done.rate).toBeCloseTo(57.1, 1);
    expect(done.autoConclusion).toContain('Critère atteint');
  });
});

describe('boussole privée (Bőthe / Kraus)', () => {
  it('résume sans diagnostic et détecte une amélioration', () => {
    const base = { id: '1', date: '2026-01-01', createdAt: 'x' };
    const bad = { ...base, control: 2, priority: 4, conflict: 4, relapse: 4, distress: 4, functioning: 4 };
    const better = { ...base, id: '2', date: '2026-01-02', control: 4, priority: 2, conflict: 2, relapse: 2, distress: 2, functioning: 2 };
    const s0 = summarizePrivateChecks([]);
    expect(s0.count).toBe(0);
    const s1 = summarizePrivateChecks([bad]);
    expect(s1.message).toContain('sans jugement');
    const s2 = summarizePrivateChecks([bad, better]);
    expect(s2.trend).toBe('improving');
  });
});

describe('WOOP / contexte / privateChecks dans le store', () => {
  it('nettoie et persiste contextCue + WOOP, rejette les WOOP incomplets', () => {
    const h = addHabit('Lecture');
    updateHabit(h.id, {
      contextCue: '  après le café  ',
      woop: { wish: 'lire', outcome: 'être calme', obstacle: 'téléphone', cue: 'café', action: 'je prends le livre' },
    });
    let saved = getHabits().find((x) => x.id === h.id)!;
    expect(saved.contextCue).toBe('après le café');
    expect(saved.woop).toMatchObject({ cue: 'café', action: 'je prends le livre' });
    updateHabit(h.id, { woop: { wish: 'x', outcome: '', obstacle: '', cue: '', action: '' } });
    saved = getHabits().find((x) => x.id === h.id)!;
    expect(saved.woop).toBeUndefined();
    expect(exportAllData().habits.find((x) => x.id === h.id)!.contextCue).toBe('après le café');
  });

  it('privateChecks : clamp 1-5, un seul bilan par jour, suppression', () => {
    const a = addPrivateCheck({ date: '2026-01-05', control: 9, priority: -2, conflict: 3, relapse: 3, distress: 3, functioning: 3 });
    expect(a.control).toBe(5);
    expect(a.priority).toBe(1);
    const b = addPrivateCheck({ date: '2026-01-05', control: 2, priority: 2, conflict: 2, relapse: 2, distress: 2, functioning: 2 });
    expect(b.id).toBe(a.id);
    expect(getPrivateChecks()).toHaveLength(1);
    expect(getPrivateChecks()[0].control).toBe(2);
    expect(deletePrivateCheck(a.id)).toBe(true);
    expect(deletePrivateCheck(a.id)).toBe(false);
  });

  it('les événements chaos et check-ins émotionnels restent cohérents', () => {
    const ev = addEmotionalEvent({ title: 'Rejet', situation: 's', emotions: ['Tristesse'] });
    expect(ev.id).toBeTruthy();
    addChaosEvent('selfesteem', 'Rejet amoureux', 40, '2026-01-03');
    const r = computeChaosReport(new Date(2026, 0, 5));
    expect(r.dimensions.find((d) => d.id === 'selfesteem')!.events).toHaveLength(1);
    expect(getEmotionalEvents()).toHaveLength(1);
  });
});
