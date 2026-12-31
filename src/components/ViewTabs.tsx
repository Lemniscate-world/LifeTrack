// src/components/ViewTabs.tsx
// The top navigation bar of the app. Kept in its own component so App.tsx
// stays focused on state/wiring instead of 60 lines of tab buttons.

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

export type ViewKey =
  | 'grid' | 'insights' | 'chaos' | 'emotions'
  | 'principles' | 'achievements' | 'wrapped' | 'correlations'
  | 'settings';

interface ViewTabsProps {
  view: ViewKey;
  onView: (view: ViewKey) => void;
}

const ACTIVE = (current: ViewKey, view: ViewKey) => `view-tab ${current === view ? 'active' : ''}`;

export default function ViewTabs({ view, onView }: ViewTabsProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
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
      <button role="tab" aria-selected={view === 'grid'} className={ACTIVE(view, 'grid')} onClick={() => onView('grid')}>
        <Icon name="grid" size={14} /> Grid
      </button>
      <button role="tab" aria-selected={view === 'insights'} className={ACTIVE(view, 'insights')} onClick={() => onView('insights')}>
        <Icon name="insights" size={14} /> Insights
      </button>
      <button role="tab" aria-selected={view === 'chaos'} className={ACTIVE(view, 'chaos')} onClick={() => onView('chaos')}>
        <Icon name="chaos" size={14} /> Chaos
      </button>
      <button role="tab" aria-selected={view === 'emotions'} className={ACTIVE(view, 'emotions')} onClick={() => onView('emotions')}>
        <Icon name="emotions" size={14} /> Émotions
      </button>
      <button role="tab" aria-selected={view === 'principles'} className={ACTIVE(view, 'principles')} onClick={() => onView('principles')}>
        <Icon name="principles" size={14} /> Principes
      </button>
      <button role="tab" aria-selected={view === 'achievements'} className={ACTIVE(view, 'achievements')} onClick={() => onView('achievements')}>
        <Icon name="achievements" size={14} /> Achievements
      </button>
      <button role="tab" aria-selected={view === 'wrapped'} className={ACTIVE(view, 'wrapped')} onClick={() => onView('wrapped')}>
        <Icon name="sparkles" size={14} /> Wrapped
      </button>
      <button role="tab" aria-selected={view === 'correlations'} className={ACTIVE(view, 'correlations')} onClick={() => onView('correlations')}>
        <Icon name="correlations" size={14} /> Corr.
      </button>
      <button role="tab" aria-selected={view === 'settings'} className={ACTIVE(view, 'settings')} onClick={() => onView('settings')}>
        <Icon name="settings" size={14} /> Settings
      </button>
    </div>
  );
}
