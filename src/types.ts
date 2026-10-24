/**
 * An implementation intention: WHEN this cue happens, I do this micro-action.
 * Example: { cue: "je suis vidé le soir", action: "j'ouvre Work-doux 10 min" }.
 */
export interface IfThenPlan {
  cue: string;
  action: string;
}
/** Hard cap: 3 cue→action plans per habit — beyond that, none fire. */
export const MAX_IF_THEN = 3;
/** Max length per cue/action — a plan must fit on one line to fire fast. */
export const MAX_IF_THEN_TEXT = 80;

// A sub-habit ("sous-coche"): a small, concrete facet of a parent habit,
// e.g. Work → "working while depressed · 10 min". Embedded in the parent
// (not a top-level habit) so the grid, streaks and stats stay intact.
// Checking ≥1 sub marks the parent day as PARTIAL ("doux"); checking all
// subs (or the parent directly) marks it FULL.
export interface SubHabit {
  id: string;
  label: string; // short, concrete: "working while depressed · 10 min"
  order: number;
}
/** Hard cap: sub-coches are micro-facets, not a second habit list. */
export const MAX_SUB_HABITS = 6;
/** Hard cap: causes are triggers, not essays — 5 max, one line each. */
export const MAX_CAUSES = 5;
/** Max length per cause — a cause must fit on a network node chip. */
export const MAX_CAUSE_TEXT = 60;
/** Max label length — a sub-coche must fit on one grid row. */
export const MAX_SUB_HABIT_LABEL = 60;

export interface Habit {
  id: string;
  name: string;
  color: string; // pastel color for checked cells
  goal: number;
  createdAt: string;
  archived: boolean;
  order: number;
  category?: string; // optional grouping: 'health', 'work', 'personal', 'learning', 'finance'
  // Sub-habits: 0-6 embedded facets (see SubHabit). Checked per day via
  // CheckIn.subIds; see toggleSubCheck() in store.ts.
  subHabits?: SubHabit[];
  // Chaos linkage: if the user misses this habit for `thresholdDays` consecutive days,
  // it contributes `impact` percentage points to each linked chaos dimension.
  // `chaosLinks` is the canonical form (multiple zones allowed); `chaosDimension`
  // + `chaosImpact` are the legacy single-zone fields (read via getHabitChaosLinks).
  chaosLinks?: ChaosLink[];
  chaosImpact?: number;        // legacy: 0-100, percent added when triggered
  chaosDimension?: string;     // legacy: dimension id 'physical' | 'financial' | 'social' | 'structural' | 'spiritual' | 'emotional' | 'energy'
  chaosThresholdDays?: number; // consecutive missed days that triggers chaos (e.g. 2 for gym > 2)
  // Expected sessions per week (1-7, default 7 = daily). A 3×/week habit
  // must NOT heat chaos after 2 calendar days off — chaos counts MISSED
  // SESSIONS in a trailing window, not calendar days (cry-wolf guard).
  chaosPerWeek?: number;
  // Persistent personal records (recalculated from check-ins). Surviving a streak
  // break is the whole point — see computeStreakStats() in stats.ts.
  bestStreak?: number;        // longest completed-days run ever recorded
  bestStreakAt?: string;      // YYYY-MM-DD ending date of that best streak
  longestGap?: number;        // longest missed-days run ever recorded
  longestGapAt?: string;      // YYYY-MM-DD ending date of that gap
  totalCompleted?: number;    // lifetime count of completed check-ins
  // Habit stacking: if set, this habit is a "downstream" of the given parent.
  // Used to build routines like "after coffee → meditate". See computeStacks().
  stackParent?: string;       // id of the triggering habit, or undefined
  // When in the parent's flow: before the parent, after it, or with it.
  stackWhen?: 'before' | 'after' | 'with'; // defaults to 'after' when unset
  // Psychology: acquisition ('do') vs abstinence ('avoid'). When unset, the
  // deep engine falls back to a deterministic name heuristic — the explicit
  // value always wins (user override from Insights cards).
  intent?: 'do' | 'avoid';
  // Intentions: 0-5 short reminders of WHY this habit matters.
  // Displayed when checking in, to reinforce motivation.
  // "Start with Why" — Simon Sinek / BJ Fogg "Tiny Habits" motivation anchor.
  why?: string[];             // list of intention strings, max 5
  // Causes: 0-5 declared root causes ("stress", "ennui du soir", "وحدة"...).
  // WHY looks forward (motivation), CAUSES look backward (drivers). The
  // network map shows them per node and the AI coach reads them to tell
  // trigger-chains apart ("colère → clope" vs "pause → clope").
  causes?: string[];          // list of cause strings, max MAX_CAUSES
  // Implementation intentions ("si-alors"): 0-3 cue→action plans.
  // "Si [situation], alors [micro-action]" — Gollwitzer: linking a critical
  // cue to a concrete response roughly doubles follow-through vs bare goals.
  // Surfaced by the low-mood banner so the plan fires exactly when needed.
  ifThen?: IfThenPlan[];
  // Multi-click: when true (default), click increments count. When false, simple toggle on/off.
  multiClick?: boolean;
  // Monthly focus: YYYY-MM when this habit was set as focus of the month
  focusMonth?: string;
  // Unit of the monthly goal column ("Objectif" in the grid):
  //   'executions' (default) — sum of counts over the month (e.g. 20 workouts).
  //   'days'                 — days with at least one completed check-in.
  // 'days' + goal 1 = "au moins 1 jour par mois" (ex: no-fap : 1 jour réussi/mois),
  // which multi-click counts cannot express (3 clicks on one day ≠ 3 days).
  goalUnit?: 'days' | 'executions';
}

export interface CheckIn {
  date: string; // YYYY-MM-DD
  habitId: string;
  completed: boolean;
  notes?: string[]; // optional notes for this check-in (multiple per day)
  count?: number; // number of completions today (1 by default, up to goal)
  // Sub-habit validation ("doux" mode): ids of the parent habit's subHabits
  // done that day. `partial` is true when the day was validated through
  // sub-coches WITHOUT reaching a full check (some — but not all — subs).
  // Partial days keep `completed=true` so streaks survive bad days, but stay
  // distinguishable in stats (see countPartialDays() in store.ts).
  subIds?: string[];
  partial?: boolean;
  // Projects: optional link to a project/task this check-in contributed to,
  // so a habit click becomes evidence of a real deliverable (v0.6.0).
  projectId?: string;
  taskId?: string;
  // When the check-in was actually recorded (ISO timestamp). Enables the
  // hour-of-day analysis (checkTimes.ts): "when do I log my life?".
  checkedAt?: string;
}

/** True when this check-in is a "doux" (partial, sub-habit) validation. */
export function isPartialCheckIn(c: Pick<CheckIn, 'completed' | 'partial'>): boolean {
  return c.completed === true && c.partial === true;
}

export interface Note {
  id: string;
  habitId: string;
  content: string;
  createdAt: string;
  achievementCategory?: string; // when set, this note is an achievement in that category
}

// --- Chaos Tracker ---
/** Typed chaos event: what KIND of rupture heats a dimension.
 * 'violation' = principle not held (legacy default); 'rejection' = social
 * rejection (ghost, critique, exclusion); others = temptation, craving,
 * conflict, avoidance, overload, rumination, relapse. 'other' = fallback. */
export type ChaosEventKind =
  | 'violation'
  | 'rejection'
  | 'conflict'
  | 'temptation'
  | 'craving'
  | 'avoidance'
  | 'overload'
  | 'rumination'
  | 'relapse'
  | 'other';

/** Human labels for the chaos event picker (FR short). */
export const CHAOS_EVENT_KIND_LABELS: Record<ChaosEventKind, string> = {
  violation: 'Violation',
  rejection: 'Rejet',
  conflict: 'Conflit',
  temptation: 'Tentation',
  craving: 'Craving',
  avoidance: 'Évitement',
  overload: 'Surcharge',
  rumination: 'Rumination',
  relapse: 'Rechute',
  other: 'Autre',
};

export const CHAOS_EVENT_KINDS: ChaosEventKind[] = [
  'violation',
  'rejection',
  'conflict',
  'temptation',
  'craving',
  'avoidance',
  'overload',
  'rumination',
  'relapse',
  'other',
];

export interface ChaosTrigger {
  id: string;
  label: string;
  weight: number; // percentage points added when active (e.g. 50 = +50%)
  active: boolean; // day-state: true = tenu (held, no chaos), false = violé (heats chaos). Unchecked every morning.
  /** Event type for stats/reco. Optional for backward compat (missing = 'violation'). */
  kind?: ChaosEventKind;
  /** Shield for the moment of temptation: one implementation intention max. */
  ifThen?: IfThenPlan;
}

export interface ChaosDimension {
  id: string;
  name: string; // Social, Financial, Physical, Structural, Spiritual
  triggers: ChaosTrigger[];
}

export interface ChaosLink {
  dimension: string; // dimension id
  impact: number;    // 0-100, percent added when triggered
  /** Optional user note: WHY this habit destabilises that life dimension.
   * Surfaced in the Chaos dashboard so the reason is never forgotten. */
  cause?: string;
}

/** One-shot relief action linked to a chaos dimension — neither a habit
 * (recurring) nor a principle (daily guard). Example: "acheter une veste"
 * for self-esteem. Pending = reminder in the Chaos card; done = subtracts
 * `relief` points from the dimension for CHAOS_BOOST_RELIEF_DAYS, then fades. */
export interface ChaosBoost {
  id: string;
  dimensionId: string;
  label: string;
  relief: number; // 0-100, points subtracted while active
  createdAt: string; // ISO timestamp
  doneAt?: string; // YYYY-MM-DD when completed (absent = pending)
}

/** How long a completed boost relieves its dimension (flat, then fades). */
export const CHAOS_BOOST_RELIEF_DAYS = 7;

export interface RoutineStep {
  id: string;
  label: string;
  habitId?: string; // optional link to existing habit
  order: number;
}

export interface Routine {
  id: string;
  triggerId: string; // ChaosTrigger id this routine answers to
  name: string;
  steps: RoutineStep[];
  createdAt: string;
  /** 'depression-day' = protocole jour dépression (progression + reprise). */
  kind?: string;
  /** Persisted progress: done step ids + last update (resume where you left). */
  progress?: { doneStepIds: string[]; updatedAt: string };
}

// --- Achievements ---
// A category an achievement (tagged note) belongs to. Defaults reuse the seven
// chaos dimensions plus a dedicated 'Psychological' category.
export interface AchievementCategory {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

// --- Mantras ---

export interface MantraDomain {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface Mantra {
  id: string;
  text: string;
  domain: string;        // domain id, e.g. 'financial', 'life', 'health'
  createdAt: string;
  isDefault: boolean;     // true = built-in, false = user-created
}

export interface MantraSettings {
  morningEnabled: boolean;
  eveningEnabled: boolean;
  morningTime: string;    // HH:MM format, e.g. '08:00'
  eveningTime: string;    // HH:MM format, e.g. '20:00'
  showOnEntry: boolean;   // show daily mantra banner when opening the app
  lastMorningDate: string; // YYYY-MM-DD last time morning notification was shown
  lastEveningDate: string; // YYYY-MM-DD last time evening notification was shown
  lastEntryDate: string;   // YYYY-MM-DD last time the entry banner was shown
}

export interface SkillLink {
  habitId: string;
  xpPerCompletion: number; // XP gained per completion, e.g. 10
}

export interface Skill {
  id: string;
  name: string;
  description: string;
  emoji: string; // e.g. "🧠", "🧘", "🏃"
  color: string; // hex color for UI
  createdAt: string;
  links: SkillLink[];
  isDefault?: boolean; // true if built-in
}

// --- Capacities (sub-skills / micro-abilities) ---
// A Capacity is a measurable sub-ability that lives under a Skill and is
// trained by one or more linked habits. Example: under Skill "Mindfulness",
// a user could create Capacity "Pattern detection" (rating 1-10) and link
// it to the habit "Meditation". This solves the "impact of habits on the
// development of specific abilities" use case that pure XP/level cannot
// capture: XP is anonymous volume, ratings track perceived ability over time.
export interface Capacity {
  id: string;
  skillId: string;          // parent skill id
  name: string;             // e.g. "Pattern detection", "Thought noting"
  description: string;      // what does this capacity mean to you?
  unit: string;             // e.g. "1-10", "minutes", "count", "seconds"
  baseline: number;         // starting value (1-10 by default; user-defined scale)
  target: number;           // goal value to reach
  createdAt: string;
  isDefault?: boolean;
}

// One observation of a Capacity on a given day.
// Either a self-rating (rating) or a note (note) — both are optional but
// at least one is set on every observation so a log entry is never empty.
export interface CapacityRating {
  id: string;
  capacityId: string;       // which capacity
  date: string;             // YYYY-MM-DD
  rating?: number;          // numeric self-rating on the capacity's scale
  note?: string;            // free-form qualitative observation
  // Optional link to a habit that was completed on the same day, for context.
  // We don't enforce habit presence — the capacity can be rated on rest days.
  habitId?: string;
}

// --- N=1 Experiments ---
export interface Experiment {
  id: string;
  title: string;
  hypothesis: string;       // "If I meditate 20min every morning, my focus will improve"
  startDate: string;        // YYYY-MM-DD
  endDate: string;          // YYYY-MM-DD (or empty for ongoing)
  linkedHabits: string[];   // habit IDs being tested
  linkedMetrics: string[];  // 'mood' | capacity IDs
  status: 'active' | 'completed' | 'cancelled';
  conclusion: string;       // filled at completion
  createdAt: string;
  completedAt?: string;
}

// --- Urge Surfing ---
// Mindfulness technique: observe urges like waves, watch them peak,
// and let them pass without acting on them. Core of breaking bad habits.
export interface UrgeEntry {
  id: string;
  type: string;       // urge type id, e.g. 'craving', 'procrastination'
  intensity: number;  // 1-10, set at start
  startTime: string;  // ISO timestamp
  endTime?: string;   // ISO timestamp, set when urge passes
  outcome: 'surfed' | 'gave_in' | 'active';
  note?: string;      // free-form reflection
  trigger?: string;   // what triggered the urge
  counterHabits?: string[]; // habit IDs used as counter-measures
}

// --- Custom Urge Types ---
// Users can define their own urge categories with specific counter-habits.
export interface CustomUrgeType {
  id: string;
  name: string;
  emoji: string;       // e.g. "🎮", "💊", "🛒"
  color: string;       // hex color for UI
  defaultCounterHabits?: string[]; // habit IDs suggested as counter-measures
  // SOS kit: 0-5 free-text micro-steps shown in the Grid quick-SOS popover
  // (e.g. Coffee: "verre d'eau", "respirer 2 min", "attendre 10 min").
  // Volatile checklist — never creates habits, never touches stats/streaks.
  sosSteps?: string[];
  createdAt: string;
}
/** Hard cap: SOS steps are a micro-ritual, not a second habit list. */
export const MAX_SOS_STEPS = 5;
/** Max label length — a SOS step must fit on one checklist row. */
export const MAX_SOS_STEP_LABEL = 80;

// --- Correlation result (computed, not stored) ---
export interface CorrelationResult {
  metricA: string;          // label like "Meditation" or "Mood"
  metricB: string;
  coefficient: number;      // r (Pearson) or rho (Spearman), -1 to 1
  strength: 'strong' | 'moderate' | 'weak' | 'none';
  direction: 'positive' | 'negative';
  sampleSize: number;       // number of data points (pairwise-valid days)
  method: 'pearson' | 'spearman';
  pValue: number;           // two-tailed
  qValue: number;           // Benjamini–Hochberg FDR-adjusted (≤ pValue)
  significant: boolean;     // true when qValue < 0.05
  ciLow: number;            // 95% CI lower bound
  ciHigh: number;           // 95% CI upper bound
  requiredN: number;        // pairs needed to detect this effect at 80% power (∞ = unreliable)
  /** When > 0: X on day t is compared against Y on day t+lag (temporal lead). */
  lag?: number;
  /** When set: the correlation was computed only over weekdays or weekend days. */
  window?: 'weekday' | 'weekend';
  /** Grounding note explaining what a correlation of this shape may or may not mean. */
  caveat?: string;
  /** Unique comparison key used to dedupe same pair across windows. */
  pairKey?: string;
  /** Outlier-robust coefficient (10% tail-winsorized). Null when sample is too small. */
  winsorizedCoefficient?: number | null;
  /** Jackknife sign-stability 0..1: fraction of leave-one-out re-estimates keeping the sign. */
  stability?: number;
  /** True when the effect is fragile (unstable sign or winsorizing flips direction). */
  outlierDriven?: boolean;
  /** True when residuals are autocorrelated → p-values may be inflated (false signal). */
  autocorrelatedResiduals?: boolean;
  /** Coefficient recomputed after removing each series' linear time trend (shared-trend guard). Null when too few points. */
  detrendedCoefficient?: number | null;
  /** True when the raw link largely evaporates once both series are detrended → the "link" is mostly a shared calendar trend, not a day-to-day association. */
  trendDriven?: boolean;
  /** True when the link collapses once weekday/weekend strata are pooled → the association is mostly a weekend/weekday contrast. */
  weekdayConfounded?: boolean;
  /** Coefficient after controlling the strongest confounder (Mood or Énergie). Null when no confounder series was alignable. */
  partialCoefficient?: number | null;
  /** Label of the confounder controlled for the partial coefficient. */
  confounder?: 'Mood' | 'Énergie';
  /** True when the raw link collapses once the confounder is controlled. */
  confoundDriven?: boolean;
  /** Coefficient after controlling the lunar phase sinusoid (mood pairs). Null when not computable. */
  lunarCoefficient?: number | null;
  /** True when the mood link collapses once the lunar phase is controlled. */
  lunarDriven?: boolean;
  /** Max |r| attainable given the marginal frequencies (base-rate ceiling). Null for continuous×continuous. */
  maxR?: number | null;
  /** True when the coefficient sits near its attainable ceiling — weak-looking but already maximal. */
  atCeiling?: boolean;
  /** Reverse lag-1 coefficient (Y → X) used to test temporal direction. */
  reverseLagCoefficient?: number | null;
  /** p-value of the reverse lag-1 test. */
  reversePValue?: number;
  /** True when only the forward direction is significant → temporal order supported. */
  directionSupported?: boolean;
}

/** One cell of the full correlation matrix (heatmap). */
export interface CorrelationCell {
  row: string;              // metric label (row)
  col: string;              // metric label (column)
  coefficient: number | null; // null = not enough paired data
  sampleSize: number;
  significant: boolean;
  qValue: number;
  /** Coefficient on detrended residuals (shared-trend guard). Null when too few points. */
  detrendedCoefficient?: number | null;
  /** True when the cell's link evaporates after detrending. */
  trendDriven?: boolean;
  /** True when the cell's link collapses once weekday/weekend strata are pooled. */
  weekdayConfounded?: boolean;
  /** Max attainable |r| given the base rates (0 when uncomputable). */
  maxR?: number | null;
  /** True when the effect size is near the base-rate ceiling. */
  atCeiling?: boolean;
}

/** Full correlation analysis across windows and lags. */
export interface CorrelationAnalysis {
  sameDay: CorrelationResult[];          // contemporaneous, all days
  lag1: CorrelationResult[];             // X(t) → Y(t+1)
  lag2?: CorrelationResult[];            // X(t) → Y(t+2) — slower effects
  lag3?: CorrelationResult[];            // X(t) → Y(t+3)
  lag7?: CorrelationResult[];            // X(t) → Y(t+7) — weekly cycles
  weekday: CorrelationResult[];          // Mon–Fri only
  weekend: CorrelationResult[];          // Sat–Sun only
  matrix: CorrelationCell[];             // heatmap over all metric pairs
  matrixWeekday?: CorrelationCell[];     // heatmap restricted to weekdays
  matrixWeekend?: CorrelationCell[];     // heatmap restricted to weekends
  metrics: string[];                     // ordered metric labels (row/col headers)
  caveats: string[];                     // "corrélation ≠ causation" interpretive rules
}

// --- Journal (v0.4.0) ---
// A private reflection tool where the user writes freely and one of four
// AI personas (Coach / Sage / Psychologist / Strategist) reflects back.
export type JournalPersonality = 'coach' | 'sage' | 'psychologist' | 'strategist' | 'robert-greene' | 'huberman';

export interface JournalEntry {
  id: string;
  content: string;            // the user's free-form text
  personality: JournalPersonality; // which persona replied
  response: string;           // the persona's reflection (plain text / markdown)
  createdAt: string;          // ISO timestamp
  /** Optional id of the thread this entry belongs to (see JournalThread). */
  threadId?: string;
  /** Optional projects this entry is linked to (Savoir cross-linking). */
  projectIds?: string[];
  /** Optional protocols this entry is linked to (Knowledge base). */
  protocolIds?: string[];
  /** Optional habits this entry references (for AI + interactivity). */
  habitIds?: string[];
  /** True when the response was generated locally (no AI provider available). */
  local?: boolean;
}

/** A persistent discussion thread started from a prompt / question. */
export interface JournalThread {
  id: string;
  /** The question that opened the thread (the first prompt used). */
  question: string;
  /** Optional pattern id when the thread came from a pattern-track question. */
  patternId?: string;
  /** Optional pattern track step when started from a track question. */
  step?: number;
  /** Optional emoji/kind marker (e.g. the source prompt emoji). */
  emoji?: string;
  createdAt: string;
  updatedAt: string;
}

/** Progressive healing state of a single psychoanalysis pattern (persisted). */
export interface PatternTrack {
  patternId: string;
  /** Station of healing, 0..MAX_STEP (see patternProgress.STEPS). */
  step: number;
  /** Total number of distinct days re-written about. */
  seenCount: number;
  /** Local day (YYYY-MM-DD) it was last written about. */
  lastSeen: string;
  createdAt: string;
}

// --- Reflections (v0.5.2) ---
// The self-improvement loop. LifeTrack derives observations from the user's
// own data, poses a sharp open question, and stores the answer. Unless the
// answer is persisted, LifeTrack can't learn; everything here is persisted.
export type ReflectionKind =
  | 'stale-win'         // a past victory is fading
  | 'recurring-leak'    // a habit keeps being missed repeatedly
  | 'neglect'           // a habit is quietly ignored
  | 'pattern-progress'  // a psycho pattern is improving → keep going
  | 'repetition'        // the same temptation keeps repeating
  | 'recovery'          // a stack/dependency dropped and never resumed
  | 'momentum'          // several things moving → find the keystone
  | 'confidence';       // also doubtful: a newly strong habit can be deepened

/** A candidate open question produced by the engine (not yet persisted). */
export interface DetectedReflection {
  kind: ReflectionKind;
  title: string;          // the observation — what the data says
  question: string;       // the penetrating question posed to the user
  context: string;        // data grounding (short, human)
  habitIds: string[];
  /** Stable dedupe handle so the same observation isn't re-asked daily. */
  dedupeKey: string;
}

/** A persisted reflection: the question + the user's answer (the learning). */
export interface ReflectionEntry extends DetectedReflection {
  id: string;
  createdAt: string;
  status: 'open' | 'answered';
  answer?: string;
  /** When set, the question is hidden from the journal until this ISO date. */
  snoozedUntil?: string;
  /** How many distinct days this question has been surfaced (for rotation). */
  timesAsked?: number;
  /** ISO timestamp of the last time this question was surfaced. */
  lastAskedAt?: string;
}

/** One persisted exchange in the psychoanalysis chat (v0.6.4). */
export interface PsychoMessage {
  role: 'user' | 'assistant';
  content: string;
  /** Which theoretical frame answered (e.g. 'cognitive', 'jungian'). */
  frame: string;
  /** Optional pattern id the exchange is working on. */
  patternId?: string;
  createdAt: string;
}

// --- Challenges (v0.5.0) ---
// A persistent, adaptive challenge attached to a habit. Unlike the old static
// 30-day view, challenges are stored, can be customized (duration + daily goal)
// and the daily target is intelligently derived from the habit's recent history.
export interface Challenge {
  id: string;
  habitId: string;          // the habit being challenged
  name: string;             // display label, e.g. "30-day streak: Meditate"
  days: number;             // challenge duration in days (e.g. 14, 21, 30)
  dailyGoal: number;        // completions per day required to "count" (adaptive)
  startDate: string;        // YYYY-MM-DD
  status: 'active' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;     // ISO timestamp when completed
  // True when the dailyGoal was auto-suggested by the adaptive logic rather
  // than chosen manually — shown in the UI so the user knows it was tuned.
  adaptive?: boolean;
}

// --- Gamification (v0.5.0) ---
// A "persona" is the person you want to become (e.g. "Early riser", "Calm under
// pressure"). Progress is the average completion rate of the habits linked to
// this persona over the last 14 days — a visual, goal-oriented way to track
// becoming a specific version of yourself.
export interface Persona {
  id: string;
  name: string;
  emoji: string;
  description?: string;   // the version of you this persona represents
  habitIds: string[];     // habits that build this persona
  /** 'habit' = tied to habits (drop if they're deleted); 'reflective' = self-observation, survives with zero habits */
  kind?: 'habit' | 'reflective';
  createdAt: string;
}

// --- Levers (v0.5.0) ---
// "What works for me": a reusable record of an intervention and its observed
// effect (e.g. "Magnesium B2 le matin" → "+10 d'énergie"). Captured so a
// discovery is never forgotten and can be re-applied deliberately — and
// converted into a habit (with a WHY and an optional stack trigger).
export interface Lever {
  id: string;
  content: string;        // the action / intervention
  effect?: string;        // observed result ("+15 d'énergie")
  notes?: string;         // conditions or context
  createdAt: string;
}

// --- Supplements (v0.6.3) ---
// A Supplement is a substance taken on specific days (magnesium, vitamin D,
// caffeine…), distinct from a Habit: it has a DOSE and no monthly goal or
// streak — a "take" is not a performance. Intake is logged per day, and the
// module computes the observed effect on the daily scales (energy, mood,
// concentration): days WITH the supplement vs days WITHOUT it (Welch test).
export interface Supplement {
  id: string;
  name: string;           // "Magnésium B2"
  dose?: string;          // free text: "400 mg", "2 cuillères"…
  notes?: string;
  /**
   * Declared composition (multivitamins, greens powders…). Informational AND
   * analytical: the engine aggregates a component's intake days across every
   * product that contains it, so "magnesium" is measured from the union of the
   * multivitamin's days and any isolated magnesium product's days. While all
   * sources are taken together the components stay perfectly confounded — the
   * engine reports that honestly instead of inventing an attribution.
   */
  components?: SupplementComponent[];
  createdAt: string;      // ISO — start of the observation window
  archived: boolean;
}

/** One declared component of a composed product (multivitamin…). */
export interface SupplementComponent {
  name: string;           // "Magnésium" — matched case/accent-insensitively across products
  dose?: string;          // free text: "200 mg"
}

/** One intake record: the supplement was taken on `date` (at least once). */
export interface SupplementLog {
  id: string;
  supplementId: string;
  date: string;           // YYYY-MM-DD
  note?: string;
  createdAt: string;
}

// --- Projects (v0.6.0) ---
// A Project is a structured container of work attached to habits. Linking a
// habit (e.g. "coding") to one or many projects turns a generic click count
// into evidence of REAL deliverables — so skills stop being "detected from a
// large database" and become measured by your own outputs.
export interface Task {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
  completedAt?: string;
}

export interface Project {
  id: string;
  name: string;
  emoji?: string;
  description?: string;
  status: 'active' | 'done' | 'paused' | 'archived';
  deadline?: string;                  // YYYY-MM-DD
  habitIds: string[];                 // linked habits that push this project forward
  tasks: Task[];
  createdAt: string;
}

// --- Knowledge base & automated ingestion (v0.6.0) ---
// The knowledge library: curated behavioral / biohacking / research protocols
// (Huberman Lab, Modern Wisdom / Chris Williamson, PubMed…). Evidence levels
// are honest (RULE 81): an anecdote must never be presented as a fact.
export type EvidenceLevel = 'A' | 'B' | 'C';   // A=causal/peer-reviewed, B=protocol/expert, C=correlational/anecdote
export type ProtocolDomain =
  | 'sleep' | 'focus' | 'energy' | 'mood' | 'training'
  | 'nutrition' | 'stress' | 'social' | 'cognitive';

export interface Protocol {
  id: string;
  title: string;
  source: string;          // "Huberman Lab #42" | "Modern Wisdom #710" | "DOI 10.…"
  host?: string;           // 'Huberman' | 'Chris Williamson' | 'PubMed' | …
  claim: string;           // the actionable claim, in one sentence
  evidenceLevel: EvidenceLevel;
  mechanism?: string;      // dopamine, circadian, microbiota…
  domain: ProtocolDomain;
  protocol: string;        // exact dosage: "3×11 min de froid / semaine"
  metric?: string;         // what to measure: "énergie matinale 1-10"
  habitSuggestions?: string[]; // habit names to create
  keywords: string[];      // used to match the user's notes/habits
  citation?: string;       // verifiable reference
  risky?: boolean;         // mark for caution in UI
}

/** Raw material deposited by the user for automated ingestion. */
export interface IngestedSource {
  id: string;
  title: string;
  rawText: string;
  createdAt: string;
  ingested: boolean;
}

// --- Automated feeds (v0.6.1) ---
// Permanent, self-running ingestion: RSS/Atom feeds are fetched periodically,
// new items are extracted into structured protocols and merged into the local
// library — no pasting, no manual step, ever.
export interface FeedConfig {
  id: string;
  url: string;
  title: string;              // display label
  enabled: boolean;
  createdAt: string;
  lastFetchAt?: string;       // ISO timestamp of the last successful fetch
  lastGuids: string[];        // dedupe: guids already seen (capped)
}

export interface AppData {
  habits: Habit[];
  checkIns: CheckIn[];
  notes: Note[];
  chaosDimensions: ChaosDimension[];
  achievementCategories: AchievementCategory[];
  mantras: Mantra[];
  mantraSettings: MantraSettings;
  skills: Skill[];
  capacities: Capacity[];
  capacityRatings: CapacityRating[];
  moods: Record<string, string>; // date YYYY-MM-DD -> mood id
  energies?: Record<string, number>; // date YYYY-MM-DD -> energy 0-100 (precision %)
  concentrations?: Record<string, number>; // date YYYY-MM-DD -> focus/concentration 0-100 %
  depressions?: Record<string, number>; // date YYYY-MM-DD -> depression 0-100 % (high = bad)
  experiments: Experiment[];
  supplements?: Supplement[];
  supplementLogs?: SupplementLog[];
  urges: UrgeEntry[];
  customUrgeTypes: CustomUrgeType[];
  journalEntries: JournalEntry[];
  journalThreads?: JournalThread[];
  challenges: Challenge[];
  personas: Persona[];
  levers: Lever[];
  patternTracks?: PatternTrack[];
  reflections?: ReflectionEntry[];
  /** v0.6.4: persisted psychoanalysis chat — survives navigation (was volatile). */
  psychoHistory?: PsychoMessage[];
  dismissedRecs?: string[];      // recommendation keys the user set aside
  projects?: Project[];
  protocols?: Protocol[];
  ingestedSources?: IngestedSource[];
  feeds?: FeedConfig[];
  /** v0.6.5: imported Obsidian vault notes (free-form markdown) used for
   * qualitative themes and habit-context insights. */
  obsidianNotes?: ObsidianNote[];
  /** v0.7.0: dated missions — a goal bound to a window (fixed date or
   * astrological whole-sign transit) and tied to the user's habits. */
  missions?: Mission[];
  routines?: Routine[];
  /** One-shot relief actions per chaos dimension (pending reminders + 7-day relief). */
  chaosBoosts?: ChaosBoost[];
  // --- Emotional Processing (type of journaling) ---
  emotionalEvents?: EmotionalEvent[];
  emotionalChecks?: EmotionalCheck[];
  preferences: UserPreferences;
}

/** One imported Obsidian note — raw markdown, kept as-is (free-form). */
export interface ObsidianNote {
  id: string;
  /** File name in the vault, e.g. "2026-08-14.md". */
  fileName: string;
  /** Raw markdown content. */
  content: string;
  /** ISO timestamp of the import. */
  importedAt: string;
  /** Vault file mtime (epoch ms string) at last sync — enables incremental sync. */
  vaultModifiedAt?: string;
  /** True when the file no longer exists in the vault (mirror mode, never deleted). */
  vaultMissing?: boolean;
}

export const EMOTIONS_LIST = [
  'Colère', 'Tristesse', 'Peur', 'Honte', 'Humiliation', 'Culpabilité', 'Anxiété',
  'Dégoût', 'Jalousie', 'Solitude', 'Impuissance', 'Déception', 'Frustration',
  'Nostalgie', 'Rancœur', 'Méfiance', 'Vide',
] as const;
export type EmotionLabel = typeof EMOTIONS_LIST[number];

export interface EmotionalEvent {
  id: string;
  title: string;
  situation: string;
  emotions: EmotionLabel[];
  createdAt: string;
  notes?: string;
  archived?: boolean;
  /** Action plans generated from notes (e.g. "trouver un hobby" → steps). */
  plans?: EmotionalActionPlan[];
  /** Closure ritual ("qu'est-ce que ça m'a appris ?") written when archiving.
   * Meaning-making at closure predicts faster resolution (Pennebaker). */
  closureNote?: string;
}

export interface EmotionalPlanStep {
  id: string;
  label: string;
  done: boolean;
}

export interface EmotionalActionPlan {
  id: string;
  title: string;
  /** The note text this plan was generated from (traceability). */
  sourceNote?: string;
  steps: EmotionalPlanStep[];
  createdAt: string;
  /** Emotions this plan targets (per-emotion focus). Undefined/empty = global. */
  emotions?: string[];
}

export interface EmotionalCheck {
  id: string;
  eventId: string;
  date: string;
  intensity: number;
  note?: string;
  /** Per-emotion intensities (emotion label → 1-10). Absent on old checks. */
  intensities?: Record<string, number>;
  /** Emotions the daily note is about (per-emotion tagging). Undefined = global note. */
  noteEmotions?: string[];
  /** ISO timestamp of the check (for hour-of-day patterns). Auto-set on new checks. */
  createdAt?: string;
}

/** Clean a free-form emotion-tag list: trim, drop empties, dedupe, cap 6. */
export function cleanEmotionTags(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw) {
    if (typeof t !== 'string') continue;
    const v = t.trim();
    if (!v || v.length > 40 || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
    if (out.length >= 6) break;
  }
  return out.length > 0 ? out : undefined;
}

export type MissionWindowKind = 'fixed' | 'transit';

export interface MissionFixedWindow {
  kind: 'fixed';
  /** YYYY-MM-DD */
  startDate: string;
  /** YYYY-MM-DD (inclusive) */
  endDate: string;
}

export interface MissionTransitWindow {
  kind: 'transit';
  /** Transit body id (see astrology.ts TRANSIT_BODIES). */
  body: string;
  /** Sign index 0-11 — the window = the planet's stay inside this sign. */
  signIndex: number;
  /** Optional: filter by whole-sign house (needs natal chart). */
  house?: number;
  /** Resolved window start (YYYY-MM-DD). */
  startDate: string;
  /** Resolved window end (YYYY-MM-DD). */
  endDate: string;
}

export type MissionWindow = MissionFixedWindow | MissionTransitWindow;

export interface Mission {
  id: string;
  /** Short name, e.g. "Sport dans le Bélier". */
  name: string;
  /** Free-form objective the user wrote. */
  objective?: string;
  /** Habit ids tied to this mission. */
  habitIds: string[];
  window: MissionWindow;
  /** Numeric quota to reach within the window (e.g. 30 sessions). */
  quota?: number;
  /** Optional milestone date (YYYY-MM-DD) — e.g. retrograde start. */
  milestoneDate?: string;
  /** Optional milestone label. */
  milestoneLabel?: string;
  createdAt: string;
  /** True when archived (hidden from the active list). */
  archived?: boolean;
}

/** User preferences — survives reinstall via the standard backup chain. */
export interface UserPreferences {
  darkMode: boolean;
  theme: string; // CSS class or '' (default)
  // v0.4.0: AI provider selection. `auto` = cloud when an API key is set and
  // reachable, local Ollama otherwise.
  aiProvider?: 'auto' | 'openrouter' | 'deepseek' | 'ollama';
  aiModel?: string; // e.g. 'openai/gpt-4o-mini' on OpenRouter, '' = default
  aiApiKey?: string; // cloud API key (stored locally, never sent to any server except the chosen provider)
  // v0.5.2: daily "remember the past" system reminder.
  memoryReminderEnabled?: boolean;
  memoryReminderTime?: string; // "HH:MM"
  lastMemoryReminderDate?: string; // YYYY-MM-DD when it was last shown
  // Emotional check-in nudge: remind at 21:00 when an active event lacks today's check.
  emotionalCheckReminder?: boolean; // default true
  lastEmotionalReminderDate?: string; // YYYY-MM-DD when it was last shown
  // v0.6.0: knowledge pipeline preferences.
  knowledgeAutoSuggest?: boolean;  // auto-surface protocols matched to your data
  stickyMax?: number;              // max protocols pushed at once (anti-overwhelm, default 3)
  ingestAiEnabled?: boolean;       // allow the local AI to structure ingested sources
  knowledgeAutoAdopt?: boolean;    // opt-in: auto-adopt suggested protocols (create their habits) — default OFF
  // v0.6.1: permanent automated ingestion.
  autoIngestEnabled?: boolean;     // default true — feeds refresh by themselves
  autoIngestIntervalHours?: number; // default 6
  autostartEnabled?: boolean;      // launch LifeTrack at Windows logon
  // v0.6.2: zero-touch mission engine.
  missionAutoEnabled?: boolean;    // default true — auto-create missions on weak-domain transits
  // v0.7.0: audio feedback
  soundEnabled?: boolean;          // web audio chime feedback on check-in
  // v0.7.0: natal chart for whole-sign transit houses.
  birthDate?: string;              // YYYY-MM-DD
  // v0.7.0: read-only Obsidian vault auto-sync.
  obsidianVaultPath?: string;      // absolute vault path (read-only, never written)
  obsidianAutoSync?: boolean;      // auto-detect + sync the vault at startup
  obsidianExcludeFolders?: string; // comma-separated path prefixes to ignore (e.g. "Archive,Templates")
  obsidianMirrorDeletions?: boolean; // flag notes removed from the vault (never deletes LifeTrack copies)
  birthTime?: string;              // "HH:MM" (local time of birth)
  birthLat?: number;               // decimal degrees, north positive
  birthLon?: number;               // decimal degrees, east positive
  // v0.7.x: depression alert — trigger a visible warning when the day's
  // depression reading reaches this percentage (0 = alert off, default 70).
  depressionAlertThreshold?: number;
  // v0.7.x: compact grid — smaller cells/rows so 25-50 habits fit on screen.
  compactGrid?: boolean;
  // v0.7.x: auto-enable compact grid when the number of habits reaches
  // compactThreshold (default 30).
  autoCompact?: boolean;
  compactThreshold?: number;
  // v0.7.x: compact density level — 0 = standard compact, 1 = dense, 2 = ultra.
  compactLevel?: 0 | 1 | 2;
  // One-time repair flag: emotional data backfilled from file backups after
  // the v0.6.2 sanitize-drop incident. Set once, never cleared automatically.
  emotionalBackfillDone?: boolean;
  // Seeded wellbeing defaults (one-shot boot seeds, never re-seeded so user
  // deletions are respected).
  outingGuardSeeded?: boolean; // "Sortie sociale impromptue" principle on Structural
  depressionProtocolSeeded?: boolean; // "Protocole jour dépression" routine
  // Principles day-state: last YYYY-MM-DD the active flags were reset.
  lastPrincipleResetDay?: string;
  // Principles reminders (Windows toasts): morning shield recap + evening
  // repair nudge. Undefined = on. Times reuse the mantra notification times.
  principleMorningReminder?: boolean; // default true
  principleEveningReminder?: boolean; // default true
  lastPrincipleMorningDate?: string; // YYYY-MM-DD when shown
  lastPrincipleEveningDate?: string; // YYYY-MM-DD when shown
  // Ghost auto-archive: habits dead 45d+ and older than 60d are archived
  // automatically (restorable in 1 click). Default true.
  autoArchiveGhosts?: boolean;
  lastAutoArchiveDay?: string; // YYYY-MM-DD of last pass
  wellbeingNewSeen?: boolean; // discovery card dismissed (set when the user acknowledges the seeded features)
  // Grid learned order: undefined = auto (on with 12+ active habits),
  // true/false = explicit user choice (persisted, survives reinstall).
  gridAutoOrder?: boolean;
  // Minimal grid: hides banners (except storage + ménage) and cell
  // adornments (notes dots, counts, plan circles, risk halos).
  // Undefined = auto with 12+ active habits; explicit choice wins.
  gridMinimal?: boolean;
  // Urge SOS kits for built-in urge types (custom types store sosSteps
  // directly on CustomUrgeType). Key = urge type id, value = 0-5 labels.
  // Volatile checklist — never creates habits, never touches stats.
  urgeSosSteps?: Record<string, string[]>;
}