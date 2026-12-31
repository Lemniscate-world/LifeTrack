import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { ChaosTrigger, ChaosEventKind, Habit } from '../types';
import { MAX_IF_THEN_TEXT, CHAOS_EVENT_KINDS, CHAOS_EVENT_KIND_LABELS } from '../types';
import {
  addChaosTrigger,
  deleteChaosTrigger,
  toggleChaosTrigger,
  renameChaosTrigger,
  setTriggerIfThen,
  getRoutinesForTrigger,
  addRoutine,
  deleteRoutine,
  toggleRoutineStep,
  resetRoutineProgress,
  updateRoutineStep,
  deleteRoutineStep,
  routineProgress,
} from '../store';

interface PrincipleTriggersPanelProps {
  dimensionId: string;
  triggers: ChaosTrigger[];
  habits: Habit[];
  accent: string;
  /** compact = nested inside a Chaos card; full = dedicated Principes tab */
  variant?: 'compact' | 'full';
  addPlaceholder?: string;
  addButtonLabel?: string;
}

export default function PrincipleTriggersPanel({
  dimensionId,
  triggers,
  habits,
  accent,
  variant = 'full',
  addPlaceholder = 'Nouveau principe',
  addButtonLabel = '+ Principe',
}: PrincipleTriggersPanelProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newWeight, setNewWeight] = useState(25);
  const [newKind, setNewKind] = useState<ChaosEventKind>('violation');
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [newRoutineTrigger, setNewRoutineTrigger] = useState<string | null>(null);
  const [ifThenEditing, setIfThenEditing] = useState<string | null>(null);
  const [ifThenCue, setIfThenCue] = useState('');
  const [ifThenAction, setIfThenAction] = useState('');
  const [newRoutineName, setNewRoutineName] = useState('');
  const [draftSteps, setDraftSteps] = useState<{ label: string; habitId?: string }[]>([]);
  const [newStepLabel, setNewStepLabel] = useState('');
  const [newStepHabit, setNewStepHabit] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const rootClass = variant === 'compact' ? 'principles-panel principles-panel--compact' : 'principles-panel';
  const isCompact = variant === 'compact';
  const showAddForm = !isCompact || addOpen;

  return (
    <div className={rootClass} style={{ '--dim-accent': accent } as CSSProperties}>
      {triggers.length === 0 && !isCompact && (
        <p className="principles-panel-empty">
          Aucun principe — ajoute celui qui, non respecté, fait chuter cette dimension.
        </p>
      )}

      <ul className="principles-panel-list">
        {triggers.map((trigger) => {
          const routines = getRoutinesForTrigger(trigger.id);
          const isFormOpen = newRoutineTrigger === trigger.id;
          const held = trigger.active;
          return (
            <li
              key={trigger.id}
              className={`principles-panel-item ${held ? 'is-held' : 'is-violated'}`}
            >
              <label
                className="principles-panel-row"
                title={isCompact ? `Type d'event : ${CHAOS_EVENT_KIND_LABELS[trigger.kind ?? 'violation']}` : undefined}
              >
                <input
                  type="checkbox"
                  className="principles-panel-check"
                  checked={trigger.active}
                  onChange={() => toggleChaosTrigger(dimensionId, trigger.id)}
                  aria-label={`Marquer ${trigger.label} comme ${trigger.active ? 'violé' : 'tenu'}`}
                />
                <span className="principles-panel-text">{trigger.label}</span>
                {!isCompact && (
                  <span className="principles-panel-kind" title={`Type d'event : ${CHAOS_EVENT_KIND_LABELS[trigger.kind ?? 'violation']}`}>
                    {CHAOS_EVENT_KIND_LABELS[trigger.kind ?? 'violation']}
                  </span>
                )}
                <span
                  className={`principles-panel-weight ${trigger.weight > 0 ? (held ? 'is-held' : 'is-violated') : 'is-zero'}`}
                  title={trigger.weight > 0 ? (held ? `Tenu : réduit le chaos de ${trigger.weight}%` : `Violé : ajoute ${trigger.weight}% au chaos`) : 'Poids 0 : ancre de routine, sans impact sur le chaos'}
                >
                  {trigger.weight > 0 ? `${held ? '−' : '+'}${trigger.weight}%` : '0%'}
                </span>
                <span className={`principles-panel-pill ${held ? 'is-held' : 'is-violated'}`}>
                  {held ? 'tenu' : 'violé'}
                </span>
              </label>

              {!isCompact && (editingLabelId === trigger.id ? (
                <div className="principles-panel-rename-form">
                  <input
                    value={labelDraft}
                    autoFocus
                    maxLength={120}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && labelDraft.trim()) {
                        if (renameChaosTrigger(dimensionId, trigger.id, labelDraft)) setEditingLabelId(null);
                      }
                      if (e.key === 'Escape') setEditingLabelId(null);
                    }}
                    aria-label="Renommer le principe"
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      if (!labelDraft.trim()) return;
                      if (renameChaosTrigger(dimensionId, trigger.id, labelDraft)) setEditingLabelId(null);
                    }}
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setEditingLabelId(null)}
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost principles-panel-rename-btn"
                  onClick={() => {
                    setLabelDraft(trigger.label);
                    setEditingLabelId(trigger.id);
                  }}
                  title="Renommer ce principe"
                >
                  ✎ Renommer
                </button>
              ))}

              {trigger.ifThen ? (
                <p className="principles-panel-ifthen" title="Bouclier du moment T">
                  🛡️ Si {trigger.ifThen.cue} → {trigger.ifThen.action}
                  {!isCompact && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost principles-panel-step-edit"
                        onClick={() => {
                          setIfThenCue(trigger.ifThen!.cue);
                          setIfThenAction(trigger.ifThen!.action);
                          setIfThenEditing(trigger.id);
                        }}
                        title="Modifier le si-alors"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost principles-panel-step-edit"
                        onClick={() => setTriggerIfThen(dimensionId, trigger.id, null)}
                        title="Supprimer le si-alors"
                      >
                        ×
                      </button>
                    </>
                  )}
                </p>
              ) : !isCompact && ifThenEditing === trigger.id ? (
                <div className="principles-panel-ifthen-form">
                  <input
                    placeholder="Si… (ex. on me propose des œufs)"
                    value={ifThenCue}
                    autoFocus
                    maxLength={MAX_IF_THEN_TEXT}
                    onChange={(e) => setIfThenCue(e.target.value)}
                    aria-label="Déclencheur du si-alors"
                  />
                  <input
                    placeholder="Alors… (ex. je dis non merci)"
                    value={ifThenAction}
                    maxLength={MAX_IF_THEN_TEXT}
                    onChange={(e) => setIfThenAction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && ifThenCue.trim() && ifThenAction.trim()) {
                        setTriggerIfThen(dimensionId, trigger.id, { cue: ifThenCue, action: ifThenAction });
                        setIfThenEditing(null);
                      }
                      if (e.key === 'Escape') setIfThenEditing(null);
                    }}
                    aria-label="Action du si-alors"
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      if (!ifThenCue.trim() || !ifThenAction.trim()) return;
                      setTriggerIfThen(dimensionId, trigger.id, { cue: ifThenCue, action: ifThenAction });
                      setIfThenEditing(null);
                    }}
                  >
                    OK
                  </button>
                </div>
              ) : !isCompact ? (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost principles-panel-add-ifthen"
                  onClick={() => {
                    setIfThenCue('');
                    setIfThenAction('');
                    setIfThenEditing(trigger.id);
                  }}
                  title="Un plan si-alors : le bouclier du moment T"
                >
                  + Si-alors
                </button>
              ) : null}

              <button
                type="button"
                className="btn btn-sm btn-ghost principles-panel-delete"
                onClick={() => deleteChaosTrigger(dimensionId, trigger.id)}
                title="Supprimer définitivement ce principe (et ses routines)"
                aria-label={`Supprimer le principe ${trigger.label}`}
              >
                Supprimer
              </button>

              {variant === 'full' && routines.length > 0 && (
                <details
                  className="principles-panel-routines"
                  open={variant === 'full'}
                >
                  <summary className="principles-panel-routines-label">
                    Routines ({routines.length})
                  </summary>
                  {routines.map((routine) => {
                    const prog = routineProgress(routine);
                    return (
                    <div key={routine.id} className="principles-panel-routine">
                      <div className="principles-panel-routine-head">
                        <strong>{routine.name}</strong>
                        <span className="principles-panel-routine-progress" title={`${prog.done}/${prog.total} étapes faites`}>
                          {prog.done}/{prog.total}
                        </span>
                        {prog.done > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost principles-panel-routine-delete"
                            onClick={() => resetRoutineProgress(routine.id)}
                            title="Tout décocher et recommencer"
                          >
                            Recommencer
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost principles-panel-routine-delete"
                          onClick={() => deleteRoutine(routine.id)}
                        >
                          Supprimer
                        </button>
                      </div>
                      <ol className="principles-panel-steps principles-panel-steps--checkable">
                        {[...routine.steps].sort((a, b) => a.order - b.order).map((step, idx) => {
                          const done = (routine.progress?.doneStepIds ?? []).includes(step.id);
                          return (
                          <li key={step.id} className={done ? 'is-done' : ''}>
                            <input
                              type="checkbox"
                              className="principles-panel-step-check"
                              checked={done}
                              onChange={() => toggleRoutineStep(routine.id, step.id)}
                              aria-label={`Étape ${idx + 1} : ${step.label}`}
                            />
                            <span className="principles-panel-step-num">{idx + 1}</span>
                            <RoutineStepLabel
                              routineId={routine.id}
                              stepId={step.id}
                              label={step.label}
                              habitName={step.habitId ? (habits.find((h) => h.id === step.habitId)?.name ?? '') : ''}
                            />
                          </li>
                          );
                        })}
                      </ol>
                      {prog.next && (
                        <p className="principles-panel-next" title="Reprendre ici">
                          ▶ Reprendre : étape {routine.steps.findIndex((s) => s.id === prog.next!.id) + 1} — {prog.next.label}
                        </p>
                      )}
                    </div>
                    );
                  })}
                </details>
              )}

              {variant === 'full' && (isFormOpen ? (
                <div className="principles-panel-form">
                  <input
                    placeholder="Nom de la routine (ex. Protocole matin)"
                    value={newRoutineName}
                    onChange={(e) => setNewRoutineName(e.target.value)}
                  />
                  <div className="principles-panel-step-row">
                    <input
                      placeholder="Étape"
                      value={newStepLabel}
                      onChange={(e) => setNewStepLabel(e.target.value)}
                    />
                    <select value={newStepHabit} onChange={(e) => setNewStepHabit(e.target.value)}>
                      <option value="">Habit lié (optionnel)</option>
                      {habits.map((h) => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        if (!newStepLabel.trim()) return;
                        setDraftSteps([...draftSteps, { label: newStepLabel.trim(), habitId: newStepHabit || undefined }]);
                        setNewStepLabel('');
                        setNewStepHabit('');
                      }}
                    >
                      + Étape
                    </button>
                  </div>
                  {draftSteps.length > 0 && (
                    <ol className="principles-panel-draft">
                      {draftSteps.map((s, i) => (
                        <li key={i}>
                          {s.label}
                          {s.habitId ? ` (${habits.find((h) => h.id === s.habitId)?.name})` : ''}
                          <button type="button" onClick={() => setDraftSteps(draftSteps.filter((_, idx) => idx !== i))}>×</button>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="principles-panel-form-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        if (!newRoutineName.trim() || draftSteps.length === 0) return;
                        addRoutine({
                          triggerId: trigger.id,
                          name: newRoutineName.trim(),
                          steps: draftSteps.map((s, i) => ({
                            id: crypto.randomUUID(),
                            label: s.label,
                            habitId: s.habitId,
                            order: i,
                          })),
                        });
                        setNewRoutineName('');
                        setDraftSteps([]);
                        setNewRoutineTrigger(null);
                      }}
                    >
                      Créer routine
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setNewRoutineTrigger(null);
                        setDraftSteps([]);
                        setNewRoutineName('');
                      }}
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost principles-panel-add-routine"
                  onClick={() => setNewRoutineTrigger(trigger.id)}
                >
                  + Routine fixe
                </button>
                ))}
            </li>
          );
        })}
      </ul>

      {isCompact && !addOpen ? (
        <button
          type="button"
          className="btn btn-sm btn-ghost principles-panel-add-toggle"
          onClick={() => setAddOpen(true)}
        >
          + Ajouter un principe
        </button>
      ) : showAddForm && (
        <div className="principles-panel-add">
          <input
            type="text"
            placeholder={addPlaceholder}
            aria-label={addPlaceholder}
            autoFocus={isCompact}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newLabel.trim()) {
                addChaosTrigger(dimensionId, newLabel.trim(), newWeight, newKind);
                setNewLabel('');
              }
              if (isCompact && e.key === 'Escape') setAddOpen(false);
            }}
          />
          <select
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as ChaosEventKind)}
            aria-label="Type d'event"
            title="Type d'event (rejet, conflit, tentation…)"
            className="principles-panel-kind-select"
          >
            {CHAOS_EVENT_KINDS.map((k) => (
              <option key={k} value={k}>{CHAOS_EVENT_KIND_LABELS[k]}</option>
            ))}
          </select>
          <div className="principles-panel-weight-field">
            <input
              type="number"
              min={0}
              max={100}
              value={newWeight}
              onChange={(e) => setNewWeight(parseInt(e.target.value, 10) || 0)}
              aria-label="Impact en pourcentage"
            />
            <span>%</span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              const label = newLabel.trim();
              if (!label) return;
              addChaosTrigger(dimensionId, label, newWeight, newKind);
              setNewLabel('');
            }}
          >
            {addButtonLabel}
          </button>
          {isCompact && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setAddOpen(false)}
            >
              Fermer
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** One routine step: label (+ linked habit) with inline rename + delete. */
function RoutineStepLabel({ routineId, stepId, label, habitName }: {
  routineId: string;
  stepId: string;
  label: string;
  habitName: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  if (editing) {
    return (
      <span className="principles-panel-step-rename">
        <input
          value={draft}
          autoFocus
          maxLength={120}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              updateRoutineStep(routineId, stepId, draft.trim());
              setEditing(false);
            }
            if (e.key === 'Escape') setEditing(false);
          }}
          aria-label="Renommer l'étape"
        />
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            if (!draft.trim()) return;
            updateRoutineStep(routineId, stepId, draft.trim());
            setEditing(false);
          }}
        >
          OK
        </button>
      </span>
    );
  }
  return (
    <>
      <span className="principles-panel-step-label">{label}</span>
      {habitName && <span className="principles-panel-step-habit">→ {habitName}</span>}
      <button
        type="button"
        className="btn btn-sm btn-ghost principles-panel-step-edit"
        onClick={() => { setDraft(label); setEditing(true); }}
        title="Renommer cette étape"
      >
        ✎
      </button>
      <button
        type="button"
        className="btn btn-sm btn-ghost principles-panel-step-edit"
        onClick={() => deleteRoutineStep(routineId, stepId)}
        title="Supprimer cette étape"
      >
        ×
      </button>
    </>
  );
}
