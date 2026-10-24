// src/SupplementsView.tsx
// 💊 Supplements: track a substance (magnesium, vit D, caffeine…) + its dose,
// tick the days you take it, and see its OBSERVED effect on the daily scales
// (energy, mood, concentration): days with vs days without — Welch test,
// Cohen's d, honest "too early" flags. Complements (and never mixes with) the
// habits grid: a take is not a performance, so there is no goal/streak here.
// Self-contained: subscribes to the store, owns its own form state.

import { useState, useEffect, useMemo } from 'react';
import type { FormEvent } from 'react';
import {
  getSupplements,
  addSupplement,
  updateSupplement,
  deleteSupplement,
  getSupplementLogs,
  toggleSupplementLog,
  exportAllData,
  subscribe,
} from './store';
import { supplementEffectReport, componentEffectReport } from './supplementEffects';
import type { EffectMetric, MetricEffect, SupplementEffectReport, ComponentEffect } from './supplementEffects';
import type { Supplement, SupplementLog } from './types';
import { shiftDateKey, toDateKey } from './dates';

const STRIP_DAYS = 30;

const METRIC_LABELS: Record<EffectMetric, string> = {
  energy: '⚡ Énergie',
  mood: '😊 Humeur',
  concentration: '🎯 Concentration',
};

/** Signed delta with a decimal, prefixed by + or − (true minus sign). */
function fmtDelta(delta: number): string {
  const sign = delta >= 0 ? '+' : '−';
  return `${sign}${Math.abs(delta).toFixed(1)}`;
}

/** One component's report line: presence, overlap warning, honest verdicts. */
function ComponentRow({ ce, productName }: { ce: ComponentEffect; productName: string }) {
  const others = ce.sources.filter((s) => s !== productName);
  return (
    <div className="supp-comp-row">
      <span className="supp-comp-name">🧬 {ce.label}</span>
      <span className="supp-comp-presence">
        présent {ce.daysPresent}/{ce.daysTracked} j
      </span>
      {ce.overlap && (
        <span className="supp-comp-overlap" title={`Aussi présent dans : ${others.join(', ')}`}>
          ⚠ dans {ce.sources.length} produits — effets non attribuables à chacun
        </span>
      )}
      {ce.notMeasurable ? (
        <span className="supp-comp-note">
          non mesurable — présent chaque jour, aucun contre-jour (saute la multivitamine de temps en temps)
        </span>
      ) : (
        <span className="supp-comp-deltas">
          {ce.effects.map((e) => {
            const tooFew = e.nWith < 3 || e.nWithout < 3;
            return (
              <span
                key={e.metric}
                className="supp-comp-delta"
                title={tooFew
                  ? `${METRIC_LABELS[e.metric]} — trop tôt (n=${e.nWith}/${e.nWithout})`
                  : `${METRIC_LABELS[e.metric]} — pris ${e.meanWith.toFixed(1)} vs absent ${e.meanWithout.toFixed(1)} · n=${e.nWith}/${e.nWithout}${e.p !== null ? ` · p=${e.p.toFixed(3)}` : ''}`}
              >
                {METRIC_LABELS[e.metric].split(' ')[0]}{' '}
                {tooFew ? 'trop tôt' : fmtDelta(e.delta)}
              </span>
            );
          })}
        </span>
      )}
    </div>
  );
}

/** Per-card composition editor: add/remove declared components (multivitamin). */
function CompositionEditor({ supp }: { supp: Supplement }) {
  const [cname, setCname] = useState('');
  const [cdose, setCdose] = useState('');
  const components = supp.components ?? [];

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = cname.trim();
    if (!n) return;
    updateSupplement(supp.id, {
      components: [...components, { name: n, ...(cdose.trim() ? { dose: cdose.trim() } : {}) }],
    });
    setCname('');
    setCdose('');
  };

  const remove = (idx: number) => {
    updateSupplement(supp.id, { components: components.filter((_, i) => i !== idx) });
  };

  return (
    <details className="supp-compo">
      <summary>
        🧬 Composition{components.length ? ` (${components.length})` : ' — pour les multivitamines'}
      </summary>
      {components.length > 0 && (
        <ul className="supp-compo-list">
          {components.map((c, i) => (
            <li key={`${c.name}-${i}`}>
              <span className="supp-compo-name">{c.name}</span>
              {c.dose && <span className="supp-compo-dose">{c.dose}</span>}
              <button
                type="button"
                className="supp-mini-btn danger"
                onClick={() => remove(i)}
                title="Retirer ce composant"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="supp-compo-form" onSubmit={add}>
        <input
          className="supp-input"
          value={cname}
          onChange={(e) => setCname(e.target.value)}
          placeholder="Composant (ex : Magnésium)"
        />
        <input
          className="supp-input supp-input-sm"
          value={cdose}
          onChange={(e) => setCdose(e.target.value)}
          placeholder="Dose (ex : 200 mg)"
        />
        <button type="submit" className="supp-mini-btn">+ ajouter</button>
      </form>
    </details>
  );
}

function EffectRow({ effect }: { effect: MetricEffect }) {
  const tooFew = effect.nWith < 3 || effect.nWithout < 3;
  return (
    <div className={`supp-effect-row ${effect.significant ? 'significant' : ''}`}>
      <span className="supp-effect-metric">{METRIC_LABELS[effect.metric]}</span>
      <span className="supp-effect-means">
        pris {effect.meanWith.toFixed(1)} · pas pris {effect.meanWithout.toFixed(1)}
      </span>
      <span className={`supp-effect-delta ${effect.delta >= 0 ? 'pos' : 'neg'}`}>
        {fmtDelta(effect.delta)}
      </span>
      <span className="supp-effect-meta">
        {tooFew
          ? `trop tôt (n=${effect.nWith}/${effect.nWithout})`
          : `n=${effect.nWith}/${effect.nWithout} · p=${effect.p!.toFixed(3)}${effect.d !== null ? ` · d=${effect.d.toFixed(2)}` : ''}`}
      </span>
      {effect.significant && <span className="supp-effect-badge">significatif</span>}
    </div>
  );
}

export default function SupplementsView() {
  // NOTE: read the store DIRECTLY on each render (like ExperimentsView) — a
  // useMemo keyed on the setState setter never recomputes (its identity is
  // stable), which froze the list at mount and hid newly added supplements.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  const [name, setName] = useState('');
  const [dose, setDose] = useState('');

  const supplements = (() => {
    try { return getSupplements(); } catch { return []; }
  })();

  const active = supplements.filter((s) => !s.archived);
  const archived = supplements.filter((s) => s.archived);

  // Raw series + product/log snapshots for the engines. exportAllData
  // deep-clones everything, so this one IS memoized — keyed on `tick` (the
  // value), which genuinely changes on every store notification.
  const series = useMemo(() => {
    try {
      const d = exportAllData();
      return {
        energies: (d.energies ?? {}) as Record<string, number>,
        moods: (d.moods ?? {}) as Record<string, string>,
        concentrations: (d.concentrations ?? {}) as Record<string, number>,
        logs: (d.supplementLogs ?? []) as SupplementLog[],
        allSupps: (d.supplements ?? []) as Supplement[],
      };
    } catch {
      return {
        energies: {} as Record<string, number>,
        moods: {} as Record<string, string>,
        concentrations: {} as Record<string, number>,
        logs: [] as SupplementLog[],
        allSupps: [] as Supplement[],
      };
    }
  }, [tick]);

  const todayKey = toDateKey(new Date());
  const stripKeys = useMemo(() => {
    const out: string[] = [];
    for (let i = STRIP_DAYS - 1; i >= 0; i--) out.push(shiftDateKey(todayKey, -i));
    return out;
  }, [todayKey]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    try {
      addSupplement(n, dose.trim() || undefined);
      setName('');
      setDose('');
    } catch { /* ignore */ }
  };

  const renderCard = (supp: Supplement) => {
    const logs = getSupplementLogs(supp.id);
    const takenSet = new Set(logs.map((l) => l.date));
    let report: SupplementEffectReport | null = null;
    try {
      report = supplementEffectReport(supp, logs, series, new Date());
    } catch { report = null; }
    // Component-level report (multivitamins): only for declared compositions.
    let compEffects: ComponentEffect[] = [];
    if ((supp.components ?? []).length > 0) {
      try {
        compEffects = componentEffectReport(supp, series.allSupps, series.logs, series, new Date());
      } catch { compEffects = []; }
    }
    const takenToday = takenSet.has(todayKey);

    return (
      <div key={supp.id} className={`supp-card ${takenToday ? 'taken-today' : ''}`}>
        <div className="supp-card-head">
          <div className="supp-title">
            <strong>{supp.name}</strong>
            {supp.dose && <span className="supp-dose">{supp.dose}</span>}
          </div>
          <div className="supp-card-actions">
            <button
              type="button"
              className={`supp-today-btn ${takenToday ? 'active' : ''}`}
              onClick={() => toggleSupplementLog(supp.id, todayKey)}
              title={takenToday ? 'Retirer la prise d\'aujourd\'hui' : 'Marquer pris aujourd\'hui'}
            >
              {takenToday ? '✓ pris aujourd\'hui' : 'pris aujourd\'hui ?'}
            </button>
            <button
              type="button"
              className="supp-mini-btn"
              onClick={() => updateSupplement(supp.id, { archived: !supp.archived })}
              title={supp.archived ? 'Désarchiver' : 'Archiver'}
            >
              {supp.archived ? '♻︎' : '📦'}
            </button>
            <button
              type="button"
              className="supp-mini-btn danger"
              onClick={() => { if (confirm(`Supprimer "${supp.name}" et toutes ses prises ?`)) deleteSupplement(supp.id); }}
              title="Supprimer définitivement"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 30-day intake strip: one dot per day, filled = taken. */}
        <div className="supp-strip" title={`${report?.daysTaken ?? takenSet.size} prises sur ${report?.daysTracked ?? STRIP_DAYS} jours suivis`}>
          {stripKeys.map((key) => (
            <span
              key={key}
              className={`supp-dot ${takenSet.has(key) ? 'on' : ''}`}
              title={`${key}${takenSet.has(key) ? ' — pris' : ''}`}
            />
          ))}
        </div>

        <CompositionEditor supp={supp} />

        {report && (
          <div className="supp-report">
            <div className="supp-report-meta">
              {report.daysTaken} prise{report.daysTaken > 1 ? 's' : ''} sur {report.daysTracked} jours suivis
              {report.needMoreData && <span className="supp-soon">· pas encore assez de données pour conclure</span>}
            </div>
            {report.effects.map((effect) => (
              <EffectRow key={effect.metric} effect={effect} />
            ))}
            {compEffects.length > 0 && (
              <>
                <div className="supp-comps-title" title="Chaque composant est mesuré sur TOUS les produits qui le contiennent — mais tant que les sources sont prises ensemble, les effets sont indiscernables.">
                  🧬 Par composant
                </div>
                {compEffects.map((ce) => (
                  <ComponentRow key={ce.component} ce={ce} productName={supp.name} />
                ))}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="supp-section">
      <div className="supp-header">
        <h3>💊 Suppléments</h3>
        <span className="supp-subtitle">
          Cochez les jours où vous prenez un supplément — l'effet est mesuré sur vos échelles du jour (énergie, humeur, concentration), jours pris vs jours non pris.
        </span>
      </div>

      <form className="supp-form" onSubmit={handleAdd}>
        <input
          className="supp-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nom (ex : Magnésium B2)"
          required
        />
        <input
          className="supp-input supp-input-sm"
          value={dose}
          onChange={(e) => setDose(e.target.value)}
          placeholder="Dose (ex : 400 mg le matin)"
        />
        <button type="submit" className="supp-add-btn">+ Ajouter</button>
      </form>

      {active.length === 0 && (
        <div className="supp-empty">
          Aucun supplément suivi pour l'instant. Ajoutez-en un ci-dessus, puis cochez les jours où vous le prenez.
        </div>
      )}

      <div className="supp-cards">
        {active.map(renderCard)}
      </div>

      {archived.length > 0 && (
        <details className="supp-archived">
          <summary>Archivés ({archived.length})</summary>
          <div className="supp-cards">
            {archived.map(renderCard)}
          </div>
        </details>
      )}
    </div>
  );
}
