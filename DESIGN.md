# LifeTrack — DESIGN.md (source de vérité vivante)
> v3.0 — 2026-11-08. Remplace « Quiet Precision » v2.0 (retiré à la demande produit : trop froid, trop dense, pas de vie).
> Règle permanente : kuro-rules `rule_108_design_language` (gate Impeccable §R108.0 conservé).

## Identité : **Pulse**
Une app qui vit. Chaleur, contraste et rythme. La couleur est émotion + donnée : hero gradient, cartes vivantes, micro-animations qui récompensent. Pas de gris business.

## Tokens
| Token | Valeur | Note |
|---|---|---|
| `--radius` | 14px (cartes) · 10px (inputs) · 999px (chips) | douceur moderne, jamais 0 |
| `--shadow-sm` | 0 2px 12px rgba(15,23,42,.10) | élévation souple |
| `--shadow-md` | 0 12px 32px rgba(15,23,42,.16) | modales, cartes hero |
| `--shadow-glow` | 0 0 0 4px rgba(34,211,238,.18) | focus + streak ≥3 |
| Bordures | 1px `--border` · 1.5px structurel | |
| Accent | cyan `#06b6d4` → violet `#8b5cf6` → rose `#ec4899` | gradient hero autorisé |
| Surface | blanc chaud `#fffdf9` · alt `#f6f3ec` | dark : `#0b1020` / `#131a2e` |

## Typo
Inter/system-ui · échelle 12/13/14/16/20/28 · titres 800 · chiffres en `ui-monospace` dans des pills glass · texte disposé en français d'abord.

## Composants signatures (v3)
Hero gradient en tête Grid/Insights/Urges Book · onglets pills avec indicateur actif gradient · cartes `border:1px + radius 14 + hover translateY(-2px)` · heatmap 90j en grille vivante · streak feu 🔥 · boutons primaires gradient cyan→violet · booked timeline pour Urges Book · skill cards avec anneau XP.

## Motion
`cubic-bezier(.22,1,.36,1)` 220ms · spring sur toggle · pulse streak ≥3 · skeleton 120ms · transitions thème 0.3s.

## Interdictions
Radius 0 · uppercase forcé partout ·mur de texte sans action · ombres plates · texte EN par défaut.

## Gate qualité (R108.0) — conservé
`npx -y impeccable detect src/` avant chaque milestone. Exceptions documentées ici.

### Exceptions documentées
- **Rail chaos** : couleur = donnée (dimension), conservé en inset.
- **Hero gradient** : exception officielle v3 — c'est l'identité Pulse.

## Gouvernance v3
- 16 vues max (purgé v0.7 : Graphes/Mantras/Obsidian/Projets/Psycho/Journal + écran d'accueil supprimés totalement).
- Insights = hub d'action, pas un mur de stats. Chaque carte = 1 action.
- Urges = Urges Book (chapitres par type + évolution 30/90j + streaks).
- Skills = suggestions auto depuis habitudes/catégories.
