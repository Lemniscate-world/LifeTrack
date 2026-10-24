// src/StacksView.tsx
// Stacks view: shows today's status for every active stack (a habit with at
// least one direct non-archived child). Uses store.getStacks() to read.
// Now also lets the user relink children to a different parent (or detach them)
// and change the timing directly in the stack, right where they see it.

import { useMemo, useState } from 'react';
import type { Habit, CheckIn } from './types';
import { computeStacks, getNextStackSuggestion } from './stacks';
import type { StackStatus, StackStepState } from './stacks';
import { generateInsights } from './recommendations';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  /** Visual relink: set/clear a child's parent anchor + timing. */
   
  onSetParent?: (childId: string, parentId: string | null, when?: 'before' | 'after' | 'with') => void;
}

function stateLabel(state: StackStepState): { glyph: string; label: string; className: string } {
  switch (state) {
    case 'done':      return { glyph: '✓', label: 'Done',     className: 'state-done' };
    case 'pending':   return { glyph: '•', label: 'Pending',  className: 'state-pending' };
    case 'blocked':   return { glyph: '⊘', label: 'Blocked',  className: 'state-blocked' };
    case 'untracked': return { glyph: '?', label: 'Untracked', className: 'state-untracked' };
  }
}

export function StacksView({ habits, checkIns, onSetParent }: Props) {
  const stacks: StackStatus[] = useMemo(
    () => computeStacks(habits, checkIns),
    [habits, checkIns],
  );

  // How many visible (non-archived) habits are anchored into a stack as children.
  // When > 0 but no stack renders, something is hiding the link (archived parent
  // or an archived-only relationship) — we surface that instead of a generic message.
  const linkedChildCount = useMemo(
    () => habits.filter((h) => h.stackParent).length,
    [habits],
  );

  const nextSuggestion = useMemo(
    () => getNextStackSuggestion(habits, checkIns),
    [habits, checkIns],
  );

  // Auto-detected links: pairs that already move together in YOUR data
  // (stack engine + same-day correlations). One click anchors them —
  // the suggestion vanishes once linked.
  const autoLinks = useMemo(() => {
    try {
      const { recommendations } = generateInsights(habits, checkIns, new Date());
      const seen = new Set<string>();
      const out: { key: string; childId: string; parentId: string; text: string }[] = [];
      for (const r of recommendations) {
        if (r.kind === 'STACK_SUGGESTION' && r.habitIds.length >= 2) {
          const [childId, parentId] = r.habitIds as [string, string];
          if (seen.has(childId)) continue;
          seen.add(childId);
          out.push({ key: `s:${childId}+${parentId}`, childId, parentId, text: r.title });
        } else if (r.kind === 'CORRELATION' && r.habitIds.length >= 2) {
          const [a, b] = r.habitIds as [string, string];
          if (seen.has(b)) continue;
          seen.add(b);
          out.push({ key: `c:${a}+${b}`, childId: b, parentId: a, text: r.title });
        }
        if (out.length >= 3) break;
      }
      return out;
    } catch {
      return [];
    }
  }, [habits, checkIns]);

  const autoLinksBlock = autoLinks.length > 0 && onSetParent ? (
    <div className="stack-auto-links" role="status" style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.7rem 0.9rem', marginBottom: '0.9rem' }}>
      <div style={{ fontWeight: 700, marginBottom: '0.15rem' }}>🔗 Détectés tout seuls</div>
      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
        Ces paires avancent déjà ensemble dans tes données — ancre-les en 1 clic :
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {autoLinks.map((l) => (
          <div key={l.key} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.85rem' }}>
            <span style={{ flex: 1 }}>{l.text}</span>
            <button
              className="btn btn-sm btn-primary"
              onClick={() => onSetParent(l.childId, l.parentId, 'after')}
              title={`Ancrer : faire la seconde juste après la première`}
            >
              Lier →
            </button>
          </div>
        ))}
      </div>
    </div>
  ) : null;

  // Which step is being relinked (by habitId), if any.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftParent, setDraftParent] = useState('');
  const [draftWhen, setDraftWhen] = useState<'before' | 'after' | 'with'>('after');

  const startEdit = (habitId: string, parentId: string | undefined, when: StackStatus['steps'][number]['stackWhen']) => {
    setEditingId(habitId);
    setDraftParent(parentId ?? '');
    setDraftWhen((when ?? 'after') as 'before' | 'after' | 'with');
  };

  const commitEdit = (childId: string) => {
    if (onSetParent) onSetParent(childId, draftParent === '' ? null : draftParent, draftWhen);
    setEditingId(null);
  };

  if (stacks.length === 0) {
    return (
      <div className="stacks-container" role="region" aria-label="Habit stacks">

        <h2 className="stacks-title">Habit Stacks</h2>
        {autoLinksBlock}
        {linkedChildCount > 0 ? (
          <p className="stacks-empty">
            {linkedChildCount} habit{linkedChildCount > 1 ? 's' : ''} est lié
            {linkedChildCount > 1 ? 'e(s)' : ''} dans une stack, mais aucune n’est
            visible aujourd’hui. Une stack apparaît seulement si <em>le parent et au
            moins un enfant sont actifs</em> (non archivés). Archivage le parent ou
            l’enfant masque la stack. Réactive-la ou relie un enfant actif depuis la
            vue Grid (icône 🔗).
          </p>
        ) : (
          <p className="stacks-empty">
            No stacks yet. In the Grid view, click the link icon on any habit row to anchor it
            after another — for example, <em>after coffee → meditate</em>.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="stacks-container" role="region" aria-label="Habit stacks">
      <h2 className="stacks-title">Habit Stacks</h2>
      {autoLinksBlock}
      <p className="stacks-hint">
        Children are <em>blocked</em> until their parent is checked for today. Click a
        step's ✎ to relink or detach it, then Save.
      </p>

      {nextSuggestion && (
        <div className="stack-next-suggestion" role="status">
          <span className="next-suggestion-label">Up next:</span>
          <span
            className="next-suggestion-dot"
            style={{ backgroundColor: nextSuggestion.habitColor }}
            aria-hidden="true"
          />
          <span className="next-suggestion-name">{nextSuggestion.habitName}</span>
          <span className="next-suggestion-context">
            (in stack <em>{nextSuggestion.rootName}</em>)
          </span>
        </div>
      )}

      <div className="stacks-list">
        {stacks.map((stack) => (
          <div key={stack.rootId} className="stack-card">
            <header className="stack-header">
              <h3 className="stack-name">{stack.rootName}</h3>
              <div className="stack-progress">
                <span className="stack-progress-text">
                  {stack.doneCount} / {stack.totalCount} done
                </span>
                <div className="stack-progress-bar">
                  <div
                    className="stack-progress-fill"
                    style={{ width: `${stack.completionPct}%` }}
                  />
                </div>
              </div>
            </header>
            <ol className="stack-steps">
              {stack.steps.map((step) => {
                const sl = stateLabel(step.state);
                const isEditing = editingId === step.habitId;
                return (
                  <li
                    key={step.habitId}
                    className={`stack-step ${sl.className} ${step.archived ? 'archived' : ''}`}
                  >
                    <span
                      className="stack-step-dot"
                      style={{ backgroundColor: step.habitColor }}
                      aria-hidden="true"
                    />
                    <span className="stack-step-name">
                      {step.habitName}
                      {step.archived && <span className="archived-tag"> (archived)</span>}
                    </span>
                    <span
                      className={`stack-step-state ${sl.className}`}
                      title={sl.label}
                    >
                      {sl.glyph}
                    </span>
                    {step.parentId && (() => {
                      const parent = habits.find((h) => h.id === step.parentId);
                      if (!parent) return null;
                      const when = step.stackWhen;
                      const glyph = when === 'before' ? '↑ before' : when === 'with' ? '↔ with' : '↓ after';
                      return (
                        <span className="stack-step-parent">
                          {glyph}: {parent.name}
                        </span>
                      );
                    })()}
                    {onSetParent && (
                      <span className="stack-step-actions">
                        {isEditing ? (
                          <span className="stack-edit-inline">
                            <select
                              className="stack-select-sm"
                              value={draftParent}
                              onChange={(e) => setDraftParent(e.target.value)}
                              aria-label="Parent habit"
                            >
                              <option value="">— none (detach) —</option>
                              {habits
                                .filter((h) => h.id !== step.habitId && !h.archived)
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map((h) => (
                                  <option key={h.id} value={h.id}>{h.name}</option>
                                ))}
                            </select>
                            <select
                              className="stack-select-sm"
                              value={draftWhen}
                              onChange={(e) => setDraftWhen(e.target.value as 'before' | 'after' | 'with')}
                              aria-label="Timing"
                            >
                              <option value="before">↑ before</option>
                              <option value="after">↓ after</option>
                              <option value="with">↔ with</option>
                            </select>
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => commitEdit(step.habitId)}>
                              Save
                            </button>
                            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditingId(null)}>
                              ✕
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn-icon stack-step-edit-btn"
                            title="Edit link / timing"
                            aria-label={`Edit link for ${step.habitName}`}
                            onClick={() => startEdit(step.habitId, step.parentId, step.stackWhen)}
                          >
                            ✎
                          </button>
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            {stack.completionPct === 100 && stack.totalCount > 0 && (
              <p className="stack-complete-msg">Stack complete for today — nice work!</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}