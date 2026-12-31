// src/InsightsHubView.tsx
// Vue Insights reconstruite sur des mesures réelles et vérifiables.
//
// Tout ce qui est affiché vient de computeInsights() (src/insightsReal.ts) :
// taux avec dénominateurs exacts, séries, rythme hebdomadaire testé, heures
// de coche horodatées, tendance / rupture statistiques et liens fiables.
// Aucune recommandation générique, aucun score de « pertinence » inventé,
// aucun coach IA factice. Quand les données manquent, on le dit.

import { useMemo } from 'react';
import type { Capacity, CapacityRating, CheckIn, Habit } from './types';
import {
  computeInsights,
  formatFrDateKey,
  formatFrShortDateKey,
  formatPValue,
  MIN_TIMESTAMP_N,
  MIN_TREND_WEEKS,
  MIN_WEEKDAY_OPPS,
  type Finding,
  type HabitStats,
  type InsightsReport,
  type LinkInsight,
  type MetricReadiness,
} from './insightsReal';
import { shiftDateKey } from './dates';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  moods?: Record<string, string>;
  energies?: Record<string, number>;
  concentrations?: Record<string, number>;
  depressions?: Record<string, number>;
  capacities?: Capacity[];
  capacityRatings?: CapacityRating[];
  onView: (v: 'grid' | 'correlations') => void;
  /** Injectable pour les tests ; par défaut l'horloge locale. */
  now?: Date;
}

// --- Formatage local à la vue ---

function pct(rate: number | null): string {
  return rate === null ? '—' : `${rate} %`;
}

function signed(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `−${Math.abs(n)}`;
  return '0';
}

function deltaClass(delta: number | null): string {
  if (delta === null || delta === 0) return 'flat';
  return delta > 0 ? 'up' : 'down';
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`;
}

function lastDoneLabel(h: HabitStats): string {
  if (h.lastDone === null) return 'jamais coché';
  if (h.daysSinceLastDone === 0) return 'coché aujourd’hui';
  if (h.daysSinceLastDone === 1) return 'dernière coche hier';
  return `dernière coche il y a ${h.daysSinceLastDone} j`;
}

function barColor(rate: number | null): string {
  if (rate === null) return 'var(--border)';
  const p = Math.max(0, Math.min(100, rate));
  return `color-mix(in srgb, var(--primary) ${Math.round(30 + p * 0.7)}%, var(--bg-alt))`;
}

// --- Petits composants ---

const EVIDENCE_LABEL: Record<Finding['evidence'], string> = {
  fiable: 'lien fiable',
  significatif: 'test significatif',
  mesure: 'mesuré',
  fait: 'constat',
};

function findingIcon(f: Finding): string {
  switch (f.kind) {
    case 'link': return '🔗';
    case 'shift': return '⚡';
    case 'trend': return f.tone === 'positive' ? '📈' : '📉';
    case 'watch': return '⚠️';
    case 'pace': return f.tone === 'positive' ? '🚀' : '🐢';
    case 'streak': return '🔥';
    case 'weekday': return '📅';
    case 'time': return '🕒';
    default: return '•';
  }
}

function FindingCard({ finding, onView }: { finding: Finding; onView: Props['onView'] }) {
  return (
    <article className={`insight-card ins-finding ins-tone-${finding.tone}`} data-kind={finding.kind}>
      <div className="insight-icon ins-finding-icon" aria-hidden="true">{findingIcon(finding)}</div>
      <div className="insight-body ins-finding-body">
        <div className="ins-finding-top">
          <h4 className="insight-title">{finding.title}</h4>
          <span className={`ins-badge ins-badge-${finding.evidence}`}>{EVIDENCE_LABEL[finding.evidence]}</span>
        </div>
        <p className="ins-finding-text">{finding.body}</p>
        <details className="ins-proof">
          <summary>Preuve &amp; méthode</summary>
          <p className="ins-proof-line">{finding.proof}</p>
          {finding.method && <p className="ins-proof-method">{finding.method}</p>}
        </details>
      </div>
      {finding.action && (
        <button className="btn btn-sm ins-finding-action" onClick={() => onView(finding.action!.view)}>
          {finding.action.label}
        </button>
      )}
    </article>
  );
}

function Evolution30Chart({ report }: { report: InsightsReport }) {
  const points = report.evolution30;
  const tracked = points.map((p) => p.pct).filter((v): v is number => v !== null);
  const activeDays = tracked.length;
  const average = activeDays > 0 ? Math.round(tracked.reduce((s, v) => s + v, 0) / activeDays) : null;
  const best = activeDays > 0 ? Math.max(...tracked) : null;
  const first = points[0]?.date;
  const last = points[points.length - 1]?.date;

  return (
    <div className="ins-panel">
      <div className="ins-panel-head">
        <h4>30 derniers jours</h4>
        <span className="ins-panel-meta">jours complets · jusqu’à hier</span>
      </div>
      <div
        className="ins-evolution"
        role="img"
        aria-label={
          activeDays > 0
            ? `Taux quotidien des habitudes actives sur les 30 derniers jours : ${activeDays} jours suivis, moyenne ${average} %, minimum ${Math.min(...tracked)} %, maximum ${best} %.`
            : 'Aucun jour suivi sur les 30 derniers jours.'
        }
      >
        {points.map((p) => {
          const height = p.pct === null ? 3 : Math.max(4, p.pct);
          const label = p.pct === null
            ? `${formatFrShortDateKey(p.date)} : hors suivi`
            : `${formatFrShortDateKey(p.date)} : ${p.pct} % (${p.done}/${p.opportunities})`;
          return (
            <div
              key={p.date}
              className={`ins-evo-bar${p.pct === null ? ' is-empty' : ''}`}
              style={{ height: `${height}%`, background: barColor(p.pct) }}
              title={label}
            />
          );
        })}
      </div>
      <div className="ins-chart-axis">
        <span>{first ? formatFrShortDateKey(first) : '—'}</span>
        <span>{last ? formatFrShortDateKey(last) : '—'}</span>
      </div>
      <p className="ins-panel-foot">
        {activeDays > 0
          ? `${plural(activeDays, 'jour')} ${activeDays > 1 ? 'suivis' : 'suivi'} · moyenne ${pct(average)} · meilleur ${pct(best)}. Chaque barre = jours cochés / jours suivis des habitudes actives.`
          : 'Aucun jour suivi sur cette fenêtre : rien à tracer pour l’instant.'}
      </p>
    </div>
  );
}

function WeeklyPanel({ report }: { report: InsightsReport }) {
  const { weekly, trend, shift, coverage } = report;
  const hasActive = coverage.activeCount > 0;

  return (
    <div className="ins-panel">
      <div className="ins-panel-head">
        <h4>Semaines complètes</h4>
        <span className="ins-panel-meta">{weekly.length > 0 ? `${plural(weekly.length, 'semaine')} lundi–dimanche` : 'lundi–dimanche'}</span>
      </div>

      {weekly.length > 0 ? (
        <>
          <div
            className="ins-week-chart"
            role="img"
            aria-label={`Taux hebdomadaire des habitudes actives sur ${weekly.length} semaines complètes, de ${Math.min(...weekly.map((w) => w.pct))} % à ${Math.max(...weekly.map((w) => w.pct))} %.`}
          >
            {weekly.map((w) => (
              <div
                key={w.weekStart}
                className="ins-week-col"
                title={`Semaine du ${formatFrShortDateKey(w.weekStart)} : ${w.pct} % (${w.done}/${w.opportunities})`}
              >
                <div className="ins-week-bar" style={{ height: `${Math.max(3, w.pct)}%` }} />
              </div>
            ))}
          </div>
          <div className="ins-chart-axis">
            <span>{formatFrShortDateKey(weekly[0].weekStart)}</span>
            <span>{formatFrShortDateKey(weekly[weekly.length - 1].weekStart)}</span>
          </div>
        </>
      ) : (
        <p className="ins-empty-inline">
          {hasActive
            ? 'Aucune semaine complète pour l’instant : il faut une semaine entière de suivi (lundi–dimanche) pour tracer la courbe.'
            : 'Aucune habitude active suivie : pas de série hebdomadaire.'}
        </p>
      )}

      <div className="ins-evo-verdicts">
        <div className="ins-verdict">
          <span className="ins-mini-label">Tendance</span>
          {trend ? (
            <>
              <p className="ins-verdict-line">
                <span className={`ins-badge ${trend.significant ? (trend.direction === 'up' ? 'ins-badge-positive' : 'ins-badge-negative') : 'ins-badge-fait'}`}>
                  {trend.significant ? (trend.direction === 'up' ? 'hausse significative' : 'baisse significative') : 'pas de tendance nette'}
                </span>
                {' '}{trend.firstAvg} % au début → {trend.lastAvg} % à la fin
              </p>
              <p className="ins-verdict-proof">
                Mann-Kendall τ = {trend.tau.toFixed(2).replace('.', ',')} · pente {signed(Number(trend.slopePerWeek.toFixed(1))).replace('.', ',')} pt/sem. · {formatPValue(trend.p)} · {plural(trend.nWeeks, 'semaine')}
              </p>
            </>
          ) : (
            <p className="ins-verdict-line ins-muted">
              {weekly.length >= MIN_TREND_WEEKS
                ? 'Test indisponible sur cette série.'
                : `Non testée : ${plural(weekly.length, 'semaine')} complète${weekly.length > 1 ? 's' : ''}, minimum ${MIN_TREND_WEEKS}.`}
            </p>
          )}
        </div>

        <div className="ins-verdict">
          <span className="ins-mini-label">Rupture de rythme</span>
          {shift ? (
            <>
              <p className="ins-verdict-line">
                <span className={`ins-badge ${shift.significant ? (shift.delta > 0 ? 'ins-badge-positive' : 'ins-badge-negative') : 'ins-badge-fait'}`}>
                  {shift.significant ? (shift.delta > 0 ? 'rupture à la hausse' : 'rupture à la baisse') : 'pas de rupture nette'}
                </span>
                {' '}autour du {formatFrDateKey(shift.weekStart)}
              </p>
              <p className="ins-verdict-proof">
                {shift.beforePct} % avant → {shift.afterPct} % après ({signed(shift.delta)} pts) · {formatPValue(shift.p)}
              </p>
            </>
          ) : (
            <p className="ins-verdict-line ins-muted">
              Non testée : {plural(weekly.length, 'semaine')} complète{weekly.length > 1 ? 's' : ''}, minimum 10.
            </p>
          )}
        </div>
      </div>
      <p className="ins-panel-foot">
        Taux hebdomadaire = jours cochés / jours suivis des habitudes actives. La rupture compare les moyennes avant / après le meilleur découpage (CUSUM + 1 000 permutations).
      </p>
    </div>
  );
}

function WeekdayPanel({ report }: { report: InsightsReport }) {
  const { weekday } = report;
  const minOpp = weekday.days.reduce((m, d) => Math.min(m, d.opportunities), Number.POSITIVE_INFINITY);
  const minOppLabel = Number.isFinite(minOpp) ? minOpp : 0;

  return (
    <div className="ins-panel">
      <div className="ins-panel-head">
        <h4>Rythme hebdomadaire</h4>
        <span className="ins-panel-meta">toutes habitudes, jours suivis</span>
      </div>
      <div className="ins-weekday-grid">
        {weekday.days.map((d) => (
          <div className="ins-wd-row" key={d.weekday}>
            <span className="ins-wd-label">{d.label}</span>
            <div className="ins-bar-track">
              <div className="ins-bar-fill" style={{ width: `${d.rate ?? 0}%` }} />
            </div>
            <span className="ins-wd-rate">{pct(d.rate)}</span>
            <span className="ins-wd-n">{d.opportunities > 0 ? `${d.done}/${d.opportunities}` : '—'}</span>
          </div>
        ))}
      </div>
      {weekday.significant && weekday.best && weekday.worst ? (
        <p className="ins-test-note is-sig">
          Écart significatif entre les jours : {weekday.best.longLabel} {pct(weekday.best.rate)} contre {weekday.worst.longLabel} {pct(weekday.worst.rate)}.
          {' '}χ² = {(weekday.chi2 ?? 0).toFixed(2).replace('.', ',')} (ddl 6) · {formatPValue(weekday.p ?? 1)}.
        </p>
      ) : weekday.p !== null ? (
        <p className="ins-test-note">
          Écart non significatif : χ² = {(weekday.chi2 ?? 0).toFixed(2).replace('.', ',')} (ddl 6) · {formatPValue(weekday.p)}.
          {' '}Les différences observées entre jours peuvent venir du hasard.
        </p>
      ) : (
        <p className="ins-test-note">
          Test non calculé : il faut au moins {MIN_WEEKDAY_OPPS} jours-habitudes par jour de semaine (minimum actuel : {minOppLabel}) et des effectifs attendus suffisants.
        </p>
      )}
      <p className="ins-panel-foot">
        Chaque jour = taux sur tous les jours suivis (habitudes archivées comptées jusqu’à leur dernière coche). Test du chi² d’homogénéité sur 7 jours.
      </p>
    </div>
  );
}

function TimeOfDayPanel({ report }: { report: InsightsReport }) {
  const { timeOfDay } = report;
  return (
    <div className="ins-panel">
      <div className="ins-panel-head">
        <h4>Heures de coche</h4>
        <span className="ins-panel-meta">horodatages locaux des coches effectuées</span>
      </div>
      {timeOfDay ? (
        <>
          <div className="ins-hours-grid">
            {timeOfDay.slots.map((s) => (
              <div className="ins-hour-row" key={s.key}>
                <span className="ins-hour-label">{s.label}</span>
                <div className="ins-bar-track">
                  <div className="ins-bar-fill ins-bar-alt" style={{ width: `${s.share}%` }} />
                </div>
                <span className="ins-hour-share">{s.share} %</span>
                <span className="ins-hour-count">{s.count}</span>
              </div>
            ))}
          </div>
          <p className="ins-test-note">
            Pic à <strong>{timeOfDay.peakHour} h</strong> ({plural(timeOfDay.peakHourCount, 'coche')}) sur {timeOfDay.total} coche{timeOfDay.total > 1 ? 's' : ''} horodatée{timeOfDay.total > 1 ? 's' : ''}
            {timeOfDay.firstDate && timeOfDay.lastDate
              ? ` · du ${formatFrShortDateKey(timeOfDay.firstDate)} au ${formatFrShortDateKey(timeOfDay.lastDate)}`
              : ''}.
            {timeOfDay.total < MIN_TIMESTAMP_N
              ? ` Échantillon limité (minimum ${MIN_TIMESTAMP_N}) : ces chiffres décrivent seulement les coches horodatées, sans conclusion fiable.`
              : ''}
          </p>
        </>
      ) : (
        <p className="ins-empty-inline">
          Aucune coche horodatée pour l’instant. L’heure est enregistrée automatiquement quand tu coches dans l’application ; les anciennes coches sans horodatage ne sont pas comptées.
        </p>
      )}
      <p className="ins-panel-foot">
        Les coches marquées non faites ne sont pas comptées. {plural(report.coverage.timestampedCount, 'horodatage')} au total.
      </p>
    </div>
  );
}

function HabitCard({ h, today }: { h: HabitStats; today: string }) {
  const startLabel = h.startDate ? formatFrDateKey(h.startDate) : 'date inconnue';
  const endLabel = h.endDate ? formatFrDateKey(h.endDate) : '—';
  const dotLabels = h.last30.map((state, idx) => {
    const date = shiftDateKey(today, idx - 30);
    const label = state === 'done' ? 'coché' : state === 'missed' ? 'manqué' : 'hors suivi';
    return `${formatFrShortDateKey(date)} : ${label}`;
  });
  const doneCount30 = h.last30.filter((s) => s === 'done').length;
  const missedCount30 = h.last30.filter((s) => s === 'missed').length;
  const trackedCount30 = doneCount30 + missedCount30;

  return (
    <article className="ins-habit-card">
      <div className="ins-habit-head">
        <span className="ins-habit-dot" style={{ background: h.color }} aria-hidden="true" />
        <div className="ins-habit-id">
          <h4 className="ins-habit-name">{h.name}</h4>
          <p className="ins-habit-meta">
            {h.archived ? 'Archivée' : `Suivie depuis le ${formatFrDateKey(h.startDate ?? today)}`}
            {h.category ? ` · ${h.category}` : ''} · {lastDoneLabel(h)}
          </p>
        </div>
        <div className="ins-habit-stats">
          <div className="ins-hstat">
            <span className="ins-hstat-label">30 j</span>
            <strong className="ins-hstat-value">{pct(h.rate30)}</strong>
            <span className="ins-hstat-n">{h.opp30 > 0 ? `${h.done30}/${h.opp30}` : '—'}</span>
          </div>
          <div className="ins-hstat">
            <span className="ins-hstat-label">7 j</span>
            <strong className="ins-hstat-value">{pct(h.rate7)}</strong>
            <span className="ins-hstat-n">{h.opp7 > 0 ? `${h.done7}/${h.opp7}` : '—'}</span>
          </div>
          <div className="ins-hstat">
            <span className="ins-hstat-label">Δ 30 j</span>
            <strong className={`ins-hstat-value ins-delta ${deltaClass(h.delta30)}`}>
              {h.delta30 === null ? '—' : `${signed(h.delta30)} pts`}
            </strong>
            <span className="ins-hstat-n">{h.ratePrev30 === null ? 'pas de comparatif' : `avant ${h.ratePrev30} %`}</span>
          </div>
          <div className="ins-hstat">
            <span className="ins-hstat-label">Série</span>
            <strong className="ins-hstat-value">{h.currentStreak} j</strong>
            <span className="ins-hstat-n">record {h.bestStreak} j</span>
          </div>
        </div>
      </div>

      <div className="ins-dot-block">
        <div
          className="ins-dot-strip"
          role="img"
          aria-label={`30 derniers jours de ${h.name} : ${doneCount30} jours cochés, ${missedCount30} manqués, ${30 - trackedCount30} hors suivi.`}
        >
          {h.last30.map((state, idx) => (
            <span key={idx} className={`ins-dot ${state}`} title={dotLabels[idx]} />
          ))}
        </div>
        <div className="ins-dot-legend">
          <span><i className="ins-dot done" /> coché</span>
          <span><i className="ins-dot missed" /> manqué</span>
          <span><i className="ins-dot off" /> hors suivi</span>
          <span className="ins-dot-legend-meta">30 jours fermés</span>
        </div>
      </div>

      <details className="ins-proof ins-habit-details">
        <summary>Détail chiffré &amp; jours de la semaine</summary>
        <div className="ins-habit-detail-grid">
          <span><strong>Taux global :</strong> {pct(h.lifetimeRate)} ({h.completedDays}/{h.trackedDays} jours suivis)</span>
          <span><strong>Période suivie :</strong> {startLabel} → {endLabel}</span>
          <span><strong>Ratés explicites :</strong> {h.explicitMisses} jour{h.explicitMisses > 1 ? 's' : ''}</span>
          <span><strong>7 jours :</strong> {pct(h.rate7)} ({h.done7}/{h.opp7})</span>
          <span><strong>30 jours précédents :</strong> {pct(h.ratePrev30)} ({h.donePrev30}/{h.oppPrev30})</span>
          <span><strong>Record de série :</strong> {h.bestStreak} j{h.bestStreakEnd ? ` (fin le ${formatFrDateKey(h.bestStreakEnd)})` : ''}</span>
          {h.lastDone && <span><strong>Dernière coche :</strong> {formatFrDateKey(h.lastDone)}</span>}
          {h.doneToday && <span><strong>Aujourd’hui :</strong> coché</span>}
        </div>
        <div className="ins-habit-weekdays">
          {h.weekday.map((d) => (
            <span key={d.weekday} className="ins-hwd">
              <span className="ins-hwd-day">{d.label}</span>
              <span className="ins-hwd-rate">{pct(d.rate)}</span>
              <span className="ins-hwd-n">{d.opportunities > 0 ? `${d.done}/${d.opportunities}` : '—'}</span>
            </span>
          ))}
        </div>
      </details>
    </article>
  );
}

function LinkCard({ link, onView }: { link: LinkInsight; onView: Props['onView'] }) {
  const coef = link.method === 'spearman' ? 'ρ' : 'r';
  return (
    <article className="insight-card ins-link-card">
      <div className="insight-icon ins-finding-icon" aria-hidden="true">🔗</div>
      <div className="insight-body">
        <div className="ins-finding-top">
          <h4 className="insight-title">{link.label}</h4>
          <span className="ins-badge ins-badge-fiable">lien fiable</span>
        </div>
        <p className="ins-finding-text">{link.sentence}</p>
        <p className="ins-link-proof">
          {coef} = {link.coefficient >= 0 ? '+' : '−'}{Math.abs(link.coefficient).toFixed(2).replace('.', ',')}
          {' '}· n = {link.n} jours appariés · {formatPValue(link.q, 'q')}
          {link.stability !== null ? ` · stabilité ${Math.round(link.stability * 100)} %` : ''}
        </p>
      </div>
      <button className="btn btn-sm ins-finding-action" onClick={() => onView('correlations')}>
        Ouvrir l’analyse
      </button>
    </article>
  );
}

function ReadinessCard({ r }: { r: MetricReadiness }) {
  const unit = r.key === 'timestamps' ? 'coches' : r.key === 'capacities' ? 'notes' : 'jours';
  const period = r.firstDate
    ? r.lastDate && r.lastDate !== r.firstDate
      ? `${formatFrShortDateKey(r.firstDate)} → ${formatFrShortDateKey(r.lastDate)}`
      : formatFrShortDateKey(r.firstDate)
    : null;
  const statusLabel = r.status === 'ok' ? 'ok' : r.status === 'low' ? 'limité' : 'vide';
  return (
    <div className={`ins-ready ins-ready-${r.status}`} title={period ? `Période : ${period}` : undefined}>
      <span className="ins-ready-dot" aria-hidden="true" />
      <div className="ins-ready-main">
        <span className="ins-ready-label">{r.label}</span>
        <span className="ins-ready-count">
          {r.count} {unit}{period ? ` · ${period}` : ''} · min. {r.minCount}
        </span>
      </div>
      <span className="ins-ready-status">{statusLabel}</span>
    </div>
  );
}

export default function InsightsHubView({
  habits,
  checkIns,
  moods,
  energies,
  concentrations,
  depressions,
  capacities,
  capacityRatings,
  onView,
  now,
}: Props) {
  const report = useMemo(
    () => computeInsights({
      habits,
      checkIns,
      moods: moods ?? {},
      energies: energies ?? {},
      concentrations: concentrations ?? {},
      depressions: depressions ?? {},
      capacities: capacities ?? [],
      capacityRatings: capacityRatings ?? [],
      now: now ?? new Date(),
    }),
    [habits, checkIns, moods, energies, concentrations, depressions, capacities, capacityRatings, now],
  );

  if (report.coverage.habitCount === 0) {
    return (
      <div className="insights-view">
        <div className="insights-empty">
          <span className="ins-empty-icon" aria-hidden="true">💡</span>
          <h3>Pas encore assez de données</h3>
          <p>
            Ajoute une habitude et coche-la quelques jours : les taux, tendances et liens fiables seront calculés ici,
            localement, à partir de tes vraies données.
          </p>
          <button className="btn btn-primary" onClick={() => onView('grid')}>Aller à la grille</button>
        </div>
      </div>
    );
  }

  const { coverage, todaySummary, summary, findings, links, readiness } = report;
  const hasActiveHabits = report.activeHabits.length > 0;
  const periodLabel = coverage.firstDate && coverage.lastDate
    ? `du ${formatFrDateKey(coverage.firstDate)} au ${formatFrDateKey(coverage.lastDate)}`
    : 'aucune coche enregistrée';

  return (
    <div className="insights-view ins-page">
      <header className="ins-hero">
        <div className="ins-hero-top">
          <div>
            <span className="ins-eyebrow">100 % local · calculé sur tes données</span>
            <h2>Insights</h2>
            <p className="ins-hero-sub">
              {plural(coverage.habitCount, 'habitude')} ({coverage.activeCount} active{coverage.activeCount > 1 ? 's' : ''}, {coverage.archivedCount} archivée{coverage.archivedCount > 1 ? 's' : ''})
              {' '}· {plural(coverage.checkInCount, 'check-in')} · {periodLabel}
              {' '}· {plural(coverage.trackedDays, 'jour')} couvert{coverage.trackedDays > 1 ? 's' : ''}
            </p>
          </div>
          <div className="ins-hero-actions">
            <button className="btn btn-primary" onClick={() => onView('grid')}>Ouvrir la grille</button>
          </div>
        </div>

        <div className="ins-today-card">
          <div className="ins-today-head">
            <span className="ins-today-date">Aujourd’hui · {todaySummary.weekdayLabel} {formatFrDateKey(todaySummary.date)}</span>
            {todaySummary.activeCount > 0 && (
              <span className={`ins-today-count${todaySummary.allDone ? ' is-all' : ''}`}>
                {todaySummary.doneCount}/{todaySummary.activeCount} coché{todaySummary.doneCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          {todaySummary.active.length > 0 ? (
            <div className="ins-today-chips">
              {todaySummary.active.map((a) => (
                <span key={a.id} className={`ins-chip${a.done ? ' is-done' : ''}`}>
                  <span className="ins-chip-dot" style={{ background: a.color }} aria-hidden="true" />
                  <span aria-hidden="true">{a.done ? '✓' : '○'}</span>
                  {a.name}
                </span>
              ))}
            </div>
          ) : (
            <p className="ins-today-none">Aucune habitude active aujourd’hui. Les statistiques ci-dessous portent sur l’historique archivé.</p>
          )}
        </div>
      </header>

      {coverage.checkInCount === 0 && (
        <div className="ins-notice" role="status">
          <strong>Aucune coche enregistrée pour l’instant.</strong> Les taux restent vides et aucune tendance n’est calculée : coche tes habitudes quelques jours pour que les analyses se remplissent.
        </div>
      )}

      <section className="ins-section" aria-labelledby="ins-kpi-title">
        <div className="ins-section-head">
          <h3 id="ins-kpi-title">En un coup d’œil</h3>
          <p>Fenêtres de jours complets s’arrêtant hier, pour ne pas pénaliser aujourd’hui avant que tu aies coché.</p>
        </div>
        <div className="ins-kpis">
          <div className="ins-kpi">
            <span className="ins-kpi-label">Taux 30 jours</span>
            <strong className="ins-kpi-value">{pct(summary.rate30)}</strong>
            <span className="ins-kpi-sub">
              {summary.opp30 > 0 ? `${summary.done30} / ${summary.opp30} jours suivis` : 'aucun jour suivi sur la fenêtre'}
            </span>
            <span className="ins-kpi-foot">
              {summary.delta30 !== null && summary.ratePrev30 !== null ? (
                <>
                  <strong className={`ins-delta ${deltaClass(summary.delta30)}`}>{signed(summary.delta30)} pts</strong>
                  {' '}vs {summary.ratePrev30} % sur les 30 jours précédents ({summary.donePrev30}/{summary.oppPrev30})
                </>
              ) : 'Pas de période précédente comparable : l’historique est trop court.'}
            </span>
          </div>

          <div className="ins-kpi">
            <span className="ins-kpi-label">Taux 7 jours</span>
            <strong className="ins-kpi-value">{pct(summary.rate7)}</strong>
            <span className="ins-kpi-sub">
              {summary.opp7 > 0 ? `${summary.done7} / ${summary.opp7} jours suivis` : 'aucun jour suivi sur la fenêtre'}
            </span>
            <span className="ins-kpi-foot">
              {summary.trackedDays7 > 0
                ? `${plural(summary.trackedDays7, 'jour')} avec au moins une habitude active suivie.`
                : 'Aucun jour actif suivi ces 7 derniers jours.'}
            </span>
          </div>

          <div className="ins-kpi">
            <span className="ins-kpi-label">Jours parfaits · 30 j</span>
            <strong className="ins-kpi-value">{summary.trackedDays30 > 0 ? summary.perfectDays30 : '—'}</strong>
            <span className="ins-kpi-sub">
              {summary.trackedDays30 > 0 ? `${summary.perfectDays30} / ${summary.trackedDays30} jours suivis` : 'aucun jour suivi'}
            </span>
            <span className="ins-kpi-foot">
              Toutes les habitudes actives suivies ce jour-là étaient cochées · {summary.perfectDays7} sur les 7 derniers jours.
            </span>
          </div>

          <div className="ins-kpi">
            <span className="ins-kpi-label">Meilleure série en cours</span>
            <strong className="ins-kpi-value">
              {summary.bestCurrentStreak && summary.bestCurrentStreak.days > 0 ? `${summary.bestCurrentStreak.days} j` : '—'}
            </strong>
            <span className="ins-kpi-sub">
              {summary.bestCurrentStreak && summary.bestCurrentStreak.days > 0 ? summary.bestCurrentStreak.name : 'aucune série active'}
            </span>
            <span className="ins-kpi-foot">
              {summary.bestCurrentStreak && summary.bestCurrentStreak.days > 0
                ? `Record personnel : ${summary.bestCurrentStreak.best} j.`
                : 'Une série compte les jours consécutifs cochés ; la grâce du jour compte tant qu’aujourd’hui n’est pas terminé.'}
            </span>
          </div>
        </div>
      </section>

      <section className="ins-section" aria-labelledby="ins-findings-title">
        <div className="ins-section-head">
          <h3 id="ins-findings-title">À retenir</h3>
          <p>Uniquement des constats tirés de tes données, classés par niveau de preuve. Déplie « Preuve &amp; méthode » pour vérifier.</p>
        </div>
        {findings.length > 0 ? (
          <div className="ins-findings">
            {findings.map((f) => <FindingCard key={f.id} finding={f} onView={onView} />)}
          </div>
        ) : (
          <div className="ins-empty-note">
            <strong>Aucun signal net pour l’instant.</strong> Les liens fiables demandent plusieurs semaines de données appariées, les tendances au moins {MIN_TREND_WEEKS} semaines complètes, et les alertes de vigilance {3} jours sans coche. C’est normal quand l’historique est court ou irrégulier — rien n’est inventé pour remplir la page.
          </div>
        )}
      </section>

      <section className="ins-section" aria-labelledby="ins-evolution-title">
        <div className="ins-section-head">
          <h3 id="ins-evolution-title">Évolution</h3>
          <p>Deux vues complémentaires : le quotidien sur 30 jours et le rythme par semaine complète avec tests statistiques.</p>
        </div>
        <div className="ins-two-col">
          <Evolution30Chart report={report} />
          <WeeklyPanel report={report} />
        </div>
      </section>

      <section className="ins-section" aria-labelledby="ins-rhythms-title">
        <div className="ins-section-head">
          <h3 id="ins-rhythms-title">Rythmes</h3>
          <p>Les jours de la semaine et les heures où tu coches réellement — avec le test statistique quand il est possible.</p>
        </div>
        <div className="ins-two-col">
          <WeekdayPanel report={report} />
          <TimeOfDayPanel report={report} />
        </div>
      </section>

      <section className="ins-section" aria-labelledby="ins-links-title">
        <div className="ins-section-head">
          <h3 id="ins-links-title">Liens fiables</h3>
          <p>
            Corrélations appariées jour par jour qui passent tous les garde-fous : significativité corrigée pour tests multiples,
            stabilité jackknife, hors tendance partagée et hors effet week-end. Une association n’est pas une causalité.
          </p>
        </div>
        {links.length > 0 ? (
          <div className="ins-findings">
            {links.map((l) => <LinkCard key={l.id} link={l} onView={onView} />)}
          </div>
        ) : (
          <div className="ins-empty-note ins-links-empty">
            <div>
              <strong>Aucun lien fiable pour l’instant.</strong> Le moteur exige la significativité après correction (q &lt; 0,05), une stabilité jackknife ≥ 70 %,
              l’absence d’effet d’une tendance partagée ou du week-end, et au moins 8 jours appariés. Les données humeur / énergie / concentration sont aussi prises en compte quand elles sont assez nombreuses.
            </div>
            <button className="btn btn-sm" onClick={() => onView('correlations')}>Voir toutes les corrélations</button>
          </div>
        )}
        {links.length > 0 && (
          <div className="ins-inline-actions">
            <button className="btn btn-sm" onClick={() => onView('correlations')}>Voir toutes les corrélations →</button>
          </div>
        )}
      </section>

      <section className="ins-section" aria-labelledby="ins-habits-title">
        <div className="ins-section-head">
          <h3 id="ins-habits-title">Habitudes</h3>
          <p>
            Taux exacts par habitude : jours cochés / jours réellement suivis. Le dénominateur commence au début du suivi et s’arrête hier
            (ou à la dernière coche pour une habitude archivée).
          </p>
        </div>

        {hasActiveHabits ? (
          <div className="ins-habits-list">
            {report.activeHabits.map((h) => <HabitCard key={h.id} h={h} today={report.today} />)}
          </div>
        ) : (
          <div className="ins-empty-note">Aucune habitude active actuellement : seules les archives sont disponibles ci-dessous.</div>
        )}

        {report.archivedHabits.length > 0 && (
          <details className="ins-archived">
            <summary>
              Habitudes archivées ({report.archivedHabits.length})
              <span className="ins-archived-sum">
                {' '}· {report.archivedHabits.reduce((s, h) => s + h.completedDays, 0)} jours cochés au total
              </span>
            </summary>
            <div className="ins-archived-grid">
              {report.archivedHabits.map((h) => (
                <div className="ins-arch-row" key={h.id}>
                  <div className="ins-arch-head">
                    <span className="ins-habit-dot" style={{ background: h.color }} aria-hidden="true" />
                    <strong>{h.name}</strong>
                    <span className="ins-arch-rate">{pct(h.lifetimeRate)}</span>
                  </div>
                  <div className="ins-arch-meta">
                    {h.trackedDays > 0 ? (
                      <>
                        {h.completedDays}/{h.trackedDays} jours suivis · {h.startDate ? formatFrShortDateKey(h.startDate) : '—'} → {h.endDate ? formatFrDateKey(h.endDate) : '—'}
                        {' '}· record {h.bestStreak} j
                      </>
                    ) : (
                      'Aucune période de suivi fermée (aucune coche archivée).'
                    )}
                  </div>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="ins-section" aria-labelledby="ins-data-title">
        <div className="ins-section-head">
          <h3 id="ins-data-title">Qualité des données</h3>
          <p>Ce que les données permettent de dire, et ce qu’elles ne permettent pas encore. Seuils minimaux affichés pour chaque source.</p>
        </div>
        <div className="ins-readiness-grid">
          {readiness.map((r) => <ReadinessCard key={r.key} r={r} />)}
        </div>
        <p className="ins-method-note">
          {coverage.completedCount} coches effectuées et {coverage.explicitMissCount} jour{coverage.explicitMissCount > 1 ? 's' : ''} marqué{coverage.explicitMissCount > 1 ? 's' : ''} non fait{coverage.explicitMissCount > 1 ? 's' : ''} sur {periodLabel}.
          Les taux comptent les jours sans coche comme non cochés dans la période suivie ; les ratés explicites sont indiqués à part.
        </p>
      </section>

      <footer className="ins-footer">
        <button className="btn btn-sm" onClick={() => onView('correlations')}>Corrélations</button>
        <span className="ins-footer-note">Tous les calculs sont faits sur cet appareil · aucune donnée envoyée.</span>
      </footer>
    </div>
  );
}
