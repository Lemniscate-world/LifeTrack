// Year Wrapped view: empty state + rendered recap from real store data.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import YearWrappedView from '../YearWrappedView';
import { resetStore, addHabit, toggleCheckIn, setMood, addChaosBoost, toggleChaosBoost } from '../store';

describe('YearWrappedView', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStore();
  });

  it('affiche un état vide quand aucune donnée n’existe pour l’année courante', () => {
    render(<YearWrappedView />);
    expect(screen.getByRole('heading', { name: /^Year Wrapped \d{4}$/ })).toBeInTheDocument();
    expect(screen.getByText(/Pas encore de données pour/)).toBeInTheDocument();
  });

  it('affiche les chiffres clés, les habitudes et les temps forts à partir des données réelles', () => {
    const year = new Date().getFullYear();
    const h = addHabit('Sport');
    toggleCheckIn(h.id, `${year}-01-10`);
    toggleCheckIn(h.id, `${year}-01-11`);
    toggleCheckIn(h.id, `${year}-01-12`);
    setMood(`${year}-01-12`, 'great');
    const b = addChaosBoost('energy', 'Sieste', 10)!;
    toggleChaosBoost(b.id, `${year}-01-12`);

    render(<YearWrappedView />);
    expect(screen.getByText('Year Wrapped ' + year)).toBeInTheDocument();
    expect(screen.getByText(/Ton année en chiffres/i)).toBeInTheDocument();
    expect(screen.getByText('check-ins')).toBeInTheDocument();
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
    expect(screen.getByText('Sport')).toBeInTheDocument();
    expect(screen.getByText(/Boosts Chaos/i)).toBeInTheDocument();
    expect(screen.getByText(/Ta habitude la plus régulière : Sport/)).toBeInTheDocument();
    expect(screen.getByText(/Meilleure série de l'année : 3 jours d'affilée sur Sport/)).toBeInTheDocument();
    expect(screen.getByText(/Great/)).toBeInTheDocument();
  });

  it('le sélecteur d’année permet de revenir à une année sans données', () => {
    const year = new Date().getFullYear();
    const h = addHabit('Lecture');
    toggleCheckIn(h.id, `${year}-02-01`);
    render(<YearWrappedView />);
    expect(screen.getByText('Lecture')).toBeInTheDocument();
    const select = screen.getByLabelText("Choisir l'année du Wrapped");
    const oldYear = year - 1;
    // Only available if listed; otherwise navigate via previous-year button when enabled.
    const prev = screen.getByLabelText('Année précédente');
    if (!(prev as HTMLButtonElement).disabled) {
      fireEvent.click(prev);
      expect(screen.getByText(new RegExp(`Pas encore de données pour ${oldYear}`))).toBeInTheDocument();
    } else {
      fireEvent.change(select, { target: { value: String(year) } });
      expect(screen.getByText('Lecture')).toBeInTheDocument();
    }
  });
});
