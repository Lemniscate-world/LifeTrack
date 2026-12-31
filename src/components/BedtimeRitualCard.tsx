import { useMemo } from 'react';
import type { CheckIn, Habit } from '../types';
import { addHabit, toggleCheckIn, updateHabit } from '../store';
import { getEvidencePaper } from '../evidence';
import Icon from './Icon';

export const BEDTIME_HABIT_NAME = 'Téléphone au bureau avant le coucher';

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function todayKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function findBedtimeHabit(habits: Habit[]): Habit | undefined {
  return habits.find((h) => {
    if (h.archived) return false;
    const n = normalize(h.name);
    return n.includes('telephone') && (n.includes('coucher') || n.includes('bureau'));
  });
}

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  now?: Date;
}

/** One-click evidence-backed evening ritual (Ward 2017, Chang 2015, Kroese 2014). */
export default function BedtimeRitualCard({ habits, checkIns, now = new Date() }: Props) {
  const today = todayKey(now);
  const existing = useMemo(() => findBedtimeHabit(habits), [habits]);
  const doneToday = existing
    ? !!checkIns.find((c) => c.habitId === existing.id && c.date === today && c.completed)
    : false;

  const create = () => {
    const h = addHabit(BEDTIME_HABIT_NAME);
    updateHabit(h.id, {
      contextCue: 'Au bureau, avant le coucher',
      why: [
        'Retirer le téléphone de la pièce libère l’attention (Ward et al., 2017).',
        'Les écrans du soir retardent le sommeil et la vigilance du matin (Chang et al., 2015).',
        'Se coucher à l’heure est une habitude d’autorégulation (Kroese et al., 2014).',
      ],
      ifThen: [{
        cue: 'je monte me coucher',
        action: 'je dépose mon téléphone au bureau, hors de la chambre',
      }],
    });
  };

  const ward = getEvidencePaper('ward-2017');
  return (
    <section className="ins-panel research-tool-card bedtime-card" aria-labelledby="bedtime-card-title">
      <div className="research-tool-head">
        <h4 id="bedtime-card-title"><Icon name="clock" size={15} /> Rituel du soir — téléphone au bureau</h4>
        <span className="research-tag">Sommeil & attention</span>
      </div>
      {!existing ? (
        <>
          <p className="research-tool-copy">
            La simple présence du téléphone ponctionne l’attention (Ward et al., 2017), et les écrans du soir
            retardent l’endormissement (Chang et al., 2015). Une seule action : le déposer au bureau avant le coucher.
          </p>
          <button type="button" className="btn btn-sm btn-primary" onClick={create}>
            + Créer l’habitude « {BEDTIME_HABIT_NAME} »
          </button>
        </>
      ) : (
        <>
          <p className="research-tool-copy">
            {doneToday
              ? 'Téléphone déposé aujourd’hui — ton attention est libre pour la nuit.'
              : 'Ce soir, dépose le téléphone au bureau (hors de la chambre) avant de te coucher.'}
            {existing.contextCue && <> Contexte : <strong>{existing.contextCue}</strong>.</>}
          </p>
          <div className="research-tool-actions">
            <button
              type="button"
              className={`btn btn-sm ${doneToday ? 'btn-ghost' : 'btn-primary'}`}
              onClick={() => toggleCheckIn(existing.id, today)}
            >
              <Icon name={doneToday ? 'refresh' : 'check'} size={13} />{' '}
              {doneToday ? 'Annuler la coche du jour' : 'Téléphone déposé aujourd’hui'}
            </button>
            <span className={`research-status ${doneToday ? 'is-done' : ''}`}>
              {doneToday ? 'Fait aujourd’hui' : 'Pas encore aujourd’hui'}
            </span>
          </div>
        </>
      )}
      <p className="research-cite-line">
        Ward 2017 · Chang 2015 · Kroese 2014
        {ward && <> — <a href={`https://doi.org/${ward.doi}`} target="_blank" rel="noreferrer">doi:{ward.doi}</a></>}
      </p>
    </section>
  );
}
