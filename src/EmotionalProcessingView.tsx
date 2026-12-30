import { useState, useMemo, useEffect } from 'react';
import { EMOTIONS_LIST, type EmotionalEvent } from './types';
import { forecastEmotion, findHelpfulNotes, learnedHalfLives, compareEmotionalEvents, capacityTrendByEmotion, fitPerEmotion, perEmotionSeries, temporalPatterns, buildTherapistReport, checkStreak, buildEmotionalMemory, buildWeeklyReview, detectEmotionsFromText, suggestCoping, type TemporalPattern } from './emotionForecast';
import type { EmotionForecast } from './emotionForecast';
import {
  getEmotionalEvents,
  getEmotionalChecks,
  getMoods,
  getPreferences,
  addEmotionalEvent,
  updateEmotionalEvent,
  deleteEmotionalEvent,
  upsertEmotionalCheck,
  subscribe,
} from './store';
import { localReflection } from './localReflection';
import { todayKey, toDateKey } from './dates';
import Icon from './components/Icon';

// Local civil date (never UTC): a check at 00:30 belongs to the new day.
// The old UTC version silently filed night check-ins under yesterday.
function todayIso(): string { return todayKey(); }

function downloadBlobLocal(content: string, filename: string): void {
  try {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch { /* best-effort */ }
}

export default function EmotionalProcessingView() {
  const [, setTick] = useState(0);
  // Auto-select when there is a single event so the detail (curve, forecast,
  // check-in) is visible immediately — nothing hidden behind an undiscoverable click.
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      const evs = getEmotionalEvents().filter((e: EmotionalEvent) => !e.archived);
      return evs.length === 1 ? evs[0]!.id : null;
    } catch { return null; }
  });
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [situation, setSituation] = useState('');
  const [emotions, setEmotions] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  // Initial intensity at creation: seeds today's check so the curve starts on
  // day 0 instead of waiting for a second visit.
  const [initialIntensity, setInitialIntensity] = useState(5);
  const [aiFilling, setAiFilling] = useState(false);
  const [aiFillInfo, setAiFillInfo] = useState<string | null>(null);

  const handleAiFill = async () => {
    const text = situation.trim();
    if (text.length < 10 || aiFilling) return;
    setAiFilling(true);
    setAiFillInfo(null);
    try {
      const memory = buildEmotionalMemory(
        getEmotionalEvents().map((e) => ({
          id: e.id,
          title: e.title,
          emotions: e.emotions as string[],
          createdAt: e.createdAt,
          archived: e.archived,
          notes: e.notes,
          checks: getEmotionalChecks(e.id).map((c) => ({ date: c.date, intensity: c.intensity, note: c.note })),
        })),
      );
      const content =
        `Nouvel événement à décrire : ${text}\n` +
        (memory ? `\n${memory}\n` : '') +
        `\nRéponds en JSON strict avec exactement ces clés : ` +
        `"title" (titre court, max 6 mots), ` +
        `"emotions" (tableau de 1 à 4 émotions choisies UNIQUEMENT parmi : ${EMOTIONS_LIST.join(', ')}), ` +
        `"actions" (tableau de 2 à 3 actions concrètes et courtes pour faire baisser l'intensité). Tout en français.`;
      const isTauriEnv = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      if (!isTauriEnv) throw new Error('no-tauri');
      const { invoke } = await import('@tauri-apps/api/core');
      const prefs = getPreferences();
      const raw = await invoke<string>('journal_analyze', {
        content,
        personality: 'psychologist',
        summaryJson: '',
        model: prefs.aiModel || null,
        provider: prefs.aiProvider || 'auto',
        apiKey: prefs.aiApiKey || '',
      });
      const parsed = JSON.parse(raw);
      const aiTitle = typeof parsed?.title === 'string' ? parsed.title.trim().slice(0, 80) : '';
      const aiEmotions = Array.isArray(parsed?.emotions)
        ? parsed.emotions.filter((e: unknown): e is string => typeof e === 'string' && (EMOTIONS_LIST as readonly string[]).includes(e)).slice(0, 4)
        : [];
      const aiActions = Array.isArray(parsed?.actions)
        ? parsed.actions.filter((a: unknown): a is string => typeof a === 'string' && a.trim().length > 0).slice(0, 3)
        : [];
      if (!aiTitle && aiEmotions.length === 0 && aiActions.length === 0) throw new Error('bad-shape');
      if (aiTitle) setTitle(aiTitle);
      if (aiEmotions.length > 0) setEmotions(aiEmotions);
      if (aiActions.length > 0) setNotes(aiActions.map((a: string) => `• ${a.trim()}`).join('\n'));
      setAiFillInfo('Champs pré-remplis par l\u2019IA à partir de ta description et de ta mémoire émotionnelle — vérifie et ajuste.');
    } catch {
      // Offline fallback: local keyword guess for emotions only.
      const guess = detectEmotionsFromText(text);
      if (guess.length > 0) {
        setEmotions(guess);
        setAiFillInfo('IA indisponible — émotions devinées localement à partir de tes mots. Titre et actions à compléter.');
      } else {
        setAiFillInfo("IA indisponible (hors-ligne et aucun fournisseur dans Réglages → IA). Remplis à la main.");
      }
    } finally {
      setAiFilling(false);
    }
  };

  // Re-render on store changes. useEffect (not useMemo): the subscription must
  // be disposed on unmount, otherwise every visit leaks one listener.
  useEffect(() => {
    const unsub = subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  const events = getEmotionalEvents().filter((e: EmotionalEvent) => !e.archived);
  const archivedEvents = getEmotionalEvents().filter((e: EmotionalEvent) => e.archived);
  const selected = selectedId ? events.find((e: EmotionalEvent) => e.id === selectedId) ?? null : null;
  const today = todayIso();
  // Quick check-in: today's state per active event, at a glance.
  const todayChecks = new Map(
    events.map((ev) => [ev.id, getEmotionalChecks(ev.id).find((c) => c.date === today)]),
  );
  const checkedTodayCount = [...todayChecks.values()].filter(Boolean).length;
  // Weekly review (7-day window ending today, archived events included so a
  // resolution mid-week still counts in the bilan).
  const weekly = (() => {
    try {
      return buildWeeklyReview(
        getEmotionalEvents().map((e) => ({
          emotions: e.emotions as string[],
          checks: getEmotionalChecks(e.id).map((c) => ({
            date: c.date,
            intensity: c.intensity,
            intensities: c.intensities,
            note: c.note,
          })),
        })),
        today,
      );
    } catch { return null; }
  })();
  const allChecksForLearned = getEmotionalChecks();
  const learnedKey = allChecksForLearned.map((c) => `${c.eventId}:${c.date}:${c.intensity}`).join(',');
  const learned = useMemo(() => {
    try {
      return learnedHalfLives(
        getEmotionalEvents().map((e) => ({
          emotions: e.emotions as string[],
          checks: allChecksForLearned
            .filter((c) => c.eventId === e.id)
            .map((c) => ({ date: c.date, intensity: c.intensity })),
        })),
      );
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnedKey]);
  const trends = useMemo(() => {
    try {
      return capacityTrendByEmotion(
        getEmotionalEvents().map((e) => ({
          emotions: e.emotions as string[],
          checks: allChecksForLearned
            .filter((c) => c.eventId === e.id)
            .map((c) => ({ date: c.date, intensity: c.intensity })),
        })),
      );
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnedKey]);

  const handleCreate = () => {
    if (!title.trim()) return;
    const ev = addEmotionalEvent({
      title: title.trim(),
      situation: situation.trim(),
      emotions: emotions as EmotionalEvent['emotions'],
      notes: notes.trim() || undefined,
    });
    // Seed today's check with the initial intensity (and per-emotion values so
    // the per-emotion views have a starting point).
    const perEmo: Record<string, number> = {};
    for (const emo of emotions) perEmo[emo] = initialIntensity;
    upsertEmotionalCheck(
      ev.id,
      todayIso(),
      initialIntensity,
      undefined,
      Object.keys(perEmo).length ? perEmo : undefined,
    );
    setTitle(''); setSituation(''); setEmotions([]); setNotes(''); setInitialIntensity(5); setShowForm(false);
    setSelectedId(ev.id);
  };

  /** One-click daily check-in from the overview (no need to open the detail). */
  const handleQuickCheck = (ev: EmotionalEvent, value: number) => {
    const today = todayIso();
    const existing = getEmotionalChecks(ev.id).find((c) => c.date === today);
    const perEmo = existing?.intensities
      ?? Object.fromEntries((ev.emotions as string[]).map((emo) => [emo, value]));
    upsertEmotionalCheck(ev.id, today, value, existing?.note, perEmo, existing?.noteEmotions);
  };

  const toggleEmotion = (emo: string) => {
    setEmotions((prev: string[]) => (prev.includes(emo) ? prev.filter((e) => e !== emo) : [...prev, emo].slice(0, 6)));
  };

  return (
    <div className="emotional-view">
      <div className="emotional-header">
        <div className="emotional-head-copy">
          <span className="view-hero-icon"><Icon name="emotions" size={22} /></span>
          <div>
            <h2>Traitement émotionnel</h2>
            <p className="emotional-subtitle">
              Un événement met du temps à s'éteindre. Associe les émotions ressenties, coche chaque jour avec l'intensité du jour,
              et ajoute dans les notes ce qui t'aide à faire baisser la charge — tu verras la courbe fondre.
            </p>
          </div>
        </div>
        {events.length > 0 && (
          <div className="emotional-hero-stats">
            <span className="emotional-stat">
              <strong>{events.length}</strong> événement{events.length > 1 ? 's' : ''} suivi{events.length > 1 ? 's' : ''}
            </span>
            <span className="emotional-stat">
              <strong>{checkedTodayCount}/{events.length}</strong> coché{checkedTodayCount > 1 ? 's' : ''} aujourd'hui
            </span>
            {archivedEvents.length > 0 && (
              <span className="emotional-stat"><strong>{archivedEvents.length}</strong> archivé{archivedEvents.length > 1 ? 's' : ''}</span>
            )}
          </div>
        )}
      </div>

      {events.length > 0 && (
        <section className="emotional-quick" aria-label="Check-in rapide du jour">
          <div className="emotional-quick-head">
            <h3><Icon name="activity" size={16} /> Check-in du jour</h3>
            <span className="emotional-quick-progress">
              {checkedTodayCount}/{events.length} coché{checkedTodayCount !== 1 ? 's' : ''} aujourd'hui
            </span>
          </div>
          <p className="emotional-quick-hint">
            Un clic sur l'intensité du moment suffit — pas besoin d'ouvrir le détail. Tu pourras préciser par émotion ensuite.
          </p>
          <div className="emotional-quick-list">
            {events.map((ev) => {
              const check = todayChecks.get(ev.id);
              return (
                <div key={ev.id} className={`emotional-quick-row${check ? ' done' : ''}`}>
                  <button
                    type="button"
                    className="emotional-quick-title"
                    onClick={() => setSelectedId(ev.id)}
                    title="Ouvrir le détail de cet événement"
                  >
                    {ev.title}
                  </button>
                  <div className="emotional-quick-scale" role="group" aria-label={`Intensité du jour pour ${ev.title}`}>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={`emotional-quick-btn${check?.intensity === v ? ' active' : ''}`}
                        aria-pressed={check?.intensity === v}
                        title={`${v}/10`}
                        onClick={() => handleQuickCheck(ev, v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <span className="emotional-quick-state">{check ? `✓ ${check.intensity}/10` : 'à cocher'}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {weekly && (events.length > 0 || weekly.checkCount > 0) && (
        <section className="emotional-weekly" aria-label="Revue de la semaine">
          <div className="emotional-weekly-head">
            <h3><Icon name="calendar" size={16} /> Revue de la semaine</h3>
            <span className="emotional-weekly-range">{weekly.startDate} → {weekly.endDate}</span>
          </div>
          <div className="emotional-weekly-bars" role="img" aria-label="Intensité moyenne par jour sur 7 jours">
            {weekly.days.map((d) => (
              <div
                key={d.date}
                className={`emotional-weekly-day${d.checks > 0 ? ' has-data' : ''}`}
                title={`${d.date} · ${d.avg !== null ? `${d.avg.toFixed(1)}/10` : '—'}`}
              >
                <div className="emotional-weekly-track">
                  {d.avg !== null && <div className="emotional-weekly-fill" style={{ height: `${(d.avg / 10) * 100}%` }} />}
                </div>
                <span className="emotional-weekly-label">{Number(d.date.slice(8, 10))}</span>
              </div>
            ))}
          </div>
          {weekly.checkCount === 0 ? (
            <p className="emotional-weekly-empty">Aucun check-in cette semaine — une seule coche suffit à relancer la courbe.</p>
          ) : (
            <>
              <p className="emotional-weekly-stats">
                {weekly.checkCount} check-in{weekly.checkCount !== 1 ? 's' : ''} · {weekly.eventCount} événement{weekly.eventCount !== 1 ? 's' : ''} suivi{weekly.eventCount !== 1 ? 's' : ''}
                {weekly.avgIntensity !== null && ` · moyenne ${weekly.avgIntensity.toFixed(1)}/10`}
                {weekly.notesCount > 0 && ` · ${weekly.notesCount} note${weekly.notesCount !== 1 ? 's' : ''}`}
              </p>
              <p className={`emotional-weekly-summary ${weekly.direction}`}>
                {weekly.direction === 'improving' && <Icon name="trendDown" size={14} />}
                {weekly.direction === 'worsening' && <Icon name="trendUp" size={14} />}
                {weekly.direction === 'stable' && <Icon name="minus" size={14} />}
                {weekly.direction === 'unknown' && <Icon name="info" size={14} />}
                {weekly.summary}
              </p>
              {weekly.hardestEmotion && (
                <p className="emotional-weekly-emotion">
                  Émotion la plus chargée : <strong>{weekly.hardestEmotion.emotion}</strong> (moy. {weekly.hardestEmotion.avg.toFixed(1)}/10)
                </p>
              )}
            </>
          )}
        </section>
      )}

      <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
        {showForm ? 'Annuler' : '+ Nouvel événement / trauma'}
      </button>

      {(learned.length > 0 || trends.length > 0) && (
        <div className="emotional-learned">
          <h4><Icon name="ruler" size={15} /> Tes demi-vies apprises</h4>
          <p className="emotional-learned-hint">Apprises sur tes événements passés — elles remplacent les moyennes de la littérature dans tes futures estimations.</p>
          <ul>
            {learned.map((l) => {
              const trend = trends.find((t) => t.emotion === l.emotion);
              return (
                <li key={l.emotion}>
                  <strong>{l.emotion}</strong> : ≈{l.halfLifeDays < 10 ? l.halfLifeDays.toFixed(1) : Math.round(l.halfLifeDays)} j
                  <span className="emotional-learned-n"> ({l.events} événement{l.events !== 1 ? 's' : ''})</span>
                  {trend && trend.direction === 'growing' && (
                    <span className="emotional-trend-badge up" title="Tes demi-vies raccourcissent : tu digères plus vite qu'avant"><Icon name="trendUp" size={12} /> capacité +</span>
                  )}
                  {trend && trend.direction === 'stable' && (
                    <span className="emotional-trend-badge"><Icon name="minus" size={12} /> stable</span>
                  )}
                  {trend && trend.direction === 'declining' && (
                    <span className="emotional-trend-badge down" title="Tes demi-vies s'allongent : contexte plus dur ou soutien à renforcer"><Icon name="trendDown" size={12} /> à surveiller</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showForm && (
        <div className="emotional-form">
          <input placeholder="Titre — ex: Conflit avec X" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea placeholder="Situation — que s'est-il passé ?" value={situation} onChange={(e) => setSituation(e.target.value)} rows={3} />
          <div className="emotional-ai-fill-row">
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={handleAiFill}
              disabled={aiFilling || situation.trim().length < 10}
              title="L'IA propose un titre, détecte les émotions et suggère des actions à partir de ta description et de ta mémoire émotionnelle"
            >
              {aiFilling ? 'Analyse en cours…' : <><Icon name="sparkles" size={14} /> Remplir avec l\u2019IA</>}
            </button>
            {aiFillInfo && <span className="emotional-ai-fill-info">{aiFillInfo}</span>}
          </div>
          <div className="emotional-emotions">
            {EMOTIONS_LIST.map((emo) => (
              <button
                key={emo}
                type="button"
                className={`emotional-chip ${emotions.includes(emo) ? 'active' : ''}`}
                onClick={() => toggleEmotion(emo)}
              >
                {emo}
              </button>
            ))}
          </div>
          <textarea placeholder="Notes — choses à faire pour diminuer l'intensité (optionnel)" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          <div className="emotional-initial">
            <label htmlFor="emotional-initial-range">
              Intensité ressentie maintenant : <strong>{initialIntensity}/10</strong>
            </label>
            <input
              id="emotional-initial-range"
              type="range"
              min={1}
              max={10}
              step={1}
              value={initialIntensity}
              onChange={(e) => setInitialIntensity(Number(e.target.value))}
            />
            <span className="emotional-initial-hint">Le jour 1 est ainsi déjà coché — la courbe démarre tout de suite.</span>
          </div>
          <button className="btn btn-primary" onClick={handleCreate}>Créer</button>
        </div>
      )}

      <div className="emotional-layout">
        <div className="emotional-list">
          {events.length === 0 && <p className="empty-hint">Aucun événement — crée le premier ci-dessus.</p>}
          {events.map((ev) => {
            const checks = getEmotionalChecks(ev.id).sort((a, b) => a.date.localeCompare(b.date));
            const last = checks[checks.length - 1];
            const avg = checks.length ? (checks.reduce((s, c) => s + c.intensity, 0) / checks.length).toFixed(1) : '—';
            const todayStr = todayIso();
            const doneToday = checks.some((c) => c.date === todayStr);
            const mini: ReturnType<typeof forecastEmotion> | null = (() => {
              try {
                return forecastEmotion(checks.map((c) => ({ date: c.date, intensity: c.intensity })), ev.emotions);
              } catch { return null; }
            })();
            const isOpen = selectedId === ev.id;
            return (
              <div
                key={ev.id}
                className={`emotional-card${isOpen ? ' selected' : ''}`}
                onClick={() => setSelectedId(isOpen ? null : ev.id)}
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                title="Cliquer pour ouvrir le détail : courbe, prévision, coche du jour"
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(isOpen ? null : ev.id); } }}
              >
                <div className="emotional-card-top">
                  <span className="emotional-card-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                  <strong>{ev.title}</strong>
                  <span className={`emotional-today-dot${doneToday ? ' done' : ''}`} title={doneToday ? "Coché aujourd'hui" : "Pas encore coché aujourd'hui"}>{doneToday ? '●' : '○'}</span>
                  <button className="btn btn-sm btn-ghost" onClick={(e) => { e.stopPropagation(); updateEmotionalEvent(ev.id, { archived: true }); }}>Archiver</button>
                  <button className="btn btn-sm btn-ghost" onClick={(e) => { e.stopPropagation(); if (confirm('Supprimer ?')) deleteEmotionalEvent(ev.id); }}>✕</button>
                </div>
                <p className="emotional-card-situation">{ev.situation}</p>
                <div className="emotional-card-emotions">
                  {ev.emotions.map((emo) => <span key={emo} className="emotional-chip small active">{emo}</span>)}
                </div>
                <div className="emotional-card-meta">
                  {checks.length === 0
                    ? 'aucun jour coché — cliquez pour commencer'
                    : `${checks.length} jour${checks.length !== 1 ? 's' : ''} coché${checks.length !== 1 ? 's' : ''} · dernière intensité ${last ? `${last.intensity}/10` : '—'} · moy ${avg}`}
                  {(() => { const s = checkStreak(checks, todayIso()); return s >= 2 ? <>{' · '}<Icon name="flame" size={12} /> {s} j d'affilée</> : null; })()}
                  {mini && mini.daysRemaining !== null && ` · ≈${mini.daysRemaining} j restants`}
                  {mini && mini.relapsed && <>{' · '}<Icon name="alert" size={12} /> rechute</>}
                </div>
                {ev.notes && <p className="emotional-card-notes"><Icon name="note" size={12} /> {ev.notes}</p>}
                {!isOpen && <div className="emotional-card-open">Voir la courbe, la prévision et cocher aujourd'hui →</div>}
              </div>
            );
          })}
        </div>

        {selected && <EventDetail key={selected.id} event={selected} onClose={() => setSelectedId(null)} />}
      </div>

      {archivedEvents.length > 0 && (
        <details className="emotional-archived">
          <summary><Icon name="archive" size={14} /> <span>Événements archivés ({archivedEvents.length})</span></summary>
          <ul>
            {archivedEvents.map((ev) => {
              const checks = getEmotionalChecks(ev.id).sort((a, b) => a.date.localeCompare(b.date));
              const peak = checks.reduce((m, c) => Math.max(m, c.intensity), 0);
              const last = checks[checks.length - 1];
              return (
                <li key={ev.id} className="emotional-archived-row">
                  <div className="emotional-archived-info">
                    <strong>{ev.title}</strong>
                    <span className="emotional-archived-meta">
                      {ev.emotions.join(', ')}
                      {checks.length > 0 && ` · pic ${peak}/10 · ${checks.length} j suivis`}
                      {last && ` · dernière intensité ${last.intensity}/10 (${last.date})`}
                    </span>
                  </div>
                  <div className="emotional-archived-actions">
                    <button className="btn btn-sm btn-ghost" onClick={() => updateEmotionalEvent(ev.id, { archived: false })}>
                      Restaurer
                    </button>
                    <button className="btn btn-sm btn-ghost" onClick={() => { if (confirm('Supprimer définitivement ?')) deleteEmotionalEvent(ev.id); }}>
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

function EventDetail({ event, onClose }: { event: EmotionalEvent; onClose: () => void }) {
  const [intensity, setIntensity] = useState(5);
  const [note, setNote] = useState('');
  const [editNotes, setEditNotes] = useState(event.notes ?? '');
  const checks = getEmotionalChecks(event.id).sort((a, b) => a.date.localeCompare(b.date));
  const today = todayIso();
  const todayCheck = checks.find((c) => c.date === today);
  // Per-emotion sliders, prefilled from today's check. The parent keys this
  // component by event id, so state resets naturally when switching events.
  const [emoIntensities, setEmoIntensities] = useState<Record<string, number>>(
    () => todayCheck?.intensities ?? Object.fromEntries(event.emotions.map((e) => [e, 5])),
  );
  const [editingEmotions, setEditingEmotions] = useState(false);
  const [closureText, setClosureText] = useState(event.closureNote ?? '');
  // Per-emotion focus: null = whole event ("Toutes"), else one emotion to
  // dissect (evolution, notes, estimation, coping, action items).
  const [focusEmotion, setFocusEmotion] = useState<string | null>(null);
  // Emotion tags for the daily note being written (sticky across checks).
  const [noteEmoTags, setNoteEmoTags] = useState<string[]>([]);
  const effEmo: Record<string, number> = emoIntensities;

  const [noteReplies, setNoteReplies] = useState<Record<string, { loading: boolean; text: string }>>({});

  const handleReplyToNote = async (checkId: string, date: string, note: string) => {
    if (noteReplies[checkId]?.loading) return;
    setNoteReplies((m) => ({ ...m, [checkId]: { loading: true, text: '' } }));
    try {
      const content =
        `Dans le cadre de l'événement « ${event.title} » (${event.emotions.join(', ')}) : ${event.situation}\n` +
        `Note du ${date} : « ${note} »\n` +
        `Réponds en 2 à 4 phrases, en français : valide puis propose UNE micro-action concrète liée à cette note. Pas de JSON, juste le texte.`;
      const isTauriEnv = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      if (!isTauriEnv) throw new Error('no-tauri');
      const { invoke } = await import('@tauri-apps/api/core');
      const prefs = getPreferences();
      const raw = await invoke<string>('journal_analyze', {
        content,
        personality: 'psychologist',
        summaryJson: '',
        model: prefs.aiModel || null,
        provider: prefs.aiProvider || 'auto',
        apiKey: prefs.aiApiKey || '',
      });
      setNoteReplies((m) => ({ ...m, [checkId]: { loading: false, text: raw.trim().slice(0, 1200) } }));
    } catch {
      try {
        const fallback = localReflection(`Note du ${date} : ${note}`, 'psychologist');
        setNoteReplies((m) => ({ ...m, [checkId]: { loading: false, text: fallback } }));
      } catch {
        setNoteReplies((m) => {
          const next = { ...m };
          delete next[checkId];
          return next;
        });
      }
    }
  };

  const checksKey = checks.map((c) => `${c.date}:${c.intensity}:${c.note ?? ''}:${(c.noteEmotions ?? []).join('+')}`).join(',');
  const emotionsKey = event.emotions.join(',');
  const moods = useMemo(() => {
    try { return getMoods(); } catch { return {}; }
  }, []);
  const moodsKey = Object.keys(moods).length;
  const forecast: EmotionForecast | null = useMemo(() => {
    if (checks.length === 0) return null;
    const history: { emotions: string[]; checks: { date: string; intensity: number }[] }[] = (() => {
      try {
        const siblingEvents = getEmotionalEvents().filter((e) => e.id !== event.id);
        const allChecks = getEmotionalChecks();
        return siblingEvents.map((e) => ({
          emotions: e.emotions as string[],
          checks: allChecks
            .filter((c) => c.eventId === e.id)
            .map((c) => ({ date: c.date, intensity: c.intensity })),
        }));
      } catch { return []; }
    })();
    try {
      return forecastEmotion(
        checks.map((c) => ({ date: c.date, intensity: c.intensity })),
        event.emotions as string[],
        { personalHistory: history, moods },
      );
    } catch { return null; }
  // Keys are stable serializations of checks/emotions/moods: recompute only when data changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey, emotionsKey, moodsKey, checks.length, event.id]);

  const helpfulNotes = useMemo(() => {
    try {
      return findHelpfulNotes(checks.map((c) => ({ date: c.date, intensity: c.intensity, note: c.note })));
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey]);

  const [compareId, setCompareId] = useState<string | null>(null);
  const compareCandidates = useMemo(() => {
    try {
      const allChecks = getEmotionalChecks();
      return getEmotionalEvents()
        .filter((e) => e.id !== event.id && e.emotions.some((m) => event.emotions.includes(m)))
        .map((e) => ({
          id: e.id,
          title: e.title,
          shared: e.emotions.filter((m) => event.emotions.includes(m)).length,
          checks: allChecks.filter((c) => c.eventId === e.id).length,
        }))
        .sort((a, b) => b.shared - a.shared || b.checks - a.checks);
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey, event.id]);
  const comparison = useMemo(() => {
    if (!compareId) return null;
    try {
      const allChecks = getEmotionalChecks();
      const past = getEmotionalEvents().find((e) => e.id === compareId);
      if (!past) return null;
      return compareEmotionalEvents(
        {
          emotions: event.emotions as string[],
          checks: checks.map((c) => ({ date: c.date, intensity: c.intensity })),
        },
        {
          emotions: past.emotions as string[],
          checks: allChecks.filter((c) => c.eventId === past.id).map((c) => ({ date: c.date, intensity: c.intensity })),
        },
      );
    } catch { return null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareId, checksKey]);

  const resolvable = checks.length >= 3 && checks.slice(-3).every((c) => c.intensity <= 2);

  // Build 30-day strip (local dates — must match the keys checks are saved under)
  const days: { iso: string; check?: typeof checks[number] }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = toDateKey(d);
    days.push({ iso, check: checks.find((c) => c.date === iso) });
  }
  const maxIntensity = 10;

  const handleCheckToday = () => {
    const perEmo: Record<string, number> = {};
    for (const emo of event.emotions) {
      const v = effEmo[emo];
      if (typeof v === 'number' && Number.isFinite(v)) perEmo[emo] = Math.min(10, Math.max(1, Math.round(v)));
    }
    const tags = noteEmoTags.filter((t) => (event.emotions as string[]).includes(t));
    upsertEmotionalCheck(event.id, today, intensity, note.trim() || undefined, Object.keys(perEmo).length ? perEmo : undefined, tags.length > 0 ? tags : undefined);
    setNote('');
  };

  const toggleNoteEmoTag = (emo: string) => {
    setNoteEmoTags((prev) => (prev.includes(emo) ? prev.filter((e) => e !== emo) : [...prev, emo].slice(0, 6)));
  };

  const perEmotionFits = useMemo(() => {
    try {
      return fitPerEmotion(checks, event.emotions as string[]);
    } catch { return []; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey]);

  const timePatterns: TemporalPattern | null = useMemo(() => {
    try {
      return temporalPatterns(checks);
    } catch { return null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey]);

  const emotionKey = (event.emotions as string[]).join('|');
  const copingTracks = useMemo(() => {
    try {
      return suggestCoping(emotionKey.split('|').filter(Boolean));
    } catch { return []; }
  }, [emotionKey]);

  const handleExportTherapist = () => {
    try {
      const md = buildTherapistReport(
        { title: event.title, situation: event.situation, emotions: event.emotions as string[], createdAt: event.createdAt, notes: event.notes, closureNote: event.closureNote },
        checks,
        forecast ? {
          daysRemaining: forecast.daysRemaining, loDays: forecast.loDays, hiDays: forecast.hiDays,
          halfLifeDays: forecast.halfLifeDays, confidence: forecast.confidence, method: forecast.method,
          relapsed: forecast.relapsed,
        } : null,
        helpfulNotes,
        perEmotionFits,
      );
      const safe = event.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'evenement';
      const filename = `suivi-emotionnel-${safe}-${today}.md`;
      import('@tauri-apps/api/core').then(({ invoke }) =>
        invoke('export_file', { jsonData: md }).catch(() => {
          downloadBlobLocal(md, filename);
        }),
      ).catch(() => downloadBlobLocal(md, filename));
    } catch { /* best-effort */ }
  };

  return (
    <div className="emotional-detail">
      <div className="emotional-detail-head">
        <h3>{event.title}</h3>
        <button className="btn btn-sm btn-ghost" onClick={onClose}>Fermer</button>
      </div>
      <p className="emotional-detail-situation">{event.situation}</p>
      {event.closureNote && (
        <p className="emotional-closure-done" title="Phrase de sens écrite à la clôture"><Icon name="heart" size={14} /> Ce que ça m'a appris : « {event.closureNote} »</p>
      )}
      <div className="emotional-detail-emotions">
        {event.emotions.map((emo) => <span key={emo} className="emotional-chip small active">{emo}</span>)}
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => setEditingEmotions((v) => !v)}
          title="Ajouter ou retirer des émotions associées (ex : la colère arrive plus tard)"
        >
          {editingEmotions ? 'OK' : '+ Émotion'}
        </button>
      </div>
      {editingEmotions && (
        <div className="emotional-emotions" style={{ marginBottom: 10 }}>
          {EMOTIONS_LIST.map((emo) => {
            const active = event.emotions.includes(emo);
            return (
              <button
                key={emo}
                type="button"
                className={`emotional-chip${active ? ' active' : ''}`}
                onClick={() => {
                  const next = active
                    ? event.emotions.filter((e) => e !== emo)
                    : [...event.emotions, emo].slice(0, 6);
                  updateEmotionalEvent(event.id, { emotions: next });
                }}
              >
                {emo}
              </button>
            );
          })}
        </div>
      )}

      {(event.emotions as string[]).length > 1 && (
        <div className="emotional-focus-tabs" role="tablist" aria-label="Analyser par émotion">
          <button
            type="button"
            role="tab"
            aria-selected={focusEmotion === null}
            className={`emotional-chip small${focusEmotion === null ? ' active' : ''}`}
            onClick={() => setFocusEmotion(null)}
            title="Vue d'ensemble de l'événement"
          >
            Toutes
          </button>
          {(event.emotions as string[]).map((emo) => (
            <button
              key={emo}
              type="button"
              role="tab"
              aria-selected={focusEmotion === emo}
              className={`emotional-chip small${focusEmotion === emo ? ' active' : ''}`}
              onClick={() => setFocusEmotion(focusEmotion === emo ? null : emo)}
              title={`Analyser « ${emo} » seule : évolution, notes, estimation, coping, actions`}
            >
              {emo}
            </button>
          ))}
        </div>
      )}
      {focusEmotion && (
        <EmotionFocusPanel
          focus={focusEmotion}
          checks={checks}
          strip={days}
          perEmotionFits={perEmotionFits}
          copingTracks={copingTracks}
          onUnfocus={() => setFocusEmotion(null)}
        />
      )}

      <div className="emotional-notes-edit">
        <textarea
          placeholder="Choses à faire pour diminuer l'intensité au fil des jours..."
          value={editNotes}
          onChange={(e) => setEditNotes(e.target.value)}
          rows={2}
          onBlur={() => { if (editNotes !== event.notes) updateEmotionalEvent(event.id, { notes: editNotes }); }}
        />
      </div>

      <div className="emotional-today-check">
        <h4>Aujourd'hui — {today}</h4>
        {todayCheck ? (
          <p className="emotional-today-done">✓ Cochée : intensité {todayCheck.intensity}/10 {todayCheck.note ? `— ${todayCheck.note}` : ''}</p>
        ) : null}
        <div className="emotional-today-form">
          <label>Charge globale du jour
            <input type="range" min={1} max={10} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} />
            <span className="emotional-intensity-value">{intensity}/10</span>
          </label>
          {event.emotions.map((emo) => (
            <label key={emo} className="emotional-emo-slider">{emo}
              <input
                type="range" min={1} max={10}
                value={effEmo[emo] ?? 5}
                onChange={(e) => setEmoIntensities({ ...effEmo, [emo]: Number(e.target.value) })}
              />
              <span className="emotional-intensity-value">{effEmo[emo] ?? 5}/10</span>
            </label>
          ))}
          <input placeholder="Note du jour (optionnel)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="note-emo-tags" title="De quelle(s) émotion(s) parle cette note ? (vide = note globale)">
            {(event.emotions as string[]).map((emo) => (
              <button
                key={emo}
                type="button"
                className={`emotional-chip small${noteEmoTags.includes(emo) ? ' active' : ''}`}
                onClick={() => toggleNoteEmoTag(emo)}
                title={noteEmoTags.includes(emo) ? `Retirer le tag « ${emo} »` : `Tagguer la note « ${emo} »`}
              >
                {emo}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={handleCheckToday}>{todayCheck ? 'Mettre à jour' : 'Cocher aujourd\'hui'}</button>
        </div>
      </div>

      <div className="emotional-curve">
        <h4>Courbe d'intensité (30 jours + projection 7 j)</h4>
        <div className="emotional-bars">
          {days.map(({ iso, check }) => {
            const day = Number(iso.slice(8, 10));
            const isToday = iso === today;
            return (
              <div key={iso} className={`emotional-bar-wrap ${isToday ? 'today' : ''}`} title={`${iso} · ${check ? `${check.intensity}/10` : '—'}`}>
                <div className="emotional-bar-track">
                  {check && <div className="emotional-bar-fill" style={{ height: `${(check.intensity / maxIntensity) * 100}%` }} />}
                </div>
                <span className="emotional-bar-label">{day}</span>
              </div>
            );
          })}
          {(forecast?.projection ?? []).map((p) => (
            <div key={`proj-${p.date}`} className="emotional-bar-wrap projected" title={`${p.date} · projection ≈${p.intensity}/10`}>
              <div className="emotional-bar-track">
                <div className="emotional-bar-fill projected" style={{ height: `${(p.intensity / maxIntensity) * 100}%` }} />
              </div>
              <span className="emotional-bar-label">{Number(p.date.slice(8, 10))}</span>
            </div>
          ))}
        </div>
        {checks.length >= 3 && (
          <p className="emotional-trend">
            {(() => {
              const first = checks[0].intensity;
              const last = checks[checks.length - 1].intensity;
              const diff = last - first;
              if (diff < -1) return `En baisse de ${Math.abs(diff)} pts depuis le début — tu avances.`;
              if (diff > 1) return `En hausse de ${diff} pts — observe sans juger, note ce qui a changé.`;
              return 'Stable — la constance fait le travail, continue de cocher.';
            })()}
          </p>
        )}
      </div>

      {forecast && (
        <div className="emotional-forecast">
          <h4><Icon name="target" size={15} /> Estimation — jours restants</h4>
          {forecast.relapsed && (
            <p className="emotional-relapse">
              <Icon name="alert" size={14} /> Rebond détecté : l'intensité est repartie à la hausse. L'estimation repart du rebond
              ({forecast.fitStartDate}) au lieu de moyenner à travers la cassure.
            </p>
          )}
          {forecast.daysRemaining === null ? (
            <p className="emotional-forecast-none">
              Pas de décroissance détectée pour l'instant — la courbe ne descend pas encore.
              Continue de cocher chaque jour ; dès qu'une tendance se dessine, l'estimation apparaîtra.
            </p>
          ) : forecast.daysRemaining === 0 ? (
            <p className="emotional-forecast-done">
              <Icon name="check" size={14} /> Seuil déjà atteint — l'intensité est retombée à un niveau résiduel. Tu peux archiver l'événement quand tu veux.
            </p>
          ) : (
            <>
              <p className="emotional-forecast-main">
                Intensité ≤ 2/10 estimée dans <strong>≈{forecast.daysRemaining} jour{forecast.daysRemaining !== 1 ? 's' : ''}</strong>
                {forecast.loDays !== null && forecast.hiDays !== null && (
                  <> <span className="emotional-forecast-range">(fourchette {forecast.loDays}–{forecast.hiDays} j)</span></>
                )}
              </p>
              <p className="emotional-forecast-meta">
                Demi-vie estimée : {forecast.halfLifeDays < 10 ? forecast.halfLifeDays.toFixed(1) : Math.round(forecast.halfLifeDays)} j
                {' · '}confiance {forecast.confidence === 'high' ? 'haute' : forecast.confidence === 'medium' ? 'moyenne' : 'faible'}
                {' · '}base {forecast.method === 'personal' ? 'tes données seules' : forecast.method === 'blended' ? 'tes données + ordre de grandeur littérature' : 'littérature seule (peu de points) — la fourchette se resserrera'}
                {' · '}n={forecast.n}{forecast.rSquared !== null ? ` · R²=${forecast.rSquared.toFixed(2)}` : ''}
                {forecast.moodAdjusted ? ' · humeur du jour prise en compte' : ''}
              </p>
            </>
          )}
          {resolvable && (
            <div className="emotional-resolve">
              <p>
                <Icon name="heart" size={14} /> Intensité résiduelle depuis {checks.slice(-3)[0]?.date} — l'événement semble digéré.
                Avant de l'archiver, une phrase de sens : mettre des mots sur ce que ça t'a appris accélère la résolution (bien plus que cocher).
              </p>
              <input
                className="emotional-closure-input"
                placeholder="Qu'est-ce que ça m'a appris ? (une phrase suffit)"
                value={closureText}
                onChange={(e) => setClosureText(e.target.value)}
                maxLength={500}
              />
              <div className="emotional-resolve-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    updateEmotionalEvent(event.id, {
                      archived: true,
                      ...(closureText.trim() ? { closureNote: closureText.trim().slice(0, 500) } : {}),
                    });
                    onClose();
                  }}
                >
                  Archiver comme résolu
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => { updateEmotionalEvent(event.id, { archived: true }); onClose(); }}
                  title="Archiver sans phrase de sens"
                >
                  Archiver sans phrase
                </button>
              </div>
            </div>
          )}
          {forecast.rumination && (
            <p className="emotional-rumination-note" title="L'humiliation décroît vite puis rumine : la courbe suit une lente traîne avec des micro-pics de replay (soirs j+2, j+5)">
              <Icon name="info" size={13} /> Mode rumination : décroissance rapide puis lente traîne — des micro-pics le soir sont normaux, pas des rechutes.
            </p>
          )}
        </div>
      )}

      {copingTracks.length > 0 && (
        <div className="emotional-coping">
          <h4><Icon name="compass" size={15} /> Pistes de coping adaptées</h4>
          <p className="emotional-coping-hint">
            {(event.emotions as string[]).includes('Humiliation')
              ? 'Humiliation = blessure externe + injustice : ça se répare vers l\u2019extérieur (limites, lien choisi), pas en te jugeant.'
              : 'Honte = auto-évaluation interne : ça se répare vers l\u2019intérieur (bienveillance, réévaluation), pas en te punissant.'}
          </p>
          <ul>
            {copingTracks.map((c) => (
              <li key={`${c.emotion}-${c.track}`}>
                <strong>{c.track}</strong> <span className="emotional-coping-source">({c.emotion} · {c.source})</span>
                <br />{c.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {helpfulNotes.length > 0 && (
        <div className="emotional-helpful">
          <h4><Icon name="lightbulb" size={15} /> Ce qui a fait baisser (à réappliquer)</h4>
          <p className="emotional-helpful-hint">Notes écrites juste avant une baisse ≥ 2 pts — corrélation, pas preuve. À retester délibérément.</p>
          <ul>
            {helpfulNotes.map((h) => (
              <li key={`${h.date}-${h.note.slice(0, 20)}`}>
                <span className="emotional-helpful-drop">−{h.drop}</span> « {h.note} » <span className="emotional-helpful-date">({h.date})</span>
                {h.copingTags.map((t) => (
                  <span key={t} className="emotional-coping-tag" title="Piste de coping détectée dans cette note">{t}</span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}

      {compareCandidates.length > 0 && (
        <div className="emotional-compare">
          <h4><Icon name="refresh" size={15} /> Comparer à un épisode passé du même type</h4>
          <select
            className="emotional-compare-select"
            value={compareId ?? ''}
            onChange={(e) => setCompareId(e.target.value || null)}
            aria-label="Choisir un épisode passé à comparer"
          >
            <option value="">— choisir un épisode —</option>
            {compareCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({c.shared} émotion{c.shared !== 1 ? 's' : ''} en commun, {c.checks} cochés)
              </option>
            ))}
          </select>
          {comparison && (
            <div className="emotional-compare-table">
              <div className="emotional-compare-row emotional-compare-head">
                <span></span><span>Épisode actuel</span><span>Épisode passé</span>
              </div>
              <div className="emotional-compare-row">
                <span>Émotions communes</span><span className="emotional-compare-span">{comparison.sharedEmotions.join(', ')}</span>
              </div>
              <div className="emotional-compare-row">
                <span>Pic d'intensité</span><span>{comparison.currentPeak}/10</span><span>{comparison.pastPeak}/10</span>
              </div>
              <div className="emotional-compare-row">
                <span>Jours suivis</span><span>{comparison.currentDays}</span><span>{comparison.pastDays}</span>
              </div>
              <div className="emotional-compare-row">
                <span>Demi-vie ajustée</span>
                <span>{comparison.currentHalfLife !== null ? `≈${comparison.currentHalfLife < 10 ? comparison.currentHalfLife.toFixed(1) : Math.round(comparison.currentHalfLife)} j` : '—'}</span>
                <span>{comparison.pastHalfLife !== null ? `≈${comparison.pastHalfLife < 10 ? comparison.pastHalfLife.toFixed(1) : Math.round(comparison.pastHalfLife)} j` : '—'}</span>
              </div>
              <div className="emotional-compare-row">
                <span>Jours jusqu'au calme (≤2)</span>
                <span>{comparison.currentDaysToCalm !== null ? `≈${comparison.currentDaysToCalm} j` : '—'}</span>
                <span>{comparison.pastDaysToCalm !== null ? `≈${comparison.pastDaysToCalm} j` : '—'}</span>
              </div>
              <p className="emotional-compare-verdict">
                {comparison.verdict === 'faster' && `Tu digères ${comparison.halfLifeDeltaPct}% plus vite que cet épisode passé — ta capacité progresse.`}
                {comparison.verdict === 'slower' && `Cet épisode met ${comparison.halfLifeDeltaPct !== null ? Math.abs(comparison.halfLifeDeltaPct) : ''}% plus de temps à fondre — qu'est-ce qui diffère (contexte, soutien, sommeil) ? Note-le.`}
                {comparison.verdict === 'similar' && 'Trajectoire comparable à l\u2019épisode passé — même rythme, mêmes leviers.'}
                {comparison.verdict === 'unknown' && 'Pas assez de recul des deux côtés pour comparer les vitesses.'}
              </p>
            </div>
          )}
        </div>
      )}

      {perEmotionFits.some((p) => p.halfLifeDays !== null) && (
        <div className="emotional-per-emotion">
          <h4>Par émotion</h4>
          <ul>
            {perEmotionFits.filter((p) => p.halfLifeDays !== null).map((p) => (
              <li key={p.emotion}>
                <strong>{p.emotion}</strong> : demi-vie ≈{p.halfLifeDays! < 10 ? p.halfLifeDays!.toFixed(1) : Math.round(p.halfLifeDays!)} j
                {p.daysRemaining !== null ? ` · ≈${p.daysRemaining} j restants` : ''}
                <span className="emotional-learned-n"> (n={p.n}{p.rSquared !== null ? `, R²=${p.rSquared.toFixed(2)}` : ''})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {timePatterns && (timePatterns.peakDow !== null || timePatterns.peakHour !== null) && (
        <div className="emotional-temporal">
          <h4><Icon name="clock" size={15} /> Quand ça pique le plus</h4>
          <p>
            {timePatterns.peakDow !== null && (
              <>Pics (≥7/10) concentrés le <strong>{['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][timePatterns.peakDow]}</strong> ({timePatterns.peakDowCount}×). </>
            )}
            {timePatterns.peakHour !== null && (
              <>Heure la plus fréquente : <strong>{timePatterns.peakHour}h</strong> ({timePatterns.peakHourCount}×).</>
            )}
            {' '}Sur {timePatterns.totalChecks} relevés — descriptif, pas prédictif.
          </p>
        </div>
      )}

      <div className="emotional-export">
        <button className="btn btn-sm btn-ghost" onClick={handleExportTherapist} title="Génère un résumé lisible pour un professionnel">
          <Icon name="download" size={14} /> Exporter pour mon thérapeute (.md)
        </button>
      </div>

      <div className="emotional-history">
        <h4>Historique</h4>
        {checks.length === 0 && <p className="empty-hint">Aucun jour coché — coche aujourd'hui pour démarrer la courbe.</p>}
        {checks.slice().reverse().map((c) => (
          <div key={c.id}>
            <div className="emotional-history-row">
              <span className="emotional-history-date">{c.date}</span>
              <span className="emotional-history-intensity">{c.intensity}/10</span>
              {c.note && <span className="emotional-history-note">{c.note}</span>}
              {(c.noteEmotions ?? []).length > 0 && (
                <span className="emotional-history-tags" title={`Note à propos de : ${(c.noteEmotions ?? []).join(', ')}`}>
                  {(c.noteEmotions ?? []).map((t) => (
                    <span key={t} className="emotional-coping-tag">{t}</span>
                  ))}
                </span>
              )}
              {c.note && (
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => handleReplyToNote(c.id, c.date, c.note as string)}
                  disabled={!!noteReplies[c.id]?.loading}
                  title="L'IA répond à cette note dans son contexte"
                >
                  {noteReplies[c.id]?.loading ? '…' : '↩ Répondre'}
                </button>
              )}
            </div>
            {noteReplies[c.id]?.text && (
              <p className="emotional-note-reply"><Icon name="bot" size={14} /> {noteReplies[c.id]!.text}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function EmotionFocusPanel({ focus, checks, strip, perEmotionFits, copingTracks, onUnfocus }: {
  focus: string;
  checks: ReturnType<typeof getEmotionalChecks>;
  strip: { iso: string }[];
  perEmotionFits: ReturnType<typeof fitPerEmotion>;
  copingTracks: ReturnType<typeof suggestCoping>;
  onUnfocus: () => void;
}) {
  const series = perEmotionSeries(checks, focus);
  const byDate = new Map(series.map((p) => [p.date, p.value]));
  const hasValues = series.some((p) => p.value !== null);
  const fit = perEmotionFits.find((p) => p.emotion === focus);
  const taggedNotes = checks.filter((c) => c.note && (c.noteEmotions ?? []).includes(focus));
  const coping = copingTracks.filter((c) => c.emotion === focus);
  return (
    <div className="emotional-focus-panel" role="tabpanel" aria-label={`Analyse de ${focus}`}>
      <div className="emotional-focus-head">
        <h4><Icon name="search" size={15} /> <span>{focus} — analyse</span></h4>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onUnfocus} title="Revenir à la vue d'ensemble">
          Toutes
        </button>
      </div>

      <div className="emotional-focus-block">
        <h5>Évolution</h5>
        {!hasValues ? (
          <p className="empty-hint">Aucun relevé par émotion pour « {focus} » — coche avec les curseurs par émotion et sa trajectoire apparaîtra ici.</p>
        ) : (
          <div className="emotional-bars per-emotion" role="img" aria-label={`Trajectoire de ${focus}`}>
            {strip.map(({ iso }) => {
              const v = byDate.get(iso) ?? null;
              const day = Number(iso.slice(8, 10));
              return (
                <div key={iso} className="emotional-bar-wrap" title={`${iso} · ${v !== null ? `${v}/10` : '—'}`}>
                  <div className="emotional-bar-track">
                    {v !== null && <div className="emotional-bar-fill per-emotion-fill" style={{ height: `${(v / 10) * 100}%` }} />}
                  </div>
                  <span className="emotional-bar-label">{day}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="emotional-focus-block">
        <h5>Estimation</h5>
        {fit && fit.halfLifeDays !== null ? (
          <p className="emotional-focus-est">
            Demi-vie ≈{fit.halfLifeDays < 10 ? fit.halfLifeDays.toFixed(1) : Math.round(fit.halfLifeDays)} j
            {fit.daysRemaining !== null ? ` · ≈${fit.daysRemaining} j restants` : ''}
            <span className="emotional-learned-n"> (n={fit.n}{fit.rSquared !== null ? `, R²=${fit.rSquared.toFixed(2)}` : ''})</span>
          </p>
        ) : (
          <p className="empty-hint">Pas encore de trajectoire mesurable pour « {focus} » — il faut 3 relevés avec curseurs par émotion.</p>
        )}
      </div>

      <div className="emotional-focus-block">
        <h5>Notes liées ({taggedNotes.length})</h5>
        {taggedNotes.length === 0 ? (
          <p className="empty-hint">Aucune note taggée « {focus} » — écris la note du jour avec son tag ci-dessous.</p>
        ) : (
          <ul className="emotional-focus-notes">
            {taggedNotes.map((c) => (
              <li key={c.id}>
                <span className="emotional-history-date">{c.date}</span> « {c.note} »
              </li>
            ))}
          </ul>
        )}
      </div>

      {coping.length > 0 && (
        <div className="emotional-focus-block">
          <h5>Pistes de coping — {focus}</h5>
          <ul className="emotional-focus-coping">
            {coping.map((c) => (
              <li key={c.track}><strong>{c.track}</strong> — {c.detail}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
