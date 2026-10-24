/**
 * Principles reminders — pure message builders (testable, no side effects).
 *
 * Morning = shield recap (what to hold + si-alors); evening = repair nudge
 * (what got violated). Null = nothing to say (no toast, no noise).
 */
export interface PrincipleReminderItem {
  dimName: string;
  label: string;
  weight: number;
  cue?: string;
  action?: string;
}

const MAX_LINES = 3;

export function buildMorningPrincipleBody(items: PrincipleReminderItem[]): string | null {
  if (items.length === 0) return null;
  const lines = items.slice(0, MAX_LINES).map((p) =>
    p.cue && p.action ? `• ${p.label} — Si ${p.cue} → ${p.action}` : `• ${p.label}`,
  );
  const more = items.length > MAX_LINES ? ` · +${items.length - MAX_LINES}` : '';
  return `${lines.join('\n')}${more}`;
}

export function buildEveningPrincipleBody(violated: PrincipleReminderItem[]): string | null {
  if (violated.length === 0) return null;
  const lines = violated.slice(0, MAX_LINES).map((v) => `• ${v.label} (${v.dimName}, +${v.weight}%)`);
  const more = violated.length > MAX_LINES ? ` · +${violated.length - MAX_LINES}` : '';
  return `${lines.join('\n')}${more}\nRépare via ta routine, puis recoche.`;
}
