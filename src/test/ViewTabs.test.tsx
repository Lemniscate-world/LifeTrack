/**
 * ViewTabs: the navigation exposes only the kept views (Statistics, Skills and
 * Urges Book removed) and still routes every tab, including Chaos.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ViewTabs from '../components/ViewTabs';

describe('ViewTabs', () => {
  it('renders the kept tabs and routes clicks', () => {
    const onView = vi.fn();
    const { container } = render(<ViewTabs view="grid" onView={onView} />);
    const tabs = container.querySelectorAll('.view-tab');
    expect(tabs).toHaveLength(9);
    expect(screen.getByRole('tab', { name: /chaos/i })).toBeDefined();
    expect(screen.getByRole('tab', { name: /achievements/i })).toBeDefined();
    expect(screen.getByRole('tab', { name: /wrapped/i })).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: /chaos/i }));
    expect(onView).toHaveBeenCalledWith('chaos');
  });

  it('no longer exposes Statistics, Skills, Urges Book or Stacks', () => {
    render(<ViewTabs view="grid" onView={() => {}} />);
    expect(screen.queryByRole('tab', { name: /statistics/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /skills/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /urges/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /stacks/i })).toBeNull();
  });

  it('gives every tab an icon and no emoji label', () => {
    const { container } = render(<ViewTabs view="grid" onView={() => {}} />);
    const tabs = Array.from(container.querySelectorAll('.view-tab'));
    for (const tab of tabs) {
      expect(tab.querySelector('svg')).not.toBeNull();
      expect(tab.textContent ?? '').not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    }
  });

  it('has no Today tab and seats Insights right after Grid', () => {
    const { container } = render(<ViewTabs view="grid" onView={() => {}} />);
    const tabs = Array.from(container.querySelectorAll('.view-tab')).map((t) => t.textContent ?? '');
    expect(tabs.some((t) => /today/i.test(t))).toBe(false);
    const gridIdx = tabs.findIndex((t) => t.trim() === 'Grid');
    expect(gridIdx).toBeGreaterThanOrEqual(0);
    expect(tabs[gridIdx + 1]).toMatch(/insights/i);
  });

  it('marks the active tab', () => {
    const { container } = render(<ViewTabs view="chaos" onView={() => {}} />);
    const active = container.querySelectorAll('.view-tab.active');
    expect(active).toHaveLength(1);
    expect(active[0].textContent).toMatch(/chaos/i);
  });
});
