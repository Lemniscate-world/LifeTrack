import { useState } from 'react';
import { exportAllData, getPreferences } from '../store';
import { buildAiContext } from '../aiContext';
import { bctLabel } from '../evidence';
import Icon from './Icon';

interface Priority { title: string; why?: string; action?: string; bct?: string }
interface TrendItem { title: string; detail?: string }
interface RiskItem { title: string; detail?: string; action?: string }
interface AiAnalysis {
  summary: string;
  top_priorities: Priority[];
  trends: TrendItem[];
  risks: RiskItem[];
  next_step?: string;
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function normalizeAnalysis(raw: unknown): AiAnalysis | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const priorities = Array.isArray(o.top_priorities)
    ? o.top_priorities
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p) => ({ title: asString(p.title), why: asString(p.why), action: asString(p.action), bct: asString(p.bct) }))
      .filter((p) => p.title || p.why || p.action)
      .slice(0, 4)
    : [];
  const trends = Array.isArray(o.trends)
    ? o.trends
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p) => ({ title: asString(p.title), detail: asString(p.detail) }))
      .filter((p) => p.title || p.detail)
      .slice(0, 4)
    : [];
  const risks = Array.isArray(o.risks)
    ? o.risks
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p) => ({ title: asString(p.title), detail: asString(p.detail), action: asString(p.action) }))
      .filter((p) => p.title || p.detail || p.action)
      .slice(0, 4)
    : [];
  const summary = asString(o.summary);
  const nextStep = asString(o.next_step);
  if (!summary && priorities.length === 0 && trends.length === 0 && risks.length === 0 && !nextStep) return null;
  return {
    summary,
    top_priorities: priorities,
    trends,
    risks,
    next_step: nextStep || undefined,
  };
}

/** Parse the JSON returned by `analyze_habits` (tolerates ``` fences). */
export function parseAiAnalysis(raw: string): AiAnalysis | null {
  if (!raw || !raw.trim()) return null;
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  }
  try {
    return normalizeAnalysis(JSON.parse(text));
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return normalizeAnalysis(JSON.parse(text.slice(start, end + 1)));
      } catch { return null; }
    }
    return null;
  }
}

export default function AiSuggestions() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAnalysis() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const isTauriEnv = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      if (!isTauriEnv) throw new Error("L'analyse IA nécessite l'application desktop.");
      const { invoke } = await import('@tauri-apps/api/core');
      const prefs = getPreferences();
      const context = buildAiContext(exportAllData());
      const raw = await invoke<string>('analyze_habits', {
        summaryJson: context,
        model: prefs.aiModel || null,
        provider: prefs.aiProvider || 'auto',
        apiKey: prefs.aiApiKey || '',
      });
      const parsed = parseAiAnalysis(raw);
      if (!parsed) {
        setError('Réponse IA invalide — réessaie ou change de modèle dans Réglages → IA.');
        return;
      }
      setResult(parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="insights-view ins-page ai-suggest-page">
      <section className="ins-section ai-suggest" aria-labelledby="ai-suggest-title">
        <div className="ai-suggest-card">
          <div className="ai-suggest-head">
            <div className="ai-suggest-head-copy">
              <span className="view-hero-icon ai-suggest-icon"><Icon name="sparkles" size={22} /></span>
              <div>
                <span className="ins-eyebrow">Optionnel · via ton fournisseur IA configuré</span>
                <h3 id="ai-suggest-title">Améliorations suggérées par IA</h3>
                <p>
                  Envoie un résumé statistique de tes données à ton fournisseur IA (Réglages → IA : OpenCode Go,
                  OpenRouter, DeepSeek ou Ollama) pour obtenir 2–3 priorités concrètes, ce qui marche et ce qui glisse.
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary ai-suggest-btn"
              onClick={runAnalysis}
              disabled={loading}
            >
              <Icon name="sparkles" size={14} />{' '}
              {loading ? 'Analyse en cours…' : result ? "Relancer l'analyse" : 'Proposer des améliorations'}
            </button>
          </div>

          {error && (
            <p className="ai-suggest-error" role="alert">
              <Icon name="alert" size={14} /> {error}
              <span> — vérifie le fournisseur et la clé dans Réglages → IA, puis « Test Connection ».</span>
            </p>
          )}

          {!result && !error && (
            <p className="ai-suggest-hint">
              Rien n’est envoyé tant que tu ne cliques pas. Les calculs détaillés restent 100 % locaux ;
              seule cette synthèse utilise éventuellement ton fournisseur IA.
            </p>
          )}

          {result && (
            <div className="ai-suggest-result">
              {result.summary && <p className="ai-suggest-summary">{result.summary}</p>}

              {result.next_step && (
                <div className="ai-suggest-next">
                  <Icon name="target" size={16} />
                  <div>
                    <span className="ai-suggest-label">À faire aujourd’hui</span>
                    <strong>{result.next_step}</strong>
                  </div>
                </div>
              )}

              {result.top_priorities.length > 0 && (
                <div className="ai-suggest-group">
                  <h4><Icon name="bolt" size={15} /> Priorités</h4>
                  <div className="ai-suggest-grid">
                    {result.top_priorities.map((p, i) => (
                      <article key={i} className="ai-suggest-priority">
                        <h5>{p.title || `Priorité ${i + 1}`}</h5>
                        {p.bct && (
                          <span className="ai-suggest-bct" title="Technique de changement de comportement (Michie et al., 2013)">
                            {p.bct}{bctLabel(p.bct.split(/\s/)[0]) ? ` · ${bctLabel(p.bct.split(/\s/)[0])}` : ''}
                          </span>
                        )}
                        {p.why && <p className="ai-suggest-why">{p.why}</p>}
                        {p.action && <p className="ai-suggest-action"><Icon name="arrowRight" size={13} /> {p.action}</p>}
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {(result.trends.length > 0 || result.risks.length > 0) && (
                <div className="ai-suggest-two-col">
                  {result.trends.length > 0 && (
                    <div className="ai-suggest-column">
                      <h4><Icon name="trendUp" size={15} /> À garder</h4>
                      <ul>
                        {result.trends.map((t, i) => (
                          <li key={i}>
                            {t.title && <strong>{t.title}</strong>}
                            {t.detail && <span>{t.detail}</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {result.risks.length > 0 && (
                    <div className="ai-suggest-column ai-suggest-column--risk">
                      <h4><Icon name="alert" size={15} /> Points de vigilance</h4>
                      <ul>
                        {result.risks.map((r, i) => (
                          <li key={i}>
                            {r.title && <strong>{r.title}</strong>}
                            {r.detail && <span>{r.detail}</span>}
                            {r.action && <em>{r.action}</em>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
