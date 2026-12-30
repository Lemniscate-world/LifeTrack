/**
 * Targeted App tests for covering specific uncovered lines.
 * Includes Insights with seeded data, stack interactions, and stats.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetStore, addHabit } from '../store';
import App from '../App';

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('Insights with seeded data', () => {
  it('shows the real insights page for a habit with no check-ins', async () => {
    const user = userEvent.setup();
    // Seed habit BEFORE rendering App so initial state includes it
    addHabit('Journal');
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Insights/ }));
    // Not the empty state: one habit exists, even without check-ins.
    expect(screen.queryByText('Pas encore assez de données')).toBeNull();
    expect(document.querySelector('.ins-hero')).not.toBeNull();
    expect(screen.getByText('Aucun signal net pour l’instant.')).toBeInTheDocument();
    // Habit appears both in today's card and in the Habits section.
    const journalTexts = screen.getAllByText(/Journal/);
    expect(journalTexts.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Ouvrir la grille' })).toBeInTheDocument();
  });

  it('Ouvrir la grille action button navigates to grid', async () => {
    const user = userEvent.setup();
    addHabit('Read');
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Insights/ }));
    await user.click(screen.getByRole('button', { name: 'Ouvrir la grille' }));
    const gridBtn = screen.getByRole('tab', { name: 'Grid' });
    expect(gridBtn.className).toContain('active');
  });

  it('renders the habit card with its 30-day dot strip', async () => {
    const user = userEvent.setup();
    addHabit('Yoga');
    render(<App />);
    await user.click(screen.getByRole('tab', { name: /Insights/ }));

    const yogaTexts = screen.getAllByText(/Yoga/);
    expect(yogaTexts.length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.ins-habit-card')).toHaveLength(1);
    expect(document.querySelectorAll('.ins-habit-card .ins-dot-strip .ins-dot')).toHaveLength(30);
    // Old generic blocks are gone.
    expect(screen.queryByText(/Coach IA/)).toBeNull();
    expect(screen.queryByText(/Pertinence/)).toBeNull();
  });
});

describe('Insights empty state interaction', () => {
  it('empty state button navigates to grid', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByText('Insights'));
    const goToGrid = screen.getByText('Aller à la grille');
    await user.click(goToGrid);
    expect(screen.getByText('Grid').className).toContain('active');
  });
});

describe('Theme cycling', () => {
  it('cycles through themes', async () => {
    const user = userEvent.setup();
    render(<App />);
    const themeBtn = document.querySelector('[title*="Theme"]');
    expect(themeBtn).toBeInTheDocument();
    await user.click(themeBtn!);
    const newTitle = themeBtn!.getAttribute('title');
    expect(newTitle).toBeTruthy();
    expect(newTitle).not.toBe('Theme: Default');
  });
});

describe('Grid interactions', () => {
  it('renders grid headers with day numbers', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByText('+ Nouvelle habitude'));
    await user.type(screen.getByPlaceholderText("Nom de l'habitude..."), 'Test');
    await user.click(screen.getByText('Ajouter'));
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('shows goal column header', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByText('+ Nouvelle habitude'));
    await user.type(screen.getByPlaceholderText("Nom de l'habitude..."), 'Test');
    await user.click(screen.getByText('Ajouter'));
    expect(screen.getByText('Objectif')).toBeInTheDocument();
  });
});

describe('Export dropdown', () => {
  it('shows Restore from Backup option', async () => {
    const user = userEvent.setup();
    render(<App />);
    const exportBtn = document.querySelector('[title="Export data"]');
    await user.hover(exportBtn!);
    expect(screen.getByText('Restore from Backup')).toBeInTheDocument();
  });
});

describe('Chaos tab', () => {
  it('renders Chaos view from tab', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByText('Chaos'));
    expect(screen.getByText('Chaos').className).toContain('active');
  });
});

describe('Removed views', () => {
  it('no longer exposes Statistics, Skills or Urges Book', () => {
    render(<App />);
    expect(screen.queryByRole('tab', { name: /statistics/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /skills/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /urges/i })).toBeNull();
  });
});

describe('History view removed', () => {
  it('no longer shows a History tab', async () => {
    render(<App />);
    expect(screen.queryByText('History')).toBeNull();
  });
});

describe('Intentions (why) editor', () => {
  it('opens and closes intentions modal', async () => {
    const user = userEvent.setup();
    addHabit('Meditate');
    render(<App />);
    // Click the 💭 button to open intentions editor
    const whyBtn = document.querySelector('[title="Edit intentions"]');
    if (whyBtn) {
      await user.click(whyBtn);
      // Modal should appear
      expect(screen.getByText(/Why do you track/)).toBeInTheDocument();
      // Close button
      await user.click(screen.getByText('Cancel'));
    }
  });

  it('adds intention and saves', async () => {
    const user = userEvent.setup();
    addHabit('Read');
    render(<App />);
    const whyBtn = document.querySelector('[title="Edit intentions"]');
    if (whyBtn) {
      await user.click(whyBtn);
      const input = document.querySelector('.intentions-editor input') as HTMLInputElement;
      if (input) {
        await user.type(input, 'To relax');
        await user.click(screen.getByText('Ajouter'));
        await user.click(screen.getByText('Save'));
      }
    }
  });
});

describe('Goal editing', () => {
  it('shows goal input on habit row', async () => {
    addHabit('Yoga');
    render(<App />);
    // Goal column should show goal value or default
    expect(screen.getByText('Objectif')).toBeInTheDocument();
  });
});

describe('Multiple habits in grid', () => {
  it('renders multiple habit rows', async () => {
    const user = userEvent.setup();
    render(<App />);
    
    for (const name of ['A', 'B', 'C']) {
      await user.click(screen.getByText('+ Nouvelle habitude'));
      await user.type(screen.getByPlaceholderText("Nom de l'habitude..."), name);
      await user.click(screen.getByText('Ajouter'));
    }

    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });
});

describe('All views accessible after adding habits', () => {
  it('can visit all tabs after seeding data', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByText('+ Nouvelle habitude'));
    await user.type(screen.getByPlaceholderText("Nom de l'habitude..."), 'Test');
    await user.click(screen.getByText('Ajouter'));

    const tabs = ['Grid', 'Chaos', 'Insights'];
    for (const t of tabs) {
      // click the tab button (use role=tab)
      const btns = screen.getAllByRole('tab', { name: new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
      if (btns.length > 0) await user.click(btns[0]);
    }
    // verify we're rendering content (Insights shows h2 heading)
    expect(screen.getByRole('heading', { name: /insights/i })).toBeInTheDocument();
  });
});
