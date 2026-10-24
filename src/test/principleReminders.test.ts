import { describe, it, expect } from 'vitest';
import { buildMorningPrincipleBody, buildEveningPrincipleBody } from '../principleReminders';

describe('buildMorningPrincipleBody', () => {
  it('returns null when there is nothing to hold', () => {
    expect(buildMorningPrincipleBody([])).toBeNull();
  });

  it('lists principles with their shields', () => {
    const body = buildMorningPrincipleBody([
      { dimName: 'Energy', label: 'No Eggs', weight: 30, cue: 'on me propose des œufs', action: 'je dis non merci' },
      { dimName: 'Structural', label: 'Sortie impromptue', weight: 20 },
    ]);
    expect(body).toContain('No Eggs — Si on me propose des œufs → je dis non merci');
    expect(body).toContain('Sortie impromptue');
  });

  it('caps lines with a remainder', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ dimName: 'Energy', label: `P${i}`, weight: 10 }));
    const body = buildMorningPrincipleBody(items)!;
    expect(body).toContain('+2');
  });
});

describe('buildEveningPrincipleBody', () => {
  it('returns null on a clean day (no nag)', () => {
    expect(buildEveningPrincipleBody([])).toBeNull();
  });

  it('names violated principles with their heat', () => {
    const body = buildEveningPrincipleBody([{ dimName: 'Energy', label: 'No Eggs', weight: 30 }])!;
    expect(body).toContain('No Eggs');
    expect(body).toContain('+30%');
    expect(body).toContain('recoche');
  });
});
