// Chaos tab (compact panel) must surface principle routines and allow creating them.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { resetStore, getChaosDimensions, addRoutine } from '../store';
import PrincipleTriggersPanel from '../components/PrincipleTriggersPanel';

beforeEach(() => { localStorage.clear(); resetStore(); });

describe('routines de principes visibles dans l’onglet Chaos (variant compact)', () => {
  it('affiche la routine et ses étapes dans la carte Chaos', () => {
    const energy = getChaosDimensions().find((d) => d.id === 'energy')!;
    const trigger = energy.triggers[0];
    addRoutine({
      triggerId: trigger.id,
      name: 'Protocole énergie',
      steps: [
        { id: 's1', label: 'Boire un grand verre d’eau', order: 0 },
        { id: 's2', label: 'Marcher 5 minutes', order: 1 },
      ],
    });
    render(
      <PrincipleTriggersPanel
        dimensionId="energy"
        triggers={energy.triggers}
        habits={[]}
        accent="#f59e0b"
        variant="compact"
      />,
    );
    expect(screen.getByText('Routines (1)')).toBeInTheDocument();
    expect(screen.getByText('Protocole énergie')).toBeInTheDocument();
    expect(screen.getByText('Boire un grand verre d’eau')).toBeInTheDocument();
    expect(screen.getByText('Marcher 5 minutes')).toBeInTheDocument();
    // Creating a routine is reachable from the compact Chaos panel too.
    expect(screen.getAllByText('+ Routine fixe').length).toBeGreaterThan(0);
  });
});
