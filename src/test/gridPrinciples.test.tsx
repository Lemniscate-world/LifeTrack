// Principles rappel: always one slim line in the grid (violated → alert,
// clean day → quiet confirmation). Never hidden, even in minimal mode.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit, getChaosDimensions, toggleChaosTrigger } from '../store';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });

describe('principles strip', () => {
  it('shows a quiet confirmation on clean days and opens principles', async () => {
    const user = userEvent.setup();
    for (let i = 0; i < 12; i++) addHabit(`Hab${i}`);
    render(<App />);
    // Minimal auto-on (12 actives) yet the rappel is there.
    expect(screen.getByText('Principes tenus')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Principes →/ }));
    expect(screen.getByRole('tab', { name: /Principes/ }).className).toContain('active');
  });

  it('alerts with the count when a principle is violated today', async () => {
    const dims = getChaosDimensions();
    const dim = dims.find((d) => (d.triggers ?? []).length > 0);
    expect(dim).toBeDefined();
    const trigger = dim!.triggers[0];
    if (trigger.active) toggleChaosTrigger(dim!.id, trigger.id);
    addHabit('Sport');
    render(<App />);
    expect(screen.getByText(/violé/)).toBeInTheDocument();
  });

  it('shows linked dimension, signed impact and a hold-all action', async () => {
    const user = userEvent.setup();
    const energy = getChaosDimensions().find((d) => d.id === 'energy')!;
    const trigger = energy.triggers[0];
    if (trigger.active) toggleChaosTrigger('energy', trigger.id);
    addHabit('Sport');
    render(<App />);

    const strip = document.querySelector('.principles-strip')!;
    expect(strip.textContent).toContain('Energy');
    expect(strip.textContent).toContain(trigger.label);
    expect(strip.textContent).toContain(`+${trigger.weight}%`);

    await user.click(screen.getByRole('button', { name: /Tout tenir/ }));
    expect(screen.getByText('Principes tenus')).toBeInTheDocument();
    expect(document.querySelector('.principles-strip')!.textContent).toContain(`−${trigger.weight}%`);
  });
});
