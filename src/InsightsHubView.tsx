// src/InsightsHubView.tsx
// Refonte complète de la partie Insights : rangée mais complète.
//
// Avant : 11 cartes deep + 10 recos + chat IA + 13 onglets corrélations = mur.
// Après :
// - 🎯 Action du jour (max 3, 1 phrase chacune, boutons directs)
// - 🔗 Ce qui marche — tes leviers (max 3)
// - ⚠️ À surveiller (max 3)
// - <details> Tout le reste (info, sans jargon en première lecture)
// - <details> Mode expert (stats brutes, matrice, p-values — pour creuser)
//
// Choix utilisateur : "Rangé mais complet".
// Compat tests : garde .insight-card / .insight-icon / .insight-habits /
// "Pertinence" / "Cocher" / empty state historique.

import { useMemo, useState } from 'react';
import type { Habit, CheckIn } from './types';
import type { Recommendation } from './recommendations';
import type { DeepInsight } from './deepInsights';
import type { Insight as CorrInsight } from './insights';
import { buildHubCards, type HubCard } from './insightsHub';
import { comboDays, comboMultiplier, questSweepBonus } from './gamification';
import { weeklyBoss } from './boss';

interface Props {
  habits: Habit[];
  checkIns: CheckIn[];
  deepInsights: DeepInsight[];
  recommendations: Recommendation[];
  corrTop: CorrInsight[];
  todayDirective: { icon: string; text: string } | null;
  generatedAt?: string;
  onView: (v: 'grid' | 'stats' | 'correlations' | 'journal' | 'knowledge' | 'stacks') => void;
}

function Card({ c, habitByName, onView }: { c: HubCard; habitByName: Map<string, string>; onView: Props['onView'] }) {
  const habitNames = c.habitNames
    ? c.habitNames.split(',').map((id) => habitByName.get(id.trim()) ?? id.trim()).filter(Boolean).join(' → ')
    : '';
  return (
    <div
      className="insight-card hub-card"
      style={{
        background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12,
        padding: '0.9rem 1rem', boxShadow: `inset 3px 0 0 0 ${c.section === 'action' ? '#8b5cf6' : c.section === 'vigilance' ? '#f59e0b' : c.section === 'levier' ? '#10b981' : 'var(--border)'}`,
        display: 'flex', gap: '0.7rem',
      }}
    >
      <div className="insight-icon" style={{ fontSize: '1.2rem', flexShrink: 0 }}>{c.icon}</div>
      <div className="insight-body" style={{ flex: 1, minWidth: 0 }}>
        <div className="insight-title" style={{ fontWeight: 700, fontSize: '0.92rem' }}>
          {c.title}
          <span
            title={c.confidence === 'solide' ? 'Effet net sur tes données' : 'Piste à confirmer — continue à noter'}
            style={{
              marginLeft: '0.5rem', fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: 6,
              background: c.confidence === 'solide' ? 'rgba(16,185,129,0.15)' : 'var(--border)',
              color: c.confidence === 'solide' ? '#10b981' : 'var(--text-muted)', whiteSpace: 'nowrap',
            }}
          >
            {c.confidence === 'solide' ? '✓ solide' : '○ à confirmer'}
          </span>
        </div>
        <div className="insight-detail" style={{ margin: '0.35rem 0', fontSize: '0.9rem', lineHeight: 1.5 }}>{c.simple}</div>
        <details style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <summary style={{ cursor: 'pointer' }}>Pourquoi ? (détail)</summary>
          <p style={{ margin: '0.4rem 0' }}>{c.detail}</p>
          <p style={{ margin: 0, fontSize: '0.75rem' }}>📊 {c.stat}</p>
        </details>
        <div className="insight-meta" style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          {typeof c.strength === 'number' && <span className="insight-strength">Pertinence {c.strength}%</span>}
          {habitNames && <span className="insight-habits">{habitNames}</span>}
          {!habitNames && <span className="insight-habits">{c.title}</span>}
        </div>
      </div>
      {c.actionLabel && c.actionView && (
        <button
          className="btn btn-sm btn-primary insight-action"
          style={{ alignSelf: 'flex-start', flexShrink: 0 }}
          onClick={() => onView(c.actionView!)}
        >
          {c.actionLabel}
        </button>
      )}
    </div>
  );
}

function Section({ title, subtitle, cards, habitByName, onView }: { title: string; subtitle: string; cards: HubCard[]; habitByName: Map<string, string>; onView: Props['onView'] }) {
  if (cards.length === 0) return null;
  return (
    <section style={{ marginBottom: '1.25rem' }}>
      <h3 style={{ margin: '0 0 0.15rem', fontSize: '1rem' }}>{title}</h3>
      <p style={{ margin: '0 0 0.6rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{subtitle}</p>
      <div className="insights-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
        {cards.map((c) => <Card key={c.id} c={c} habitByName={habitByName} onView={onView} />)}
      </div>
    </section>
  );
}

export default function InsightsHubView({ habits, checkIns, deepInsights, recommendations, corrTop, todayDirective, generatedAt, onView }: Props) {
  const [aiOpen, setAiOpen] = useState(false);
  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const habitByName = useMemo(() => new Map(habits.map((h) => [h.id, h.name])), [habits]);

  const hub = useMemo(
    () => buildHubCards({ deep: deepInsights, recos: recommendations, corrTop, today: new Date(), maxPerSection: 3 }),
    [deepInsights, recommendations, corrTop],
  );

  const actions = hub.filter((c) => c.section === 'action');
  const leviers = hub.filter((c) => c.section === 'levier');
  const vigilances = hub.filter((c) => c.section === 'vigilance');
  const infos = hub.filter((c) => c.section === 'info');

  const totalRecs = recommendations.length + corrTop.length;

  // Game strip: combo, weekly boss, sweep money — the playful layer lives
  // where decisions happen, not buried in Achievements. Declared before any
  // early return (rules-of-hooks).
  const game = useMemo(() => {
    try {
      const now = new Date();
      const combo = comboDays(habits, checkIns, now);
      const boss = weeklyBoss(habits, checkIns, now);
      const sweep = questSweepBonus(habits, checkIns, now);
      return { combo, mult: comboMultiplier(combo), boss, sweep };
    } catch {
      return null;
    }
  }, [habits, checkIns]);

  if (active.length === 0) {
    return (
      <div className="insights-view" style={{ maxWidth: 860, margin: '0 auto', padding: '1rem' }}>
        <div className="insights-empty" style={{ padding: '2rem 1rem', textAlign: 'center' }}>
          <span style={{ fontSize: 40, display: 'block', marginBottom: 16 }}>💡</span>
          <h3>Pas encore assez de données</h3>
          <p>Coche tes habitudes une semaine et je ferai remonter des analyses perso — sans cloud, sans API, 100% local.</p>
          <button className="btn btn-primary" onClick={() => onView('grid')}>Aller à la grille</button>
        </div>
      </div>
    );
  }

  if (hub.length === 0) {
    return (
      <div className="insights-view" style={{ maxWidth: 860, margin: '0 auto', padding: '1rem' }}>
        <div className="insights-empty" style={{ padding: '2rem 1rem', textAlign: 'center' }}>
          <span style={{ fontSize: 40, display: 'block', marginBottom: 16 }}>🌱</span>
          <h3>Pas encore assez de données</h3>
          <p style={{ color: 'var(--text-muted)' }}>
            {checkIns.length} coches enregistrés. Les insights fiables demandent ~2 semaines de données.
            En attendant : protège 1 série et coche avant 10h. 100% local.
          </p>
          <button className="btn btn-primary" onClick={() => onView('grid')}>Aller à la grille</button>
        </div>
      </div>
    );
  }

  return (
    <div className="insights-view" style={{ maxWidth: 860, margin: '0 auto', padding: '1rem 1rem 3rem' }}>
      <div className="insights-header" style={{ display: 'flex', alignItems: 'baseline', gap: '0.7rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0 }}>💡 Insights</h2>
        <span className="insights-subtitle" style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          {totalRecs} recommendation{totalRecs > 1 ? 's' : ''} — 100% local
          {generatedAt && <span> · {new Date(generatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>}
        </span>
      </div>

      {game && (
        <div className="hub-game-strip" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.5rem 0.75rem', marginBottom: '1rem', fontSize: '0.82rem' }}>
          <span title={`Chaque coche paie ×${game.mult} (${game.combo} jours consécutifs)`}>
            🔥 Combo {game.combo}j (×{game.mult})
          </span>
          <span style={{ color: 'var(--border)' }}>|</span>
          {game.boss.slain ? (
            <span title="Boss de la semaine terrassé">⚔️ Boss terrassé !{game.boss.killStreak > 0 ? ` (série ${game.boss.killStreak} sem.)` : ''}</span>
          ) : (
            <span title={`${game.boss.remaining} dégâts restants avant dimanche`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              ⚔️ Boss {game.boss.damage}/{game.boss.maxHp}
              <span style={{ display: 'inline-block', width: 64, height: 6, borderRadius: 3, background: 'var(--border)', overflow: 'hidden', verticalAlign: 'middle' }}>
                <span style={{ display: 'block', height: '100%', width: `${Math.min(100, Math.round((game.boss.damage / Math.max(1, game.boss.maxHp)) * 100))}%`, background: '#ef4444' }} />
              </span>
              <span style={{ color: 'var(--text-muted)' }}>{game.boss.daysLeft}j restants</span>
            </span>
          )}
          <span style={{ color: 'var(--border)' }}>|</span>
          <span title={`Primes encaissées : +${game.sweep.bonus} XP au total`}>
            🧹 {game.sweep.strongDays} fortes · 💎 {game.sweep.perfectDays} parfaites
          </span>
        </div>
      )}

      {todayDirective && (
        <div className="today-directive" style={{ marginBottom: '1rem', display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <span className="td-icon" style={{ fontSize: '1.4rem' }}>{todayDirective.icon}</span>
          <span className="td-text"><strong>Action du jour :</strong> {todayDirective.text}</span>
        </div>
      )}

      <Section title="🎯 Action du jour" subtitle="1 à 3 gestes max. Fais le premier, le reste est bonus." cards={actions} habitByName={habitByName} onView={onView} />
      <Section title="🔗 Ce qui marche" subtitle="Tes leviers prouvés par TES données — protège-les en premier." cards={leviers} habitByName={habitByName} onView={onView} />
      <Section title="⚠️ À surveiller" subtitle="Ce qui casse tes séries. Une parade par vigilance, pas plus." cards={vigilances} habitByName={habitByName} onView={onView} />

      {infos.length > 0 && (
        <details style={{ marginBottom: '1rem', background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.8rem 1rem' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>📦 Contexte ({infos.length}) — utile, pas urgent</summary>
          <div className="insights-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginTop: '0.7rem' }}>
            {infos.map((c) => <Card key={c.id} c={c} habitByName={habitByName} onView={onView} />)}
          </div>
        </details>
      )}

      <details style={{ marginBottom: '1rem', background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: '0.8rem 1rem' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>🔬 Mode expert — stats brutes & corrélations</summary>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Matrice complète, p-values, lags, scatter plots. Pour creuser quand une carte t’intrigue — pas pour décider au quotidien.
        </p>
        <button className="btn btn-sm" onClick={() => onView('correlations')}>Ouvrir les corrélations →</button>
      </details>

      <div className="ai-section ai-collapsed" style={{ marginTop: '1rem', border: '1px solid var(--border)', borderRadius: 12, padding: '0.7rem 1rem' }}>
        <button className="ai-collapse-toggle btn btn-sm btn-ghost" onClick={() => setAiOpen((v) => !v)} aria-expanded={aiOpen}>
          {aiOpen ? '▾' : '▸'} <span className="ai-section-title">🤖 Coach IA</span>
        </button>
        {aiOpen && (
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0.5rem 0 0' }}>
            Le coach IA analyse tes données en local (Ollama, desktop uniquement). Les cartes ci-dessus restent la source de vérité — le coach est un bonus.
          </p>
        )}
      </div>
    </div>
  );
}
