# LifeTrack Design System — « Pulse »
> **v3.0 — 2026-11-08.** Remplace « Quiet Precision » v2.0 (retiré : trop froid/désaturé).
> Source : `DESIGN.md`. Règle : kuro-rules `rule_108_design_language`.

## Identité
Pulse. Chaleur, contraste, rythme. Cyan→violet→rose. Cartes vivantes, pills, micro-motion.

## Tokens clés
- `--radius: 14px` cartes, 10px inputs, 999px chips.
- Ombres douces + `--shadow-glow` pour streaks/focus.
- Surface blanc chaud `#fffdf9`, dark `#0b1020`.

## Composants signatures (v3)
Hero gradient · tabs pills · cartes hover lift · heatmap 90j · Urges Book chapitres · Skills anneau XP · Insights action cards.

## Gate qualité (R108.0)
`npx -y impeccable detect src/` — exit 0 requis.

## Historique
- v3 Pulse (2026-11-08) : refonte complète, purge 7 fichiers, Urges Book, Skills auto, Insights utilisable.
- v2 Quiet Precision (2026-08-22) : retiré à la demande produit.
- v1 Ledger Brutal (2026-08-20) : retiré.
