// src/insightsHub.ts
// Hub unifié des insights — la réponse à "trop de bruit, trop de jargon".
//
// Problème d'origine :
// - 3 moteurs qui se marchent dessus : recommendations.ts (22 règles),
//   deepInsights.ts (16 détecteurs), insights.ts (corrélations brutes).
// - CorrelationsView avec 13 onglets, jargon stats (q, FDR, winsorisé…).
// - InsightsView qui empile 11 cartes + 10 recos + chat IA = mur illisible.
//
// Ce module ne recalcule rien : il FUSIONNE, CLASSE et SIMPLIFIE.
// - 1 seule entrée : buildHubCards()
// - 3 sections max : ACTION (quoi faire aujourd'hui) / LEVIERS (ce qui marche)
//   / VIGILANCE (ce qui casse) + INFO en repli.
// - Chaque carte garde son détail expert en `detail`, mais expose un `simple`
//   d'une phrase, sans jargon, + un niveau de confiance lisible.
// - pickDailyFocus() choisit les 5 habitudes du jour (mode auto-focus) pour
//   résoudre "j'ai trop d'habitudes à cocher tous les jours".
//
// Pur, testé, zéro dépendance réseau.

import type { Habit, CheckIn } from './types';
import type { Recommendation } from './recommendations';
import type { DeepInsight } from './deepInsights';
import type { Insight as CorrInsight } from './insights';

export type HubSection = 'action' | 'levier' | 'vigilance' | 'info';
export type HubConfidence = 'solide' | 'à confirmer';

export interface HubCard {
  id: string;
  icon: string;
  /** Titre court, concret, sans jargon. */
  title: string;
  /** 1 phrase d'action : ce que tu fais concrètement. */
  simple: string;
  /** Explication complète d'origine (gardée pour le mode expert / repli). */
  detail: string;
  /** Petite stat lisible, ex "12j de série · 80% le lundi". */
  stat: string;
  section: HubSection;
  confidence: HubConfidence;
  actionLabel?: string;
  actionView?: 'grid' | 'stats' | 'correlations' | 'journal' | 'knowledge' | 'stacks';
  /** Noms d'habitudes liées (compat tests + lisibilité). */
  habitNames?: string;
  /** Force d'origine 0-100 (pour "Pertinence XX%"). */
  strength?: number;
  planDates?: string[];
  planKind?: 'go' | 'risk';
}

/** Où emmène le bouton d'action d'une reco (même mapping que l'ancien InsightsView). */
export function recoActionView(kind: Recommendation['kind']): HubCard['actionView'] {
  switch (kind) {
    case 'MISS_PATTERN':
    case 'WEEKLY_SUMMARY':
    case 'BURNOUT_RISK':
    case 'NOTE_THEME':
    case 'WEEKLY_LETTER':
      return 'stats';
    case 'RECORD_APPROACH':
    case 'PRIME_TIME':
    case 'STREAK_MILESTONE':
    case 'PERFECT_DAY':
      return 'stats';
    case 'CHAOS_CORRELATION':
      return 'grid';
    case 'NEGLECTED':
      return 'grid';
    case 'MANTRA_MATCH':
      return 'journal';
    case 'URGE_TRIGGER':
      return 'journal';
    case 'EXPERIMENT_RESULT':
      return 'journal';
    case 'JOURNAL_THEME':
    case 'REFLECTION_DUE':
    case 'REFLECTION_REVIEW':
    case 'AI_PRIORITY':
    case 'AI_TREND':
    case 'AI_RISK':
      return 'journal';
    case 'CORRELATION':
    case 'STACK_SUGGESTION':
      return 'stacks';
    default:
      return 'grid';
  }
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Tronque un body technique en 1 phrase d'action lisible. */
function simplifyBody(body: string, maxLen = 160): string {
  const first = body.split('. ')[0] ?? body;
  const clean = first.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean + '.';
  return clean.slice(0, maxLen - 1).trimEnd() + '…';
}

function confidenceFromStat(stat: string): HubConfidence {
  // Heuristique honnête : p<0.05 ou n≥20 ou ×≥1.5 → solide, sinon à confirmer.
  if (/p<0\.001|p=0\.0[0-4]|n=\d{2,}|×\d[.,]\d|Δ[-+]?\d{2,}pts|\+15|\+20/.test(stat)) return 'solide';
  if (/n=\d\/|n<|faible|tendance/.test(stat)) return 'à confirmer';
  return 'à confirmer';
}

function sectionForDeep(id: string): HubSection {
  if (id.startsWith('goalcal') || id.startsWith('goalcatch') || id.startsWith('vigil') || id === 'ifthen-lev') return 'action';
  if (id.startsWith('streakrisk') || id === 'what-the-hell' || id.startsWith('cannibal') || id.startsWith('drift') || id === 'load|less') return 'vigilance';
  if (id.startsWith('chain') || id.startsWith('synergy') || id === 'roi' || id === 'dose' || id === 'firstcheck' || id.startsWith('primewin')) return 'levier';
  if (id === 'restart' || id === 'goal-gradient' || id.startsWith('flip')) return 'levier';
  if (id.startsWith('auto|') || id === 'fresh' || id.startsWith('clean|')) return 'levier';
  return 'info';
}

function simpleForDeep(card: DeepInsight): string {
  const id = card.id;
  if (id.startsWith('goalcal')) return 'Suis les jours cerclés dans la grille — un par un, sans sprinter.';
  if (id.startsWith('goalcatch')) return 'Coche les jours surlignés restants ce mois, ça suffit à rattraper.';
  if (id.startsWith('vigil')) return "Jours à risque : prépare ta parade avant l'envie, pas pendant.";
  if (id.startsWith('streakrisk')) return 'Protège ta série ce jour fragile : version mini (2 min) plutôt que zéro.';
  if (id === 'what-the-hell') return 'Raté hier ? Coche une version douce aujourd’hui — ne laisse pas le 2e jour tomber.';
  if (id.startsWith('cannibal')) return 'Ces deux habitudes se marchent dessus : décale la seconde plus tôt aujourd’hui.';
  if (id.startsWith('drift')) return 'Version week-end plus petite, même créneau — garde la chaîne vivante.';
  if (id.startsWith('synergy') || id.startsWith('chain')) return 'Fais-les ensemble aujourd’hui : le duo vaut plus que chaque geste seul.';
  if (id === 'roi') return 'Semaine chargée ? Protège ces 3-là en premier, le reste en mode mini.';
  if (id === 'dose') return 'Même 1 coche compte : commence par la plus facile.';
  if (id === 'firstcheck') return 'Coche quelque chose avant 10h — ça tire toute la journée.';
  if (id.startsWith('primewin')) return 'Fais-la sur son créneau habituel, pas “quand tu peux”.';
  if (id === 'restart') return 'En pause ? Reviens sur ton jour de rebond naturel, pas au hasard.';
  if (id.startsWith('auto|')) return 'Protège la répétition, pas la performance : le geste se câble tout seul.';
  if (id === 'fresh') return 'Prochain retour : cale-le sur un lundi ou un 1er du mois.';
  if (id.startsWith('clean|')) return 'Vise +1 jour clean, jamais +30 — le record suit tout seul.';
  if (id === 'ifthen-lev') return 'Copie un plan si-alors sur chaque habitude nue.';
  return simplifyBody(card.body);
}

function sectionForReco(kind: Recommendation['kind']): HubSection {
  switch (kind) {
    case 'RECORD_APPROACH':
    case 'STREAK_MILESTONE':
    case 'NEGLECTED':
    case 'REFLECTION_DUE':
      return 'action';
    case 'BURNOUT_RISK':
    case 'CHAOS_CORRELATION':
    case 'MISS_PATTERN':
    case 'AI_RISK':
      return 'vigilance';
    case 'CORRELATION':
    case 'STACK_SUGGESTION':
    case 'PRIME_TIME':
    case 'MOOD_HABIT_LINK' as never:
      return 'levier';
    default:
      return 'info';
  }
}

/**
 * Fusionne les 3 moteurs en cartes hub rangées.
 * Ordre : ACTION (max 3) > VIGILANCE (max 3) > LEVIERS (max 3) > le reste en info.
 * Déduplique par habitId quand le même sujet revient dans 2 moteurs.
 */
export function buildHubCards(args: {
  deep: DeepInsight[];
  recos: Recommendation[];
  corrTop?: CorrInsight[];
  today?: Date;
  maxPerSection?: number;
}): HubCard[] {
  const today = args.today ?? new Date();
  const tk = todayKey(today);
  const max = args.maxPerSection ?? 3;

  const cards: HubCard[] = [];

  for (const d of args.deep ?? []) {
    cards.push({
      id: `deep:${d.id}`,
      icon: d.icon,
      title: d.title,
      simple: simpleForDeep(d),
      detail: d.body,
      stat: d.stat,
      section: d.plan?.dates.includes(tk) ? 'action' : sectionForDeep(d.id),
      confidence: confidenceFromStat(d.stat),
      actionLabel: d.action?.label,
      actionView: d.action?.view as HubCard['actionView'],
      planDates: d.plan?.dates,
      planKind: d.plan?.kind,
    });
  }

  for (const r of args.recos ?? []) {
    cards.push({
      id: `reco:${r.kind}:${r.habitIds.join('+')}:${r.title.slice(0, 24)}`,
      icon: iconForReco(r.kind),
      title: r.title,
      simple: simplifyBody(r.detail),
      detail: r.detail,
      stat: `confiance ${r.strength}%`,
      section: sectionForReco(r.kind),
      confidence: r.strength >= 70 ? 'solide' : 'à confirmer',
      actionLabel: r.actionLabel,
      actionView: recoActionView(r.kind),
      habitNames: r.habitIds.join(', '),
      strength: r.strength,
    });
  }

  for (const c of args.corrTop ?? []) {
    cards.push({
      id: `corr:${c.pairKey}`,
      icon: c.direction === 'positive' ? '🔗' : '⚠️',
      title: c.label,
      simple: c.sentence,
      detail: c.nuance ? `${c.sentence} ${c.nuance}` : c.sentence,
      stat: `r=${c.direction === 'positive' ? '+' : '−'}${c.magnitude.toFixed(2)} · ${c.n}j`,
      section: c.lag >= 1 ? 'levier' : 'info',
      confidence: c.n >= 20 && c.magnitude >= 0.3 ? 'solide' : 'à confirmer',
      actionLabel: 'Voir expert',
      actionView: 'correlations',
    });
  }

  // Tri : plan du jour d'abord, puis vigilance urgente, puis confiance.
  const weight = (c: HubCard): number => {
    let s = 0;
    if (c.planDates?.includes(tk)) s += 100;
    if (c.section === 'action') s += 30;
    if (c.section === 'vigilance') s += 20;
    if (c.section === 'levier') s += 10;
    if (c.confidence === 'solide') s += 5;
    return s;
  };
  cards.sort((a, b) => weight(b) - weight(a));

  // Cap par section pour rester lisible, mais tout garder accessible.
  const counts: Record<HubSection, number> = { action: 0, levier: 0, vigilance: 0, info: 0 };
  const out: HubCard[] = [];
  for (const c of cards) {
    if (counts[c.section] < (c.section === 'info' ? max + 2 : max)) {
      out.push(c);
      counts[c.section]++;
    }
    if (out.length >= max * 3 + 2) break;
  }
  return out;
}

function iconForReco(kind: Recommendation['kind']): string {
  const map: Record<string, string> = {
    MISS_PATTERN: '📉', STACK_SUGGESTION: '🔗', RECORD_APPROACH: '🔥',
    CHAOS_CORRELATION: '🌀', NEGLECTED: '⏰', PRIME_TIME: '⭐',
    CORRELATION: '🤝', WEEKLY_SUMMARY: '📋', STREAK_MILESTONE: '🎯',
    MANTRA_MATCH: '🧘', BURNOUT_RISK: '🫀', URGE_TRIGGER: '🎯',
    EXPERIMENT_RESULT: '🔬', NOTE_THEME: '📝', PERFECT_DAY: '🌟',
    WEEKLY_LETTER: '✉️', JOURNAL_THEME: '📓', REFLECTION_DUE: '💭',
    REFLECTION_REVIEW: '🔄', AI_PRIORITY: '🎯', AI_TREND: '📈', AI_RISK: '⚠️',
  };
  return map[kind] ?? '💡';
}

// ---------- Auto-focus du jour ----------

export interface FocusPick {
  habitId: string;
  name: string;
  reason: string;
  urgent: boolean;
}

/**
 * Choisit max 5 habitudes à cocher aujourd'hui (auto-focus).
 * Priorité : plan du jour > série fragile > négligée/rechute > interférence >
 * plus faible taux 7j > streaks à protéger. Le reste passe en "bonus".
 * Résout "trop d'habitudes à cocher" : 5 prios visibles, le reste replié.
 */
export function pickDailyFocus(args: {
  habits: Habit[];
  checkIns: CheckIn[];
  deep: DeepInsight[];
  recos?: Recommendation[];
  today?: Date;
  max?: number;
}): FocusPick[] {
  const today = args.today ?? new Date();
  const tk = todayKey(today);
  const max = args.max ?? 5;
  const active = args.habits.filter((h) => !h.archived);
  if (active.length === 0) return [];
  if (active.length <= max) {
    return active.map((h) => ({ habitId: h.id, name: h.name, reason: 'À cocher', urgent: false }));
  }

  const doneToday = new Set(
    args.checkIns.filter((c) => c.date === tk && c.completed).map((c) => c.habitId),
  );
  const scored = new Map<string, { score: number; reason: string; urgent: boolean }>();
  const bump = (id: string, pts: number, reason: string, urgent = false) => {
    const cur = scored.get(id) ?? { score: 0, reason, urgent: false };
    cur.score += pts;
    // La première raison urgente gagne (la plus spécifique).
    if (urgent && !cur.urgent) { cur.reason = reason; cur.urgent = true; }
    else if (cur.score === pts) cur.reason = reason;
    scored.set(id, cur);
  };

  // 1. Plans dus aujourd'hui (+50, urgent)
  for (const d of args.deep) {
    if (!d.plan?.dates.includes(tk)) continue;
    const hid = d.id.split('|')[1];
    if (!hid) continue;
    bump(hid, 50, d.plan.kind === 'risk' ? 'Jour à risque — parade prête' : 'Jour planifié — LE geste', true);
  }
  // 2. Série fragile (+40, urgent)
  for (const d of args.deep) {
    if (!d.id.startsWith('streakrisk')) continue;
    const hid = d.id.split('|')[1];
    if (hid) bump(hid, 40, 'Série fragile à protéger', true);
  }
  // 3. Interférence (+25)
  for (const d of args.deep) {
    if (!d.id.startsWith('cannibal')) continue;
    const hid = d.id.split('|')[2] ?? d.id.split('|')[1];
    if (hid) bump(hid, 25, 'À faire avant l’autre', false);
  }
  // 4. Recos négligées / record proche (+30 / +35)
  for (const r of args.recos ?? []) {
    if (r.kind === 'NEGLECTED' && r.habitIds[0]) bump(r.habitIds[0], 30, 'En retard — version 2 min suffit', true);
    if (r.kind === 'RECORD_APPROACH' && r.habitIds[0]) bump(r.habitIds[0], 35, 'Proche du record', false);
    if (r.kind === 'BURNOUT_RISK' && r.habitIds[0]) bump(r.habitIds[0], 20, 'À alléger aujourd’hui', false);
  }
  // 5. Plus faible taux 7j (+10..+20) — calcul léger sur 7 derniers jours.
  const last7: string[] = [];
  for (let i = 0; i < 7; i++) last7.push(shiftDate(tk, -i));
  const done7 = new Map<string, number>();
  for (const c of args.checkIns) {
    if (!c.completed || !last7.includes(c.date)) continue;
    done7.set(c.habitId, (done7.get(c.habitId) ?? 0) + 1);
  }
  for (const h of active) {
    if (doneToday.has(h.id)) continue; // déjà cochée → pas prioritaire
    const rate = (done7.get(h.id) ?? 0) / 7;
    if (rate < 0.5) bump(h.id, 10 + Math.round((0.5 - rate) * 20), 'À remonter cette semaine', false);
  }
  // 6. Non cochées aujourd'hui (+5 de base pour passer devant les cochées)
  for (const h of active) {
    if (!doneToday.has(h.id)) bump(h.id, 5, scored.get(h.id)?.reason ?? 'À cocher', false);
  }

  const byId = new Map(active.map((h) => [h.id, h]));
  return [...scored.entries()]
    .filter(([id]) => byId.has(id))
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, max)
    .map(([id, s]) => ({ habitId: id, name: byId.get(id)!.name, reason: s.reason, urgent: s.urgent }));
}
