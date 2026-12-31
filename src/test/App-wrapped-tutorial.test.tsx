// App-level integration: Wrapped tab and per-tab tutorial button / F1.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { resetStore } from '../store';
import { TAB_TUTORIALS } from '../tutorials';

describe('App — Wrapped & tutoriels', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('l’onglet Wrapped est accessible depuis la barre d’onglets et affiche son titre', async () => {
    const user = userEvent.setup();
    render(<App />);
    const wrappedTab = screen.getAllByRole('tab').find((t) => t.textContent?.includes('Wrapped'))!;
    expect(wrappedTab).toBeTruthy();
    await user.click(wrappedTab);
    expect(screen.getByRole('heading', { name: /^Year Wrapped \d{4}$/ })).toBeInTheDocument();
  });

  it('le bouton Tutoriel ouvre le tutoriel de l’onglet actif', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText("Ouvrir le tutoriel de l'onglet"));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    // Default tab is Grid.
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.grid.steps[0].title })).toBeInTheDocument();
    await user.click(screen.getByText('Suivant →'));
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.grid.steps[1].title })).toBeInTheDocument();
    await user.click(screen.getByLabelText('Fermer le tutoriel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('F1 ouvre le tutoriel de l’onglet courant (ex. Settings)', async () => {
    const user = userEvent.setup();
    render(<App />);
    const settingsTab = screen.getAllByRole('tab').find((t) => t.textContent?.includes('Settings'))!;
    await user.click(settingsTab);
    await user.keyboard('{F1}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: TAB_TUTORIALS.settings.steps[0].title })).toBeInTheDocument();
  });
});
