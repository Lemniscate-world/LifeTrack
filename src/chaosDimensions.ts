/** Accent colors for chaos dimensions — data-only color, not decoration. */
export const DIMENSION_COLORS: Record<string, string> = {
  social: '#3b82f6',
  financial: '#10b981',
  physical: '#ef4444',
  structural: '#f59e0b',
  spiritual: '#8b5cf6',
  emotional: '#ec4899',
  energy: '#06b6d4',
  startup: '#6366f1',
  selfesteem: '#84cc16',
  desire: '#f43f5e',
  discipline: '#f97316',
};

const CUSTOM_PALETTE = ['#0e7490', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#4f46e5', '#0891b2', '#b45309'];

export function getDimensionAccent(dimensionId: string): string {
  if (DIMENSION_COLORS[dimensionId]) return DIMENSION_COLORS[dimensionId];
  let hash = 0;
  for (let i = 0; i < dimensionId.length; i++) hash = (hash * 31 + dimensionId.charCodeAt(i)) >>> 0;
  return CUSTOM_PALETTE[hash % CUSTOM_PALETTE.length];
}
