/**
 * Per-emotion focus: name every emotion in a shock, dissect each one
 * (evolution, notes, estimation, coping), tag daily notes per emotion —
 * without losing anything on the way.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import {
  resetStore,
  addEmotionalEvent,
  upsertEmotionalCheck,
  getEmotionalChecks,
  getEmotionalEvents,
  updateEmotionalEvent,
} from '../store';
import { todayKey } from '../dates';
import EmotionalProcessingView from '../EmotionalProcessingView';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

function dayKeyAgo(ago: number): string {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function seedShock() {
  const ev = addEmotionalEvent({
    title: 'Choc test',
    situation: 'rejet brutal',
    emotions: ['Honte', 'Colère'],
  });
  // Relative dates: the per-emotion bars render on a 30-day strip ending today,
  // so fixed dates drift out of the window as time passes (broke on 2026-10).
  upsertEmotionalCheck(ev.id, dayKeyAgo(3), 9, 'je me sens nul', { Honte: 9, Colère: 7 }, ['Honte']);
  upsertEmotionalCheck(ev.id, dayKeyAgo(2), 8, undefined, { Honte: 8, Colère: 7 });
  upsertEmotionalCheck(ev.id, dayKeyAgo(1), 6, 'marche', { Honte: 6, Colère: 5 }, ['Honte']);
  return ev;
}

function focusPanel() {
  const panel = document.querySelector('.emotional-focus-panel');
  expect(panel).not.toBeNull();
  return panel!;
}

describe('Emotion focus tabs', () => {
  it('shows focus tabs and opens one emotion at a time', () => {
    seedShock();
    const { container } = render(<EmotionalProcessingView />);
    expect(screen.getByRole('tab', { name: 'Toutes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Honte/ }));
    expect(screen.getByText('Honte — analyse')).toBeInTheDocument();
    // Estimation from the per-emotion fit (3 Honte points) inside the panel.
    expect(container.querySelector('.emotional-focus-est')).not.toBeNull();
    expect(container.querySelector('.emotional-focus-est')!.textContent).toContain('Demi-vie');
    // Switching focus swaps the panel.
    fireEvent.click(screen.getByRole('tab', { name: /Colère/ }));
    expect(screen.getByText('Colère — analyse')).toBeInTheDocument();
    expect(screen.queryByText('Honte — analyse')).toBeNull();
  });

  it('lists notes tagged with the focused emotion', () => {
    seedShock();
    render(<EmotionalProcessingView />);
    fireEvent.click(screen.getByRole('tab', { name: /Honte/ }));
    const panel = focusPanel();
    expect(panel.textContent).toContain('Notes liées (2)');
    expect(panel.textContent).toContain('je me sens nul');
    fireEvent.click(screen.getByRole('tab', { name: /Colère/ }));
    expect(focusPanel().textContent).toContain('Notes liées (0)');
  });

  it('shows coping tracks for the focused emotion', () => {
    seedShock();
    render(<EmotionalProcessingView />);
    fireEvent.click(screen.getByRole('tab', { name: /Honte/ }));
    expect(focusPanel().textContent).toContain('Auto-compassion');
  });

  it('plots per-emotion bars, empty where no per-emotion value exists', () => {
    seedShock();
    const { container } = render(<EmotionalProcessingView />);
    fireEvent.click(screen.getByRole('tab', { name: /Colère/ }));
    const bars = container.querySelectorAll('.emotional-bars.per-emotion .emotional-bar-wrap');
    expect(bars.length).toBeGreaterThan(0);
    // day-2 has no Colère-tagged note but HAS a Colère intensity → filled.
    const withFill = container.querySelectorAll('.emotional-bars.per-emotion .per-emotion-fill');
    expect(withFill.length).toBeGreaterThan(0);
  });
});

describe('Per-emotion tagging', () => {
  it('tags the daily note from the check form', () => {
    const ev = seedShock();
    render(<EmotionalProcessingView />);
    // Tag chips live in the daily form; tag Colère then check today.
    fireEvent.click(screen.getByTitle('Tagguer la note « Colère »'));
    const input = screen.getByPlaceholderText('Note du jour (optionnel)');
    fireEvent.change(input, { target: { value: 'note taggée' } });
    fireEvent.click(screen.getByText("Cocher aujourd'hui"));
    const today = todayKey(new Date());
    const check = getEmotionalChecks(ev.id).find((c) => c.date === today);
    expect(check?.note).toBe('note taggée');
    expect(check?.noteEmotions).toEqual(['Colère']);
  });

  it('keeps the focus panel free of action plans (feature removed)', () => {
    const ev = seedShock();
    // Legacy payload: `plans` no longer exists on EmotionalEvent — the store
    // must simply ignore it instead of rendering a ghost block.
    updateEmotionalEvent(ev.id, {
      plans: [{ id: 'p-1', title: 'Plan', steps: [{ id: 's-1', label: 'step', done: false }], createdAt: '2026-09-04T00:00:00.000Z' }],
    } as unknown as Parameters<typeof updateEmotionalEvent>[1]);
    render(<EmotionalProcessingView />);
    fireEvent.click(screen.getByRole('tab', { name: /Honte/ }));
    // No plan card, no plan-tagging chip, no legacy block anywhere.
    expect(screen.queryByTitle('Cibler ce plan sur « Honte »')).toBeNull();
    expect(focusPanel().textContent).not.toContain('Choses à faire');
    expect(document.querySelector('.emotional-plans')).toBeNull();
  });
});

describe('Quick daily check-in', () => {
  it('records today\'s intensity in one click from the overview', () => {
    const ev = seedShock();
    render(<EmotionalProcessingView />);
    const group = screen.getByRole('group', { name: /Intensité du jour pour Choc test/ });
    fireEvent.click(within(group).getByRole('button', { name: '7' }));
    const today = todayKey(new Date());
    const check = getEmotionalChecks(ev.id).find((c) => c.date === today);
    expect(check?.intensity).toBe(7);
    // Per-emotion values seed from the event's emotions.
    expect(check?.intensities).toEqual({ Honte: 7, Colère: 7 });
    expect(screen.getByText('✓ 7/10')).toBeInTheDocument();
  });

  it('seeds day 1 at creation with the chosen initial intensity', () => {
    render(<EmotionalProcessingView />);
    fireEvent.click(screen.getByText('+ Nouvel événement / trauma'));
    fireEvent.change(screen.getByPlaceholderText(/Titre — ex: Conflit avec X/), { target: { value: 'Nouveau choc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Honte' }));
    const range = screen.getByLabelText(/Intensité ressentie maintenant/) as HTMLInputElement;
    fireEvent.change(range, { target: { value: '8' } });
    fireEvent.click(screen.getByText('Créer'));

    const ev = getEmotionalEvents().find((e) => e.title === 'Nouveau choc');
    expect(ev).toBeDefined();
    const today = todayKey(new Date());
    const check = getEmotionalChecks(ev!.id).find((c) => c.date === today);
    expect(check?.intensity).toBe(8);
    expect(check?.intensities).toEqual({ Honte: 8 });
  });

  it('lists archived events and can restore them', async () => {
    const ev = seedShock();
    updateEmotionalEvent(ev.id, { archived: true });
    render(<EmotionalProcessingView />);
    expect(screen.getByText('Événements archivés (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Restaurer'));
    expect(getEmotionalEvents().find((e) => e.id === ev.id)?.archived).toBe(false);
    await waitFor(() => expect(screen.queryByText('Événements archivés (1)')).toBeNull());
  });
});
