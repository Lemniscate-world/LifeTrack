import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AiSuggestions, { parseAiAnalysis } from '../components/AiSuggestions';

describe('parseAiAnalysis', () => {
  it('parses a strict JSON analysis', () => {
    const parsed = parseAiAnalysis(JSON.stringify({
      summary: 'Tu progresses.',
      top_priorities: [{ title: 'Dormir', why: 'Sommeil faible', action: 'Coucher 23h' }],
      trends: [{ title: 'Sport', detail: '3 semaines de suite' }],
      risks: [{ title: 'Télé', detail: 'Trop de scroll', action: 'Télé au bureau' }],
      next_step: 'Préparer le sac de sport ce soir.',
    }));
    expect(parsed?.summary).toBe('Tu progresses.');
    expect(parsed?.top_priorities).toHaveLength(1);
    expect(parsed?.top_priorities[0].action).toBe('Coucher 23h');
    expect(parsed?.next_step).toBe('Préparer le sac de sport ce soir.');
    expect(parsed?.risks[0].title).toBe('Télé');
  });

  it('tolerates markdown fences and partial payloads', () => {
    const parsed = parseAiAnalysis('```json\n{"summary":"OK","top_priorities":[{"title":"A","why":"","action":""}]}\n```');
    expect(parsed?.summary).toBe('OK');
    expect(parsed?.top_priorities[0]).toMatchObject({ title: 'A' });
    expect(parsed?.trends).toEqual([]);
  });

  it('returns null on invalid or empty payloads', () => {
    expect(parseAiAnalysis('')).toBeNull();
    expect(parseAiAnalysis('not json')).toBeNull();
    expect(parseAiAnalysis('{"foo":"bar"}')).toBeNull();
  });
});

describe('AiSuggestions component', () => {
  it('renders the action and explains the desktop requirement outside Tauri', async () => {
    const user = userEvent.setup();
    render(<AiSuggestions />);
    expect(screen.getByRole('heading', { name: /Améliorations suggérées par IA/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Proposer des améliorations/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/application desktop/i);
  });
});
