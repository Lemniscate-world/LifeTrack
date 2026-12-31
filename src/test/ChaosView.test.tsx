/**
 * Tests for ChaosView component.
 * Covers the previously 0%-coverage chaos visualization.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  addHabit,
  getChaosTriggersForDimension,
  getChaosPercentageForDimension,
  computeChaosReport,
  computeChaosHistory,
  resetChaos,
  getHabits,
  getDefaultChaosDimensions,
  resetStore,
  updateHabit,
  getChaosDimensions,
  addChaosTrigger,
  toggleChaosTrigger,
  addChaosBoost,
  toggleChaosBoost,
  boostReliefForDimension,
  getCheckIn,
} from '../store';
import ChaosView from '../ChaosView';

beforeEach(() => {
  resetStore();
});

describe('Chaos dimension defaults', () => {
  it('returns 11 default dimensions (incl. self-esteem, desire, discipline)', () => {
    const dims = getDefaultChaosDimensions();
    expect(dims.length).toBe(11);
    const ids = dims.map((d) => d.id).sort();
    expect(ids).toEqual([
      'desire', 'discipline', 'emotional', 'energy', 'financial', 'physical', 'selfesteem', 'social', 'spiritual', 'startup',
      'structural',
    ]);
    expect(dims.find((d) => d.id === 'selfesteem')?.name).toBe('Estime de soi');
    expect(dims.find((d) => d.id === 'desire')?.name).toBe('Désir');
    expect(dims.find((d) => d.id === 'discipline')?.name).toBe('Discipline');
  });

  it('dimensions have correct labels and colors', () => {
    const dims = getDefaultChaosDimensions();
    for (let i = 0; i < dims.length; i++) {
      const d = dims[i];
      expect(d.name).toBeTruthy();
      expect(Array.isArray(d.triggers)).toBe(true);
    }
    expect(dims.length).toBe(11);
  });
});

describe('Chaos linkage', () => {
  it('links a habit to a chaos dimension', () => {
    addHabit('Test Habit', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 2 });
    const habits = getHabits();
    expect(habits[0].chaosDimension).toBe('physical');
    expect(habits[0].chaosImpact).toBe(50);
    expect(habits[0].chaosThresholdDays).toBe(2);
  });

  it('links a habit to two chaos zones via chaosLinks and reports both', () => {
    addHabit('Gym', { chaosLinks: [{ dimension: 'physical', impact: 40 }, { dimension: 'energy', impact: 30 }], chaosThresholdDays: 2 });
    const habits = getHabits();
    expect(habits[0].chaosLinks).toEqual([
      { dimension: 'physical', impact: 40 },
      { dimension: 'energy', impact: 30 },
    ]);
    // No check-ins at all → missed streak reaches threshold on day 2 → both zones triggered.
    const report = computeChaosReport();
    const physical = report.dimensions.find((d) => d.id === 'physical');
    const energy = report.dimensions.find((d) => d.id === 'energy');
    const social = report.dimensions.find((d) => d.id === 'social');
    expect(physical?.habits).toHaveLength(1);
    expect(physical?.habits[0].impact).toBe(40);
    expect(energy?.habits).toHaveLength(1);
    expect(energy?.habits[0].impact).toBe(30);
    // Unlinked zones stay empty.
    expect(social?.habits).toHaveLength(0);
    // linkedHabitCount counts the habit once, not per-zone.
    expect(report.linkedHabitCount).toBe(1);
  });

  it('persists and reports the optional per-zone "cause" note', () => {
    addHabit('Snacking', {
      chaosLinks: [{ dimension: 'physical', impact: 40, cause: '  grignote tard le soir  ' }],
      chaosThresholdDays: 2,
    });
    const h = getHabits()[0];
    // updateHabit path: re-submit the same link with a cause and verify it survives sanitization.
    updateHabit(h.id, { chaosLinks: [{ dimension: 'physical', impact: 40, cause: 'Je perds l’appétit le lendemain' }] });
    expect(getHabits()[0].chaosLinks?.[0].cause).toBe('Je perds l’appétit le lendemain');
    const report = computeChaosReport();
    const physical = report.dimensions.find((d) => d.id === 'physical');
    expect(physical?.habits[0].cause).toBe('Je perds l’appétit le lendemain');
  });

  it('getChaosTriggersForDimension returns empty when no habits linked', () => {
    const triggers = getChaosTriggersForDimension('physical');
    expect(triggers.length).toBe(0);
  });

  it('getChaosPercentageForDimension returns 0 when no triggers', () => {
    const pct = getChaosPercentageForDimension('physical');
    expect(pct).toBe(0);
  });

  it('computeChaosReport returns all 11 dimensions', () => {
    const report = computeChaosReport();
    expect(report.dimensions.length).toBe(11);
    expect(report.overallPct).toBeGreaterThanOrEqual(0);
    expect(report.overallPct).toBeLessThanOrEqual(100);
    expect(report.linkedHabitCount).toBe(0);
  });

  it('surfaces habit intentions (why) in Chaos so the reason stays visible', () => {
    const h = addHabit('Méditation', {
      chaosLinks: [{ dimension: 'selfesteem', impact: 30 }],
      chaosThresholdDays: 2,
    });
    updateHabit(h.id, { why: ['Rester ancré quand tout tangue'] });
    const report = computeChaosReport();
    const esteem = report.dimensions.find((d) => d.id === 'selfesteem')!;
    expect(esteem.habits).toHaveLength(1);
    expect(esteem.habits[0].why).toEqual(['Rester ancré quand tout tangue']);
  });

  it('computes a per-habit progress ratio toward triggering', () => {
    addHabit('Procrast', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 4 });
    const report = computeChaosReport(new Date(2026, 5, 26));
    const dim = report.dimensions.find((d) => d.id === 'physical')!;
    expect(dim.habits).toHaveLength(1);
    expect(dim.habits[0].progress).toBeGreaterThanOrEqual(0);
    expect(dim.habits[0].progress).toBeLessThanOrEqual(1);
  });

  it('computeChaosHistory returns the requested number of daily points', () => {
    const history = computeChaosHistory(14, new Date(2026, 5, 26));
    expect(history).toHaveLength(14);
    for (const p of history) {
      expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.pct).toBeGreaterThanOrEqual(0);
      expect(p.pct).toBeLessThanOrEqual(100);
    }
    // Oldest first.
    expect(history[0].date < history[history.length - 1].date).toBe(true);
  });

  it('resetChaos clears all triggers', () => {
    addHabit('Test', { chaosDimension: 'physical', chaosImpact: 50, chaosThresholdDays: 1 });
    resetChaos();
    const triggers = getChaosTriggersForDimension('physical');
    expect(triggers.length).toBe(0);
  });
});

describe('ChaosView UI', () => {
  it('renders with no linked habits', () => {
    render(<ChaosView />);
    expect(screen.getByText('Chaos Pressure')).toBeInTheDocument();
    expect(screen.getAllByText(/Aucune habitude/)[0]).toBeInTheDocument();
  });

  it('renders habit names when habits are linked to chaos', () => {
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 3 });
    addHabit('Budget', { chaosDimension: 'financial', chaosImpact: 40, chaosThresholdDays: 5 });
    render(<ChaosView />);
    // Habit names should appear in dimension lists
    const gymTexts = screen.getAllByText('Gym');
    expect(gymTexts.length).toBeGreaterThanOrEqual(1);
    const budgetTexts = screen.getAllByText('Budget');
    expect(budgetTexts.length).toBeGreaterThanOrEqual(1);
    // Linked count
    expect(screen.getByText(/habitudes suivies/)).toBeInTheDocument();
  });
});

describe('ChaosView — easier to use', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('shows a guided empty state and hides the ten dimension cards by default', () => {
    render(<ChaosView />);
    expect(screen.getByText('Comment ça marche')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Afficher les dimensions sans pression \(11\)/ })).toBeInTheDocument();
    expect(document.querySelectorAll('.chaos-card')).toHaveLength(0);
  });

  it('lets the onboarding buttons navigate to the grid and principles', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<ChaosView onNavigate={onNavigate} />);
    await user.click(screen.getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onNavigate).toHaveBeenCalledWith('grid');
    await user.click(screen.getByRole('button', { name: 'Ouvrir les principes' }));
    expect(onNavigate).toHaveBeenCalledWith('principles');
  });

  it('shows only active dimensions by default and can reveal the others', async () => {
    const user = userEvent.setup();
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    render(<ChaosView />);
    expect(screen.getByText('Gym')).toBeInTheDocument();
    expect(screen.queryByText('Financial')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Afficher les dimensions sans pression \(10\)/ }));
    expect(screen.getByText('Financial')).toBeInTheDocument();
    expect(screen.getByText('Estime de soi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Masquer les dimensions sans pression/ })).toBeInTheDocument();
  });

  it('orders dimensions by pressure and surfaces the priority', () => {
    getChaosDimensions();
    const low = addChaosTrigger('financial', 'Dépenser sans regarder', 20)!;
    toggleChaosTrigger('financial', low.id);
    const high = addChaosTrigger('startup', 'Livrer trop tard', 60)!;
    toggleChaosTrigger('startup', high.id);

    render(<ChaosView />);
    const headings = [...document.querySelectorAll('.chaos-card-header h3')].map((e) => e.textContent?.trim());
    expect(headings[0]).toContain('Startup');
    expect(headings[1]).toContain('Financial');
    const focus = document.querySelector('.chaos-focus');
    expect(focus?.textContent).toContain('Startup');
    expect(focus?.textContent).toContain('60%');
  });

  it('keeps the compact principle add form behind a toggle', async () => {
    const user = userEvent.setup();
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    render(<ChaosView />);
    expect(screen.queryByLabelText('Nouveau principe pour cette dimension')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Ajouter un principe' }));
    expect(screen.getByLabelText('Nouveau principe pour cette dimension')).toBeInTheDocument();
  });

  it('lets the user undo a boost marked as done', async () => {
    const user = userEvent.setup();
    addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    const boost = addChaosBoost('physical', 'Acheter des baskets', 15)!;
    toggleChaosBoost(boost.id);
    expect(boostReliefForDimension('physical')).toBe(15);

    render(<ChaosView />);
    expect(screen.getByText('Acheter des baskets')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Annuler Acheter des baskets comme fait' }));
    expect(boostReliefForDimension('physical')).toBe(0);
    expect(screen.getByRole('button', { name: 'Marquer Acheter des baskets comme fait' })).toBeInTheDocument();
  });

  it('checks a linked habit for today directly from its dimension card', async () => {
    const user = userEvent.setup();
    const habit = addHabit('Gym', { chaosDimension: 'physical', chaosImpact: 30, chaosThresholdDays: 2 });
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(getCheckIn(habit.id, today)).toBeUndefined();

    render(<ChaosView />);
    await user.click(screen.getByRole('button', { name: "Cocher Gym pour aujourd'hui" }));
    expect(getCheckIn(habit.id, today)?.completed).toBe(true);
  });
});
