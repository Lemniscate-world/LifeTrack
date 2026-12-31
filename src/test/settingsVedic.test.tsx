// Settings → Astro: Vedic transits (sidereal, Lahiri) counted from the natal Moon.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SettingsView from '../SettingsView';
import { resetStore, updatePreferences } from '../store';

const noop = () => {};

function renderSettings() {
  return render(
    <SettingsView
      darkMode={false}
      onToggleDarkMode={noop}
      theme=""
      onSetTheme={noop}
      onExportJSON={noop}
      onExportCSV={noop}
      onImportJSON={noop}
      onRestoreBackup={noop}
    />,
  );
}

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe('Settings → Astro: transits védiques depuis la Lune', () => {
  it('shows a placeholder until a birth date is set', () => {
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: /Astro/ }));
    expect(screen.getByText(/Transits védiques depuis la Lune/)).toBeInTheDocument();
    expect(screen.getByText(/calculer ta Lune natale/)).toBeInTheDocument();
    expect(document.querySelector('.vedic-table')).toBeNull();
  });

  it('renders the natal Moon (Chandra Rashi) and 9 gochara rows from the Moon', () => {
    updatePreferences({ birthDate: '1990-05-15', birthTime: '07:30' });
    renderSettings();
    fireEvent.click(screen.getByRole('button', { name: /Astro/ }));
    const moonLine = document.querySelector('.vedic-moon');
    expect(moonLine?.textContent).toMatch(/Lune natale \(Chandra Rashi\)/);
    expect(moonLine?.textContent).toMatch(/ayanamsa Lahiri 23\.\d+°/);

    const table = screen.getByRole('table', { name: /Transits védiques depuis la Lune/ });
    const rows = Array.from(table.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(9);
    expect(table.querySelectorAll('tbody tr[data-body="sun"]')).toHaveLength(1);

    // Rahu (always retrograde) is marked ℞; the Sun never is.
    expect(table.querySelector('tbody tr[data-body="rahu"] td:nth-child(6)')?.textContent).toBe('℞');
    expect(table.querySelector('tbody tr[data-body="sun"] td:nth-child(6)')?.textContent).toBe('—');

    // Every row carries a house counted from the natal Moon (1-12) and a sign.
    for (const tr of rows) {
      const houseText = tr.querySelector('td:nth-child(4)')?.textContent ?? '';
      const house = Number(houseText.split(' ')[0]);
      expect(house).toBeGreaterThanOrEqual(1);
      expect(house).toBeLessThanOrEqual(12);
      expect((tr.querySelector('td:nth-child(2)')?.textContent ?? '').trim().length).toBeGreaterThan(0);
      expect((tr.querySelector('td:nth-child(3)')?.textContent ?? '')).toMatch(/^\d+°\d{2}′$/);
      expect((tr.querySelector('td:nth-child(7)')?.textContent ?? '')).toMatch(/^\d{2}\/\d{2}\/\d{4} → /);
    }
  });
});
