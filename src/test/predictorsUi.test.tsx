import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  resetStore, addHabit, updateHabit, toggleCheckIn, getHabits, exportAllData,
} from '../store';
import PredictorEditor from '../components/PredictorEditor';
import App from '../App';

function dayAgoKey(ago: number): string {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

beforeEach(() => { localStorage.clear(); resetStore(); });

function seed() {
  const created = new Date();
  created.setDate(created.getDate() - 40);
  const target = addHabit('No PMO');
  const gym = addHabit('GYM');
  updateHabit(target.id, { createdAt: created.toISOString(), goalUnit: 'days' });
  updateHabit(gym.id, { createdAt: created.toISOString() });
  for (let i = 1; i <= 20; i++) {
    if (i % 2 === 0) {
      toggleCheckIn(gym.id, dayAgoKey(i));
      toggleCheckIn(target.id, dayAgoKey(i));
    }
  }
  return { targetId: target.id, gymId: gym.id };
}

describe('PredictorEditor', () => {
  it('shows a detected predictor and pins it on click', async () => {
    const user = userEvent.setup();
    const { targetId, gymId } = seed();
    const data = exportAllData();
    const target = getHabits().find((h) => h.id === targetId)!;
    render(
      <PredictorEditor
        target={target}
        habits={data.habits}
        checkIns={data.checkIns}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('Prédicteurs de réussite de « No PMO »')).toBeInTheDocument();
    expect(screen.getByText(/Détectés dans ton historique/)).toBeInTheDocument();
    expect(screen.getAllByText('GYM').length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(getHabits().find((h) => h.id === targetId)?.successPredictors).toEqual([gymId]);
  });

  it('lets the user add and remove a predictor manually', async () => {
    const user = userEvent.setup();
    const target = addHabit('No PMO');
    const gym = addHabit('GYM');
    const data = exportAllData();
    render(
      <PredictorEditor
        target={target}
        habits={data.habits}
        checkIns={data.checkIns}
        onClose={() => {}}
      />,
    );
    await user.selectOptions(screen.getByLabelText('Choisir un prédicteur'), gym.id);
    await user.click(screen.getByRole('button', { name: '+ Ajouter' }));
    expect(getHabits().find((h) => h.id === target.id)?.successPredictors).toEqual([gym.id]);
  });

  it('shows pinned predictor chips in the grid and opens the editor', async () => {
    const user = userEvent.setup();
    const { targetId, gymId } = seed();
    updateHabit(targetId, { successPredictors: [gymId] });
    render(<App />);
    expect(screen.getByText('Prédicteurs')).toBeInTheDocument();
    const btn = document.querySelector('.habit-predictors-btn.linked') as HTMLElement | null;
    expect(btn).not.toBeNull();
    await user.click(btn!);
    expect(screen.getByText('Prédicteurs de réussite de « No PMO »')).toBeInTheDocument();
  });
});
