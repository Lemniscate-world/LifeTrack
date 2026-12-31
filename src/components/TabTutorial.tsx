// Modal showing the step-by-step tutorial for the current tab, with the
// ability to browse every tab's guide and jump to that tab.
import { useEffect, useState } from 'react';
import type { ViewKey } from './ViewTabs';
import { TAB_TUTORIALS, TUTORIAL_ORDER } from '../tutorials';

interface TabTutorialProps {
  view: ViewKey;
  onClose: () => void;
  onNavigate?: (view: ViewKey) => void;
}

export default function TabTutorial({ view, onClose, onNavigate }: TabTutorialProps) {
  const [current, setCurrent] = useState<ViewKey>(view);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tutorial = TAB_TUTORIALS[current];
  const lastIndex = tutorial.steps.length - 1;
  const safeIndex = Math.min(stepIndex, lastIndex);
  const step = tutorial.steps[safeIndex];
  const isLast = safeIndex >= lastIndex;

  return (
    <div className="onboarding-overlay tab-tutorial-overlay" onClick={onClose}>
      <div
        className="onboarding-card tab-tutorial-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tab-tutorial-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tab-tutorial-head">
          <span className="tab-tutorial-emoji" aria-hidden="true">{tutorial.emoji}</span>
          <div>
            <span className="tab-tutorial-eyebrow">Tutoriel · {tutorial.label}</span>
            <h2 id="tab-tutorial-title" className="tab-tutorial-title">{tutorial.label}</h2>
            <p className="tab-tutorial-tagline">{tutorial.tagline}</p>
          </div>
          <button
            type="button"
            className="tab-tutorial-close"
            onClick={onClose}
            aria-label="Fermer le tutoriel"
            title="Fermer (Échap)"
          >
            ×
          </button>
        </div>

        <div className="tab-tutorial-tabs" role="tablist" aria-label="Tutoriels par onglet">
          {TUTORIAL_ORDER.map((key) => {
            const t = TAB_TUTORIALS[key];
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === current}
                className={`tab-tutorial-chip${key === current ? ' active' : ''}`}
                onClick={() => { setCurrent(key); setStepIndex(0); }}
              >
                <span aria-hidden="true">{t.emoji}</span> {t.label}
              </button>
            );
          })}
        </div>

        <div className="tab-tutorial-body">
          <div className="tab-tutorial-step-head">
            <span className="tab-tutorial-step-num" aria-hidden="true">{safeIndex + 1}</span>
            <h3 className="tab-tutorial-step-title">{step.title}</h3>
          </div>
          <p className="tab-tutorial-step-body">{step.body}</p>
          <p className="tab-tutorial-tip"><strong>Astuce :</strong> {tutorial.tip}</p>
        </div>

        <div className="onboarding-dots tab-tutorial-dots">
          {tutorial.steps.map((s, idx) => (
            <button
              key={idx}
              type="button"
              className={`onboarding-dot${idx === safeIndex ? ' active' : ''}`}
              onClick={() => setStepIndex(idx)}
              aria-label={`Étape ${idx + 1} : ${s.title}`}
              aria-current={idx === safeIndex ? 'step' : undefined}
            />
          ))}
        </div>

        <div className="onboarding-actions tab-tutorial-actions">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={safeIndex === 0}
          >
            ← Précédent
          </button>
          <span className="onboarding-step-count">Étape {safeIndex + 1} / {tutorial.steps.length}</span>
          {isLast ? (
            <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
              Terminer
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setStepIndex((i) => Math.min(lastIndex, i + 1))}
            >
              Suivant →
            </button>
          )}
        </div>

        {onNavigate && current !== view && (
          <button
            type="button"
            className="onboarding-skip tab-tutorial-goto"
            onClick={() => onNavigate(current)}
          >
            Aller à l'onglet {tutorial.label}
          </button>
        )}
      </div>
    </div>
  );
}
