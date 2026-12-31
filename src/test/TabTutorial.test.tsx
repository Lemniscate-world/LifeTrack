// Per-tab tutorial modal: step navigation, tab switching, escape, goto.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import TabTutorial from '../components/TabTutorial';
import { TAB_TUTORIALS } from '../tutorials';
import { resetStore } from '../store';

describe('TabTutorial', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('ouvre le tutoriel de l’onglet courant avec la première étape', () => {
    render(<TabTutorial view="chaos" onClose={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chaos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.chaos.steps[0].title })).toBeInTheDocument();
    expect(screen.getByText(`Étape 1 / ${TAB_TUTORIALS.chaos.steps.length}`)).toBeInTheDocument();
    expect(screen.getByText(TAB_TUTORIALS.chaos.tagline)).toBeInTheDocument();
    // All tab chips are offered.
    expect(screen.getAllByRole('tab')).toHaveLength(9);
  });

  it('avance et recule dans les étapes, puis termine', () => {
    const onClose = vi.fn();
    render(<TabTutorial view="grid" onClose={onClose} />);
    const stepCount = TAB_TUTORIALS.grid.steps.length;
    expect(screen.getByText('← Précédent')).toBeDisabled();
    fireEvent.click(screen.getByText('Suivant →'));
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.grid.steps[1].title })).toBeInTheDocument();
    expect(screen.getByText(`Étape 2 / ${stepCount}`)).toBeInTheDocument();
    fireEvent.click(screen.getByText('← Précédent'));
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.grid.steps[0].title })).toBeInTheDocument();
    for (let i = 1; i < stepCount; i++) fireEvent.click(screen.getByText('Suivant →'));
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.grid.steps[stepCount - 1].title })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Terminer'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('permet de basculer vers le tutoriel d’un autre onglet et d’y naviguer', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    render(<TabTutorial view="grid" onClose={onClose} onNavigate={onNavigate} />);
    const wrappedChip = screen.getAllByRole('tab').find((t) => t.textContent?.includes('Wrapped'))!;
    fireEvent.click(wrappedChip);
    expect(screen.getByRole('heading', { name: 'Wrapped' })).toBeInTheDocument();
    expect(screen.getByText(TAB_TUTORIALS.wrapped.tagline)).toBeInTheDocument();
    // Only shown because the viewed tutorial differs from the active tab.
    const goto = screen.getByText("Aller à l'onglet Wrapped");
    fireEvent.click(goto);
    expect(onNavigate).toHaveBeenCalledWith('wrapped');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ferme avec Échap, avec la croix et en cliquant sur l’arrière-plan', () => {
    const onClose = vi.fn();
    render(<TabTutorial view="settings" onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText('Fermer le tutoriel'));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(document.querySelector('.onboarding-overlay')!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('les points d’étape permettent de sauter à une étape', () => {
    render(<TabTutorial view="emotions" onClose={() => {}} />);
    const dots = screen.getAllByLabelText(/^Étape \d+ :/);
    expect(dots).toHaveLength(TAB_TUTORIALS.emotions.steps.length);
    fireEvent.click(dots[2]);
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.emotions.steps[2].title })).toBeInTheDocument();
  });
});
