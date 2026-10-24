// Urge Surfing — mindfulness technique: observe urges like waves,
// watch them peak, and let them pass without acting on them.
// This module defines types, presets, and store functions.

import type { AppData, UrgeEntry, CustomUrgeType } from './types';
import { MAX_SOS_STEPS, MAX_SOS_STEP_LABEL } from './types';

// --- Type for merged urge types (defaults + custom) ---

export interface UrgeTypeInfo {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isCustom: boolean;
  defaultCounterHabits?: string[];
}

// --- Computed stats (not stored) ---

export interface UrgeStats {
  total: number;
  surfed: number;
  gaveIn: number;
  successRate: number; // 0-100
  avgIntensity: number;
  byType: Record<string, { total: number; surfed: number; avgIntensity: number }>;
}

// --- Predefined urge types ---

export const URGE_TYPES = [
  { id: 'craving', label: 'Craving', emoji: '🍫', color: '#F59E0B' },
  { id: 'coffee', label: 'Café', emoji: '☕', color: '#6F4E37' },
  { id: 'procrastination', label: 'Procrastination', emoji: '📱', color: '#8B5CF6' },
  { id: 'anger', label: 'Anger', emoji: '😤', color: '#EF4444' },
  { id: 'anxiety', label: 'Anxiety', emoji: '😰', color: '#6366F1' },
  { id: 'boredom', label: 'Boredom', emoji: '🥱', color: '#6B7280' },
  { id: 'other', label: 'Other', emoji: '❓', color: '#10B981' },
];

/**
 * Default SOS kits (fallback when the user has no custom steps stored).
 * Volatile micro-rituals, never habits — max 5 steps, one line each.
 * User edits via setSosSteps() always win over these defaults.
 */
export const DEFAULT_SOS_STEPS: Record<string, string[]> = {
  coffee: [
    "Verre d'eau + 10 respirations lentes",
    '5 min dehors, sans téléphone',
    'Boisson chaude de remplacement (thé / tisane / déca)',
    'Si après 14h : déca uniquement, sinon 1 petit café assis',
    'Noter déclencheur : fatigue, ennui ou stress ?',
  ],
};

// --- Custom Urge Types CRUD ---

function customTypes(): CustomUrgeType[] {
  const d = _getData();
  if (!d.customUrgeTypes) (d as unknown as Record<string, unknown>).customUrgeTypes = [];
  return d.customUrgeTypes as unknown as CustomUrgeType[];
}

/** All urge types: built-in defaults + user custom types. */
export function getAllUrgeTypes(): UrgeTypeInfo[] {
  const builtIn: UrgeTypeInfo[] = URGE_TYPES.map(t => ({
    id: t.id,
    name: t.label,  // URGE_TYPES uses 'label', UrgeTypeInfo uses 'name'
    emoji: t.emoji,
    color: t.color,
    isCustom: false,
  }));
  const custom: UrgeTypeInfo[] = customTypes().map(t => ({
    id: t.id,
    name: t.name,
    emoji: t.emoji,
    color: t.color,
    isCustom: true,
    defaultCounterHabits: t.defaultCounterHabits,
  }));
  return [...builtIn, ...custom];
}

/** Get default counter-habits for an urge type (from custom type config). */
export function getDefaultCounterHabits(typeId: string): string[] {
  const ct = customTypes().find(t => t.id === typeId);
  return ct?.defaultCounterHabits ?? [];
}

export function addCustomUrgeType(name: string, emoji: string, color: string, counterHabits?: string[]): CustomUrgeType {
  const ct: CustomUrgeType = {
    id: crypto.randomUUID(),
    name,
    emoji,
    color,
    defaultCounterHabits: counterHabits && counterHabits.length > 0 ? counterHabits : undefined,
    createdAt: new Date().toISOString(),
  };
  customTypes().push(ct);
  _notify();
  return ct;
}

export function updateCustomUrgeType(id: string, updates: Partial<Pick<CustomUrgeType, 'name' | 'emoji' | 'color' | 'defaultCounterHabits' | 'sosSteps'>>): void {
  const ct = customTypes().find(t => t.id === id);
  if (ct) {
    Object.assign(ct, updates);
    _notify();
  }
}

export function deleteCustomUrgeType(id: string): void {
  const arr = customTypes();
  const idx = arr.findIndex(t => t.id === id);
  if (idx !== -1) {
    arr.splice(idx, 1);
    _notify();
  }
}

// --- SOS kits: volatile micro-rituals per urge type (never habits) ---

/** Clean free-form SOS labels: trim, drop empties, dedupe, cap count + length. */
export function cleanSosSteps(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of raw) {
    if (typeof s !== 'string') continue;
    const v = s.trim().slice(0, MAX_SOS_STEP_LABEL);
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
    if (out.length >= MAX_SOS_STEPS) break;
  }
  return out;
}

/**
 * SOS steps for an urge type id (built-in or custom).
 * Custom types read `CustomUrgeType.sosSteps`; built-in types read
 * `preferences.urgeSosSteps` (they have no stored object of their own).
 * Falls back to DEFAULT_SOS_STEPS so a fresh install already has a kit —
 * any user edit via setSosSteps() wins over the default.
 */
export function getSosSteps(typeId: string): string[] {
  const ct = customTypes().find(t => t.id === typeId);
  if (ct?.sosSteps) return cleanSosSteps(ct.sosSteps);
  try {
    const prefs = _getData()?.preferences as unknown as Record<string, unknown> | undefined;
    const map = prefs?.urgeSosSteps as unknown;
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      const arr = (map as Record<string, unknown>)[typeId];
      const cleaned = cleanSosSteps(arr);
      if (cleaned.length > 0) return cleaned;
    }
  } catch { /* best-effort: no SOS */ }
  return cleanSosSteps(DEFAULT_SOS_STEPS[typeId]);
}

/** Persist SOS steps for any urge type id (custom → on the type, built-in → prefs map). */
export function setSosSteps(typeId: string, steps: string[]): void {
  const cleaned = cleanSosSteps(steps);
  const ct = customTypes().find(t => t.id === typeId);
  if (ct) {
    ct.sosSteps = cleaned.length > 0 ? cleaned : undefined;
    _notify();
    return;
  }
  const d = _getData();
  if (!d.preferences) (d as unknown as Record<string, unknown>).preferences = { darkMode: false, theme: '' };
  const prefs = d.preferences as unknown as Record<string, unknown>;
  const map = (prefs.urgeSosSteps && typeof prefs.urgeSosSteps === 'object' && !Array.isArray(prefs.urgeSosSteps))
    ? { ...(prefs.urgeSosSteps as Record<string, string[]>) }
    : {} as Record<string, string[]>;
  if (cleaned.length > 0) map[typeId] = cleaned;
  else delete map[typeId];
  prefs.urgeSosSteps = map;
  _notify();
}

// --- Store accessors (data lives in AppData.urges) ---
// We use a helper to read/write the urges array from the global data object.

let _getData: () => AppData;
let _notify: () => void;

export function bindUrgeStore(getData: () => AppData, notify: () => void): void {
  _getData = getData;
  _notify = notify;
}

function urges(): UrgeEntry[] {
  const d = _getData();
  if (!d.urges) (d as unknown as Record<string, unknown>).urges = [];
  return d.urges as unknown as UrgeEntry[];
}

export function addUrgeEntry(entry: Omit<UrgeEntry, 'id'>): UrgeEntry {
  const e: UrgeEntry = {
    ...entry,
    id: crypto.randomUUID(),
  };
  urges().push(e);
  _notify();
  return e;
}

export function updateUrgeEntry(id: string, updates: Partial<UrgeEntry>): void {
  const idx = urges().findIndex(e => e.id === id);
  if (idx !== -1) {
    Object.assign(urges()[idx], updates);
    _notify();
  }
}

export function deleteUrgeEntry(id: string): void {
  const arr = urges();
  const idx = arr.findIndex(e => e.id === id);
  if (idx !== -1) {
    arr.splice(idx, 1);
    _notify();
  }
}

export function getUrgeEntries(): UrgeEntry[] {
  return [...urges()].sort((a, b) => b.startTime.localeCompare(a.startTime));
}

export function getActiveUrge(): UrgeEntry | null {
  return urges().find(e => e.outcome === 'active') ?? null;
}

/** Surf the urge: mark as successfully ridden out. */
export function surfUrge(id: string, note?: string): void {
  updateUrgeEntry(id, {
    outcome: 'surfed',
    endTime: new Date().toISOString(),
    ...(note ? { note } : {}),
  });
}

/** Give in: mark as given in to the urge. */
export function giveInUrge(id: string, note?: string): void {
  updateUrgeEntry(id, {
    outcome: 'gave_in',
    endTime: new Date().toISOString(),
    ...(note ? { note } : {}),
  });
}

/** Compute urge statistics for the last N days (default 30). */
export function computeUrgeStats(days: number = 30): UrgeStats {
  const all = getUrgeEntries();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString();

  const recent = all.filter(e => e.startTime >= cutoffStr && e.outcome !== 'active');
  const total = recent.length;
  const surfed = recent.filter(e => e.outcome === 'surfed').length;
  const gaveIn = recent.filter(e => e.outcome === 'gave_in').length;
  const successRate = total > 0 ? Math.round((surfed / total) * 100) : 0;
  const avgIntensity = total > 0
    ? Math.round(recent.reduce((s, e) => s + e.intensity, 0) / total)
    : 0;

  const byType: UrgeStats['byType'] = {};
  for (const e of recent) {
    if (!byType[e.type]) {
      byType[e.type] = { total: 0, surfed: 0, avgIntensity: 0 };
    }
    byType[e.type].total++;
    if (e.outcome === 'surfed') byType[e.type].surfed++;
    byType[e.type].avgIntensity =
      Math.round((byType[e.type].avgIntensity * (byType[e.type].total - 1) + e.intensity) / byType[e.type].total);
  }

  return { total, surfed, gaveIn, successRate, avgIntensity, byType };
}

/** Format elapsed time since urge started (human-readable). */
export function formatUrgeElapsed(startTime: string): string {
  const elapsed = Date.now() - new Date(startTime).getTime();
  const mins = Math.floor(elapsed / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ago`;
}
