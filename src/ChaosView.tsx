import { useState, useEffect, useMemo } from 'react';
import {
  computeChaosReport,
  computeChaosHistory,
  subscribe,
  getHabits,
  getChaosDimensions,
} from './store';
import ChaosDimensionCard from './components/ChaosDimensionCard';
import ChaosDimensionManager from './components/ChaosDimensionManager';
import Icon from './components/Icon';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "2026-12-24" → "24 déc." (French short label for history summaries). */
function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  try {
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
  } catch {
    return dateKey;
  }
}

interface ChaosViewProps {
  /** Optional navigation hook so the empty state can point to the grid / principles tab. */
  onNavigate?: (view: 'grid' | 'principles') => void;
}

export default function ChaosView({ onNavigate }: ChaosViewProps) {
  const [tick, setTick] = useState(0);
  const [showAllDims, setShowAllDims] = useState(false);
  const [showDimManager, setShowDimManager] = useState(false);
  useEffect(() => {
    const unsub = subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const report = useMemo(() => computeChaosReport(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const history = useMemo(() => computeChaosHistory(30), [tick]);
  const { dimensions, overallPct, linkedHabitCount } = report;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rawDimensions = useMemo(() => getChaosDimensions(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const habits = useMemo(() => getHabits(), [tick]);
  const today = todayIso();

  const recent = history.slice(-7);
  const prior = history.slice(-14, -7);
  const recentAvg = recent.length ? recent.reduce((s, p) => s + p.pct, 0) / recent.length : 0;
  const priorAvg = prior.length ? prior.reduce((s, p) => s + p.pct, 0) / prior.length : 0;
  const maxHistory = Math.max(...history.map((p) => p.pct), 1);
  const rising = recentAvg > priorAvg + 1;
  const falling = recentAvg < priorAvg - 1;
  const latest = history[history.length - 1];
  const peak = history.length > 0
    ? history.reduce((best, p) => (p.pct > best.pct ? p : best), history[0])
    : undefined;

  // A dimension is "active" when something is actionable or linked there:
  // linked habits, violated principles, boosts. Held-only principles live
  // behind the "show all dimensions" toggle to keep the default view calm.
  const dimEntries = dimensions.map((dim, index) => {
    const raw = rawDimensions.find((d) => d.id === dim.id);
    const active =
      dim.habits.length > 0
      || dim.principles.length > 0
      || dim.events.length > 0
      || dim.boosts.length > 0
      || dim.activeReliefs.length > 0
      || dim.pastBoosts.length > 0;
    return { dim, raw, index, active };
  });

  const activeEntries = dimEntries
    .filter((e) => e.active)
    .sort((a, b) => {
      const pctDelta = b.dim.pct - a.dim.pct;
      if (pctDelta !== 0) return pctDelta;
      const triggerDelta = b.dim.habits.filter((h) => h.triggered).length
        - a.dim.habits.filter((h) => h.triggered).length;
      if (triggerDelta !== 0) return triggerDelta;
      return a.index - b.index;
    });
  const inactiveEntries = dimEntries.filter((e) => !e.active);
  const visibleEntries = showAllDims ? [...activeEntries, ...inactiveEntries] : activeEntries;

  const activeDimCount = activeEntries.length;
  const inactiveDimCount = inactiveEntries.length;

  const triggeredHabitCount = dimensions.reduce(
    (sum, d) => sum + d.habits.filter((h) => h.triggered).length,
    0,
  );
  const violatedPrincipleCount = dimensions.reduce((sum, d) => sum + d.principles.length, 0);
  const reliefTotal = dimensions.reduce((sum, d) => sum + d.reliefPct, 0);
  const alertDimCount = dimensions.filter((d) => d.pct >= 50).length;
  const activeEventCount = dimensions.reduce((sum, d) => sum + d.events.length, 0);

  const level = overallPct >= 50
    ? { cls: 'high', label: 'Élevée' }
    : overallPct >= 20
      ? { cls: 'mid', label: 'Modérée' }
      : overallPct > 0
        ? { cls: 'low', label: 'Faible' }
        : { cls: 'calm', label: 'Calme' };

  const subtitle = linkedHabitCount === 0
    ? `Aucune habitude liée${activeDimCount > 0 ? ` · ${activeDimCount} dimension${activeDimCount > 1 ? 's' : ''} active${activeDimCount > 1 ? 's' : ''}` : ''}`
    : `${linkedHabitCount} habitude${linkedHabitCount > 1 ? 's' : ''} suivie${linkedHabitCount > 1 ? 's' : ''} · ${activeDimCount} dimension${activeDimCount > 1 ? 's' : ''} active${activeDimCount > 1 ? 's' : ''}`;

  const focusEntry = activeEntries.find(
    (e) => e.dim.habits.some((h) => h.triggered)
      || e.dim.principles.length > 0
      || e.dim.events.length > 0,
  );
  const focusTriggered = focusEntry
    ? focusEntry.dim.habits.filter((h) => h.triggered).length
    : 0;
  const focusViolated = focusEntry ? focusEntry.dim.principles.length : 0;
  const focusEvents = focusEntry ? focusEntry.dim.events.length : 0;
  const focusDetails: string[] = [];
  if (focusTriggered > 0) {
    focusDetails.push(`${focusTriggered} habitude${focusTriggered > 1 ? 's' : ''} en chaos`);
  }
  if (focusViolated > 0) {
    focusDetails.push(`${focusViolated} principe${focusViolated > 1 ? 's' : ''} violé${focusViolated > 1 ? 's' : ''}`);
  }
  if (focusEvents > 0) {
    focusDetails.push(`${focusEvents} événement${focusEvents > 1 ? 's' : ''} passager${focusEvents > 1 ? 's' : ''}`);
  }

  return (
    <div className="chaos-container" aria-label="Chaos pressure dashboard">
      <header className="chaos-hero">
        <div
          className="chaos-gauge"
          role="meter"
          aria-valuenow={overallPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Chaos pressure: ${overallPct} percent`}
        >
          <svg viewBox="0 0 120 120" className="chaos-ring" aria-hidden="true">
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
          <div className="chaos-title-row">
            <h2>Chaos Pressure</h2>
            <span className={`chaos-level ${level.cls}`}>{level.label}</span>
          </div>
          <p className="chaos-subtitle">{subtitle}</p>
          {(alertDimCount > 0 || triggeredHabitCount > 0 || violatedPrincipleCount > 0 || reliefTotal > 0 || activeEventCount > 0) && (
            <div className="chaos-chips">
              {alertDimCount > 0 && (
                <span className="chaos-chip chaos-chip--alert">
                  {alertDimCount} dimension{alertDimCount > 1 ? 's' : ''} en alerte
                </span>
              )}
              {triggeredHabitCount > 0 && (
                <span className="chaos-chip">
                  ⚡ {triggeredHabitCount} habitude{triggeredHabitCount > 1 ? 's' : ''} en chaos
                </span>
              )}
              {violatedPrincipleCount > 0 && (
                <span className="chaos-chip">
                  {violatedPrincipleCount} principe{violatedPrincipleCount > 1 ? 's' : ''} violé{violatedPrincipleCount > 1 ? 's' : ''}
                </span>
              )}
              {reliefTotal > 0 && (
                <span className="chaos-chip chaos-chip--relief">
                  −{reliefTotal}% de soulagement actif
                </span>
              )}
              {activeEventCount > 0 && (
                <span className="chaos-chip chaos-chip--event">
                  {activeEventCount} événement{activeEventCount > 1 ? 's' : ''} passager{activeEventCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      {history.length > 1 && (
        <div className="chaos-history">
          <div className="chaos-history-head">
            <span className="chaos-history-title">30 derniers jours</span>
            <span className={`chaos-trend ${rising ? 'rise' : falling ? 'fall' : 'flat'}`}>
              {rising ? '↗ en hausse' : falling ? '↘ en baisse' : '→ stable'}
            </span>
          </div>
          <div className="chaos-sparkline" role="img" aria-label="Évolution de la pression chaos sur 30 jours">
            {history.map((p, idx) => (
              <div
                key={p.date}
                className={`chaos-spark-col${idx === history.length - 1 ? ' is-today' : ''}`}
                style={{ height: `${Math.max(2, (p.pct / maxHistory) * 46)}px` }}
                title={`${formatShortDate(p.date)} · ${p.pct}%`}
              >
                <span className="chaos-spark-bar" data-hot={p.pct >= 50} />
              </div>
            ))}
          </div>
          {latest && (
            <p className="chaos-history-meta">
              Aujourd’hui {latest.pct}%
              {peak && peak.pct > 0 && (
                <> · pic {peak.pct}% le {formatShortDate(peak.date)}</>
              )}
            </p>
          )}
        </div>
      )}

      {activeDimCount === 0 && (
        <section className="chaos-onboarding" aria-labelledby="chaos-onboarding-title">
          <h3 id="chaos-onboarding-title">Comment ça marche</h3>
          <p className="chaos-onboarding-intro">
            Le Chaos mesure la pression qui monte quand tu manques ce qui compte pour toi.
            Trois étapes, puis la vue se remplit toute seule :
          </p>
          <ol className="chaos-steps">
            <li className="chaos-step">
              <span className="chaos-step-num" aria-hidden="true">1</span>
              <div className="chaos-step-body">
                <strong>Lie une habitude à une dimension</strong>
                <p>Dans la grille, clique sur ⚡ sur la ligne d’une habitude et choisis ses dimensions.</p>
                {onNavigate && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => onNavigate('grid')}>
                    Ouvrir la grille
                  </button>
                )}
              </div>
            </li>
            <li className="chaos-step">
              <span className="chaos-step-num" aria-hidden="true">2</span>
              <div className="chaos-step-body">
                <strong>Ajoute des principes si tu veux</strong>
                <p>Une règle non tenue chauffe sa dimension. C’est optionnel : les habitudes suffisent pour commencer.</p>
                {onNavigate && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => onNavigate('principles')}>
                    Ouvrir les principes
                  </button>
                )}
              </div>
            </li>
            <li className="chaos-step">
              <span className="chaos-step-num" aria-hidden="true">3</span>
              <div className="chaos-step-body">
                <strong>Coche ce que tu tiens</strong>
                <p>Chaque matin, recoche tes principes tenus et coche tes habitudes faites aujourd’hui.</p>
              </div>
            </li>
          </ol>
        </section>
      )}

      {focusEntry && focusDetails.length > 0 && (
        <div className="chaos-focus" role="status">
          <span className="chaos-focus-tag">Priorité</span>
          <span className="chaos-focus-body">
            <strong>{focusEntry.dim.name} — {focusEntry.dim.pct}%</strong>
            <span>{focusDetails.join(' · ')}</span>
          </span>
        </div>
      )}

      <div className="chaos-toolbar">
        <span className="chaos-toolbar-meta">
          {visibleEntries.length} dimension{visibleEntries.length > 1 ? 's' : ''} affichée{visibleEntries.length > 1 ? 's' : ''} sur {dimensions.length}
        </span>
        <div className="chaos-toolbar-actions">
          <button
            type="button"
            className={`chaos-dim-manage-btn${showDimManager ? ' active' : ''}`}
            aria-expanded={showDimManager}
            onClick={() => setShowDimManager((v) => !v)}
          >
            <Icon name="settings" size={13} /> Gérer les dimensions
          </button>
          {inactiveDimCount > 0 && (
            <button
              type="button"
              className={`chaos-empty-toggle${showAllDims ? ' active' : ''}`}
              aria-pressed={showAllDims}
              onClick={() => setShowAllDims((v) => !v)}
            >
              {showAllDims
                ? 'Masquer les dimensions sans pression'
                : `Afficher les dimensions sans pression (${inactiveDimCount})`}
            </button>
          )}
        </div>
      </div>

      {showDimManager && (
        <ChaosDimensionManager
          dimensions={rawDimensions}
          onClose={() => setShowDimManager(false)}
        />
      )}

      {visibleEntries.length > 0 && (
        <div className="chaos-grid">
          {visibleEntries.map(({ dim, raw }) => (
            <ChaosDimensionCard
              key={dim.id}
              dim={dim}
              rawDim={raw}
              habits={habits}
              today={today}
              eventHalfLifeDays={report.eventHalfLifeDays}
              eventHalfLifeLearned={report.eventHalfLifeLearned}
            />
          ))}
        </div>
      )}
    </div>
  );
}
