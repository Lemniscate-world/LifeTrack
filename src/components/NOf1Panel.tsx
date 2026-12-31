import { useEffect, useMemo, useState } from 'react';
import type { CheckIn, Habit } from '../types';
import {
  addExperiment,
  completeExperiment,
  deleteExperiment,
  getExperiments,
  subscribe,
} from '../store';
import { evaluateNOf1, nOf1Window } from '../nOf1';
import Icon from './Icon';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  now?: Date;
}

/** Pre-registered N-of-1 experiment builder and follow-up (Lillie et al., 2011). */
export default function NOf1Panel({ habits, checkIns, now = new Date() }: Props) {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [habitId, setHabitId] = useState('');
  const [days, setDays] = useState(14);
  const [targetRate, setTargetRate] = useState(70);
  const [criterion, setCriterion] = useState('');
  const [error, setError] = useState('');

  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const experiments = useMemo(() => {
    void tick;
    return getExperiments();
  }, [tick]);

  const effectiveHabitId = habitId || activeHabits[0]?.id || '';

  const submit = () => {
    if (!title.trim() || !hypothesis.trim() || !effectiveHabitId) {
      setError('Titre, hypothèse et habitude sont nécessaires.');
      return;
    }
    const safeDays = Math.max(3, Math.min(90, Math.round(days) || 14));
    const safeTarget = Math.max(1, Math.min(100, Math.round(targetRate) || 70));
    const win = nOf1Window(now, safeDays);
    addExperiment({
      title: title.trim().slice(0, 120),
      hypothesis: hypothesis.trim().slice(0, 240),
      startDate: win.startDate,
      endDate: win.endDate,
      linkedHabits: [effectiveHabitId],
      linkedMetrics: ['mood'],
      successCriterion: criterion.trim().slice(0, 200)
        || `Atteindre au moins ${safeTarget} % de jours actifs sur ${safeDays} jours.`,
      targetRate: safeTarget,
    });
    setTitle('');
    setHypothesis('');
    setCriterion('');
    setError('');
    setOpen(false);
  };

  const statuses = experiments.map((exp) => ({ exp, status: evaluateNOf1(exp, habits, checkIns, now) }));
  const running = statuses.filter((s) => s.exp.status === 'active');
  const concluded = statuses.filter((s) => s.exp.status !== 'active').slice(0, 5);

  return (
    <section className="ins-panel research-tool-card n-of-1-card" aria-labelledby="n-of-1-title">
      <div className="research-tool-head">
        <h4 id="n-of-1-title"><Icon name="target" size={15} /> Expérience N-of-1</h4>
        <span className="research-tag">Lillie 2011</span>
      </div>
      <p className="research-tool-copy">
        Teste UN levier sur toi-même, avec un critère de succès décidé <strong>avant</strong> de commencer.
        Les résultats sont une observation personnelle, pas une preuve médicale.
      </p>

      <button
        type="button"
        className="btn btn-sm btn-primary"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? 'Fermer' : '+ Nouvelle expérience N-of-1'}
      </button>

      {open && (
        <div className="research-form-grid">
          <label>
            Titre
            <input
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. GYM protège No PMO"
            />
          </label>
          <label>
            Hypothèse
            <input
              value={hypothesis}
              maxLength={240}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="Si je fais X, alors Y augmente"
            />
          </label>
          <label>
            Habitude testée
            <select value={effectiveHabitId} onChange={(e) => setHabitId(e.target.value)}>
              {activeHabits.length === 0 && <option value="">Aucune habitude active</option>}
              {activeHabits.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </label>
          <div className="research-form-inline">
            <label>
              Durée (jours)
              <input
                type="number" min={3} max={90} value={days}
                onChange={(e) => setDays(Number(e.target.value))}
              />
            </label>
            <label>
              Cible (% de jours)
              <input
                type="number" min={1} max={100} value={targetRate}
                onChange={(e) => setTargetRate(Number(e.target.value))}
              />
            </label>
          </div>
          <label>
            Critère de succès (optionnel)
            <input
              value={criterion}
              maxLength={200}
              onChange={(e) => setCriterion(e.target.value)}
              placeholder={`Ex. ≥ ${targetRate} % de jours actifs`}
            />
          </label>
          {error && <p className="research-error" role="alert">{error}</p>}
          <div className="research-tool-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={submit} disabled={activeHabits.length === 0}>
              Lancer l’expérience
            </button>
          </div>
        </div>
      )}

      {running.length > 0 && (
        <ul className="research-nof1-list">
          {running.map(({ exp, status }) => (
            <li key={exp.id} className="research-nof1-item">
              <div className="research-nof1-head">
                <strong>{exp.title}</strong>
                <span className={`research-status ${status.due ? (status.verdict === 'reached' ? 'is-done' : 'is-warn') : ''}`}>
                  {status.due ? (status.verdict === 'reached' ? 'Critère atteint' : 'Critère non atteint') : `${status.daysRemaining} j restants`}
                </span>
              </div>
              <p className="research-nof1-hyp">{exp.hypothesis}</p>
              <div className="research-progress" aria-hidden="true">
                <div style={{ width: `${Math.min(100, status.rate)}%` }} />
              </div>
              <p className="research-nof1-meta">
                {status.successDays}/{status.elapsedDays} jours actifs · {status.rate} % (cible {status.targetRate} %)
                {' '}· {status.criterion}
              </p>
              <div className="research-tool-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => completeExperiment(exp.id, status.autoConclusion)}
                >
                  Conclure avec ce verdict
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost research-danger"
                  onClick={() => deleteExperiment(exp.id)}
                >
                  Supprimer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {concluded.length > 0 && (
        <details className="research-nof1-done">
          <summary>Expériences conclues ({concluded.length})</summary>
          <ul>
            {concluded.map(({ exp }) => (
              <li key={exp.id}>
                <strong>{exp.title}</strong> — {exp.conclusion || 'sans conclusion'}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost research-danger"
                  onClick={() => deleteExperiment(exp.id)}
                >Supprimer</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
