// Year Wrapped — a local, Spotify-Wrapped-style annual recap.
import { useEffect, useMemo, useState } from 'react';
import { exportAllData, MOODS, subscribe } from './store';
import { computeYearWrapped, yearWrappedYears } from './yearWrapped';
import Icon from './components/Icon';

const MONTHS_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTHS_LONG = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

function formatDateFr(dateKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return dateKey;
  const month = MONTHS_LONG[Number(m[2]) - 1] ?? m[2];
  return `${Number(m[3])} ${month}`;
}

export default function YearWrappedView() {
  const [tick, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const currentYear = new Date().getFullYear();
  const rawData = useMemo(() => {
    void tick; // subscribe() bumps tick on every store change
    return exportAllData();
  }, [tick]);
  const years = useMemo(() => yearWrappedYears(rawData, currentYear), [rawData, currentYear]);
  const [year, setYear] = useState(currentYear);

  const data = useMemo(() => computeYearWrapped(rawData, year), [rawData, year]);
  const maxMonth = Math.max(1, ...data.monthly);
  const topHabitMax = Math.max(1, ...data.habits.map((h) => h.completions));
  const topMood = data.moods[0]
    ? MOODS.find((m) => m.id === data.moods[0].id)
    : null;
  const yearIdx = years.indexOf(year);
  const newerYear = yearIdx > 0 ? years[yearIdx - 1] : null;
  const olderYear = yearIdx >= 0 && yearIdx < years.length - 1 ? years[yearIdx + 1] : null;

  const highlights: string[] = [];
  if (data.habits[0]) {
    highlights.push(
      `Ta habitude la plus régulière : ${data.habits[0].name} (${data.habits[0].completions} coche${data.habits[0].completions > 1 ? 's' : ''}).`,
    );
  }
  if (data.bestStreak > 0 && data.bestStreakHabit) {
    highlights.push(
      `Meilleure série de l'année : ${data.bestStreak} jour${data.bestStreak > 1 ? 's' : ''} d'affilée sur ${data.bestStreakHabit}.`,
    );
  }
  if (data.bestMonth !== null) {
    highlights.push(`Mois le plus actif : ${MONTHS_LONG[data.bestMonth]} (${data.monthly[data.bestMonth]} check-ins).`);
  }
  if (data.bestDay) {
    highlights.push(`Journée record : le ${formatDateFr(data.bestDay.date)} avec ${data.bestDay.count} habitude${data.bestDay.count > 1 ? 's' : ''} cochée${data.bestDay.count > 1 ? 's' : ''}.`);
  }
  if (data.achievementsCount > 0) {
    highlights.push(`${data.achievementsCount} achievement${data.achievementsCount > 1 ? 's' : ''} noté${data.achievementsCount > 1 ? 's' : ''} cette année.`);
  }
  if (data.boostsDone > 0) {
    highlights.push(`${data.boostsDone} boost${data.boostsDone > 1 ? 's' : ''} Chaos utilisé${data.boostsDone > 1 ? 's' : ''} pour relâcher la pression.`);
  }

  return (
    <div className="wrapped-view">
      <header className="wrapped-header">
        <div>
          <span className="wrapped-eyebrow"><Icon name="sparkles" size={14} /> Bilan annuel · 100 % local</span>
          <h2>Year Wrapped {year}</h2>
          <p className="wrapped-subtitle">
            Ton année racontée à partir de tes vraies coches, humeurs et notes — rien ne quitte ta machine.
          </p>
        </div>
        <div className="wrapped-year-nav">
          <button
            type="button"
            className="wrapped-year-btn"
            disabled={!olderYear}
            onClick={() => olderYear && setYear(olderYear)}
            aria-label="Année précédente"
          >
            ←
          </button>
          <select
            className="wrapped-year-select"
            aria-label="Choisir l'année du Wrapped"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button
            type="button"
            className="wrapped-year-btn"
            disabled={!newerYear}
            onClick={() => newerYear && setYear(newerYear)}
            aria-label="Année suivante"
          >
            →
          </button>
        </div>
      </header>

      {!data.hasData ? (
        <div className="wrapped-empty">
          <span className="wrapped-empty-icon" aria-hidden="true">✨</span>
          <h3>Pas encore de données pour {year}</h3>
          <p>
            Coche quelques habitudes, note ton humeur ou écris une note dans l'année :
            ton Wrapped se construira tout seul ici.
          </p>
        </div>
      ) : (
        <>
          <section className="wrapped-hero" aria-label="Chiffres clés de l'année">
            <div className="wrapped-hero-top">
              <span className="wrapped-hero-badge">Ton année en chiffres</span>
              <span className="wrapped-hero-year">{year}</span>
            </div>
            <div className="wrapped-stats">
              <div className="wrapped-stat">
                <strong>{data.totalCheckIns}</strong>
                <span>check-ins</span>
              </div>
              <div className="wrapped-stat">
                <strong>{data.activeDays}</strong>
                <span>jours actifs</span>
              </div>
              <div className="wrapped-stat">
                <strong>{data.bestStreak}</strong>
                <span>meilleure série</span>
              </div>
              <div className="wrapped-stat">
                <strong>{data.activeHabits}</strong>
                <span>habitude{data.activeHabits > 1 ? 's' : ''} suivie{data.activeHabits > 1 ? 's' : ''}</span>
              </div>
            </div>
          </section>

          <section className="wrapped-card wrapped-monthly" aria-label="Activité par mois">
            <div className="wrapped-card-head">
              <h3>Rythme de l'année</h3>
              {data.bestMonth !== null && (
                <span className="wrapped-card-meta">Pic en {MONTHS_LONG[data.bestMonth]}</span>
              )}
            </div>
            <div className="wrapped-bars" role="img" aria-label={`Activité mensuelle ${year}`}>
              {data.monthly.map((count, idx) => (
                <div key={idx} className={`wrapped-bar-col${data.bestMonth === idx ? ' is-best' : ''}`}>
                  <span className="wrapped-bar-value">{count > 0 ? count : ''}</span>
                  <div
                    className="wrapped-bar"
                    style={{ height: `${count === 0 ? 2 : Math.max(6, (count / maxMonth) * 100)}%` }}
                    title={`${MONTHS_LONG[idx]} : ${count} check-in${count > 1 ? 's' : ''}`}
                  />
                  <span className="wrapped-bar-label">{MONTHS_SHORT[idx]}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="wrapped-grid">
            <section className="wrapped-card wrapped-habits" aria-label="Top habitudes">
              <div className="wrapped-card-head">
                <h3>Top habitudes</h3>
                <span className="wrapped-card-meta">{data.activeHabits} sur {data.totalHabits}</span>
              </div>
              {data.habits.length === 0 ? (
                <p className="wrapped-muted">Aucune habitude cochée cette année.</p>
              ) : (
                <ol className="wrapped-habit-list">
                  {data.habits.slice(0, 5).map((h, idx) => (
                    <li key={h.id} className="wrapped-habit-row">
                      <span className="wrapped-habit-rank">{idx + 1}</span>
                      <span className="wrapped-habit-dot" style={{ background: h.color }} aria-hidden="true" />
                      <div className="wrapped-habit-main">
                        <div className="wrapped-habit-line">
                          <strong>{h.name}</strong>
                          <span>{h.completions} coche{h.completions > 1 ? 's' : ''}</span>
                        </div>
                        <div className="wrapped-habit-track">
                          <div
                            className="wrapped-habit-fill"
                            style={{ width: `${Math.max(4, (h.completions / topHabitMax) * 100)}%`, background: h.color }}
                          />
                        </div>
                        <span className="wrapped-habit-streak">Meilleure série : {h.bestStreak} j</span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="wrapped-card wrapped-wellbeing" aria-label="Bien-être et mémoire">
              <div className="wrapped-card-head">
                <h3>Bien-être & mémoire</h3>
              </div>
              <div className="wrapped-metrics">
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Humeur dominante</span>
                  <strong>
                    {topMood ? `${topMood.emoji} ${topMood.label}` : '—'}
                  </strong>
                  <span className="wrapped-metric-sub">
                    {data.moodDays > 0 ? `${data.moodDays} jour${data.moodDays > 1 ? 's' : ''} suivi${data.moodDays > 1 ? 's' : ''}` : 'aucune humeur notée'}
                  </span>
                </div>
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Énergie moyenne</span>
                  <strong>{data.avgEnergy !== null ? `${data.avgEnergy}%` : '—'}</strong>
                  <span className="wrapped-metric-sub">sur l'année</span>
                </div>
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Concentration moyenne</span>
                  <strong>{data.avgConcentration !== null ? `${data.avgConcentration}%` : '—'}</strong>
                  <span className="wrapped-metric-sub">sur l'année</span>
                </div>
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Notes & journal</span>
                  <strong>{data.notesCount + data.journalCount}</strong>
                  <span className="wrapped-metric-sub">{data.notesCount} note{data.notesCount > 1 ? 's' : ''} · {data.journalCount} journal</span>
                </div>
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Émotions traversées</span>
                  <strong>{data.emotionalEvents}</strong>
                  <span className="wrapped-metric-sub">{data.emotionalClosures} clôturée{data.emotionalClosures > 1 ? 's' : ''}</span>
                </div>
                <div className="wrapped-metric">
                  <span className="wrapped-metric-label">Boosts Chaos</span>
                  <strong>{data.boostsDone}</strong>
                  <span className="wrapped-metric-sub">utilisés pour souffler</span>
                </div>
              </div>
            </section>
          </div>

          {highlights.length > 0 && (
            <section className="wrapped-card wrapped-highlights" aria-label="Temps forts de l'année">
              <div className="wrapped-card-head">
                <h3><Icon name="trophy" size={16} /> Temps forts</h3>
              </div>
              <ul className="wrapped-highlight-list">
                {highlights.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
