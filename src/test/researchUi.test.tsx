import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ResearchHub from '../components/ResearchHub';
import { parseAiAnalysis } from '../components/AiSuggestions';
import { resetStore, addHabit, getHabits } from '../store';
import { BEDTIME_HABIT_NAME } from '../components/BedtimeRitualCard';
import type { CheckIn, Habit } from '../types';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

function baseHabit(id: string, name: string): Habit {
  return {
    id, name, color: '#0e7490', goal: 0, createdAt: '2026-01-01T00:00:00.000Z',
    archived: false, order: 0,
  };
}

describe('ResearchHub (application des 28 papiers)', () => {
  it('affiche les outils et la bibliothèque de preuves', () => {
    const habits = [baseHabit('h1', 'Marche')];
    const checkIns: CheckIn[] = [
      { habitId: 'h1', date: '2026-01-08', completed: true },
      { habitId: 'h1', date: '2026-01-09', completed: true },
    ];
    render(<ResearchHub habits={habits} checkIns={checkIns} now={new Date(2026, 0, 10, 18)} />);
    expect(screen.getByText(/Outils fondés sur la recherche/)).toBeInTheDocument();
    expect(screen.getByText(/Courbe de formation/)).toBeInTheDocument();
    expect(screen.getByText(/Feedback de progression/)).toBeInTheDocument();
    expect(screen.getByText(/Rituel du soir/)).toBeInTheDocument();
    expect(screen.getByText(/Expérience N-of-1/)).toBeInTheDocument();
    expect(screen.getByText(/Boussole privée de contrôle/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Voir les 28 papiers/ }));
    expect(screen.getByText(/How are habits formed/)).toBeInTheDocument();
    expect(screen.getByText(/10\.1002\/ejsp\.674/)).toBeInTheDocument();
  });

  it('crée l’habitude de rituel du soir en un clic', () => {
    render(<ResearchHub habits={[]} checkIns={[]} now={new Date(2026, 0, 10, 18)} />);
    fireEvent.click(screen.getByRole('button', { name: /Créer l’habitude/ }));
    const created = getHabits().find((h) => h.name === BEDTIME_HABIT_NAME);
    expect(created).toBeTruthy();
    expect(created!.contextCue).toContain('bureau');
    expect(created!.ifThen?.[0].cue).toBeTruthy();
  });
});

describe('AI suggestions BCT', () => {
  it('parse et conserve le champ bct (Michie 2013)', () => {
    const parsed = parseAiAnalysis(JSON.stringify({
      summary: 'OK',
      top_priorities: [{ title: 'Dormir', why: 'Sommeil faible', action: 'Coucher 23h', bct: '2.3 Auto-surveillance' }],
    }));
    expect(parsed?.top_priorities[0].bct).toBe('2.3 Auto-surveillance');
  });
});

describe('private check store integration smoke', () => {
  it('addHabit exists after reset', () => {
    addHabit('Test');
    expect(getHabits()).toHaveLength(1);
  });
});
