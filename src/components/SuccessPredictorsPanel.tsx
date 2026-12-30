import { useMemo } from 'react';
import type { CheckIn, Habit } from '../types';
import {
  pinnedPredictorStats,
  suggestPredictors,
  type PredictorUnit,
  type PredictorStat,
} from '../predictors';

function pct(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

function unitLabel(u: PredictorUnit): string {
  return u.kind === 'sub' ? `${u.habitName} › ${u.label}` : u.label;
}

interface Row {
  key: string;
  unit: PredictorUnit;
  stat: PredictorStat | null;
  pinned: boolean;
}

interface CardsProps {
  habits: Habit[];
  checkIns: CheckIn[];
  now?: Date;
}

export default function SuccessPredictorsPanel({ habits, checkIns, now }: CardsProps) {
  const cards = useMemo(() => {
    const asOf = now ?? new Date();
    const out: { target: Habit; rows: Row[] }[] = [];
    for (const target of habits) {
      if (target.archived) continue;
      const pinned = pinnedPredictorStats(target, habits, checkIns, asOf);
      const pinnedIds = new Set(pinned.map((p) => p.unit.id));
      const suggestions = suggestPredictors(target, habits, checkIns, asOf, { limit: 3 });
      const rows: Row[] = [];
      for (const p of pinned) {
        rows.push({ key: `pin:${p.unit.id}`, unit: p.unit, stat: p.stat, pinned: true });
      }
      for (const s of suggestions) {
        if (pinnedIds.has(s.unit.id)) continue;
        rows.push({ key: `sug:${s.unit.id}`, unit: s.unit, stat: s, pinned: false });
      }
      if (rows.length > 0) out.push({ target, rows });
    }
    return out;
  }, [habits, checkIns, now]);

  if (cards.length === 0) return null;

  return (
    <div className="insights-view ins-page predictors-page">
      <section className="ins-section predictors-insights" aria-labelledby="ins-predictors-title">
        <div className="ins-section-head">
          <h3 id="ins-predictors-title">Prédicteurs de réussite</h3>
          <p>
            Les jours où ces habitudes ou sous-coches sont faites, la cible est réussie plus souvent.
            Corrélation locale, pas preuve — épinglables sur la ligne de l’habitude dans la grille.
          </p>
        </div>
        <div className="predictors-insight-grid">
          {cards.map(({ target, rows }) => (
            <article key={target.id} className="predictors-insight-card">
              <h4>
                <span className="predictor-dot" style={{ background: target.color }} aria-hidden="true" />
                {target.name}
              </h4>
              <ul>
                {rows.map(({ key, unit, stat, pinned }) => (
                  <li key={key} className={pinned ? 'is-pinned' : ''}>
                    <div className="predictors-insight-main">
                      <span className="predictors-insight-name">
                        <span className="predictor-dot" style={{ background: unit.color }} aria-hidden="true" />
                        {unitLabel(unit)}
                        {pinned && <span className="predictor-pin-tag">épinglé</span>}
                      </span>
                      {stat && stat.daysWith >= 2 && stat.daysWithout >= 2 && stat.rateWith !== null && stat.rateWithout !== null ? (
                        <span className="predictors-insight-stat">
                          coché : {pct(stat.rateWith)} vs sans : {pct(stat.rateWithout)}
                          {' '}· {stat.days} jours suivis
                        </span>
                      ) : (
                        <span className="predictors-insight-stat">
                          En attente de données ({stat?.days ?? 0} j suivis, min. 7)
                        </span>
                      )}
                    </div>
                    {stat?.upliftPct !== null && stat?.upliftPct !== undefined && stat.daysWith >= 2 && stat.daysWithout >= 2 && (
                      <span className={`predictor-suggestion-uplift${stat.upliftPct < 0 ? ' is-down' : ''}`}>
                        {stat.upliftPct >= 0 ? '+' : ''}{stat.upliftPct} pts
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
