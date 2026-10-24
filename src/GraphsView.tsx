// src/GraphsView.tsx
// Graphes tab: one rolling curve per habit (% of days done, trailing 7d,
// last 90 days). No stats jargon — just "is it going up?".
// Pure SVG, no dependencies. Habits toggle via the legend.

import { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import type { Habit, CheckIn } from './types';
import type { DeepInsight } from './deepInsights';
import { MAX_CAUSES, MAX_CAUSE_TEXT } from './types';
import { generateInsights } from './recommendations';
import { updateHabit, getPersonas, linkHabitToParent } from './store';
import { computeStreakStats, computeCompletionRate } from './stats';
import { medianCheckMinutes, formatCheckTime } from './checkOrder';
import {
  interferenceLinks,
  oathLinks,
  causalLinks,
  betweenness,
  detectCommunities,
  networkHealth,
  weeklyActivity,
  missGivenMiss,
  edgeActiveOn,
  fluxDates,
} from './graphNet';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  archivedHabits?: Habit[];
  deepInsights?: DeepInsight[];
}

const PALETTE = ['#8b5cf6', '#10b981', '#f59e0b', '#38bdf8', '#ec4899', '#a3e635', '#f43f5e', '#14b8a6'];
const WINDOW = 90;
const ROLL = 7;

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function habitSeries(
  habitId: string,
  doneKeys: Set<string>,
  today: Date,
): { date: string; pct: number }[] {
  const out: { date: string; pct: number }[] = [];
  for (let back = WINDOW - 1; back >= 0; back--) {
    const d = new Date(today);
    d.setDate(d.getDate() - back);
    let done = 0;
    for (let k = 0; k < ROLL; k++) {
      const dd = new Date(d);
      dd.setDate(dd.getDate() - k);
      if (doneKeys.has(`${habitId}|${dayKey(dd)}`)) done++;
    }
    out.push({ date: dayKey(d), pct: Math.round((done / ROLL) * 100) });
  }
  return out;
}

export interface NetNode {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
}

export interface NetEdge {
  a: string;
  b: string;
  width: number;
  dashed: boolean;
  label: string;
}

/**
 * Draw.io-style network: one node per habit, solid edges = linked stacks,
 * dashed edges = pairs your data says move together (1-click link in Stacks).
 * Circular layout on two rings so 20+ nodes stay readable. Pure + tested.
 */
export function buildNetwork(
  habits: Habit[],
  checkIns: CheckIn[],
  colors: (id: string) => string,
  size: { w: number; h: number } = { w: 600, h: 500 },
): { nodes: NetNode[]; edges: NetEdge[] } {
  const active = habits.filter((h) => !h.archived);
  const CX = size.w / 2;
  const CY = size.h / 2;
  const unit = Math.min(size.w, size.h) / 500;
  const nodes: NetNode[] = active.map((h, i) => {
    const ring = i % 2;
    const perRing = Math.ceil(active.length / 2);
    const k = Math.floor(i / 2);
    const r = (ring === 0 ? 150 : 215) * unit;
    const ang = (k / Math.max(1, perRing)) * Math.PI * 2 - Math.PI / 2 + (ring === 1 ? Math.PI / Math.max(1, perRing) : 0);
    return { id: h.id, name: h.name, color: colors(h.id), x: CX + r * Math.cos(ang), y: CY + r * Math.sin(ang) };
  });
  const edges: NetEdge[] = [];
  const seen = new Set<string>();
  const link = (a: string, b: string, width: number, dashed: boolean, label: string) => {
    if (a === b) return;
    const key = [a, b].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ a, b, width, dashed, label });
  };
  for (const h of active) {
    if (h.stackParent && active.some((x) => x.id === h.stackParent)) {
      link(h.stackParent, h.id, 3, false, 'stack lié');
    }
  }
  try {
    const { recommendations } = generateInsights(habits, checkIns, new Date());
    for (const rec of recommendations) {
      if (rec.kind === 'STACK_SUGGESTION' && rec.habitIds.length >= 2) {
        const [child, parent] = rec.habitIds as [string, string];
        link(parent, child, 1.5, true, 'lien suggéré — à lier dans Stacks');
      } else if (rec.kind === 'CORRELATION' && rec.habitIds.length >= 2) {
        const [a, b] = rec.habitIds as [string, string];
        link(a, b, 1.5, true, 'paire qui marche ensemble');
      }
      if (edges.length >= 30) break;
    }
  } catch {
    /* suggestions are a bonus, never a crash */
  }
  return { nodes, edges };
}

/** Full canvas: zoomable network, ghosts, goal, seasons, flux, coach link. */
function NetworkCanvas({ habits, archivedHabits, checkIns, deepInsights }: {
  habits: Habit[];
  archivedHabits: Habit[];
  checkIns: CheckIn[];
  deepInsights: DeepInsight[];
}) {
  const W = 900;
  const H = 620;
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [causeDraft, setCauseDraft] = useState('');
  const [causeQuery, setCauseQuery] = useState('');
  const [showGhosts, setShowGhosts] = useState(false);
  const [compare, setCompare] = useState(false);
  const [seasonWeek, setSeasonWeek] = useState<number | null>(null);
  const [fluxIdx, setFluxIdx] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const clampZoom = (z: number) => Math.min(2.5, Math.max(0.5, Math.round(z * 4) / 4));
  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const cc = useCallback((id: string): string => {
    const h = active.find((x) => x.id === id);
    if (h?.color) return h.color;
    return PALETTE[Math.max(0, active.findIndex((x) => x.id === id)) % PALETTE.length];
  }, [active]);
  const nameOf = (id: string): string => active.find((h) => h.id === id)?.name ?? id;
  const network = useMemo(
    () => buildNetwork(habits, checkIns, cc, { w: W, h: H }),
    [habits, checkIns, cc],
  );

  // Extra edge layers (all pure, all derived).
  const negEdges = useMemo(() => interferenceLinks(habits, checkIns), [habits, checkIns]);
  const oathEdges = useMemo(() => oathLinks(habits, checkIns), [habits, checkIns]);
  const causalEdges = useMemo(() => causalLinks(habits), [habits]);
  const riskIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of deepInsights ?? []) {
      if (c.id.startsWith('streakrisk|')) {
        const hid = c.id.split('|')[1];
        if (hid) s.add(hid);
      }
    }
    return s;
  }, [deepInsights]);
  // Personas re-read every render (cheap store read): a persona created
  // elsewhere shows up on the next paint without a remount dance.
  const goalPersona = ((): { name: string; habitIds?: string[] } | null => {
    try {
      const list = getPersonas();
      return list.find((p) => (p.habitIds ?? []).some((id) => active.some((h) => h.id === id))) ?? null;
    } catch {
      return null;
    }
  })();
  // Ghost nodes on an outer ring (archived, restorable).
  const ghostNodes: NetNode[] = useMemo(() => {
    if (!showGhosts) return [];
    const ghosts = (archivedHabits ?? []).filter((h) => h.archived);
    const CX = W / 2;
    const CY = H / 2;
    const r = Math.min(W, H) / 2 - 18;
    return ghosts.slice(0, 24).map((h, i) => {
      const ang = (i / Math.max(1, Math.min(24, ghosts.length))) * Math.PI * 2 - Math.PI / 2;
      return { id: h.id, name: h.name, color: '#94a3b8', x: CX + r * Math.cos(ang), y: CY + r * Math.sin(ang) };
    });
  }, [showGhosts, archivedHabits]);
  // Topology over habit nodes (stacks + suggestions + oaths + causal).
  const topoPairs = useMemo(() => {
    const pairs: [string, string][] = [];
    const seen = new Set<string>();
    const add = (a: string, b: string) => {
      if (a === b) return;
      const k = [a, b].sort().join('|');
      if (seen.has(k)) return;
      seen.add(k);
      pairs.push([a, b]);
    };
    for (const e of network.edges) add(e.a, e.b);
    for (const l of oathEdges) add(l.avoidId, l.rescueId);
    for (const l of causalEdges) add(l.a, l.b);
    return pairs;
  }, [network, oathEdges, causalEdges]);
  const nodeIds = useMemo(() => network.nodes.map((n) => n.id), [network]);
  const centrality = useMemo(() => betweenness(nodeIds, topoPairs), [nodeIds, topoPairs]);
  const pivotId = useMemo(() => {
    if (nodeIds.length < 3) return null;
    let best: string | null = null;
    let bestV = 0;
    for (const [id, v] of centrality) {
      if (v > bestV) { bestV = v; best = id; }
    }
    return bestV > 0 ? best : null;
  }, [centrality, nodeIds]);
  const communities = useMemo(() => detectCommunities(nodeIds, topoPairs), [nodeIds, topoPairs]);
  const COMM = ['#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#a78bfa', '#f87171'];
  const communityCount = useMemo(() => new Set(communities.values()).size, [communities]);

  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    const add = (a: string, b: string) => {
      if (!m.has(a)) m.set(a, new Set());
      if (!m.has(b)) m.set(b, new Set());
      m.get(a)!.add(b);
      m.get(b)!.add(a);
    };
    for (const e of network.edges) add(e.a, e.b);
    for (const l of oathEdges) add(l.avoidId, l.rescueId);
    for (const l of causalEdges) add(l.a, l.b);
    for (const l of negEdges) add(l.a, l.b);
    return m;
  }, [network, oathEdges, causalEdges, negEdges]);

  const health = useMemo(() => {
    const solid = network.edges.filter((e) => !e.dashed).length;
    const suggested = network.edges.filter((e) => e.dashed).length;
    let isolated = 0;
    for (const n of network.nodes) {
      if ((neighbors.get(n.id)?.size ?? 0) === 0) isolated++;
    }
    return networkHealth(network.nodes.length, solid, suggested, isolated);
  }, [network, neighbors]);

  // Seasons replay: activity per habit in the selected Mon–Sun week.
  const seasonActivity = useMemo(() => {
    if (seasonWeek === null) return null;
    return weeklyActivity(checkIns, nodeIds, seasonWeek, new Date());
  }, [seasonWeek, checkIns, nodeIds]);
  const seasonLabel = seasonWeek === null
    ? 'en direct'
    : seasonWeek === 0 ? 'cette semaine' : `il y a ${seasonWeek} sem.`;

  // Flux: light up the pairs alive on the scrubbed day.
  const fluxDays = useMemo(() => fluxDates(new Date(), 7), []);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setFluxIdx((i) => (i === null || i >= fluxDays.length - 1 ? 0 : i + 1)), 900);
    return () => clearInterval(id);
  }, [playing, fluxDays]);
  const fluxDay = fluxIdx !== null ? fluxDays[fluxIdx] : null;

  // Cause filter: matches + their neighbors stay lit.
  const q = causeQuery.trim().toLowerCase();
  const causeMatch = useMemo(() => {
    if (!q) return null;
    const s = new Set<string>();
    for (const h of active) {
      if ((h.causes ?? []).join(' ').toLowerCase().includes(q)) s.add(h.id);
    }
    return s;
  }, [q, active]);

  // Coach-drawn link: top unlinked suggestion, one click to anchor.
  const coachSuggestion = useMemo(() => {
    try {
      const { recommendations } = generateInsights(habits, checkIns, new Date());
      const rec = recommendations.find(
        (r) => r.kind === 'STACK_SUGGESTION' && r.habitIds.length >= 2
          && active.some((h) => h.id === r.habitIds[0]) && active.some((h) => h.id === r.habitIds[1]),
      );
      if (!rec) return null;
      return { childId: rec.habitIds[0], parentId: rec.habitIds[1], title: rec.title };
    } catch {
      return null;
    }
  }, [habits, checkIns, active]);
  const linkCoachEdge = () => {
    if (!coachSuggestion) return;
    try { linkHabitToParent(coachSuggestion.childId, coachSuggestion.parentId, 'after'); } catch { /* ignore */ }
  };

  const exportPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const saveBlob = (blob: Blob | null, name: string) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
    try {
      const xml = new XMLSerializer().serializeToString(svg)
        .split('var(--text-muted)').join('#64748b')
        .split('var(--text)').join('#cbd5e1');
      const fileName = `lifetrack-reseau-${new Date().toISOString().slice(0, 10)}`;
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 1800;
          canvas.height = 1240;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no ctx');
          ctx.drawImage(img, 0, 0, 1800, 1240);
          canvas.toBlob((b) => saveBlob(b, `${fileName}.png`));
        } catch {
          saveBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), `${fileName}.svg`);
        }
      };
      img.onerror = () => saveBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), `${fileName}.svg`);
      img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(xml)))}`;
    } catch { /* ignore */ }
  };

  // Compare mode: same layout, data older than 30 days ("avant").
  const pastNetwork = useMemo(() => {
    if (!compare) return null;
    const d = new Date();
    d.setDate(d.getDate() - 30);
    const cutoff = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return buildNetwork(habits, checkIns.filter((c) => c.date < cutoff), cc, { w: W, h: H });
  }, [compare, habits, checkIns, cc]);

  const selHabit = selectedId
    ? [...active, ...(archivedHabits ?? []).filter((h) => h.archived)].find((h) => h.id === selectedId) ?? null
    : null;
  const selIsGhost = !!selHabit?.archived;
  const selStats = useMemo(() => {
    if (!selHabit || selIsGhost) return null;
    try {
      const now = new Date();
      const st = computeStreakStats(selHabit, checkIns, now);
      const slot = medianCheckMinutes(checkIns, selHabit.id, now);
      return {
        current: st.current,
        best: st.best,
        rate30: computeCompletionRate(selHabit, checkIns, 30, now),
        slot: slot !== null ? formatCheckTime(slot) : null,
      };
    } catch {
      return null;
    }
  }, [selHabit, selIsGhost, checkIns]);

  const ripples = useMemo(() => {
    if (!selectedId || selIsGhost) return [];
    const out: { id: string; name: string; ratio: number; pCond: number; n: number }[] = [];
    for (const nb of neighbors.get(selectedId) ?? []) {
      try {
        const s = missGivenMiss(checkIns, nb, selectedId, new Date());
        if (s && s.ratio >= 1.2) {
          out.push({
            id: nb,
            name: active.find((h) => h.id === nb)?.name ?? nb,
            ratio: s.ratio,
            pCond: s.pCond,
            n: s.n,
          });
        }
      } catch { /* ignore */ }
    }
    return out.sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  }, [selectedId, selIsGhost, neighbors, checkIns, active]);

  const addCause = () => {
    if (!selHabit || selIsGhost) return;
    const v = causeDraft.trim().slice(0, MAX_CAUSE_TEXT);
    if (!v) return;
    const cur = selHabit.causes ?? [];
    if (cur.length >= MAX_CAUSES) { setCauseDraft(''); return; }
    if (cur.some((c) => c.toLowerCase() === v.toLowerCase())) { setCauseDraft(''); return; }
    try { updateHabit(selHabit.id, { causes: [...cur, v] }); } catch { /* ignore */ }
    setCauseDraft('');
  };

  const removeCause = (c: string) => {
    if (!selHabit || selIsGhost) return;
    try { updateHabit(selHabit.id, { causes: (selHabit.causes ?? []).filter((x) => x !== c) }); } catch { /* ignore */ }
  };

  const dim = (id: string): number => {
    let o = 1;
    if (selectedId && id !== selectedId && !neighbors.get(selectedId)?.has(id)) o = 0.18;
    if (causeMatch && !causeMatch.has(id) && ![...causeMatch].some((m) => neighbors.get(m)?.has(id))) o = Math.min(o, 0.12);
    return o;
  };

  const renderMap = (net: { nodes: NetNode[]; edges: NetEdge[] }, interactive: boolean, mini = false) => {
    const byId = new Map(net.nodes.map((n) => [n.id, n]));
    return (
      <svg
        width="100%"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={mini ? 'Carte réseau il y a 30 jours' : 'Carte réseau des habitudes'}
        {...(interactive ? { ref: svgRef } : {})}
      >
        <rect x={0} y={0} width={W} height={H} fill="transparent" onClick={interactive ? () => { setSelectedId(null); setCauseDraft(''); } : undefined} />
        <g transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}>
          {goalPersona && !mini && (() => {
            const gx = W / 2;
            const gy = 34;
            const gids = (goalPersona.habitIds ?? []).filter((id) => byId.has(id));
            return (
              <g opacity={selectedId && selectedId !== `goal:${goalPersona.name}` && !gids.includes(selectedId) ? 0.25 : 1}>
                {gids.map((id) => {
                  const n = byId.get(id)!;
                  return (
                    <line key={`goal-${id}`} x1={gx} y1={gy} x2={n.x} y2={n.y} stroke="#fbbf24" strokeWidth={2} strokeDasharray="8 4" opacity={0.8}>
                      <title>Cap vers {goalPersona.name}</title>
                    </line>
                  );
                })}
                <polygon
                  points={`${gx},${gy - 13} ${gx + 13},${gy} ${gx},${gy + 13} ${gx - 13},${gy}`}
                  fill="#fbbf24" opacity={0.9}
                  style={{ cursor: interactive ? 'pointer' : 'default' }}
                  onClick={interactive ? (ev) => { ev.stopPropagation(); setSelectedId(`goal:${goalPersona.name}`); } : undefined}
                >
                  <title>{goalPersona.name} — cap à 1 an</title>
                </polygon>
                <text x={gx} y={gy + 28} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--text)">{goalPersona.name}</text>
              </g>
            );
          })()}
          {net.edges.map((e) => {
            const a = byId.get(e.a);
            const b = byId.get(e.b);
            if (!a || !b) return null;
            const alive = fluxDay !== null && interactive ? edgeActiveOn(checkIns, e.a, e.b, fluxDay) : null;
            const on = !interactive || !selectedId || e.a === selectedId || e.b === selectedId;
            return (
              <line
                key={`${e.a}|${e.b}`}
                className={e.dashed ? 'net-edge-suggested' : 'net-edge'}
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="var(--text-muted)"
                strokeWidth={alive ? e.width + 1.5 : e.width}
                strokeDasharray={e.dashed ? '6 4' : undefined}
                opacity={!on ? 0.1 : alive === false ? 0.15 : e.dashed ? 0.65 : 0.9}
              >
                <title>{e.label}</title>
              </line>
            );
          })}
          {negEdges.map((l) => {
            if (mini) return null;
            const a = byId.get(l.a);
            const b = byId.get(l.b);
            if (!a || !b) return null;
            const on = !selectedId || l.a === selectedId || l.b === selectedId;
            return (
              <line
                key={`neg:${l.a}|${l.b}`}
                className="net-edge-neg"
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="#ef4444"
                strokeWidth={2.5}
                opacity={on ? 0.85 : 0.08}
              >
                <title>{`Interférence ×${l.lift.toFixed(1)} : quand ${byId.get(l.a)?.name ?? l.a} est fait, ${byId.get(l.b)?.name ?? l.b} saute ${Math.round(l.missRate * 100)}% du temps`}</title>
              </line>
            );
          })}
          {oathEdges.map((l) => {
            if (mini) return null;
            const a = byId.get(l.avoidId);
            const b = byId.get(l.rescueId);
            if (!a || !b) return null;
            const on = !selectedId || l.avoidId === selectedId || l.rescueId === selectedId;
            return (
              <line
                key={`oath:${l.avoidId}|${l.rescueId}`}
                className="net-edge-oath"
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="#a78bfa"
                strokeWidth={2.5}
                strokeDasharray="2 3"
                opacity={on ? 0.9 : 0.08}
              >
                <title>{`Serment : ${byId.get(l.avoidId)?.name ?? l.avoidId} + ${byId.get(l.rescueId)?.name ?? l.rescueId} ensemble ${Math.round(l.togetherRate * 100)}% des jours clean`}</title>
              </line>
            );
          })}
          {causalEdges.map((l) => {
            if (mini) return null;
            const a = byId.get(l.a);
            const b = byId.get(l.b);
            if (!a || !b) return null;
            const on = !selectedId || l.a === selectedId || l.b === selectedId;
            return (
              <line
                key={`cause:${l.a}|${l.b}|${l.cause}`}
                className="net-edge-causal"
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke="#fb923c"
                strokeWidth={1.5}
                strokeDasharray="1 3"
                opacity={on ? 0.85 : 0.08}
              >
                <title>{`Cause commune : « ${l.cause} »`}</title>
              </line>
            );
          })}
          {net.nodes.map((n) => {
            const acts = seasonActivity?.get(n.id) ?? null;
            const r = acts !== null ? 11 * (0.55 + 0.45 * Math.min(1, acts / 4)) : 11;
            const comm = communities.get(n.id) ?? 0;
            return (
              <g
                key={n.id}
                className="net-node"
                opacity={interactive ? dim(n.id) * (acts === 0 ? 0.35 : 1) : dim(n.id)}
                onClick={interactive ? (ev) => { ev.stopPropagation(); setSelectedId(n.id); setCauseDraft(''); } : undefined}
                style={{ cursor: interactive ? 'pointer' : 'default' }}
              >
                {communityCount > 1 && (
                  <circle cx={n.x} cy={n.y} r={r + 4} fill="none" stroke={COMM[comm % COMM.length]} strokeWidth={2} opacity={0.55}>
                    <title>{`Communauté ${comm + 1}`}</title>
                  </circle>
                )}
                {interactive && riskIds.has(n.id) && (
                  <circle className="net-risk-pulse" cx={n.x} cy={n.y} r={r + 7} fill="none" stroke="#ef4444" strokeWidth={2}>
                    <title>Série fragile cette semaine</title>
                  </circle>
                )}
                <circle cx={n.x} cy={n.y} r={r} fill={n.color} opacity={0.9}>
                  <title>{n.name}</title>
                </circle>
                {interactive && pivotId === n.id && (
                  <text x={n.x} y={n.y - r - 8} textAnchor="middle" fontSize={13}>
                    <title>Nœud-pivot : le plus de chemins passent par lui — à protéger en priorité</title>👑
                  </text>
                )}
                <text x={n.x} y={n.y + r + 13} textAnchor="middle" fontSize={10} fill="var(--text)">
                  {n.name.length > 16 ? `${n.name.slice(0, 15)}…` : n.name}
                </text>
              </g>
            );
          })}
          {interactive && showGhosts && ghostNodes.map((n) => (
            <g
              key={n.id}
              className="net-node net-ghost"
              opacity={dim(n.id) * 0.45}
              onClick={(ev) => { ev.stopPropagation(); setSelectedId(n.id); setCauseDraft(''); }}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={n.x} cy={n.y} r={9} fill="none" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 3">
                <title>{n.name} (archivée — cliquer pour restaurer)</title>
              </circle>
              <text x={n.x} y={n.y + 22} textAnchor="middle" fontSize={9} fontStyle="italic" fill="var(--text-muted)">
                {n.name.length > 14 ? `${n.name.slice(0, 13)}…` : n.name}
              </text>
            </g>
          ))}
        </g>
      </svg>
    );
  };

  return (
    <>
      <p style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Tes habitudes en réseau : trait plein = stack liée, pointillé = paire détectée. Clique un nœud pour détails, causes et dominos.
      </p>
      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
        <button className="btn btn-sm btn-ghost" onClick={() => setZoom((z) => clampZoom(z - 0.25))} title="Zoom arrière">−</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setZoom(1)} title="Zoom 100%">
          {Math.round(zoom * 100)}%
        </button>
        <button className="btn btn-sm btn-ghost" onClick={() => setZoom((z) => clampZoom(z + 0.25))} title="Zoom avant">+</button>
        <button className="btn btn-sm btn-ghost" onClick={exportPng} title="Exporter la carte en PNG (SVG en repli)">⬇ PNG</button>
        <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#10b981' }} title={health.advice}>
          ♥ {health.score}/100
        </span>
        {pivotId && (
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }} title="Le plus de chemins passent par lui">
            👑 pivot : {nameOf(pivotId ?? '')}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap' }}>
        <input
          value={causeQuery}
          onChange={(e) => setCauseQuery(e.target.value)}
          placeholder="Filtrer par cause… (ex : stress)"
          aria-label="Filtrer le réseau par cause"
          style={{ padding: '0.3rem 0.6rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.8rem', minWidth: 180 }}
        />
        <button className={`btn btn-sm ${showGhosts ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setShowGhosts((v) => !v)} aria-pressed={showGhosts} title="Afficher les habitudes archivées en filigrane (restaurables au clic)">
          👻 Fantômes
        </button>
        <button className={`btn btn-sm ${compare ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setCompare((v) => !v)} aria-pressed={compare} title="Comparer avec le réseau d'il y a 30 jours">
          ⇄ Avant/après
        </button>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-muted)' }} title="Rejouer l'activité semaine par semaine">
          🗓️ Saisons
          <input
            type="range" min={0} max={11} step={1} value={seasonWeek ?? -1}
            onChange={(e) => setSeasonWeek(Number(e.target.value) < 0 ? null : Number(e.target.value))}
            aria-label="Semaine rejouée"
            style={{ width: 90 }}
          />
          <span>{seasonLabel}</span>
          {seasonWeek !== null && (
            <button className="btn btn-sm btn-ghost" onClick={() => setSeasonWeek(null)}>Live</button>
          )}
        </label>
        <button
          className={`btn btn-sm ${playing ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => { if (playing) { setPlaying(false); setFluxIdx(null); } else { setFluxIdx(0); setPlaying(true); } }}
          aria-pressed={playing}
          title="Animer les 7 derniers jours : les paires cochées ensemble s'allument"
        >
          {playing ? '⏸ Flux' : '▶ Flux'}{fluxDay ? ` · ${fluxDay.slice(5)}` : ''}
        </button>
        {coachSuggestion && (
          <button className="btn btn-sm btn-primary" onClick={linkCoachEdge} title={coachSuggestion.title}>
            ✨ Lier : {nameOf(coachSuggestion.childId)} →
          </button>
        )}
      </div>
      <div style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.75rem' }}>
        {renderMap(network, true)}
        {compare && pastNetwork && (
          <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '0.6rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem' }}>Il y a 30+ jours</div>
            {renderMap(pastNetwork, false, true)}
          </div>
        )}
        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)', padding: '0.2rem', flexWrap: 'wrap' }}>
          <span>— lié (stack)</span>
          <span>┄ suggéré (voir Stacks)</span>
          <span style={{ color: '#ef4444' }}>— écrase (interférence)</span>
          <span style={{ color: '#a78bfa' }}>┄ serment (secours)</span>
          <span style={{ color: '#fb923c' }}>┄ cause commune</span>
          <span>{network.nodes.length} nœuds · {network.edges.length + negEdges.length + oathEdges.length + causalEdges.length} liens</span>
        </div>
      </div>
      {selHabit && (
        <div className="net-details" style={{ marginTop: '0.7rem', background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.8rem 1rem' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <strong style={{ fontSize: '0.95rem' }}>{selHabit.name}</strong>
            {selIsGhost && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>archivée</span>}
            {selStats && (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                série {selStats.current}j · record {selStats.best}j · {selStats.rate30}%/30j{selStats.slot ? ` · ~${selStats.slot}` : ''}
              </span>
            )}
            <span style={{ flex: 1 }} />
            <button className="btn btn-sm btn-ghost" onClick={() => { setSelectedId(null); setCauseDraft(''); }} aria-label="Fermer le panneau">✕</button>
          </div>
          {selIsGhost ? (
            <div style={{ marginTop: '0.5rem' }}>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => { try { updateHabit(selHabit.id, { archived: false }); } catch { /* ignore */ } setSelectedId(null); }}
              >
                ↩ Restaurer « {selHabit.name} »
              </button>
            </div>
          ) : (
            <>
              {ripples.length > 0 && (
                <div style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
                  <span style={{ fontWeight: 700 }}>🌊 Dominos : </span>
                  {ripples.map((r) => (
                    <span key={r.id} style={{ color: 'var(--text-muted)' }} title={`${r.n} paires observées`}>
                      si tu rates, {r.name} suit à {Math.round(r.pCond * 100)}% (×{r.ratio.toFixed(1)}) ·{' '}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ marginTop: '0.5rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.3rem' }}>
                  Causes ({(selHabit.causes ?? []).length}/{MAX_CAUSES}) — ce qui déclenche cette habitude
                </div>
                {(selHabit.causes ?? []).length === 0 && (
                  <p style={{ margin: '0 0 0.4rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Aucune cause notée. Ex : stress, ennui du soir, après le café…
                  </p>
                )}
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                  {(selHabit.causes ?? []).map((c) => (
                    <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.4)', borderRadius: 999, padding: '0.15rem 0.3rem 0.15rem 0.6rem' }}>
                      {c}
                      <button
                        onClick={() => removeCause(c)}
                        aria-label={`Retirer la cause ${c}`}
                        title="Retirer"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1 }}
                      >×</button>
                    </span>
                  ))}
                </div>
                {(selHabit.causes ?? []).length < MAX_CAUSES && (
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input
                      value={causeDraft}
                      onChange={(e) => setCauseDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') addCause(); }}
                      placeholder="Ajouter une cause… (Entrée)"
                      maxLength={MAX_CAUSE_TEXT}
                      aria-label={`Cause pour ${selHabit.name}`}
                      style={{ flex: 1, padding: '0.35rem 0.6rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '0.82rem' }}
                    />
                    <button className="btn btn-sm btn-primary" onClick={addCause}>Ajouter</button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

export default function GraphsView({ habits, checkIns, archivedHabits, deepInsights }: Props) {
  const today = useMemo(() => new Date(), []);
  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const [mode, setMode] = useState<'network' | 'curves'>('network');

  const doneKeys = useMemo(() => {
    const s = new Set<string>();
    for (const c of checkIns) {
      if (c.completed) s.add(`${c.habitId}|${c.date}`);
    }
    return s;
  }, [checkIns]);

  // Default selection: top 5 by 30-day volume (avoid an empty chart).
  const autoTop = useMemo(() => {
    const from = new Date(today);
    from.setDate(from.getDate() - 29);
    const fromKey = dayKey(from);
    const vol = new Map<string, number>();
    for (const c of checkIns) {
      if (!c.completed || c.date < fromKey) continue;
      vol.set(c.habitId, (vol.get(c.habitId) ?? 0) + 1);
    }
    return active
      .map((h) => ({ id: h.id, v: vol.get(h.id) ?? 0 }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 5)
      .map((x) => x.id);
  }, [active, checkIns, today]);

  const [manual, setManual] = useState<string[] | null>(null);
  const selected = manual ?? autoTop;
  const toggle = (id: string) => {
    const cur = manual ?? autoTop;
    setManual(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  };

  const series = useMemo(() => {
    const m = new Map<string, { date: string; pct: number }[]>();
    for (const id of selected) m.set(id, habitSeries(id, doneKeys, today));
    return m;
  }, [selected, doneKeys, today]);

  const colorOf = useCallback((id: string): string => {
    const h = active.find((x) => x.id === id);
    if (h?.color) return h.color;
    return PALETTE[Math.max(0, active.findIndex((x) => x.id === id)) % PALETTE.length];
  }, [active]);

  if (active.length === 0) {
    return (
      <div style={{ padding: '2rem 1rem', textAlign: 'center' }}>
        <div style={{ fontSize: '2.5rem' }}>📊</div>
        <h3>Pas de courbes sans habitudes</h3>
        <p style={{ color: 'var(--text-muted)' }}>Crée des habitudes dans la grille, leurs courbes apparaîtront ici.</p>
      </div>
    );
  }

  const W = 860;
  const H = 240;
  const PAD = 34;
  const X = (i: number) => PAD + (i / (WINDOW - 1)) * (W - PAD - 12);
  const Y = (v: number) => H - PAD - (v / 100) * (H - PAD - 12);

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: '1rem 1rem 3rem' }}>
      <h2 style={{ margin: '0 0 0.2rem' }}>📊 Graphes</h2>
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.6rem' }} role="tablist" aria-label="Type de graphe">
        {(['network', 'curves'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`btn btn-sm ${mode === m ? 'btn-primary' : 'btn-ghost'}`}
            title={m === 'network' ? 'Carte des liens entre habitudes (façon draw.io)' : 'Courbes de complétion 90 jours'}
          >
            {m === 'network' ? '🕸️ Réseau' : '📈 Courbes'}
          </button>
        ))}
      </div>
      {mode === 'network' ? (
        <NetworkCanvas
          habits={habits}
          archivedHabits={archivedHabits ?? []}
          checkIns={checkIns}
          deepInsights={deepInsights ?? []}
        />
      ) : (
      <>
      <p style={{ margin: '0 0 0.9rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        % de jours cochés, moyenne glissante 7 jours, 90 derniers jours. Ça monte ? Continue. Ça descend ? Regarde Insights.
      </p>
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
        {active.map((h) => {
          const on = selected.includes(h.id);
          return (
            <button
              key={h.id}
              onClick={() => toggle(h.id)}
              aria-pressed={on}
              title={on ? `Masquer ${h.name}` : `Afficher ${h.name}`}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.25rem 0.6rem', borderRadius: 999, cursor: 'pointer', fontSize: '0.8rem',
                border: `1px solid ${on ? colorOf(h.id) : 'var(--border)'}`,
                background: on ? `${colorOf(h.id)}22` : 'var(--bg-alt)',
                opacity: on ? 1 : 0.55,
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: colorOf(h.id) }} />
              {h.name}
            </button>
          );
        })}
      </div>
      {selected.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>Coche au moins une habitude ci-dessus pour tracer sa courbe.</p>
      ) : (
        <div style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.75rem' }}>
          <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Courbes de complétion 90 jours">
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line x1={PAD} y1={Y(v)} x2={W - 12} y2={Y(v)} stroke="var(--border)" strokeWidth="1" />
                <text x={PAD - 6} y={Y(v) + 3} textAnchor="end" fontSize="9" fill="var(--text-muted)">{v}%</text>
              </g>
            ))}
            {[...series.entries()].map(([id, pts]) => (
              <polyline
                key={id}
                className="graph-line"
                data-habit={id}
                fill="none"
                stroke={colorOf(id)}
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.pct).toFixed(1)}`).join(' ')}
              >
                <title>{active.find((h) => h.id === id)?.name ?? id} — {pts[pts.length - 1].pct}% cette semaine</title>
              </polyline>
            ))}
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', padding: '0 0.2rem' }}>
            <span>il y a 90 jours</span>
            <span>aujourd’hui</span>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
