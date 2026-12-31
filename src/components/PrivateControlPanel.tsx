import { useEffect, useMemo, useState } from 'react';
import { PRIVATE_CONTROL_LABELS } from '../types';
import {
  addPrivateCheck,
  deletePrivateCheck,
  getPrivateChecks,
  subscribe,
} from '../store';
import { summarizePrivateChecks } from '../privateCheck';
import Icon from './Icon';

type Scores = Record<(typeof PRIVATE_CONTROL_LABELS)[number]['key'], number>;

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const DEFAULT_SCORES: Scores = {
  control: 3, priority: 3, conflict: 2, relapse: 2, distress: 2, functioning: 2,
};

/** Optional private check-in (Bőthe 2018 / Kraus 2018). Never a diagnosis. */
export default function PrivateControlPanel() {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [scores, setScores] = useState<Scores>(DEFAULT_SCORES);

  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);
  const checks = useMemo(() => {
    void tick;
    return getPrivateChecks();
  }, [tick]);
  const today = todayKey();
  const todayCheck = checks.find((c) => c.date === today);
  const summary = useMemo(() => summarizePrivateChecks(checks), [checks]);

  const save = () => {
    addPrivateCheck({ date: today, ...scores });
    setOpen(false);
  };

  const editToday = () => {
    if (todayCheck) {
      const { control, priority, conflict, relapse, distress, functioning } = todayCheck;
      setScores({ control, priority, conflict, relapse, distress, functioning });
    } else {
      setScores(DEFAULT_SCORES);
    }
    setOpen(true);
  };

  return (
    <section className="ins-panel research-tool-card private-check-card" aria-labelledby="private-check-title">
      <div className="research-tool-head">
        <h4 id="private-check-title"><Icon name="shield" size={15} /> Boussole privée de contrôle</h4>
        <span className="research-tag">Bőthe 2018 · Kraus 2018</span>
      </div>
      <p className="research-tool-copy">
        Six dimensions inspirées de la recherche sur l’usage problématique — <strong>sans diagnostic ni score
        alarmiste</strong>. Tout reste sur cet appareil. Observe l’évolution, pas un verdict.
      </p>

      {summary.count > 0 && (
        <>
          <p className={`research-tool-copy research-private-summary trend-${summary.trend}`}>
            {summary.message}
            {summary.count >= 2 && (
              <span className="research-private-trend">
                {' '}({summary.trend === 'improving' ? 'en amélioration' : summary.trend === 'worsening' ? 'à surveiller' : 'stable'})
              </span>
            )}
          </p>
          <div className="research-tool-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={editToday}>
              {todayCheck ? 'Modifier le bilan d’aujourd’hui' : 'Faire le bilan du jour'}
            </button>
            {todayCheck && (
              <button
                type="button"
                className="btn btn-sm btn-ghost research-danger"
                onClick={() => deletePrivateCheck(todayCheck.id)}
              >Supprimer aujourd’hui</button>
            )}
          </div>
          {open && (
            <div className="research-form-grid research-private-form">
              {PRIVATE_CONTROL_LABELS.map((d) => (
                <label key={d.key} className="research-slider-row">
                  <span>{d.label} <small>{d.low} → {d.high}</small></span>
                  <input
                    type="range" min={1} max={5} step={1}
                    value={scores[d.key]}
                    onChange={(e) => setScores((prev) => ({ ...prev, [d.key]: Number(e.target.value) }))}
                    aria-label={`${d.label} : ${scores[d.key]} sur 5`}
                  />
                  <strong>{scores[d.key]}/5</strong>
                </label>
              ))}
              <div className="research-tool-actions">
                <button type="button" className="btn btn-sm btn-primary" onClick={save}>Enregistrer</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
              </div>
            </div>
          )}
        </>
      )}
      {summary.count === 0 && !open && (
        <button type="button" className="btn btn-sm btn-primary" onClick={editToday}>
          Faire le premier bilan (1 min)
        </button>
      )}
      {summary.count === 0 && open && (
        <div className="research-form-grid research-private-form">
          {PRIVATE_CONTROL_LABELS.map((d) => (
            <label key={d.key} className="research-slider-row">
              <span>{d.label} <small>{d.low} → {d.high}</small></span>
              <input
                type="range" min={1} max={5} step={1}
                value={scores[d.key]}
                onChange={(e) => setScores((prev) => ({ ...prev, [d.key]: Number(e.target.value) }))}
                aria-label={`${d.label} : ${scores[d.key]} sur 5`}
              />
              <strong>{scores[d.key]}/5</strong>
            </label>
          ))}
          <div className="research-tool-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={save}>Enregistrer</button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
          </div>
        </div>
      )}
      {checks.length > 1 && (
        <details className="research-private-history">
          <summary>Historique ({checks.length} bilans)</summary>
          <ul>
            {checks.slice(0, 8).map((c) => (
              <li key={c.id}>
                <strong>{c.date}</strong>
                <span>maîtrise {c.control}/5 · priorité {c.priority}/5 · conflit {c.conflict}/5 · détresse {c.distress}/5</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
