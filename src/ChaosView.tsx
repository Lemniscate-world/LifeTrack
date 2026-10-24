import { useState, useEffect, useMemo } from 'react';
import type { CSSProperties } from 'react';
import {
  computeChaosReport,
  computeChaosHistory,
  subscribe,
  getHabits,
  getChaosDimensions,
  getCheckIn,
  toggleCheckIn,
  addChaosBoost,
  toggleChaosBoost,
  deleteChaosBoost,
} from './store';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Display helper: integer when whole, one decimal otherwise (2 → "2", 2.1 → "2,1"). */
function fmtSessions(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}
import { getDimensionAccent } from './chaosDimensions';
import PrincipleTriggersPanel from './components/PrincipleTriggersPanel';

export default function ChaosView() {
  const [tick, setTick] = useState(0);
  const [boostFormDim, setBoostFormDim] = useState<string | null>(null);
  const [boostDrafts, setBoostDrafts] = useState<Record<string, { label: string; relief: number }>>({});
  useEffect(() => {
    const unsub = subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const report = useMemo(() => computeChaosReport(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const history = useMemo(() => computeChaosHistory(30), [tick]);
  const { dimensions, overallPct, linkedHabitCount } = report;

  const rawDimensions = useMemo(() => getChaosDimensions(), [tick]);
  const habits = useMemo(() => getHabits(), [tick]);

  const recent = history.slice(-7);
  const prior = history.slice(-14, -7);
  const recentAvg = recent.length ? recent.reduce((s, p) => s + p.pct, 0) / recent.length : 0;
  const priorAvg = prior.length ? prior.reduce((s, p) => s + p.pct, 0) / prior.length : 0;
  const maxHistory = Math.max(...history.map((p) => p.pct), 1);
  const rising = recentAvg > priorAvg + 1;
  const falling = recentAvg < priorAvg - 1;

  return (
    <div className="chaos-container" aria-label="Chaos pressure dashboard">
      <div className="chaos-header">
        <div className="chaos-gauge" role="meter" aria-valuenow={overallPct} aria-valuemin={0} aria-valuemax={100} aria-label={`Chaos pressure: ${overallPct} percent`}>
          <svg viewBox="0 0 120 120" className="chaos-ring">
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--border)" strokeWidth="10" />
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="10"
              strokeDasharray={`${overallPct * 3.14} 314`}
              strokeLinecap="round"
              transform="rotate(-90 60 60)"
              style={{ transition: 'stroke-dasharray 0.5s' }}
            />
          </svg>
          <span className="chaos-gauge-label">{overallPct}%</span>
        </div>
        <div className="chaos-heading">
          <h2>Chaos Pressure</h2>
          <p className="chaos-subtitle">
            {linkedHabitCount === 0
              ? 'Aucune habitude liée'
              : `${linkedHabitCount} habitude${linkedHabitCount > 1 ? 's' : ''} suivie${linkedHabitCount > 1 ? 's' : ''}`}
          </p>
        </div>
      </div>

      {history.length > 1 && (
        <div className="chaos-history">
          <div className="chaos-history-head">
            <span className="chaos-history-title">30 derniers jours</span>
            <span className={`chaos-trend ${rising ? 'rise' : falling ? 'fall' : 'flat'}`}>
              {rising ? '↗ en hausse' : falling ? '↘ en baisse' : '→ stable'}
            </span>
          </div>
          <div className="chaos-sparkline" role="img" aria-label="Évolution de la pression chaos sur 30 jours">
            {history.map((p) => (
              <div
                key={p.date}
                className="chaos-spark-col"
                style={{ height: `${Math.max(2, (p.pct / maxHistory) * 46)}px` }}
                title={`${p.date} · ${p.pct}%`}
              >
                <span className="chaos-spark-bar" data-hot={p.pct >= 50} />
              </div>
            ))}
          </div>
        </div>
      )}

      {linkedHabitCount === 0 && (
        <p className="chaos-hint">
          Lie une habitude à une dimension avec le bouton ⚡ dans la grille.
          Quand tu la manques plusieurs jours de suite, la dimension chauffe.
        </p>
      )}

      <div className="chaos-grid">
        {dimensions.map((dim) => {
          const badge = dim.pct >= 50 ? 'high' : dim.pct >= 20 ? 'mid' : 'low';
          const triggeredCount = dim.habits.filter((h) => h.triggered).length;
          const rawDim = rawDimensions.find((d) => d.id === dim.id);
          const triggers = rawDim?.triggers ?? [];
          const violatedPrinciples = triggers.filter((t) => !t.active).length;
          const accent = getDimensionAccent(dim.id);

          return (
            <div
              key={dim.id}
              className={`chaos-card ${dim.habits.length === 0 && dim.principles.length === 0 ? 'empty' : ''}`}
              style={{ '--dim-accent': accent } as CSSProperties}
            >
              <div className="chaos-card-header">
                <h3>
                  <span className="chaos-dim-dot" aria-hidden="true" />
                  {dim.name}
                </h3>
                <span className={`chaos-badge ${badge}`}>{dim.pct}%</span>
              </div>
              <div className="chaos-bar">
                <div className="chaos-bar-fill" style={{ width: `${dim.pct}%` }} />
              </div>
              {dim.habits.length === 0 && dim.principles.length === 0 ? (
                <span className="chaos-empty-dim">Aucune habitude liée</span>
              ) : (
                <>
                  <div className="chaos-dim-summary">
                    {dim.habits.length === 0
                      ? `${dim.principles.length} principe${dim.principles.length > 1 ? 's' : ''} violé${dim.principles.length > 1 ? 's' : ''} · +${dim.principlePct}%`
                      : triggeredCount === 0
                        ? `${dim.habits.length} sur la bonne voie${dim.principlePct > 0 ? ` · +${dim.principlePct}% principes violés` : ''}`
                        : `${triggeredCount} / ${dim.habits.length} en chaos${dim.principlePct > 0 ? ` · +${dim.principlePct}% principes violés` : ''}`}
                  </div>
                  <div className="chaos-habits">
                    {dim.habits.map((h) => (
                      <div key={h.habitId} className={`chaos-habit ${h.triggered ? 'triggered' : 'ok'}`}>
                        <span className="chaos-habit-icon">{h.triggered ? '⚡' : '✓'}</span>
                        <button
                          type="button"
                          className={`chaos-habit-check${getCheckIn(h.habitId, todayIso())?.completed ? ' done' : ''}`}
                          title={getCheckIn(h.habitId, todayIso())?.completed ? 'Cochée aujourd\u2019hui — cliquer pour décocher' : 'Cocher directement pour aujourd\u2019hui'}
                          aria-label={`Cocher ${h.habitName} pour aujourd'hui`}
                          onClick={() => toggleCheckIn(h.habitId, todayIso())}
                        >
                          {getCheckIn(h.habitId, todayIso())?.completed ? '✓' : '○'}
                        </button>
                        <span className="chaos-habit-name">{h.habitName}</span>
                        {(h.perWeek ?? 7) < 7 && (
                          <span className="chaos-habit-freq" title={`Attendue ${h.perWeek}× par semaine — le chaos compte les séances manquées, pas les jours`}>
                            {h.perWeek}×/sem
                          </span>
                        )}
                        {(h.why?.length ?? 0) > 0 && (
                          <span className="chaos-habit-why" title="Pourquoi je le fais — mes intentions, visibles où la pression se sent">
                            💭 {(h.why ?? []).map((w, i) => (
                              <span key={i} className="chaos-habit-why-tag">{w}</span>
                            ))}
                          </span>
                        )}
                        <span className="chaos-habit-status">
                          {(h.perWeek ?? 7) < 7
                            ? (h.triggered
                              ? `${fmtSessions(h.missedStreak)} manquée${h.missedStreak >= 2 ? 's' : ''} · +${h.impact}%`
                              : h.missedStreak > 0
                                ? `${fmtSessions(h.missedStreak)}/${h.thresholdDays} séances`
                                : 'ok')
                            : (h.triggered
                              ? `manqué ${h.missedStreak}j · +${h.impact}%`
                              : h.missedStreak > 0
                                ? `manqué ${h.missedStreak}/${h.thresholdDays}j`
                                : 'ok')}
                        </span>
                        <div className="chaos-habit-progress" title={(h.perWeek ?? 7) < 7 ? `${fmtSessions(h.missedStreak)}/${h.thresholdDays} séances manquées` : `${h.missedStreak}/${h.thresholdDays} jours manqués`}>
                          <div
                            className={`chaos-habit-progress-fill ${h.triggered ? 'hot' : ''}`}
                            style={{ width: `${h.progress * 100}%` }}
                          />
                        </div>
                        {h.cause && (
                          <p className="chaos-habit-cause" title="Pourquoi cette habitude déstabilise cette dimension">
                            {h.cause}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="chaos-principles">
                <div className="chaos-principles-summary">
                  <span className="chaos-principles-summary-title">Principes</span>
                  <span className="chaos-principles-summary-meta">
                    {triggers.length} règle{triggers.length !== 1 ? 's' : ''}
                    {violatedPrinciples > 0 ? ` · ${violatedPrinciples} violé${violatedPrinciples > 1 ? 's' : ''}` : ''}
                  </span>
                </div>
                {triggers.length > 0 && (
                  <p className="chaos-principles-hint">Coché = tenu. Tout se décoche chaque matin — recoche ce que tu tiens.</p>
                )}
                <PrincipleTriggersPanel
                  dimensionId={dim.id}
                  triggers={triggers}
                  habits={habits}
                  accent={accent}
                  variant="compact"
                  addPlaceholder="Nouveau principe pour cette dimension"
                  addButtonLabel="+ Ajouter"
                />
              </div>

              <div className="chaos-boosts">
                <div className="chaos-principles-summary">
                  <span className="chaos-principles-summary-title">Boosts</span>
                  <span className="chaos-principles-summary-meta">
                    {dim.boosts.length === 0 && dim.reliefPct === 0
                      ? 'action unique, effet −% 7 jours'
                      : `${dim.boosts.length} à faire${dim.reliefPct > 0 ? ` · −${dim.reliefPct}% actif` : ''}`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setBoostFormDim(boostFormDim === dim.id ? null : dim.id)}
                    title="Ajouter une action unique qui fera baisser cette dimension"
                    aria-label={`Ajouter un boost pour ${dim.name}`}
                  >
                    {boostFormDim === dim.id ? 'Fermer' : '+ Boost'}
                  </button>
                </div>
                {dim.activeReliefs.length > 0 && (
                  <p className="chaos-boost-relief" title="Soulagement actif — s'estompe après 7 jours">
                    −{dim.reliefPct}% · {dim.activeReliefs.map((b) => b.label).join(' · ')}
                  </p>
                )}
                {dim.boosts.length > 0 && (
                  <ul className="chaos-boost-list">
                    {dim.boosts.map((b) => (
                      <li key={b.id} className="chaos-boost-item">
                        <button
                          type="button"
                          className="chaos-boost-check"
                          onClick={() => toggleChaosBoost(b.id)}
                          title={`Marquer comme fait — −${b.relief}% pendant 7 jours`}
                          aria-label={`Marquer ${b.label} comme fait`}
                        >
                          ○
                        </button>
                        <span className="chaos-boost-label">{b.label}</span>
                        <span className="chaos-boost-tag">−{b.relief}%</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => deleteChaosBoost(b.id)}
                          title="Supprimer ce boost"
                          aria-label={`Supprimer ${b.label}`}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {dim.pastBoosts.length > 0 && (
                  <details className="chaos-boost-past">
                    <summary className="chaos-boost-past-label">
                      Faits ({dim.pastBoosts.length}) — refaire sans réécrire
                    </summary>
                    <ul className="chaos-boost-list">
                      {dim.pastBoosts.map((b) => (
                        <li key={b.id} className="chaos-boost-item is-past">
                          <span className="chaos-boost-label">{b.label}</span>
                          <span className="chaos-boost-tag">−{b.relief}%</span>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => toggleChaosBoost(b.id)}
                            title={`Refaire — remet en attente, −${b.relief}% au prochain cochage`}
                            aria-label={`Refaire ${b.label}`}
                          >
                            ↻ Refaire
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() => deleteChaosBoost(b.id)}
                            title="Supprimer définitivement"
                            aria-label={`Supprimer ${b.label}`}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {boostFormDim === dim.id && (
                  <div className="chaos-boost-add">
                    <input
                      type="text"
                      placeholder="Action unique (ex. acheter une veste)"
                      value={boostDrafts[dim.id]?.label ?? ''}
                      autoFocus
                      maxLength={120}
                      onChange={(e) => setBoostDrafts((d) => ({ ...d, [dim.id]: { label: e.target.value, relief: d[dim.id]?.relief ?? 15 } }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const draft = boostDrafts[dim.id];
                          if (draft?.label.trim() && addChaosBoost(dim.id, draft.label, draft.relief)) {
                            setBoostDrafts((d) => ({ ...d, [dim.id]: { label: '', relief: 15 } }));
                            setBoostFormDim(null);
                          }
                        }
                        if (e.key === 'Escape') setBoostFormDim(null);
                      }}
                      aria-label={`Nouveau boost pour ${dim.name}`}
                    />
                    <div className="principles-panel-weight-field">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={boostDrafts[dim.id]?.relief ?? 15}
                        onChange={(e) => setBoostDrafts((d) => ({ ...d, [dim.id]: { label: d[dim.id]?.label ?? '', relief: parseInt(e.target.value, 10) || 0 } }))}
                        aria-label="Soulagement en pourcentage"
                      />
                      <span>%</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        const draft = boostDrafts[dim.id];
                        if (!draft?.label.trim()) return;
                        if (addChaosBoost(dim.id, draft.label, draft.relief)) {
                          setBoostDrafts((d) => ({ ...d, [dim.id]: { label: '', relief: 15 } }));
                          setBoostFormDim(null);
                        }
                      }}
                    >
                      + Ajouter
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
