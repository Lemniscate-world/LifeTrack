// src/test/InsightsHubView.test.tsx
// Tests de rendu de la vue Insights reconstruite (src/InsightsHubView.tsx),
// avec une horloge injectée (`now`) pour des fixtures déterministes :
// constats triés + preuves dépliables, rythme hebdomadaire significatif,
// liens fiables et raté explicite du jour.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InsightsHubView from '../InsightsHubView';
import { shiftDateKey } from '../dates';
import type { CheckIn, Habit } from '../types';

/** Lundi 28 décembre 2026, 12 h locales → hier = dimanche 27 décembre. */
const MONDAY_NOW = new Date(2026, 11, 28, 12, 0, 0);
/** Jeudi 24 décembre 2026, 12 h locales → hier = mercredi 23 décembre. */
const NOW = new Date(2026, 11, 24, 12, 0, 0);

function mkHabit(id: string, name: string, createdAt: string, extra: Partial<Habit> = {}): Habit {
  return { id, name, color: '#6366f1', goal: 1, createdAt, archived: false, order: 0, ...extra };
}

function ci(habitId: string, date: string, completed: boolean): CheckIn {
  return { habitId, date, completed };
}

function span(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 5000) {
    out.push(cur);
    cur = shiftDateKey(cur, 1);
    guard++;
  }
  return out;
}

function dow(date: string): number {
  return new Date(date + 'T12:00:00').getDay();
}

/** 12 semaines complètes : 6 à 0 % (5 oct. → 15 nov.) puis 6 à 100 % (16 nov. → 27 déc.). */
function evolutionFixture() {
  const habit = mkHabit('h', 'Sport', '2026-10-05T08:00:00');
  const checkIns = span('2026-11-16', '2026-12-27').map((date) => ci('h', date, true));
  return { habit, checkIns };
}

/**
 * 8 semaines × 2 habitudes (2 nov. → 27 déc.) cochées lundi–jeudi uniquement :
 * 16 jours-habitudes par jour de semaine, écart hebdomadaire très significatif.
 */
function weekdayFixture() {
  const h1 = mkHabit('h1', 'H1', '2026-11-02T08:00:00', { order: 0 });
  const h2 = mkHabit('h2', 'H2', '2026-11-02T08:00:00', { order: 1 });
  const dates = span('2026-11-02', '2026-12-27').filter((d) => {
    const w = dow(d);
    return w >= 1 && w <= 4;
  });
  const checkIns: CheckIn[] = [];
  for (const d of dates) checkIns.push(ci('h1', d, true), ci('h2', d, true));
  return { habits: [h1, h2], checkIns };
}

/** Gym → Work à J+2 sur 114 jours, avec un bruit déterministe 1 jour sur 17. */
function linkFixture() {
  const dates = span('2026-09-01', '2026-12-23');
  const pattern = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1];
  const gym = dates.map((_, i) => pattern[i % 12] as 0 | 1);
  const work: (0 | 1)[] = dates.map((_, i) => {
    if (i < 2) return 0;
    let v = gym[i - 2];
    if ((i - 2) % 17 === 0) v = v ? 0 : 1;
    return v;
  });
  const checkIns: CheckIn[] = [];
  dates.forEach((date, i) => {
    checkIns.push(ci('gym', date, gym[i] === 1), ci('work', date, work[i] === 1));
  });
  return {
    habits: [
      mkHabit('gym', 'Gym', '2026-09-01T08:00:00', { order: 0 }),
      mkHabit('work', 'Work', '2026-09-01T08:00:00', { order: 1 }),
    ],
    checkIns,
  };
}

describe('InsightsHubView — constats, preuves et actions', () => {
  it('affiche le hero, les KPI réels et les 4 constats triés avec leur niveau de preuve', () => {
    const { habit, checkIns } = evolutionFixture();
    render(<InsightsHubView habits={[habit]} checkIns={checkIns} onView={vi.fn()} now={MONDAY_NOW} />);

    expect(document.querySelector('.ins-hero-sub')).toHaveTextContent(
      '1 habitude (1 active, 0 archivée) · 42 check-ins · du 16 novembre 2026 au 27 décembre 2026 · 84 jours couverts',
    );
    const today = document.querySelector('.ins-today-card') as HTMLElement;
    expect(today).toHaveTextContent('Aujourd’hui · lundi 28 décembre 2026');
    expect(today).toHaveTextContent('0/1 coché');
    const chip = today.querySelector('.ins-chip') as HTMLElement;
    expect(chip.textContent).toContain('Sport');
    expect(chip.className).not.toContain('is-done');

    expect([...document.querySelectorAll('.ins-kpi-value')].map((n) => n.textContent)).toEqual([
      '100 %',
      '100 %',
      '30',
      '42 j',
    ]);
    const kpis = [...document.querySelectorAll('.ins-kpi')] as HTMLElement[];
    expect(kpis[0]).toHaveTextContent('+60 pts vs 40 % sur les 30 jours précédents (12/30)');
    expect(kpis[3]).toHaveTextContent('Record personnel : 42 j.');

    const cards = [...document.querySelectorAll('.ins-finding')] as HTMLElement[];
    expect(cards.map((c) => c.getAttribute('data-kind'))).toEqual(['shift', 'trend', 'pace', 'streak']);
    expect(cards.map((c) => c.querySelector('.insight-title')?.textContent)).toEqual([
      'Rupture de rythme',
      'Tendance à la hausse',
      'Accélération : Sport',
      'Série en cours : Sport',
    ]);
    expect(cards.map((c) => c.querySelector('.ins-badge')?.textContent)).toEqual([
      'test significatif',
      'test significatif',
      'mesuré',
      'constat',
    ]);

    expect(cards[0]).toHaveTextContent(
      'Le rythme a progressé autour de la semaine du 16 novembre 2026 : 0 % de complétion avant, 100 % après (+100 pts).',
    );
    expect(cards[0].querySelector('.ins-proof-line')?.textContent).toBe(
      'test CUSUM + 1 000 permutations · 12 semaines complètes · p = 0,002',
    );
    expect(cards[1].querySelector('.ins-proof-line')?.textContent).toBe(
      'Mann-Kendall τ = 1,00 · p = 0,004 · pente Theil-Sen = +10,56 pt/semaine',
    );
    expect(cards[2].querySelector('.ins-proof-line')?.textContent).toBe(
      '30 j : 30/30 jours cochés · 30 j précédents : 12/30',
    );
    expect(cards[3].querySelector('.ins-proof-line')?.textContent).toBe(
      'dernière coche : 27 décembre 2026 · série actuelle 42 j · record 42 j',
    );

    // Chaque constat expose sa preuve dans un bloc dépliable ; les constats
    // testés (rupture, tendance, rythme) ajoutent aussi leur méthode.
    for (const c of cards) {
      const details = c.querySelector('details.ins-proof');
      expect(details).not.toBeNull();
      expect(details!.querySelector('summary')?.textContent).toBe('Preuve & méthode');
      expect((details!.querySelector('.ins-proof-line')?.textContent ?? '').length).toBeGreaterThan(10);
    }
    expect(document.querySelectorAll('.ins-finding .ins-proof-method')).toHaveLength(3);
    expect(cards[3].querySelector('.ins-proof-method')).toBeNull();
    expect(cards[0].querySelector('.ins-proof-method')?.textContent).toContain('Taux hebdomadaire des habitudes actives');
    expect(cards[1].querySelector('.ins-proof-method')?.textContent).toContain('Test de tendance non paramétrique');
    expect(cards[2].querySelector('.ins-proof-method')?.textContent).toContain('Deux fenêtres de 30 jours complets');
  });

  it('les actions des constats appellent la bonne vue', async () => {
    const user = userEvent.setup();
    const onView = vi.fn();
    const { habit, checkIns } = evolutionFixture();
    render(<InsightsHubView habits={[habit]} checkIns={checkIns} onView={onView} now={MONDAY_NOW} />);

    const cards = [...document.querySelectorAll('.ins-finding')] as HTMLElement[];
    await user.click(within(cards[0]).getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onView).toHaveBeenCalledWith('grid');
    onView.mockClear();

    await user.click(within(cards[1]).getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onView).toHaveBeenCalledWith('grid');
    onView.mockClear();

    await user.click(within(cards[2]).getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onView).toHaveBeenCalledWith('grid');
    onView.mockClear();

    await user.click(within(cards[3]).getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onView).toHaveBeenCalledWith('grid');
    onView.mockClear();

    await user.click(within(document.querySelector('.ins-hero') as HTMLElement).getByRole('button', { name: 'Ouvrir la grille' }));
    expect(onView).toHaveBeenCalledWith('grid');
  });
});

describe('InsightsHubView — évolution, semaines et rythmes', () => {
  it('trace 30 jours, 12 semaines complètes et les verdicts tendance / rupture', () => {
    const { habit, checkIns } = evolutionFixture();
    render(<InsightsHubView habits={[habit]} checkIns={checkIns} onView={vi.fn()} now={MONDAY_NOW} />);

    const evo = document.querySelector('.ins-evolution') as HTMLElement;
    expect(evo.querySelectorAll('.ins-evo-bar')).toHaveLength(30);
    expect(evo.querySelectorAll('.ins-evo-bar.is-empty')).toHaveLength(0);
    expect(evo.getAttribute('aria-label')).toBe(
      'Taux quotidien des habitudes actives sur les 30 derniers jours : 30 jours suivis, moyenne 100 %, minimum 100 %, maximum 100 %.',
    );
    expect(document.querySelector('.ins-evolution')?.parentElement).toHaveTextContent(
      '30 jours suivis · moyenne 100 % · meilleur 100 %.',
    );

    const weekChart = document.querySelector('.ins-week-chart') as HTMLElement;
    expect(weekChart).not.toBeNull();
    expect(weekChart.querySelectorAll('.ins-week-col')).toHaveLength(12);
    expect(weekChart.getAttribute('aria-label')).toBe(
      'Taux hebdomadaire des habitudes actives sur 12 semaines complètes, de 0 % à 100 %.',
    );

    const verdicts = [...document.querySelectorAll('.ins-verdict')] as HTMLElement[];
    expect(verdicts).toHaveLength(2);
    expect(verdicts[0]).toHaveTextContent(
      'hausse significative 0 % au début → 100 % à la fin',
    );
    expect(verdicts[0]).toHaveTextContent(
      'Mann-Kendall τ = 1,00 · pente +10,6 pt/sem. · p = 0,004 · 12 semaines',
    );
    expect(verdicts[1]).toHaveTextContent('rupture à la hausse autour du 16 novembre 2026');
    expect(verdicts[1]).toHaveTextContent('0 % avant → 100 % après (+100 pts) · p = 0,002');

    // Rythme hebdomadaire : ici tous les jours sont identiques → test non significatif.
    const rhythms = document.querySelector('[aria-labelledby="ins-rhythms-title"]') as HTMLElement;
    expect(rhythms.querySelector('.ins-test-note')).toHaveTextContent(
      'Écart non significatif : χ² = 0,00 (ddl 6) · p = 1,000. Les différences observées entre jours peuvent venir du hasard.',
    );
  });

  it('détaille la carte habitude : taux, delta, série, 30 points et jours de la semaine', () => {
    const { habit, checkIns } = evolutionFixture();
    render(<InsightsHubView habits={[habit]} checkIns={checkIns} onView={vi.fn()} now={MONDAY_NOW} />);

    const card = document.querySelector('.ins-habit-card') as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.querySelector('.ins-habit-name')?.textContent).toBe('Sport');
    expect(card.querySelector('.ins-habit-meta')).toHaveTextContent(
      'Suivie depuis le 5 octobre 2026 · dernière coche hier',
    );
    expect([...card.querySelectorAll('.ins-hstat-value')].map((n) => n.textContent)).toEqual([
      '100 %',
      '100 %',
      '+60 pts',
      '42 j',
    ]);
    expect([...card.querySelectorAll('.ins-hstat-n')].map((n) => n.textContent)).toEqual([
      '30/30',
      '7/7',
      'avant 40 %',
      'record 42 j',
    ]);

    const dots = [...card.querySelectorAll('.ins-dot-strip .ins-dot')];
    expect(dots).toHaveLength(30);
    expect(dots.every((d) => d.className.includes('done'))).toBe(true);
    expect(card.querySelector('.ins-dot-strip')?.getAttribute('aria-label')).toBe(
      '30 derniers jours de Sport : 30 jours cochés, 0 manqués, 0 hors suivi.',
    );

    const details = card.querySelector('details.ins-habit-details') as HTMLElement;
    expect(details.querySelector('summary')?.textContent).toBe('Détail chiffré & jours de la semaine');
    expect(details).toHaveTextContent('Taux global : 50 % (42/84 jours suivis)');
    expect(details).toHaveTextContent('Période suivie : 5 octobre 2026 → 27 décembre 2026');
    expect(details).toHaveTextContent('Record de série : 42 j (fin le 27 décembre 2026)');
    expect(details).toHaveTextContent('Dernière coche : 27 décembre 2026');
    expect(details.querySelectorAll('.ins-hwd')).toHaveLength(7);
  });

  it('affiche le rythme hebdomadaire significatif et le constat associé', () => {
    const { habits, checkIns } = weekdayFixture();
    render(<InsightsHubView habits={habits} checkIns={checkIns} onView={vi.fn()} now={MONDAY_NOW} />);

    const rhythms = document.querySelector('[aria-labelledby="ins-rhythms-title"]') as HTMLElement;
    const rows = [...rhythms.querySelectorAll('.ins-wd-row')] as HTMLElement[];
    expect(rows).toHaveLength(7);
    expect(rows.map((r) => r.querySelector('.ins-wd-label')?.textContent)).toEqual([
      'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.',
    ]);
    expect(rows.map((r) => r.querySelector('.ins-wd-rate')?.textContent)).toEqual([
      '100 %', '100 %', '100 %', '100 %', '0 %', '0 %', '0 %',
    ]);
    expect(rows.map((r) => r.querySelector('.ins-wd-n')?.textContent)).toEqual([
      '16/16', '16/16', '16/16', '16/16', '0/16', '0/16', '0/16',
    ]);
    expect(rhythms.querySelector('.ins-test-note')?.textContent).toBe(
      'Écart significatif entre les jours : lundi 100 % contre dimanche 0 %. χ² = 112,00 (ddl 6) · p < 0,001.',
    );

    const weekdayCard = document.querySelector('.ins-finding[data-kind="weekday"]') as HTMLElement;
    expect(weekdayCard).not.toBeNull();
    expect(weekdayCard.querySelector('.insight-title')?.textContent).toBe('Rythme hebdomadaire marqué');
    expect(weekdayCard.querySelector('.ins-badge')?.textContent).toBe('test significatif');
    expect(weekdayCard.querySelector('.ins-finding-text')).toHaveTextContent(
      'Ton taux varie selon le jour : lundi 100 % contre dimanche 0 % (100 pts d’écart).',
    );
    expect(weekdayCard.querySelector('.ins-proof-line')?.textContent).toBe(
      'χ² = 112,00 · ddl = 6 · p < 0,001 · n = 16 et 16 jours-habitudes',
    );
    // Un constat de rythme n’a pas de bouton d’action.
    expect(weekdayCard.querySelector('.ins-finding-action')).toBeNull();
  });
});

describe('InsightsHubView — liens fiables', () => {
  it('affiche la carte de lien, le constat correspondant et ouvre l’analyse', async () => {
    const user = userEvent.setup();
    const onView = vi.fn();
    const { habits, checkIns } = linkFixture();
    render(<InsightsHubView habits={habits} checkIns={checkIns} onView={onView} now={NOW} />);

    const linkCards = [...document.querySelectorAll('.ins-link-card')] as HTMLElement[];
    expect(linkCards.length).toBeGreaterThanOrEqual(1);
    const first = linkCards[0];
    expect(first.querySelector('.insight-title')?.textContent).toBe('Gym → Work (J+2)');
    expect(first.querySelector('.ins-badge')?.textContent).toBe('lien fiable');
    expect(first.querySelector('.ins-finding-text')).toHaveTextContent(
      'Faire « Gym » est associé à faire « Work » 2 jours plus tard.',
    );
    const proof = first.querySelector('.ins-link-proof')?.textContent ?? '';
    expect(proof).toMatch(/^r = \+0,\d{2} · n = 112 jours appariés · q < 0,001 · stabilité \d+ %$/);

    await user.click(within(first).getByRole('button', { name: 'Ouvrir l’analyse' }));
    expect(onView).toHaveBeenCalledWith('correlations');
    onView.mockClear();

    // Le constat « lien fiable » est prioritaire et renvoie vers l’analyse.
    const findings = [...document.querySelectorAll('.ins-finding')] as HTMLElement[];
    expect(findings[0].getAttribute('data-kind')).toBe('link');
    const linkFinding = findings[0];
    expect(linkFinding.querySelector('.insight-title')?.textContent).toBe('Lien fiable : Gym → Work (J+2)');
    expect(linkFinding.querySelector('.ins-badge')?.textContent).toBe('lien fiable');
    expect(linkFinding.querySelector('.ins-proof-line')?.textContent).toBe(proof);
    expect(linkFinding.querySelector('.ins-proof-method')?.textContent).toContain('Benjamini–Hochberg');
    expect(linkFinding.querySelector('.ins-proof-method')?.textContent).toContain('Une association n’est pas une causalité.');

    await user.click(within(linkFinding).getByRole('button', { name: 'Voir l’analyse' }));
    expect(onView).toHaveBeenCalledWith('correlations');

    // La section Liens fiables propose aussi le raccourci global.
    expect(document.querySelector('.ins-links-empty')).toBeNull();
    const shortcuts = [...document.querySelectorAll('.ins-inline-actions button')];
    expect(shortcuts.map((b) => b.textContent)).toEqual(['Voir toutes les corrélations →']);
  });
});

describe('InsightsHubView — raté explicite du jour', () => {
  it('casse la série et grise le chip quand aujourd’hui est marqué non fait', () => {
    const habit = mkHabit('j', 'Journal', '2026-12-01T08:00:00');
    const checkIns = [
      ci('j', '2026-12-22', true),
      ci('j', '2026-12-23', true),
      ci('j', '2026-12-24', false),
    ];
    render(<InsightsHubView habits={[habit]} checkIns={checkIns} onView={vi.fn()} now={NOW} />);

    const chip = document.querySelector('.ins-today-chips .ins-chip') as HTMLElement;
    expect(chip).not.toBeNull();
    expect(chip.textContent).toContain('Journal');
    expect(chip.className).not.toContain('is-done');

    // 2/23 sur 30 jours = 9 % ; 2/7 = 29 % ; 2 jours parfaits ; aucune série en cours.
    expect([...document.querySelectorAll('.ins-kpi-value')].map((n) => n.textContent)).toEqual([
      '9 %',
      '29 %',
      '2',
      '—',
    ]);
    expect((document.querySelectorAll('.ins-kpi')[3] as HTMLElement)).toHaveTextContent('aucune série active');
    // Le raté explicite du jour n’apparaît dans aucune fenêtre fermée.
    expect(screen.queryByText(/n’a jamais été coché/)).toBeNull();
  });
});
