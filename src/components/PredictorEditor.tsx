import { useMemo, useState } from 'react';
import type { CheckIn, Habit } from '../types';
import { MAX_SUCCESS_PREDICTORS } from '../types';
import {
  listPredictorUnits,
  pinnedPredictorStats,
  suggestPredictors,
  type PredictorUnit,
} from '../predictors';
import { updateHabit } from '../store';
import Icon from './Icon';

function unitLabel(u: PredictorUnit): string {
  return u.kind === 'sub' ? `${u.habitName} › ${u.label}` : u.label;
}

function pct(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`;
}

interface Props {
  target: Habit;
  habits: Habit[];
  checkIns: CheckIn[];
  onClose: () => void;
}

/** Inline editor for a habit's success predictors (habits or sub-habits). */
export default function PredictorEditor({ target, habits, checkIns, onClose }: Props) {
  const [pick, setPick] = useState('');
  const pinnedIds = target.successPredictors ?? [];
  const units = useMemo(() => listPredictorUnits(habits, target.id), [habits, target.id]);
  const pinned = useMemo(
    () => pinnedPredictorStats(target, habits, checkIns),
    [target, habits, checkIns],
  );
  const suggestions = useMemo(
    () => suggestPredictors(target, habits, checkIns),
    [target, habits, checkIns],
  );
  const habitOptions = units.filter((u) => u.kind === 'habit' && !pinnedIds.includes(u.id));
  const subOptions = units.filter((u) => u.kind === 'sub' && !pinnedIds.includes(u.id));
  const full = pinnedIds.length >= MAX_SUCCESS_PREDICTORS;

  function addPredictor(unitId: string) {
    if (!unitId || full || pinnedIds.includes(unitId)) return;
    updateHabit(target.id, {
      successPredictors: [...pinnedIds, unitId].slice(0, MAX_SUCCESS_PREDICTORS),
    });
    setPick('');
  }

  function removePredictor(unitId: string) {
    const next = pinnedIds.filter((id) => id !== unitId);
    updateHabit(target.id, { successPredictors: next.length > 0 ? next : undefined });
  }

  return (
    <div className="habit-predictors-edit">
      <div className="predictors-edit-head">
        <strong>Prédicteurs de réussite de « {target.name} »</strong>
        <span>
          Les jours où ils sont cochés, « {target.name} » est réussi plus souvent.
          Corrélation locale, pas une preuve — à vérifier avec tes données.
        </span>
      </div>

      {pinned.length > 0 && (
        <>
          <div className="predictors-selected">
            {pinned.map(({ unit }) => (
              <span key={unit.id} className="predictor-pill">
                <span className="predictor-dot" style={{ background: unit.color }} aria-hidden="true" />
                {unitLabel(unit)}
                <button
                  type="button"
                  onClick={() => removePredictor(unit.id)}
                  title={`Retirer ${unitLabel(unit)}`}
                  aria-label={`Retirer le prédicteur ${unitLabel(unit)}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="predictors-pinned-stats">
            {pinned.map(({ unit, stat }) => (
              <div key={unit.id} className="predictor-stat-row">
                <span className="predictor-stat-name">
                  <span className="predictor-dot" style={{ background: unit.color }} aria-hidden="true" />
                  {unitLabel(unit)}
                </span>
                {stat && stat.daysWith >= 2 && stat.daysWithout >= 2 && stat.rateWith !== null && stat.rateWithout !== null ? (
                  <span className="predictor-stat-value">
                    coché : {pct(stat.rateWith)} · sans : {pct(stat.rateWithout)}
                    {stat.upliftPct !== null && (
                      <strong className={stat.upliftPct >= 0 ? 'is-up' : 'is-down'}>
                        {stat.upliftPct >= 0 ? ' +' : ' '}{stat.upliftPct} pts
                      </strong>
                    )}
                    {' '}· {stat.days} j suivis
                  </span>
                ) : (
                  <span className="predictor-stat-value">
                    Pas encore assez de jours pour comparer ({stat?.days ?? 0} j suivis, min. 7)
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="predictors-add-row">
        <select
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          aria-label="Choisir un prédicteur"
          disabled={full}
        >
          <option value="">{full ? 'Maximum 5 prédicteurs atteint' : '— choisir une habitude ou sous-coche —'}</option>
          {habitOptions.length > 0 && (
            <optgroup label="Habitudes">
              {habitOptions.map((u) => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </optgroup>
          )}
          {subOptions.length > 0 && (
            <optgroup label="Sous-coches">
              {subOptions.map((u) => (
                <option key={u.id} value={u.id}>{u.habitName} › {u.label}</option>
              ))}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={!pick || full}
          onClick={() => addPredictor(pick)}
        >
          + Ajouter
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
          Terminé
        </button>
      </div>

      <div className="predictors-suggestions">
        <div className="predictors-suggestions-title">
          <Icon name="sparkles" size={13} /> Détectés dans ton historique
        </div>
        {suggestions.length === 0 ? (
          <p className="predictors-empty">
            Aucun prédicteur positif détecté pour l’instant (7 jours suivis minimum, +10 pts d’écart).
          </p>
        ) : (
          suggestions.map((s) => (
            <div key={s.unit.id} className="predictor-suggestion">
              <div className="predictor-suggestion-main">
                <span className="predictor-suggestion-name">
                  <span className="predictor-dot" style={{ background: s.unit.color }} aria-hidden="true" />
                  {unitLabel(s.unit)}
                </span>
                <span className="predictor-suggestion-stat">
                  coché : {pct(s.rateWith)} vs sans : {pct(s.rateWithout)} · {s.days} jours suivis
                </span>
              </div>
              <span className="predictor-suggestion-uplift">+{s.upliftPct} pts</span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => addPredictor(s.unit.id)}
                disabled={full}
              >
                Ajouter
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
