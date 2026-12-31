// Insights — intégration App : vue reconstruite sur des mesures réelles.
// Couvre : état vide (aucune habitude), habitude sans coche (aucun taux inventé),
// coche du jour (série, horodatage, readiness), suppression des anciens blocs
// génériques (Coach IA, pertinence, « Cocher ») et navigation des actions.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit, toggleCheckIn } from '../store';
import { toDateKey } from '../dates';
import App from '../App';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

async function openInsights(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: /Insights/ }));
}

describe('InsightsView — empty state (aucune habitude)', () => {
  it('affiche un état vide explicite quand aucune habitude n’existe', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openInsights(user);

    expect(document.querySelector('.insights-empty')).not.toBeNull();
    expect(screen.getByText('Pas encore assez de données')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aller à la grille' })).toBeInTheDocument();
    expect(document.querySelector('.ins-hero')).toBeNull();
  });

  it('le bouton « Aller à la grille » ramène sur la grille', async () => {
    const user = userEvent.setup();
    render(<App />);
    await openInsights(user);
    await user.click(screen.getByRole('button', { name: 'Aller à la grille' }));

    const gridTab = screen.getByRole('tab', { name: 'Grid' });
    expect(gridTab.className).toContain('active');
    expect(gridTab.getAttribute('aria-selected')).toBe('true');
  });
});

describe('InsightsView — habitude sans coche', () => {
  it('affiche la vue réelle (pas l’état vide) dès qu’une habitude existe', async () => {
    const user = userEvent.setup();
    addHabit('Journal');
    render(<App />);
    await openInsights(user);

    expect(screen.queryByText('Pas encore assez de données')).toBeNull();
    expect(document.querySelector('.ins-hero')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Insights' })).toBeInTheDocument();
    expect(screen.getByText('100 % local · calculé sur tes données')).toBeInTheDocument();
    // L’onglet Insights est bien l’onglet actif.
    const tab = screen.getByRole('tab', { name: /Insights/ });
    expect(tab.className).toContain('active');
  });

  it('résume la couverture réelle dans le hero', async () => {
    const user = userEvent.setup();
    addHabit('Journal');
    render(<App />);
    await openInsights(user);

    expect(
      screen.getByText(
        /1 habitude \(1 active, 0 archivée\) · 0 check-in · aucune coche enregistrée · 0 jour couvert/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Aucune coche enregistrée pour l’instant.')).toBeInTheDocument();
  });

  it('laisse les KPI à « — » et affiche des états vides honnêtes (aucun constat inventé)', async () => {
    const user = userEvent.setup();
    addHabit('Journal');
    render(<App />);
    await openInsights(user);

    expect(screen.getByText('Taux 30 jours')).toBeInTheDocument();
    expect(screen.getByText('Taux 7 jours')).toBeInTheDocument();
    expect(screen.getByText('Jours parfaits · 30 j')).toBeInTheDocument();
    expect(screen.getByText('Meilleure série en cours')).toBeInTheDocument();
    const values = [...document.querySelectorAll('.ins-kpi-value')].map((n) => n.textContent);
    expect(values).toEqual(['—', '—', '—', '—']);

    expect(screen.getByText('Aucun signal net pour l’instant.')).toBeInTheDocument();
    expect(screen.getByText('Aucun lien fiable pour l’instant.')).toBeInTheDocument();
    expect(screen.getByText(/Aucune coche horodatée pour l’instant/)).toBeInTheDocument();
    expect(screen.getByText(/Aucune semaine complète pour l’instant/)).toBeInTheDocument();
    expect(screen.getByText(/Test non calculé/)).toBeInTheDocument();
  });

  it('liste l’habitude dans la carte du jour et la section Habitudes', async () => {
    const user = userEvent.setup();
    addHabit('Yoga');
    render(<App />);
    await openInsights(user);

    expect(screen.getAllByText('Yoga').length).toBeGreaterThanOrEqual(2);
    const chips = document.querySelectorAll('.ins-today-chips .ins-chip');
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toContain('Yoga');
    expect(chips[0].className).not.toContain('is-done');
    expect(screen.getByText('0/1 coché')).toBeInTheDocument();

    expect(document.querySelectorAll('.ins-habit-card')).toHaveLength(1);
    expect(screen.getByText(/jamais coché/)).toBeInTheDocument();
    const dots = document.querySelectorAll('.ins-dot-strip .ins-dot');
    expect(dots).toHaveLength(30);
    expect([...dots].every((d) => d.className.includes('off'))).toBe(true);
  });

  it('affiche la qualité des données avec les seuils minimaux', async () => {
    const user = userEvent.setup();
    addHabit('Journal');
    render(<App />);
    await openInsights(user);

    expect(document.querySelectorAll('.ins-ready')).toHaveLength(7);
    expect(document.querySelectorAll('.ins-ready-empty')).toHaveLength(7);
    const counts = [...document.querySelectorAll('.ins-ready-count')].map((n) => n.textContent ?? '');
    expect(counts).toHaveLength(7);
    expect(counts.every((t) => /min\. \d+/.test(t))).toBe(true);
    expect(screen.getAllByText('vide')).toHaveLength(7);
  });

  it('n’affiche plus les anciens blocs génériques (Coach IA, pertinence, « Cocher »)', async () => {
    const user = userEvent.setup();
    addHabit('Journal');
    render(<App />);
    await openInsights(user);

    expect(screen.queryByText(/Coach IA/)).toBeNull();
    expect(screen.queryByText(/Pertinence/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Cocher$/ })).toBeNull();
    expect(document.querySelectorAll('.insight-habits')).toHaveLength(0);
    expect(document.querySelectorAll('.insight-card')).toHaveLength(0);
  });
});

describe('InsightsView — coche du jour', () => {
  it('reflète une coche aujourd’hui : chip cochée, série 1 j, horodatage et notice disparue', async () => {
    const user = userEvent.setup();
    const h = addHabit('Journal');
    toggleCheckIn(h.id, toDateKey(new Date()));
    render(<App />);
    await openInsights(user);

    // La notice « aucune coche » disparaît.
    expect(screen.queryByText('Aucune coche enregistrée pour l’instant.')).toBeNull();
    const chip = document.querySelector('.ins-today-chips .ins-chip');
    expect(chip).not.toBeNull();
    expect(chip!.className).toContain('is-done');
    expect(chip!.textContent).toContain('Journal');
    expect(screen.getByText('1/1 coché')).toBeInTheDocument();

    // Fenêtres fermées à hier : toujours aucun taux, mais la série du jour compte.
    const kpiValues = [...document.querySelectorAll('.ins-kpi-value')].map((n) => n.textContent);
    expect(kpiValues).toEqual(['—', '—', '—', '1 j']);
    expect(screen.getByText('Record personnel : 1 j.')).toBeInTheDocument();
    expect(screen.getByText(/coché aujourd’hui/)).toBeInTheDocument();

    // La coche est horodatée par le store : les heures de coche s’allument.
    expect(screen.getByText(/sur 1 coche horodatée/)).toBeInTheDocument();
    // Jours renseignés + coches horodatées passent en « limité » ;
    // les 5 autres sources restent vides.
    expect(document.querySelectorAll('.ins-ready-low')).toHaveLength(2);
    expect(document.querySelectorAll('.ins-ready-empty')).toHaveLength(5);

    expect(screen.getByText('Aucun signal net pour l’instant.')).toBeInTheDocument();
  });
});

describe('InsightsView — actions de navigation', () => {
  it('« Ouvrir la grille » navigue vers la grille', async () => {
    const user = userEvent.setup();
    addHabit('Read');
    render(<App />);
    await openInsights(user);
    await user.click(screen.getByRole('button', { name: 'Ouvrir la grille' }));

    expect(screen.getByRole('tab', { name: 'Grid' }).className).toContain('active');
  });

  it('ne propose plus de bouton « Statistiques détaillées »', async () => {
    const user = userEvent.setup();
    addHabit('Gym');
    render(<App />);
    await openInsights(user);
    expect(screen.queryByRole('button', { name: 'Statistiques détaillées' })).toBeNull();
  });

  it('« Corrélations » (pied de page) navigue vers les corrélations', async () => {
    const user = userEvent.setup();
    addHabit('Gym');
    render(<App />);
    await openInsights(user);
    await user.click(screen.getByRole('button', { name: 'Corrélations' }));

    expect(screen.getByRole('tab', { name: /Corr\./ }).className).toContain('active');
  });

  it('« Voir toutes les corrélations » navigue vers les corrélations', async () => {
    const user = userEvent.setup();
    addHabit('Gym');
    render(<App />);
    await openInsights(user);
    await user.click(screen.getByRole('button', { name: 'Voir toutes les corrélations' }));

    expect(screen.getByRole('tab', { name: /Corr\./ }).className).toContain('active');
  });
});
