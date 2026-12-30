// Removed views coverage — Statistics, Skills and Urges Book are gone from the UI.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { resetStore } from '../store';
import App from '../App';

beforeEach(() => { localStorage.clear(); resetStore(); });

describe('Removed views', () => {
  it('no longer exposes Statistics, Skills or Urges Book', () => {
    render(<App />);
    expect(screen.queryByRole('tab', { name: /statistics/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /skills/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /urges/i })).toBeNull();
    expect(screen.queryByText(/Add habits to see statistics/)).toBeNull();
  });
});

describe('History view removed', () => {
  it('no longer shows a History tab', () => {
    render(<App />);
    expect(screen.queryByText('History')).toBeNull();
  });
});
