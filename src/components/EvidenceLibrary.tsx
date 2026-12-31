import { useState } from 'react';
import {
  EVIDENCE_CATEGORY_LABELS,
  EVIDENCE_PAPERS,
  type EvidenceCategory,
} from '../evidence';
import Icon from './Icon';

const CATEGORY_ORDER: EvidenceCategory[] = ['habits', 'predictors', 'sleep', 'emotions', 'motivation', 'pmo'];

/**
 * Evidence library: every paper that shapes LifeTrack, with its concrete
 * product application and a DOI link. Collapsed by default so the Insights
 * page stays calm.
 */
export default function EvidenceLibrary() {
  const [open, setOpen] = useState(false);
  return (
    <section className="ins-section research-evidence" aria-labelledby="research-evidence-title">
      <div className="research-section-head">
        <div>
          <h3 id="research-evidence-title"><Icon name="layers" size={16} /> Base scientifique LifeTrack</h3>
          <p>
            {EVIDENCE_PAPERS.length} papiers vérifiés par DOI (Crossref/OpenAlex) — chaque fonctionnalité
            comportementale pointe vers au moins un d’entre eux.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? 'Masquer la bibliothèque' : 'Voir les 28 papiers'}
        </button>
      </div>
      {open && (
        <div className="research-evidence-list">
          {CATEGORY_ORDER.map((cat) => {
            const papers = EVIDENCE_PAPERS.filter((p) => p.category === cat);
            if (papers.length === 0) return null;
            return (
              <div key={cat} className="research-evidence-group">
                <h4>{EVIDENCE_CATEGORY_LABELS[cat]} <span>{papers.length}</span></h4>
                <ul>
                  {papers.map((p) => (
                    <li key={p.id} className="research-evidence-item">
                      <div className="research-evidence-cite">
                        <strong>{p.authors} ({p.year})</strong>
                        <span>{p.title}</span>
                        <em>{p.journal}</em>
                        <a href={`https://doi.org/${p.doi}`} target="_blank" rel="noreferrer">
                          doi:{p.doi}
                        </a>
                      </div>
                      <p className="research-evidence-apply"><strong>LifeTrack :</strong> {p.application}</p>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
