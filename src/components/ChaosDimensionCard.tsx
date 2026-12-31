import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { ChaosDimension, Habit } from '../types';
import type { ChaosDimensionReport } from '../store';
import {
  addChaosBoost,
  addChaosEvent,
  deleteChaosBoost,
  deleteChaosEvent,
  getChaosEventMemory,
  getCheckIn,
  toggleChaosBoost,
  toggleCheckIn,
} from '../store';
import { getDimensionAccent } from '../chaosDimensions';
import PrincipleTriggersPanel from './PrincipleTriggersPanel';

/** Display helper: integer when whole, one decimal otherwise (2 → "2", 2.1 → "2,1"). */
function fmtSessions(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

interface ChaosDimensionCardProps {
  dim: ChaosDimensionReport;
  rawDim: ChaosDimension | undefined;
  habits: Habit[];
  today: string;
  eventHalfLifeDays: number;
  eventHalfLifeLearned: boolean;
}

export default function ChaosDimensionCard({
  dim, rawDim, habits, today, eventHalfLifeDays, eventHalfLifeLearned,
}: ChaosDimensionCardProps) {
  const [boostOpen, setBoostOpen] = useState(false);
  const [boostLabel, setBoostLabel] = useState('');
  const [boostRelief, setBoostRelief] = useState(15);
  const [eventOpen, setEventOpen] = useState(false);
  const [eventLabel, setEventLabel] = useState('');
  const [eventImpact, setEventImpact] = useState(40);

  const accent = getDimensionAccent(dim.id);
  const eventMemory = getChaosEventMemory();
  const triggers = rawDim?.triggers ?? [];
  const triggeredCount = dim.habits.filter((h) => h.triggered).length;
  const violatedPrinciples = dim.principles.length;
  const heldPrinciples = triggers.filter((t) => t.active);
  const heldCount = heldPrinciples.length;
  const heldPct = Math.min(100, heldPrinciples.reduce((sum, t) => sum + (t.weight ?? 0), 0));
  const badge = dim.pct >= 50 ? 'high' : dim.pct >= 20 ? 'mid' : 'low';
  const isEmpty =
    dim.habits.length === 0
    && triggers.length === 0
    && dim.boosts.length === 0
    && dim.activeReliefs.length === 0
    && dim.pastBoosts.length === 0
    && dim.events.length === 0;

  // Show the habits that need attention first; stable within each group.
  const sortedHabits = [...dim.habits].sort(
    (a, b) => Number(b.triggered) - Number(a.triggered) || b.progress - a.progress,
  );

  const summaryParts: string[] = [];
  if (dim.habits.length > 0) {
    summaryParts.push(
      triggeredCount > 0
        ? `${triggeredCount}/${dim.habits.length} habitude${dim.habits.length > 1 ? 's' : ''} en chaos`
        : `${dim.habits.length} habitude${dim.habits.length > 1 ? 's' : ''} sur la bonne voie`,
    );
  }
  if (dim.principles.length > 0) {
    summaryParts.push(
      `${dim.principles.length} principe${dim.principles.length > 1 ? 's' : ''} violé${dim.principles.length > 1 ? 's' : ''} (+${dim.principlePct}%)`,
    );
  } else if (triggers.length > 0) {
    summaryParts.push(
      `${heldCount} principe${heldCount > 1 ? 's' : ''} tenu${heldCount > 1 ? 's' : ''} (−${heldPct}%)`,
    );
  }
  if (dim.events.length > 0) {
    summaryParts.push(
      `${dim.events.length} événement${dim.events.length > 1 ? 's' : ''} passager${dim.events.length > 1 ? 's' : ''} (+${dim.eventPct}%)`,
    );
  }
  if (dim.reliefPct > 0) summaryParts.push(`−${dim.reliefPct}% boost actif`);

  const boostMeta = dim.boosts.length + dim.activeReliefs.length > 0
    ? `${dim.boosts.length} en attente${dim.reliefPct > 0 ? ` · −${dim.reliefPct}% actif` : ''}`
    : 'Soulage 7 jours';

  function submitBoost() {
    if (!boostLabel.trim()) return;
    if (addChaosBoost(dim.id, boostLabel, boostRelief)) {
      setBoostLabel('');
      setBoostRelief(15);
      setBoostOpen(false);
    }
  }

  return (
    <section
      id={`chaos-dim-${dim.id}`}
      className={`chaos-card${dim.pct >= 50 ? ' is-hot' : ''}${isEmpty ? ' empty' : ''}`}
      style={{ '--dim-accent': accent } as CSSProperties}
      aria-labelledby={`chaos-dim-title-${dim.id}`}
    >
      <div className="chaos-card-header">
        <h3 id={`chaos-dim-title-${dim.id}`}>
          <span className="chaos-dim-dot" aria-hidden="true" />
          {dim.name}
        </h3>
        <span className={`chaos-badge ${badge}`} aria-label={`${dim.pct} pour cent de pression`}>
          {dim.pct}%
        </span>
      </div>

      <div
        className="chaos-bar"
        role="progressbar"
        aria-valuenow={dim.pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Pression ${dim.name}`}
      >
        <div className="chaos-bar-fill" style={{ width: `${dim.pct}%` }} />
      </div>

      {!isEmpty && summaryParts.length > 0 && (
        <div className="chaos-dim-summary">{summaryParts.join(' · ')}</div>
      )}
      {isEmpty && <span className="chaos-empty-dim">Aucune habitude liée</span>}

      {sortedHabits.length > 0 && (
        <div className="chaos-habits">
          {sortedHabits.map((h) => {
            const done = !!getCheckIn(h.habitId, today)?.completed;
            const sessionsLabel = (h.perWeek ?? 7) < 7
              ? `${fmtSessions(h.missedStreak)}/${h.thresholdDays} séances manquées`
              : `${h.missedStreak}/${h.thresholdDays} jours manqués`;
            return (
              <div key={h.habitId} className={`chaos-habit ${h.triggered ? 'triggered' : 'ok'}`}>
                <span className="chaos-habit-icon" aria-hidden="true">{h.triggered ? '⚡' : '✓'}</span>
                <button
                  type="button"
                  className={`chaos-habit-check${done ? ' done' : ''}`}
                  title={done ? 'Cochée aujourd’hui — cliquer pour décocher' : 'Cocher directement pour aujourd’hui'}
                  aria-label={`Cocher ${h.habitName} pour aujourd'hui`}
                  aria-pressed={done}
                  onClick={() => toggleCheckIn(h.habitId, today)}
                >
                  {done ? '✓' : '○'}
                </button>
                <span className="chaos-habit-name" title={h.habitName}>{h.habitName}</span>
                {(h.perWeek ?? 7) < 7 && (
                  <span
                    className="chaos-habit-freq"
                    title={`Attendue ${h.perWeek}× par semaine — le chaos compte les séances manquées, pas les jours`}
                  >
                    {h.perWeek}×/sem
                  </span>
                )}
                <span className="chaos-habit-status">
                  {(h.perWeek ?? 7) < 7
                    ? (h.triggered
                      ? `${fmtSessions(h.missedStreak)} manquée${h.missedStreak >= 2 ? 's' : ''} · +${h.impact}%`
                      : h.missedStreak > 0
                        ? `${fmtSessions(h.missedStreak)}/${h.thresholdDays} séances`
                        : 'ok')
                    : (h.triggered
                      ? `manqué ${h.missedStreak}j · +${h.impact}%`
                      : h.missedStreak > 0
                        ? `manqué ${h.missedStreak}/${h.thresholdDays}j`
                        : 'ok')}
                </span>
                <div
                  className="chaos-habit-progress"
                  role="progressbar"
                  aria-valuenow={Math.round(h.progress * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Progression du seuil pour ${h.habitName}`}
                  title={sessionsLabel}
                >
                  <div
                    className={`chaos-habit-progress-fill ${h.triggered ? 'hot' : ''}`}
                    style={{ width: `${h.progress * 100}%` }}
                  />
                </div>
                {(h.why?.length ?? 0) > 0 && (
                  <span className="chaos-habit-why" title="Pourquoi je le fais — mes intentions, visibles où la pression se sent">
                    💭 {(h.why ?? []).map((w, i) => (
                      <span key={i} className="chaos-habit-why-tag">{w}</span>
                    ))}
                  </span>
                )}
                {h.cause && (
                  <p className="chaos-habit-cause" title="Pourquoi cette habitude déstabilise cette dimension">
                    {h.cause}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="chaos-events">
        <div className="chaos-section-head">
          <span className="chaos-section-title">Événements passagers</span>
          {dim.events.length > 0 && (
            <span className="chaos-section-meta">
              +{dim.eventPct}% · demi-vie {eventHalfLifeDays} j
            </span>
          )}
          <button
            type="button"
            className="btn btn-sm btn-ghost chaos-boost-toggle"
            onClick={() => setEventOpen((v) => !v)}
            title="Un événement ponctuel (rejet, conflit…) qui pèse puis s'estompe tout seul"
            aria-label={eventOpen ? `Fermer le formulaire d'événement pour ${dim.name}` : `Ajouter un événement passager pour ${dim.name}`}
            aria-expanded={eventOpen}
          >
            {eventOpen ? 'Fermer' : '+ Événement'}
          </button>
        </div>
        {(dim.events.length > 0 || eventOpen) && (
          <p className="chaos-events-hint">
            {eventHalfLifeLearned
              ? `Demi-vie apprise sur tes données : ${eventHalfLifeDays} j — la pression fond de moitié tous les ${eventHalfLifeDays} j.`
              : `Demi-vie ${eventHalfLifeDays} j par défaut — s'affine avec tes check-ins de Traitement émotionnel.`}
          </p>
        )}
        {dim.events.length > 0 && (
          <ul className="chaos-event-list">
            {dim.events.map((s) => {
              const e = s.event;
              const retained = e.impact > 0 ? Math.round((s.current / e.impact) * 100) : 0;
              const ageLabel = s.ageDays === 0 ? "Aujourd'hui" : s.ageDays === 1 ? 'Hier' : `Il y a ${s.ageDays} j`;
              return (
                <li key={e.id} className="chaos-event-item">
                  <div className="chaos-event-top">
                    <span className="chaos-event-label">{e.label}</span>
                    <span className="chaos-event-pct">+{s.current}%</span>
                    <button
                      type="button"
                      className="chaos-event-delete"
                      onClick={() => deleteChaosEvent(e.id)}
                      title="Supprimer cet événement"
                      aria-label={`Supprimer l'événement ${e.label}`}
                    >
                      ×
                    </button>
                  </div>
                  <div className="chaos-event-meta">
                    {ageLabel} · {retained} % restant · ≈{s.daysLeft} j avant extinction
                  </div>
                  <div className="chaos-event-bar" aria-hidden="true">
                    <div style={{ width: `${Math.min(100, retained)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {eventOpen && (
          <form
            className="chaos-boost-add chaos-event-add"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!eventLabel.trim()) return;
              if (addChaosEvent(dim.id, eventLabel, eventImpact)) {
                setEventLabel('');
                setEventImpact(40);
                setEventOpen(false);
              }
            }}
          >
            {eventMemory.length > 0 && (
              <div className="chaos-event-memory">
                <span className="chaos-event-memory-label">Mémoire — cliquer pour réutiliser</span>
                <div className="chaos-event-memory-list">
                  {eventMemory.slice(0, 10).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`chaos-event-memory-chip${eventLabel === m.label && eventImpact === m.impact ? ' active' : ''}`}
                      onClick={() => {
                        setEventLabel(m.label);
                        setEventImpact(m.impact);
                      }}
                      title={`Utilisé ${m.uses} fois · dernier impact ${m.impact}%`}
                    >
                      {m.label} <span>+{m.impact}%</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <input
              type="text"
              placeholder="Événement (ex. Rejet amoureux)"
              value={eventLabel}
              autoFocus
              maxLength={120}
              onChange={(ev) => setEventLabel(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === 'Escape') {
                  setEventOpen(false);
                  setEventLabel('');
                }
              }}
              aria-label={`Nouvel événement passager pour ${dim.name}`}
            />
            <div className="principles-panel-weight-field">
              <input
                type="number"
                min={1}
                max={100}
                value={eventImpact}
                onChange={(ev) => setEventImpact(parseInt(ev.target.value, 10) || 0)}
                aria-label="Impact initial en pourcentage"
              />
              <span>%</span>
            </div>
            <button type="submit" className="btn btn-sm btn-primary" disabled={!eventLabel.trim()}>
              + Ajouter
            </button>
          </form>
        )}
      </div>

      <div className="chaos-principles">
        <div className="chaos-section-head">
          <span className="chaos-section-title">Principes</span>
          <span className="chaos-section-meta">
            {triggers.length === 0 ? 'aucun' : (
              <>
                {heldCount > 0 && (
                  <span className="chaos-rule-pill is-held">−{heldPct}% · {heldCount} tenu{heldCount > 1 ? 's' : ''}</span>
                )}
                {violatedPrinciples > 0 && (
                  <span className="chaos-rule-pill is-violated">+{dim.principlePct}% · {violatedPrinciples} violé{violatedPrinciples > 1 ? 's' : ''}</span>
                )}
              </>
            )}
          </span>
        </div>
        {triggers.length > 0 && (
          <p className="chaos-principles-hint">
            Coché = tenu (réduit le chaos de son poids) · décoché = violé (l'augmente). Tout se décoche chaque matin.
          </p>
        )}
        <PrincipleTriggersPanel
          dimensionId={dim.id}
          triggers={triggers}
          habits={habits}
          accent={accent}
          variant="compact"
          addPlaceholder="Nouveau principe pour cette dimension"
          addButtonLabel="Ajouter"
        />
      </div>

      {!isEmpty && (
        <div className="chaos-boosts">
          <div className="chaos-section-head">
            <span className="chaos-section-title">Boosts</span>
            <span className="chaos-section-meta">{boostMeta}</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost chaos-boost-toggle"
              onClick={() => setBoostOpen((v) => !v)}
              title="Ajouter une action unique qui fera baisser cette dimension"
              aria-label={boostOpen ? `Fermer le formulaire de boost pour ${dim.name}` : `Ajouter un boost pour ${dim.name}`}
              aria-expanded={boostOpen}
            >
              {boostOpen ? 'Fermer' : '+ Boost'}
            </button>
          </div>

          {(dim.activeReliefs.length > 0 || dim.boosts.length > 0) && (
            <ul className="chaos-boost-list">
              {dim.activeReliefs.map((b) => (
                <li key={b.id} className="chaos-boost-item is-active">
                  <button
                    type="button"
                    className="chaos-boost-check is-done"
                    onClick={() => toggleChaosBoost(b.id)}
                    title="Fait — cliquer pour annuler"
                    aria-label={`Annuler ${b.label} comme fait`}
                    aria-pressed="true"
                  >
                    ✓
                  </button>
                  <span className="chaos-boost-label">{b.label}</span>
                  <span className="chaos-boost-tag">−{b.relief}%</span>
                </li>
              ))}
              {dim.boosts.map((b) => (
                <li key={b.id} className="chaos-boost-item">
                  <button
                    type="button"
                    className="chaos-boost-check"
                    onClick={() => toggleChaosBoost(b.id)}
                    title={`Marquer comme fait — −${b.relief}% pendant 7 jours`}
                    aria-label={`Marquer ${b.label} comme fait`}
                    aria-pressed="false"
                  >
                    ○
                  </button>
                  <span className="chaos-boost-label">{b.label}</span>
                  <span className="chaos-boost-tag">−{b.relief}%</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost chaos-boost-delete"
                    onClick={() => deleteChaosBoost(b.id)}
                    title="Supprimer ce boost"
                    aria-label={`Supprimer ${b.label}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {dim.pastBoosts.length > 0 && (
            <details className="chaos-boost-past">
              <summary className="chaos-boost-past-label">
                Faits ({dim.pastBoosts.length}) — refaire sans réécrire
              </summary>
              <ul className="chaos-boost-list">
                {dim.pastBoosts.map((b) => (
                  <li key={b.id} className="chaos-boost-item is-past">
                    <span className="chaos-boost-label">{b.label}</span>
                    <span className="chaos-boost-tag">−{b.relief}%</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => toggleChaosBoost(b.id)}
                      title={`Refaire — remet en attente, −${b.relief}% au prochain cochage`}
                      aria-label={`Refaire ${b.label}`}
                    >
                      ↻ Refaire
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => deleteChaosBoost(b.id)}
                      title="Supprimer définitivement"
                      aria-label={`Supprimer ${b.label}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {boostOpen && (
            <form
              className="chaos-boost-add"
              onSubmit={(e) => {
                e.preventDefault();
                submitBoost();
              }}
            >
              <input
                type="text"
                placeholder="Action unique (ex. acheter une veste)"
                value={boostLabel}
                autoFocus
                maxLength={120}
                onChange={(e) => setBoostLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setBoostOpen(false);
                    setBoostLabel('');
                  }
                }}
                aria-label={`Nouveau boost pour ${dim.name}`}
              />
              <div className="principles-panel-weight-field">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={boostRelief}
                  onChange={(e) => setBoostRelief(parseInt(e.target.value, 10) || 0)}
                  aria-label="Soulagement en pourcentage"
                />
                <span>%</span>
              </div>
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={!boostLabel.trim()}
              >
                + Ajouter
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
