// src/graphNet.ts
// Pure network analytics for the habit graph (draw.io-style map).
// Centrality, communities, interference, oaths, causal links, health,
// weekly activity, ripple stats, flux helpers. No store access, no
// Date.now() inside (pass `now`) — fully unit-tested.

import type { CheckIn, Habit } from './types';
import { classifyHabitKind } from './deepInsights';

export interface DoneMaps {
  tracked: Map<string, Set<string>>;
  done: Map<string, Set<string>>;
}

/** Per-habit tracked vs done date sets (tracked = has a check-in row). */
export function buildDoneMaps(checkIns: CheckIn[]): DoneMaps {
  const tracked = new Map<string, Set<string>>();
  const done = new Map<string, Set<string>>();
  for (const c of checkIns) {
    if (!tracked.has(c.habitId)) {
      tracked.set(c.habitId, new Set());
      done.set(c.habitId, new Set());
    }
    tracked.get(c.habitId)!.add(c.date);
    if (c.completed) done.get(c.habitId)!.add(c.date);
  }
  return { tracked, done };
}

export function activeHabits(habits: Habit[]): Habit[] {
  return habits.filter((h) => !h.archived);
}

// ---------- Interference: A done → B missed (red edges) ----------

export interface InterferenceLink {
  a: string;
  b: string;
  missRate: number;
  base: number;
  lift: number;
}

/** P(miss B | done A, same day) vs B's base miss rate. */
export function interferenceLinks(
  habits: Habit[],
  checkIns: CheckIn[],
  minDays = 6,
  minLift = 1.6,
  maxLinks = 8,
): InterferenceLink[] {
  const active = activeHabits(habits);
  const { tracked, done } = buildDoneMaps(checkIns);
  const out: InterferenceLink[] = [];
  for (const a of active) {
    for (const b of active) {
      if (a.id === b.id) continue;
      const daysA = [...(done.get(a.id) ?? [])].filter((d) => tracked.get(b.id)?.has(d));
      if (daysA.length < minDays) continue;
      const k = daysA.filter((d) => !done.get(b.id)?.has(d)).length;
      if (k < 4) continue;
      const tb = tracked.get(b.id) ?? new Set<string>();
      if (tb.size < 10) continue;
      let kb = 0;
      for (const d of tb) if (!done.get(b.id)?.has(d)) kb++;
      const base = kb / tb.size;
      if (base <= 0) continue;
      const missRate = k / daysA.length;
      const lift = missRate / base;
      if (lift < minLift) continue;
      out.push({ a: a.id, b: b.id, missRate, base, lift });
    }
  }
  out.sort((x, y) => y.lift - x.lift);
  return out.slice(0, maxLinks);
}

// ---------- Oaths: avoid habit ↔ rescue companion (violet edges) ----------

export interface OathLink {
  avoidId: string;
  rescueId: string;
  togetherRate: number;
  days: number;
}

/** For each avoid-habit, the companion most often done on its clean days. */
export function oathLinks(habits: Habit[], checkIns: CheckIn[], maxLinks = 6): OathLink[] {
  const active = activeHabits(habits);
  const { done } = buildDoneMaps(checkIns);
  const out: OathLink[] = [];
  for (const av of active) {
    if (classifyHabitKind(av) !== 'avoid') continue;
    const clean = [...(done.get(av.id) ?? [])];
    if (clean.length < 5) continue;
    let best: OathLink | null = null;
    for (const h of active) {
      if (h.id === av.id) continue;
      const together = clean.filter((d) => done.get(h.id)?.has(d)).length;
      const rate = together / clean.length;
      if (!best || rate > best.togetherRate) {
        best = { avoidId: av.id, rescueId: h.id, togetherRate: rate, days: clean.length };
      }
    }
    if (best && best.togetherRate > 0) out.push(best);
  }
  out.sort((a, b) => b.togetherRate - a.togetherRate);
  return out.slice(0, maxLinks);
}

// ---------- Causal edges: shared declared causes ----------

export interface CausalLink {
  a: string;
  b: string;
  cause: string;
}

/** Pairs sharing a normalized declared cause ("stress" links clope + grignotage). */
export function causalLinks(habits: Habit[], maxLinks = 12): CausalLink[] {
  const active = activeHabits(habits);
  const byCause = new Map<string, string[]>();
  for (const h of active) {
    for (const raw of h.causes ?? []) {
      const c = raw.trim().toLowerCase();
      if (c.length < 3) continue;
      if (!byCause.has(c)) byCause.set(c, []);
      if (!byCause.get(c)!.includes(h.id)) byCause.get(c)!.push(h.id);
    }
  }
  const out: CausalLink[] = [];
  for (const [cause, ids] of byCause) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        out.push({ a: ids[i], b: ids[j], cause });
        if (out.length >= maxLinks) return out;
      }
    }
  }
  return out;
}

// ---------- Betweenness centrality (Brandes, unweighted) ----------

/** Share of shortest paths flowing through each node → the pivot to protect. */
export function betweenness(ids: string[], edges: [string, string][]): Map<string, number> {
  const adj = new Map<string, string[]>();
  for (const id of ids) adj.set(id, []);
  for (const [a, b] of edges) {
    if (!adj.has(a) || !adj.has(b) || a === b) continue;
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  const cb = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const s of ids) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>(ids.map((id) => [id, []]));
    const sigma = new Map<string, number>(ids.map((id) => [id, 0]));
    const dist = new Map<string, number>(ids.map((id) => [id, -1]));
    sigma.set(s, 1);
    dist.set(s, 0);
    const queue: string[] = [s];
    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      for (const w of adj.get(v) ?? []) {
        if (dist.get(w)! < 0) {
          queue.push(w);
          dist.set(w, dist.get(v)! + 1);
        }
        if (dist.get(w) === dist.get(v)! + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }
    const delta = new Map<string, number>(ids.map((id) => [id, 0]));
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred.get(w) ?? []) {
        delta.set(v, delta.get(v)! + (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!));
      }
      if (w !== s) cb.set(w, cb.get(w)! + delta.get(w)!);
    }
  }
  // Undirected: every pair counted twice.
  for (const id of ids) cb.set(id, cb.get(id)! / 2);
  return cb;
}

// ---------- Communities (label propagation, deterministic) ----------

/** Cluster id per node (0..k-1). Stable: sorted order, ties → smallest label. */
export function detectCommunities(ids: string[], edges: [string, string][]): Map<string, number> {
  const sorted = [...ids].sort();
  const adj = new Map<string, string[]>();
  for (const id of sorted) adj.set(id, []);
  for (const [a, b] of edges) {
    if (!adj.has(a) || !adj.has(b) || a === b) continue;
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  const label = new Map<string, number>(sorted.map((id, i) => [id, i]));
  for (let iter = 0; iter < 20; iter++) {
    let changed = false;
    for (const id of sorted) {
      const freq = new Map<number, number>();
      for (const nb of adj.get(id) ?? []) {
        const l = label.get(nb)!;
        freq.set(l, (freq.get(l) ?? 0) + 1);
      }
      if (freq.size === 0) continue;
      let best = label.get(id)!;
      let bestN = -1;
      for (const [l, n] of [...freq.entries()].sort((x, y) => x[0] - y[0])) {
        if (n > bestN) { bestN = n; best = l; }
      }
      if (best !== label.get(id)) { label.set(id, best); changed = true; }
    }
    if (!changed) break;
  }
  // Compact to 0..k-1 by first-seen order.
  const remap = new Map<number, number>();
  let next = 0;
  const out = new Map<string, number>();
  for (const id of sorted) {
    const l = label.get(id)!;
    if (!remap.has(l)) remap.set(l, next++);
    out.set(id, remap.get(l)!);
  }
  return out;
}

// ---------- Network health: one score + one advice ----------

export interface NetHealth {
  score: number;
  density: number;
  validatedPct: number;
  isolated: number;
  advice: string;
}

export function networkHealth(
  nodeCount: number,
  solidEdges: number,
  suggestedEdges: number,
  isolatedCount: number,
): NetHealth {
  if (nodeCount < 2) {
    return { score: 0, density: 0, validatedPct: 0, isolated: isolatedCount, advice: 'Ajoute des habitudes pour former un réseau.' };
  }
  const total = solidEdges + suggestedEdges;
  const possible = (nodeCount * (nodeCount - 1)) / 2;
  const density = total / possible;
  const validatedPct = total > 0 ? solidEdges / total : 0;
  const isoRate = isolatedCount / nodeCount;
  const score = Math.round(100 * (0.4 * Math.min(1, density * 4) + 0.4 * validatedPct + 0.2 * (1 - isoRate)));
  let advice = 'Réseau sain : continue à cocher.';
  if (isoRate >= 0.5) advice = `${isolatedCount} habitudes isolées : ancre-les après une habitude stable (Stacks).`;
  else if (validatedPct < 0.5 && total > 0) advice = 'Beaucoup de liens suggérés, peu de validés : lie 1-2 paires dans Stacks.';
  else if (density < 0.1 && nodeCount >= 5) advice = 'Réseau clairsemé : tes habitudes vivent séparées — cherche 1 routine commune.';
  return { score, density, validatedPct, isolated: isolatedCount, advice };
}

// ---------- Weekly activity (seasons replay) ----------

function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Done-days count per habit inside the Mon–Sun week `weekOffset` back (0 = current). */
export function weeklyActivity(
  checkIns: CheckIn[],
  habitIds: string[],
  weekOffset: number,
  now: Date = new Date(),
): Map<string, number> {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7 * weekOffset);
  const keys = new Set<string>();
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    keys.add(localKey(d));
  }
  const wanted = new Set(habitIds);
  const out = new Map<string, number>(habitIds.map((id) => [id, 0]));
  for (const c of checkIns) {
    if (!c.completed || !wanted.has(c.habitId) || !keys.has(c.date)) continue;
    out.set(c.habitId, out.get(c.habitId)! + 1);
  }
  return out;
}

/** Monday (local) of the week containing `d`, as YYYY-MM-DD. */
export function mondayKey(d: Date): string {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return localKey(m);
}

// ---------- Ripples: if I miss X, who follows? ----------

export interface RippleStat {
  pCond: number;
  pBase: number;
  ratio: number;
  n: number;
}

/** P(miss target | miss cond) vs base miss rate, trailing 120d, tracked days. */
export function missGivenMiss(
  checkIns: CheckIn[],
  targetId: string,
  condId: string,
  now: Date = new Date(),
): RippleStat | null {
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 119);
  const cutoffKey = localKey(cutoff);
  const todayKey = localKey(now);
  const tTracked = new Set<string>();
  const tMiss = new Set<string>();
  const cMiss = new Set<string>();
  for (const c of checkIns) {
    if (c.date < cutoffKey || c.date > todayKey) continue;
    if (c.habitId === targetId) {
      tTracked.add(c.date);
      if (!c.completed) tMiss.add(c.date);
    } else if (c.habitId === condId && !c.completed) {
      cMiss.add(c.date);
    }
  }
  // cond miss days restricted to target-tracked days
  const pairs = [...cMiss].filter((d) => tTracked.has(d));
  if (pairs.length < 5 || tTracked.size < 10) return null;
  const both = pairs.filter((d) => tMiss.has(d)).length;
  const pCond = both / pairs.length;
  const pBase = tMiss.size / tTracked.size;
  if (pBase <= 0) return null;
  return { pCond, pBase, ratio: pCond / pBase, n: pairs.length };
}

// ---------- Flux: is the pair alive that day? ----------

/** Both habits completed on that date. */
export function edgeActiveOn(checkIns: CheckIn[], a: string, b: string, dateKey: string): boolean {
  let da = false;
  let db = false;
  for (const c of checkIns) {
    if (c.date !== dateKey || !c.completed) continue;
    if (c.habitId === a) da = true;
    if (c.habitId === b) db = true;
    if (da && db) return true;
  }
  return false;
}

/** Last `days` date keys, oldest → today. */
export function fluxDates(now: Date = new Date(), days = 7): string[] {
  const out: string[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    out.push(localKey(d));
  }
  return out;
}
