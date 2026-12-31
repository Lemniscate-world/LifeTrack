// src/components/UrgeQuickSos.tsx
// Grid quick-SOS: one-click urge logging + volatile micro-ritual checklist.
// The checklist is EPHEMERAL (local state only): checking SOS steps never
// creates habits, never touches checkIns, stats or streaks — it just helps
// ride the wave (e.g. Coffee urge → verre d'eau, respirer, attendre 10 min).
//
// Research-backed additions:
//  - EMA trigger chips + affect labeling (Shiffman 2008; Lieberman 2007)
//  - Imaginal retraining script (Baumeister et al. 2024)
//  - ACT values / committed action prompt (Crosby & Twohig 2016)
import { useEffect, useState } from 'react';
import {
  subscribe,
  getAllUrgeTypes,
  getActiveUrge,
  getSosSteps,
  setSosSteps,
  addUrgeEntry,
  updateUrgeEntry,
  surfUrge,
  giveInUrge,
  formatUrgeElapsed,
} from '../store';
import { MAX_SOS_STEPS } from '../types';

const SOS_TRIGGERS = ['Ennui', 'Stress', 'Solitude', 'Écran', 'Fatigue', 'Émotion difficile'];
const SOS_EMOTIONS = ['Peur', 'Honte', 'Colère', 'Tristesse', 'Solitude', 'Ennui', 'Vide'];
const IMAGINAL_STEPS = [
  'Ferme les yeux. Laisse venir le déclencheur habituel (image, lieu, heure).',
  'Visualise-toi en train de faire l’action alternative que tu as choisie (te lever, boire un verre d’eau, sortir marcher).',
  'Répète mentalement cette scène 3 fois, lentement, en te voyant réussir.',
  'Ouvre les yeux. Nomme la prochaine micro-action que tu fais maintenant.',
];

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

function ImaginalChecklist() {
  const [checked, setChecked] = useState<Set<number>>(new Set());
  return (
    <div className="urge-quick-steps sos-imaginal">
      <p className="urge-quick-hint">
        Entraînement imaginal (Baumeister et al., 2024) : répète mentalement la réponse alternative.
      </p>
      {IMAGINAL_STEPS.map((s, i) => (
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
  );
}

export default function UrgeQuickSos() {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [pickedType, setPickedType] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [sosMode, setSosMode] = useState<'kit' | 'imaginal' | 'act'>('kit');
  const [actValue, setActValue] = useState('');
  const [actAction, setActAction] = useState('');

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
    setSosMode('kit');
    setActValue(activeUrge?.note ?? '');
    setActAction('');
    setOpen(true);
  };

  const composedNote = () => {
    const parts: string[] = [];
    if (actValue.trim()) parts.push(`Valeur : ${actValue.trim()}`);
    if (actAction.trim()) parts.push(`Action : ${actAction.trim()}`);
    return parts.join(' · ') || activeUrge?.note || undefined;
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
    setSosMode('kit');
    setActValue('');
    setActAction('');
  };

  const finish = (kind: 'surfed' | 'gave_in') => {
    if (!activeUrge) return;
    const note = composedNote();
    if (kind === 'surfed') surfUrge(activeUrge.id, note);
    else giveInUrge(activeUrge.id, note);
    setPickedType(null);
    setEditing(false);
    setDraft('');
    setSosMode('kit');
    setActValue('');
    setActAction('');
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

  const toggleTrigger = (value: string) => {
    if (!activeUrge) return;
    updateUrgeEntry(activeUrge.id, { trigger: activeUrge.trigger === value ? undefined : value });
  };

  const toggleEmotion = (value: string) => {
    if (!activeUrge) return;
    updateUrgeEntry(activeUrge.id, { emotion: activeUrge.emotion === value ? undefined : value });
  };

  return (
    <div className="urge-quick-sos">
      <button
        className={`btn btn-sm ${activeUrge ? 'btn-primary' : 'btn-ghost'}`}
        onClick={() => (open ? setOpen(false) : openForList())}
        title={activeUrge ? 'Urge en cours — ouvrir le kit SOS (checklist volatile, hors Grid)' : 'SOS urge rapide : log + mini-rituel à cocher (hors Grid)'}
        aria-expanded={open}
      >
        🆘 SOS{activeUrge ? ' ●' : ''}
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

              {activeUrge && (
                <div className="sos-ema">
                  <div className="sos-ema-row">
                    <span className="sos-ema-label">Déclencheur</span>
                    <div className="sos-ema-chips">
                      {SOS_TRIGGERS.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`sos-chip ${activeUrge.trigger === t ? 'active' : ''}`}
                          onClick={() => toggleTrigger(t)}
                          aria-pressed={activeUrge.trigger === t}
                        >{t}</button>
                      ))}
                    </div>
                  </div>
                  <div className="sos-ema-row">
                    <span className="sos-ema-label">Émotion</span>
                    <div className="sos-ema-chips">
                      {SOS_EMOTIONS.map((e) => (
                        <button
                          key={e}
                          type="button"
                          className={`sos-chip ${activeUrge.emotion === e ? 'active' : ''}`}
                          onClick={() => toggleEmotion(e)}
                          aria-pressed={activeUrge.emotion === e}
                        >{e}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="sos-mode-tabs" role="tablist" aria-label="Outil SOS">
                <button
                  type="button" role="tab" aria-selected={sosMode === 'kit'}
                  className={`sos-mode-tab ${sosMode === 'kit' ? 'active' : ''}`}
                  onClick={() => setSosMode('kit')}
                >Kit SOS</button>
                <button
                  type="button" role="tab" aria-selected={sosMode === 'imaginal'}
                  className={`sos-mode-tab ${sosMode === 'imaginal' ? 'active' : ''}`}
                  onClick={() => setSosMode('imaginal')}
                >Imagerie</button>
                <button
                  type="button" role="tab" aria-selected={sosMode === 'act'}
                  className={`sos-mode-tab ${sosMode === 'act' ? 'active' : ''}`}
                  onClick={() => setSosMode('act')}
                >ACT</button>
              </div>

              {sosMode === 'kit' && (
                <>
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
                </>
              )}

              {sosMode === 'imaginal' && <ImaginalChecklist />}

              {sosMode === 'act' && (
                <div className="sos-act">
                  <p className="urge-quick-hint">
                    L’envie est là, elle n’a pas à disparaître. Accueille-la sans lutter, puis choisis
                    une action alignée avec ce qui compte pour toi (ACT, Crosby &amp; Twohig 2016).
                  </p>
                  <label className="sos-act-field">
                    <span>Ce qui compte maintenant (valeur)</span>
                    <input
                      value={actValue}
                      onChange={(e) => setActValue(e.target.value)}
                      placeholder="ex. être présent, respecter mon sommeil, protéger ma relation"
                      maxLength={140}
                    />
                  </label>
                  <label className="sos-act-field">
                    <span>Une petite action engagée</span>
                    <input
                      value={actAction}
                      onChange={(e) => setActAction(e.target.value)}
                      placeholder="ex. je pose le téléphone et je vais boire de l’eau"
                      maxLength={140}
                    />
                  </label>
                  {activeUrge && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => updateUrgeEntry(activeUrge.id, { note: composedNote() })}
                    >
                      Garder cette note pour cet urge
                    </button>
                  )}
                </div>
              )}

              {activeUrge && (
                <div className="urge-quick-actions">
                  <button className="btn btn-sm btn-success" onClick={() => finish('surfed')}>🆘 Surfed !</button>
                  <button className="btn btn-sm btn-danger" onClick={() => finish('gave_in')}>😤 Gave in</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
