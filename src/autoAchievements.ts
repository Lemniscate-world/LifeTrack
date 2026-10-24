// src/autoAchievements.ts
// Automatic, data-derived achievements — so the Achievements timeline is rich
// even before the user tags any note. Every milestone is COMPUTED from REAL
// data (never store-duplicated), so it's always correct and testable.

import type { CheckIn, Habit, Note, Challenge, Experiment, UrgeEntry, JournalEntry, Project } from './types';
import { questSweepBonus } from './gamification';
import { weeklyBoss } from './boss';

export interface AutoAchievement {
  id: string;
  emoji: string;
  title: string;
  detail: string;
  date: string; // ISO-ish date of the milestone (approximate where needed)
}

export interface AutoAchievementInput {
  habits: Habit[];
  checkIns: CheckIn[];
  notes: Note[];
  challenges: Challenge[];
  experiments: Experiment[];
  urges: UrgeEntry[];
  journalEntries: JournalEntry[];
  projects: Project[];
  /** Optional extra signals (wired in AchievementsView; absent = skipped). */
  moodDays?: number;
  leversCount?: number;
  reflectionsAnswered?: number;
}

function iso(d: string | undefined): string {
  return typeof d === 'string' ? d.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

/** Total completed check-ins (counts each completion). */
export function totalCompleted(checkIns: CheckIn[]): number {
  return checkIns.reduce((s, c) => s + (c.completed ? (c.count ?? 1) : 0), 0);
}

/** Longest consecutive completed-day run across all habits. */
export function bestStreak(habits: Habit[], checkIns: CheckIn[]): number {
  const daySet = (habitId: string): number[] => {
    const days = new Set<number>();
    for (const c of checkIns) {
      if (c.habitId === habitId && c.completed) {
        days.add(new Date(c.date + 'T00:00:00').getTime());
      }
    }
    return [...days].sort((a, b) => a - b);
  };
  let best = 0;
  for (const h of habits) {
    const sorted = daySet(h.id);
    let run = 0;
    let prev = -Infinity;
    for (const t of sorted) {
      run = t - prev === 86400000 ? run + 1 : 1;
      if (run > best) best = run;
      prev = t;
    }
  }
  return best;
}

/** Run the milestone detector over real data. */
export function computeAutoAchievements(input: AutoAchievementInput): AutoAchievement[] {
  const out: AutoAchievement[] = [];
  const { habits, checkIns, notes, challenges, experiments, urges, journalEntries, projects } = input;

  const firstHabit = [...habits].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  if (firstHabit) {
    out.push({
      id: 'auto-first-habit',
      emoji: '🌱',
      title: 'Premier pas',
      detail: `Tu as créé ta première habitude : « ${firstHabit.name} ».`,
      date: iso(firstHabit.createdAt),
    });
  }

  const streak = bestStreak(habits.filter((h) => !h.archived), checkIns);
  const today = new Date().toISOString().slice(0, 10);
  if (streak >= 7) {
    out.push({
      id: 'auto-streak-7',
      emoji: '🔥',
      title: 'Semaine tenue',
      detail: `Série de ${streak} jours consécutifs sur une habitude.`,
      date: today,
    });
  }
  if (streak >= 14) {
    out.push({ id: 'auto-streak-14', emoji: '🔖', title: 'Quinzaine', detail: `Série de ${streak} jours — le cap des 2 semaines.`, date: today });
  }
  if (streak >= 30) {
    out.push({
      id: 'auto-streak-30',
      emoji: '🏔️',
      title: 'Marathon',
      detail: `Série de ${streak} jours — une habitude devenue identité.`,
      date: today,
    });
  }
  if (streak >= 60) {
    out.push({ id: 'auto-streak-60', emoji: '🥁', title: 'Deux mois d’affilée', detail: `Série de ${streak} jours — saison confirmée.`, date: today });
  }
  if (streak >= 100) {
    out.push({ id: 'auto-streak-100', emoji: '💯', title: 'Centurion', detail: `Série de ${streak} jours — automatique (Lally, ~66j dépassés).`, date: today });
  }
  if (streak >= 365) {
    out.push({ id: 'auto-streak-365', emoji: '👑', title: 'Année complète', detail: `Série de ${streak} jours — une année entière.`, date: today });
  }

  const completed = totalCompleted(checkIns);
  if (completed >= 1500) {
    out.push({ id: 'auto-1500', emoji: '🌌', title: 'Mille-cinq-cents actes', detail: `${completed} réalisations cumulées — légende du quotidien.`, date: today });
  } else if (completed >= 500) {
    out.push({ id: 'auto-500', emoji: '🎖️', title: 'Cinq-cents actes', detail: `${completed} réalisations cumulées.`, date: today });
  } else if (completed >= 100) {
    out.push({ id: 'auto-100', emoji: '💯', title: 'Cent clics', detail: `${completed} réalisations cumulées.`, date: today });
  } else if (completed >= 10) {
    out.push({ id: 'auto-10', emoji: '✨', title: 'Dix réalisations', detail: `${completed} réalisations cumulées — la machine tourne.`, date: today });
  }

  if (notes.some((n) => n.achievementCategory)) {
    out.push({ id: 'auto-first-win', emoji: '🏅', title: 'Première victoire', detail: 'Tu as marqué ta première réussite dans ta timeline.', date: new Date().toISOString().slice(0, 10) });
  }

  const experimentsDone = experiments.filter((e) => e.status === 'completed').length;
  if (experimentsDone >= 1) {
    out.push({ id: 'auto-exp-done', emoji: '🧪', title: 'Chercheur de soi', detail: 'Tu as conclu une expérience N=1.', date: new Date().toISOString().slice(0, 10) });
  }
  if (experimentsDone >= 3) {
    out.push({ id: 'auto-exp-3', emoji: '🔬', title: 'Triple protocole', detail: `${experimentsDone} expériences N=1 conclues — méthode scientifique personnelle.`, date: new Date().toISOString().slice(0, 10) });
  }

  const surfed = urges.filter((u) => u.outcome === 'surfed').length;
  if (surfed >= 1) {
    out.push({ id: 'auto-urge-surfed', emoji: '🌊', title: 'Première vague surfée', detail: 'Tu as traversé une envie sans y céder.', date: new Date().toISOString().slice(0, 10) });
  }
  if (surfed >= 10) {
    out.push({ id: 'auto-urge-10', emoji: '🏄', title: 'Dix vagues surfées', detail: `${surfed} envies traversées sans céder.`, date: new Date().toISOString().slice(0, 10) });
  }

  if (journalEntries.length > 0) {
    out.push({ id: 'auto-journal', emoji: '📓', title: 'Voix écrite', detail: 'Tu as ouvert ton journal.', date: iso(journalEntries[0]?.createdAt) });
  }
  if (journalEntries.length >= 25) {
    out.push({ id: 'auto-journal-25', emoji: '🖋️', title: 'Plume régulière', detail: `${journalEntries.length} entrées — l’écriture est un rituel.`, date: new Date().toISOString().slice(0, 10) });
  }
  if (journalEntries.length >= 100) {
    out.push({ id: 'auto-journal-100', emoji: '📚', title: 'Cent récits', detail: `${journalEntries.length} entrées — une vie documentée.`, date: new Date().toISOString().slice(0, 10) });
  }

  if (projects.length > 0) {
    const done = projects.find((p) => p.status === 'done');
    out.push({
      id: 'auto-project',
      emoji: '📦',
      title: done ? 'Livraison' : 'Chantier ouvert',
      detail: done ? `Projet « ${done.name} » terminé.` : `${projects.length} projet(s) structuré(s) — l'effort devient livrable.`,
      date: new Date().toISOString().slice(0, 10),
    });
  }

  const challengesDone = challenges.filter((c) => c.status === 'completed').length;
  if (challengesDone >= 1) {
    out.push({ id: 'auto-challenge', emoji: '🏆', title: `Défi relevé${challengesDone > 1 ? ` ×${challengesDone}` : ''}`, detail: 'Un challenge est allé au bout.', date: new Date().toISOString().slice(0, 10) });
  }

  // --- Quest game: sweeps, perfect days, slain boss ---
  try {
    const sweep = questSweepBonus(habits, checkIns);
    if (sweep.strongDays >= 10) {
      out.push({ id: 'auto-sweep-10', emoji: '🧱', title: 'Dix jours solides', detail: `${sweep.strongDays} journées à ≥80% coché — la régularité paie (+${sweep.bonus} XP de primes).`, date: new Date().toISOString().slice(0, 10) });
    }
    if (sweep.perfectDays >= 2) {
      out.push({ id: 'auto-perfect-2', emoji: '💎', title: 'Journées parfaites', detail: `${sweep.perfectDays} journées à 100% — tout coché, rien oublié.`, date: new Date().toISOString().slice(0, 10) });
    }
    const now = new Date();
    const daysSinceMonday = (now.getDay() + 6) % 7;
    const lastSunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (daysSinceMonday + 1));
    if (weeklyBoss(habits, checkIns, lastSunday).slain) {
      out.push({ id: 'auto-boss-slay', emoji: '⚔️', title: 'Boss terrassé', detail: 'La semaine dernière a été gagnée contre le boss adaptatif.', date: new Date().toISOString().slice(0, 10) });
    }
  } catch { /* best-effort: achievements must never break the view */ }

  // --- Reflective game: moods, levers, lessons ---
  const { moodDays, leversCount, reflectionsAnswered } = input;
  if (typeof moodDays === 'number' && moodDays >= 60) {
    out.push({ id: 'auto-mood-60', emoji: '🌈', title: 'Soixante humeurs', detail: `${moodDays} jours d’humeur notés — deux mois d’observations.`, date: new Date().toISOString().slice(0, 10) });
  }
  if (typeof moodDays === 'number' && moodDays >= 180) {
    out.push({ id: 'auto-mood-180', emoji: '🌦️', title: 'Six mois d’humeurs', detail: `${moodDays} jours notés — un semestre de données affectives.`, date: new Date().toISOString().slice(0, 10) });
  }
  if (typeof leversCount === 'number' && leversCount >= 5) {
    out.push({ id: 'auto-levers-5', emoji: '🪄', title: 'Cinq leviers', detail: `${leversCount} leviers documentés — tu sais ce qui marche sur toi.`, date: new Date().toISOString().slice(0, 10) });
  }
  if (typeof reflectionsAnswered === 'number' && reflectionsAnswered >= 1) {
    out.push({ id: 'auto-reflection-1', emoji: '💡', title: 'Première leçon', detail: 'Tu as répondu à une question du moteur — boucle d’apprentissage fermée.', date: new Date().toISOString().slice(0, 10) });
  }
  if (typeof reflectionsAnswered === 'number' && reflectionsAnswered >= 5) {
    out.push({ id: 'auto-reflection-5', emoji: '🦉', title: 'Cinq leçons', detail: `${reflectionsAnswered} questions répondues — sagesse cumulée.`, date: new Date().toISOString().slice(0, 10) });
  }

  // --- Projects: shipped tasks ---
  const tasksDone = projects.reduce((s, p) => s + (p.tasks ?? []).filter((t) => t.done).length, 0);
  if (tasksDone >= 25) {
    out.push({ id: 'auto-tasks-25', emoji: '✅', title: 'Exécutant', detail: `${tasksDone} tâches de projet terminées — l’effort devient livrable.`, date: new Date().toISOString().slice(0, 10) });
  }

  return out.sort((a, b) => b.date.localeCompare(a.date));
}
