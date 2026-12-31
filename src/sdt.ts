// src/sdt.ts
// Self-Determination Theory mapping for gamification elements
// (Ryan & Deci 2000; Sailer et al. 2017; Hamari et al. 2014).

export type SdtNeed = 'autonomie' | 'compétence' | 'lien';

export const SDT_NEED_LABELS: Record<SdtNeed, string> = {
  autonomie: 'Autonomie',
  'compétence': 'Compétence',
  lien: 'Lien',
};

/** Which psychological need a medal family primarily supports. */
export function sdtNeedForMedalCategory(category: string): SdtNeed {
  const c = category.toLowerCase();
  if (c.includes('projet') || c.includes('réflexion') || c.includes('reflection') || c.includes('self')) {
    return 'autonomie';
  }
  if (c.includes('n=1') || c.includes('maîtrise') || c.includes('mastery') || c.includes('skill') || c.includes('capacit')) {
    return 'compétence';
  }
  if (c.includes('résilience') || c.includes('resilience') || c.includes('streak') || c.includes('consistency') || c.includes('boss') || c.includes('combo') || c.includes('quest')) {
    return 'compétence';
  }
  if (c.includes('urge') || c.includes('game') || c.includes('milestone')) {
    return 'compétence';
  }
  return 'compétence';
}

/** Short SDT note for the achievements panel. */
export const SDT_NOTE = 'Chaque famille de médailles nourrit surtout un besoin : compétence (progresser), autonomie (choisir ses buts) ou lien (partager). Les récompenses restent dérivées de tes données réelles — pas de points achetables.';
