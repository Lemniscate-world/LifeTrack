import { useMemo } from 'react';
import type { CheckIn, Habit } from '../types';
import {
  computeHabitFormation,
  computeWeeklyFeedback,
  LALLY_MEDIAN_DAYS,
} from '../habitFormation';
import BedtimeRitualCard from './BedtimeRitualCard';
import NOf1Panel from './NOf1Panel';
import PrivateControlPanel from './PrivateControlPanel';
import EvidenceLibrary from './EvidenceLibrary';
import Icon from './Icon';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  now?: Date;
}

/**
 * Research-backed tools derived from the 28 verified papers:
 * habit formation curve (Lally), weekly feedback (Harkin/Burke), wind-down
 * ritual (Ward/Chang/Kroese), N-of-1 experiments (Lillie), private control
 * check-in (Bőthe/Kraus) and the full evidence library.
 */
export default function ResearchHub({ habits, checkIns, now }: Props) {
  const asOf = useMemo(() => now ?? new Date(), [now]);
  const formation = useMemo(() => computeHabitFormation(habits, checkIns, asOf), [habits, checkIns, asOf]);
  const weekly = useMemo(() => computeWeeklyFeedback(habits, checkIns, asOf), [habits, checkIns, asOf]);

  return (
    <div className="insights-view ins-page research-hub">
      <section className="ins-section" aria-labelledby="research-tools-title">
        <div className="ins-section-head">
          <h3 id="research-tools-title"><Icon name="lightbulb" size={17} /> Outils fondés sur la recherche</h3>
          <p>
            Des modules concrets issus des 28 papiers vérifiés : formation des habitudes, feedback hebdo,
            rituel du soir, N-of-1 et boussole privée.
          </p>
        </div>

        <div className="research-two-col">
          <section className="ins-panel research-tool-card" aria-labelledby="formation-title">
            <div className="research-tool-head">
              <h4 id="formation-title"><Icon name="activity" size={15} /> Courbe de formation</h4>
              <span className="research-tag">Lally 2010 · Gardner 2022</span>
            </div>
            <p className="research-tool-copy">
              Médiane ~{LALLY_MEDIAN_DAYS} répétitions avant automaticité (très variable). On compte les
              <strong> jours faits</strong>, pas les séries : un jour manqué n’efface rien.
            </p>
            {formation.length === 0 ? (
              <p className="research-empty">Ajoute une habitude pour voir sa courbe de formation.</p>
            ) : (
              <ul className="research-formation-list">
                {formation.slice(0, 8).map((f) => (
                  <li key={f.habitId} className="research-formation-item">
                    <div className="research-formation-head">
                      <span className="research-formation-name">
                        <span className="research-dot" style={{ background: f.color || 'var(--primary)' }} aria-hidden="true" />
                        {f.name}
                      </span>
                      <span className="research-formation-count">{f.repetitions}/{LALLY_MEDIAN_DAYS} j</span>
                    </div>
                    <div className="research-progress" aria-label={`${f.pctToMedian} % vers la médiane de 66 jours`}>
                      <div style={{ width: `${f.pctToMedian}%` }} />
                    </div>
                    <div className="research-formation-meta">
                      <span>{f.stageLabel}</span>
                      {f.contextCue && <span className="research-context">Contexte : {f.contextCue}</span>}
                    </div>
                    <div className="research-formation-dots" title="14 derniers jours — fait / manqué">
                      {f.last14.map((d, i) => (
                        <span key={i} className={`research-day-dot ${d}`} aria-hidden="true" />
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="ins-panel research-tool-card" aria-labelledby="weekly-feedback-title">
            <div className="research-tool-head">
              <h4 id="weekly-feedback-title"><Icon name="trendUp" size={15} /> Feedback de progression</h4>
              <span className="research-tag">Harkin 2016 · Burke 2011</span>
            </div>
            <p className="research-tool-copy">
              Suivre sa progression et recevoir un feedback améliore l’atteinte des objectifs. Ici : 7 derniers
              jours vs 7 jours précédents, sans jugement.
            </p>
            {weekly.length === 0 ? (
              <p className="research-empty">Aucune habitude active à comparer.</p>
            ) : (
              <ul className="research-weekly-list">
                {weekly.slice(0, 7).map((w) => (
                  <li key={w.habitId} className="research-weekly-item">
                    <div className="research-weekly-head">
                      <span className="research-formation-name">
                        <span className="research-dot" style={{ background: w.color || 'var(--primary)' }} aria-hidden="true" />
                        {w.name}
                      </span>
                      <span className={`research-delta ${w.delta > 0 ? 'up' : w.delta < 0 ? 'down' : ''}`}>
                        {w.delta > 0 ? '+' : ''}{w.delta} j
                      </span>
                    </div>
                    <div className="research-weekly-meta">
                      <span>{w.doneLast7}/7 cette semaine</span>
                      <span>vs {w.donePrev7}/7 avant</span>
                    </div>
                    <p className="research-weekly-msg">{w.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="research-two-col">
          <BedtimeRitualCard habits={habits} checkIns={checkIns} now={asOf} />
          <NOf1Panel habits={habits} checkIns={checkIns} now={asOf} />
        </div>

        <div className="research-two-col">
          <PrivateControlPanel />
        </div>
      </section>

      <EvidenceLibrary />
    </div>
  );
}
