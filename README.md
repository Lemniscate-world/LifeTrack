# LifeTrack — Experimental Habit Tracking

LifeTrack is a local-first Windows desktop app for tracking habits, mood, emotional processing and personal experiments. It combines a visual habit grid with a chaos-pressure dashboard, evidence-based insights, predictors, N-of-1 experiments and an optional AI coach. Built with React + TypeScript + Tauri v2.

No telemetry, no cloud account: all data stays on the device and can be exported/imported as JSON.

## Features

### Grid & habits
- **Habit grid** with multi-click counts, per-day notes, monthly focus, monthly goals and drag-and-drop ordering.
- **Sub-habits ("mode doux")**: partial validation for difficult days so streaks survive.
- **Implementation intentions**: up to 3 cue → action plans per habit, surfaced when needed.
- **WOOP / MCII**: guided Wish–Outcome–Obstacle–Plan flow that feeds the if-then plan.
- **Contextual cues**, habit stacking, undo/redo, keyboard navigation, compact grid and print view.

### Chaos dashboard
- **Editable dimensions**: rename, add custom dimensions, hide/restore default ones; custom deletions clean linked content.
- **Principles & routines**: daily held/violated principles, typed events, if-then shields and step-by-step routines.
- **Transient events** (e.g. "Rejet amoureux"): one-off shocks whose pressure decays exponentially; half-life is learned from emotional check-ins with a documented prior fallback.
- **Reusable event memory**: previous events keep their label/impact and can be re-applied in one click.
- **Boosts**: one-shot relief actions with a 7-day effect, persisted locally and restored through backup/import.
- **Deletable principles**: removed principles and their routines stay deleted across restarts and imports; default examples are only seeded once on fresh installs.

### Emotional processing
- Event tracking with per-emotion intensities and daily quick check-ins.
- Exponential decay forecasts with literature priors and personal learned half-lives.
- Closure notes ("what did I learn?"), coping suggestions and therapist-friendly Markdown export.

### Insights & research tools
- **Real-data Insights**: exact rates, weekly trends, time-of-day patterns, reliable links with statistical guards, and transparent data-coverage reporting.
- **Success predictors**: habits/sub-habits whose completion raises a target habit's success rate.
- **Research Hub**:
  - habit formation curve (~66 repetitions, Lally) and weekly progress feedback;
  - evening phone ritual ("téléphone au bureau avant le coucher");
  - N-of-1 experiments with pre-registered criteria and automatic verdict;
  - private six-dimension control compass (non-diagnostic);
  - evidence library of 28 DOI-verified papers with their product application (`src/evidence.ts`).
- **Just-in-time nudges**: pinned predictors + daily state produce at most one timely micro-action (JITAI), with dismissal for the day.
- **Compassionate recovery**: after a missed day, a shame-free "never miss twice" prompt offers a soft validation.
- **SOS urge kit**: quick urge logging, trigger/emotion labels, volatile checklist, imaginal retraining and ACT prompts.
- **AI suggestions** (optional): uses your configured provider to propose priorities labelled with Behaviour Change Techniques (BCT, Michie taxonomy).

### Motivation & progress
- **Year Wrapped**: a 100% local annual recap — check-ins, active days, best streak, top habits, monthly rhythm, mood/energy averages, emotional events, boosts and highlights.
- Data-derived XP, levels, medals and personas (no stored points).
- Weekly boss, combos, resilience shields and SDT mapping on medal families (autonomy / competence / relatedness).
- N-of-1 experiments and automatic achievements.

### Reliability & data
- **Per-tab tutorials**: step-by-step help for every tab via the toolbar « Tutoriel » button or F1.
- Rolling local backups, checksums, storage diagnostics and JSON/CSV export/import.
- FNV-1a protected localStorage envelopes + filesystem backup.
- Dark mode, themes and reduced-motion support.

## Install

Download the latest desktop installers from [GitHub Releases](https://github.com/Hackin-Life-X/LifeTrack/releases) (`*-setup.exe` or `.msi`).

Local build (Windows):

```sh
npm install
npm run desktop    # Tauri dev mode
npm run package    # build .exe, NSIS setup and MSI under src-tauri/target/release/bundle/
```

Requirements: Node.js 22+, stable Rust toolchain, Tauri v2 prerequisites, Windows WebView2.

## Development

```sh
npm test           # Vitest + React Testing Library
npm run lint       # ESLint
npm run build      # TypeScript + Vite production build
```

After changing desktop app code, rebuild and reinstall the local desktop app before validating the UI. Release version sources: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `.release-please-manifest.json` — keep them aligned (R91).

See [CHANGELOG.md](CHANGELOG.md) for release history and [docs/specs/2026-12-31-product-research-papers.md](docs/specs/2026-12-31-product-research-papers.md) for the research basis.

## Tech Stack

| Layer | Technology |
|-------|------------|
| UI | React 19 + TypeScript + pure CSS |
| Build | Vite 8 |
| Desktop | Tauri v2 (Rust + Windows WebView2) |
| Storage | localStorage envelopes + checksum + filesystem backups |
| Tests | Vitest + Testing Library + jsdom |

## License
MIT

<!-- kuro-docs:start -->
## Project snapshot — auto-synced

- **Version** : `0.6.3` (`package.json`)
- **Stack** : React · Vite · TypeScript · Tauri
- **Commandes** : `npm test` · `npm run lint` · `npm run build` · `npm run dev` · `npm run package`
- **Docs** : [docs/README.md](docs/README.md) · [CHANGELOG.md](CHANGELOG.md)
- **Dernière release** : [`v0.6.3`](https://github.com/Hackin-Life-X/LifeTrack/releases/tag/v0.6.3) (2026-12-31)
- **Dernier changement** : fix(ci): permission contents:write pour publier la release + Pages legacy (2026-12-31)

<!-- kuro-docs:end -->
