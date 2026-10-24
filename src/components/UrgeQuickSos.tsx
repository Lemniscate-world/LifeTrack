// src/components/UrgeQuickSos.tsx
// Grid quick-SOS: one-click urge logging + volatile micro-ritual checklist.
// The checklist is EPHEMERAL (local state only): checking SOS steps never
// creates habits, never touches checkIns, stats or streaks — it just helps
// ride the wave (e.g. Coffee urge → verre d'eau, respirer, attendre 10 min).
import { useEffect, useState } from 'react';
import {
  subscribe,
  getAllUrgeTypes,
  getActiveUrge,
  getSosSteps,
  setSosSteps,
  addUrgeEntry,
  surfUrge,
  giveInUrge,
  formatUrgeElapsed,
} from '../store';
import { MAX_SOS_STEPS } from '../types';

interface Props {
  onGoToUrges?: () => void;
}

/** Volatile checklist — state resets via `key` when the urge changes (no effect). */
function SosChecklist({ steps }: { steps: string[] }) {
  const [checked, setChecked] = useState<Set<number>>(new Set());
  return (
    <>
      <div className="urge-quick-progress">{checked.size}/{steps.length} · checklist volatile — rien ne touche la Grid</div>
      <div className="urge-quick-steps">
        {steps.map((s, i) => (
          <label key={i} className={`urge-quick-step ${checked.has(i) ? 'done' : ''}`}>
            <input
              type="checkbox"
              checked={checked.has(i)}
              onChange={() => setChecked(prev => {
                const next = new Set(prev);
                if (next.has(i)) next.delete(i);
                else next.add(i);
                return next;
              })}
            />
            <span>{s}</span>
          </label>
        ))}
      </div>
    </>
  );
}

export default function UrgeQuickSos({ onGoToUrges }: Props) {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [pickedType, setPickedType] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const unsub = subscribe(() => setTick(t => t + 1));
    const timer = setInterval(() => setTick(t => t + 1), 10000);
    return () => { unsub(); clearInterval(timer); };
  }, []);

  // Re-read store on every tick/open so SOS edits + urge changes refresh.
  void tick;
  const activeUrge = getActiveUrge();
  const allTypes = getAllUrgeTypes();
  // If an urge is active, SOS always targets it (single active at a time).
  const targetTypeId = activeUrge?.type ?? pickedType;
  const targetInfo = allTypes.find(t => t.id === targetTypeId) ?? null;
  const steps = targetTypeId ? getSosSteps(targetTypeId) : [];
  const urgeKey = activeUrge ? activeUrge.id : `pick:${pickedType ?? 'none'}`;

  const openForList = () => {
    setPickedType(activeUrge?.type ?? null);
    setEditing(false);
    setDraft('');
    setOpen(true);
  };

  const pickType = (typeId: string) => {
    if (activeUrge) {
      // One active at a time: stay on the active urge until surfed/gave-in.
      setPickedType(activeUrge.type);
      return;
    }
    addUrgeEntry({
      type: typeId,
      intensity: 5,
      startTime: new Date().toISOString(),
      outcome: 'active',
    });
    setPickedType(typeId);
    setEditing(false);
    setDraft('');
  };

  const finish = (kind: 'surfed' | 'gave_in') => {
    if (!activeUrge) return;
    if (kind === 'surfed') surfUrge(activeUrge.id);
    else giveInUrge(activeUrge.id);
    setPickedType(null);
    setEditing(false);
    setDraft('');
    setOpen(false);
  };

  const saveDraftStep = () => {
    const v = draft.trim();
    if (!v || !targetTypeId) return;
    if (steps.length >= MAX_SOS_STEPS) return;
    setSosSteps(targetTypeId, [...steps, v]);
    setDraft('');
  };

  const removeStep = (idx: number) => {
    if (!targetTypeId) return;
    setSosSteps(targetTypeId, steps.filter((_, i) => i !== idx));
  };

  return (
    <div className="urge-quick-sos">
      <button
        className={`btn btn-sm ${activeUrge ? 'btn-primary' : 'btn-ghost'}`}
        onClick={() => (open ? setOpen(false) : openForList())}
        title={activeUrge ? 'Urge en cours — ouvrir le kit SOS (checklist volatile, hors Grid)' : 'SOS urge rapide : log + mini-rituel à cocher (hors Grid)'}
        aria-expanded={open}
      >
        🌊 SOS{activeUrge ? ' •' : ''}
      </button>

      {open && (
        <div className="urge-quick-pop" role="dialog" aria-label="SOS urge rapide">
          {!targetTypeId ? (
            <>
              <div className="urge-quick-title">SOS urge — 1 clic = je log + je ride</div>
              <div className="urge-quick-list">
                {allTypes.map(t => {
                  const n = getSosSteps(t.id).length;
                  return (
                    <button key={t.id} className="urge-quick-type" onClick={() => pickType(t.id)} title={t.name}>
                      <span>{t.emoji} {t.name}</span>
                      <span className="urge-quick-count" title={n > 0 ? `${n} micro-étapes SOS` : 'Pas encore de kit SOS — clique pour créer'}>
                        {n > 0 ? `${n} étapes` : '+ kit'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="urge-quick-foot">
                <span className="urge-quick-hint">Exemple : crée un type ☕ Coffee avec 3-4 micro-étapes.</span>
                {onGoToUrges && <button className="btn btn-sm btn-ghost" onClick={onGoToUrges}>Gérer →</button>}
              </div>
            </>
          ) : (
            <>
              <div className="urge-quick-title">
                <span>{targetInfo?.emoji} {targetInfo?.name} · ⏱ {activeUrge ? formatUrgeElapsed(activeUrge.startTime) : 'à l’instant'}</span>
                {!activeUrge && (
                  <button className="btn btn-sm btn-ghost" onClick={() => setPickedType(null)} title="Retour à la liste">←</button>
                )}
              </div>

              {steps.length === 0 && !editing ? (
                <div className="urge-quick-empty">
                  <p>Pas encore de kit SOS pour ce type.</p>
                  <button className="btn btn-sm btn-primary" onClick={() => setEditing(true)}>+ Créer mon rituel (max {MAX_SOS_STEPS})</button>
                </div>
              ) : steps.length > 0 ? (
                <SosChecklist key={urgeKey} steps={steps} />
              ) : null}

              <div className="urge-quick-edit">
                {!editing ? (
                  <button className="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>✎ Éditer le kit</button>
                ) : (
                  <>
                    <div className="urge-quick-edit-row">
                      <input
                        className="form-input"
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveDraftStep(); }}
                        placeholder="ex. verre d’eau, respirer 2 min…"
                        maxLength={80}
                      />
                      <button className="btn btn-sm btn-primary" onClick={saveDraftStep} disabled={!draft.trim() || steps.length >= MAX_SOS_STEPS}>+</button>
                    </div>
                    {steps.length > 0 && (
                      <div className="urge-quick-edit-list">
                        {steps.map((s, i) => (
                          <span key={i} className="urge-quick-edit-chip">
                            {s}
                            <button onClick={() => removeStep(i)} title="Retirer">×</button>
                          </span>
                        ))}
                      </div>
                    )}
                    <button className="btn btn-sm btn-ghost" onClick={() => { setEditing(false); setDraft(''); }}>Fermer l’édition</button>
                  </>
                )}
              </div>

              {activeUrge && (
                <div className="urge-quick-actions">
                  <button className="btn btn-sm btn-success" onClick={() => finish('surfed')}>🌊 Surfed !</button>
                  <button className="btn btn-sm btn-danger" onClick={() => finish('gave_in')}>😔 Gave in</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
