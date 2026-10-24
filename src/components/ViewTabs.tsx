// src/components/ViewTabs.tsx
// The top navigation bar of the app. Kept in its own component so App.tsx
// stays focused on state/wiring instead of 60 lines of tab buttons.

import { useEffect, useRef, useState } from 'react';

export type ViewKey =
  | 'grid' | 'insights' | 'graphs' | 'stats' | 'correlations'
  | 'stacks' | 'skills' | 'chaos'
  | 'experiments' | 'supplements' | 'urges' | 'journal' | 'mantras' | 'achievements'
  | 'settings' | 'psycho' | 'projects' | 'knowledge' | 'obsidian' | 'asto' | 'principles' | 'emotions';

interface ViewTabsProps {
  view: ViewKey;
  onView: (view: ViewKey) => void;
}

const ACTIVE = (current: ViewKey, view: ViewKey) => `view-tab ${current === view ? 'active' : ''}`;

export default function ViewTabs({ view, onView }: ViewTabsProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  // Keep the active tab visible: with 25 tabs the bar scrolls, and without
  // this the active tab can sit off-screen, unreachable. Edge-fade classes
  // follow the real scroll position (no lying fades at the ends).
  useEffect(() => {
    const el = barRef.current;
    const update = () => {
      if (!el) return;
      setCanLeft(el.scrollLeft > 1);
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    update();
    try {
      el?.querySelector('.view-tab.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    } catch { /* best-effort */ }
    update();
    el?.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [view]);
  return (
    <div
      ref={barRef}
      className={`view-tabs${canLeft ? ' can-scroll-left' : ''}${canRight ? ' can-scroll-right' : ''}`}
      role="tablist"
      aria-label="View selector"
    >
      <button role="tab" aria-selected={view === 'grid'} className={ACTIVE(view, 'grid')} onClick={() => onView('grid')}>Grid</button>
      <button role="tab" aria-selected={view === 'insights'} className={ACTIVE(view, 'insights')} onClick={() => onView('insights')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg> Insights
      </button>
      <button role="tab" aria-selected={view === 'graphs'} className={ACTIVE(view, 'graphs')} onClick={() => onView('graphs')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg> Graphes
      </button>
      <button role="tab" aria-selected={view === 'chaos'} className={ACTIVE(view, 'chaos')} onClick={() => onView('chaos')}>Chaos</button>
      <button role="tab" aria-selected={view === 'emotions'} className={ACTIVE(view, 'emotions')} onClick={() => onView('emotions')}>💭 Émotions</button>
      {/* Placed early (position 5): the bar holds 22 tabs over ~2000px but the
          window is 1100px — a tab past ~position 10 is off-screen at launch. */}
      <button role="tab" aria-selected={view === 'supplements'} className={ACTIVE(view, 'supplements')} onClick={() => onView('supplements')}>
        💊 Suppléments
      </button>
      <button role="tab" aria-selected={view === 'principles'} className={ACTIVE(view, 'principles')} onClick={() => onView('principles')}>📜 Principes</button>
      <button role="tab" aria-selected={view === 'achievements'} className={ACTIVE(view, 'achievements')} onClick={() => onView('achievements')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 15a7 7 0 100-14 7 7 0 000 14z"/><path d="M8.21 13.89L7 23l5-3 5 3-1.21-9.12"/></svg> Achievements
      </button>
      <button role="tab" aria-selected={view === 'stats'} className={ACTIVE(view, 'stats')} onClick={() => onView('stats')}>Statistics</button>
      <button role="tab" aria-selected={view === 'correlations'} className={ACTIVE(view, 'correlations')} onClick={() => onView('correlations')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg> Corr.
      </button>
      <button role="tab" aria-selected={view === 'stacks'} className={ACTIVE(view, 'stacks')} onClick={() => onView('stacks')}>Stacks</button>
      <button role="tab" aria-selected={view === 'skills'} className={ACTIVE(view, 'skills')} onClick={() => onView('skills')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Skills
      </button>
      <button role="tab" aria-selected={view === 'experiments'} className={ACTIVE(view, 'experiments')} onClick={() => onView('experiments')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> Experiments
      </button>
      <button role="tab" aria-selected={view === 'urges'} className={ACTIVE(view, 'urges')} onClick={() => onView('urges')}>
        🌊 Urges
      </button>
      <button role="tab" aria-selected={view === 'journal'} className={ACTIVE(view, 'journal')} onClick={() => onView('journal')}>
        📓 Journal
      </button>
      <button role="tab" aria-selected={view === 'psycho'} className={ACTIVE(view, 'psycho')} onClick={() => onView('psycho')}>
        🧠 Psycho
      </button>
      <button role="tab" aria-selected={view === 'projects'} className={ACTIVE(view, 'projects')} onClick={() => onView('projects')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7v11a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/></svg> Projets
      </button>
      <button role="tab" aria-selected={view === 'knowledge'} className={ACTIVE(view, 'knowledge')} onClick={() => onView('knowledge')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg> Savoir
      </button>
      <button role="tab" aria-selected={view === 'obsidian'} className={ACTIVE(view, 'obsidian')} onClick={() => onView('obsidian')}>
        📓 Obsidian
      </button>
      <button role="tab" aria-selected={view === 'asto'} className={ACTIVE(view, 'asto')} onClick={() => onView('asto')}>
        ✨ Asto
      </button>
      <button role="tab" aria-selected={view === 'mantras'} className={ACTIVE(view, 'mantras')} onClick={() => onView('mantras')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4.5 12.5l3 3 5-7"/><circle cx="12" cy="12" r="10"/></svg> Mantras
      </button>
      <button role="tab" aria-selected={view === 'settings'} className={ACTIVE(view, 'settings')} onClick={() => onView('settings')}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg> Settings
      </button>
    </div>
  );
}
