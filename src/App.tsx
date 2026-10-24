import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { Habit, Note, CheckIn, Mantra, UserPreferences } from './types';
import { isPartialCheckIn, MAX_SUB_HABITS, MAX_IF_THEN } from './types';
import { selfCompassionFor } from './selfCompassion';
import { dateKeyFromParts } from './dates';
import ViewTabs, { type ViewKey } from './components/ViewTabs';
import {
  getHabits,
  getArchivedHabits,
  getMonthCheckIns,
  getMonthCheckInRecords,
  computeMissedStreak,
  toggleCheckIn,
  toggleSubCheck,
  addSubHabit,
  deleteSubHabit,
  incrementCheckInCount,
  getCheckInCount,
  resetCheckInCount,
  decrementCheckInCount,
  getCheckInNotes,
  addCheckInNote,
  removeCheckInNote,
  getMonthCheckInNotes,
  subscribe,
  addHabit,
  updateHabit,
  archiveHabit,
  unarchiveHabit,
  getNotes,
  addNote,
  deleteNote,
  getAchievementCategories,
  tagNoteAchievement,
  exportAllData,
  flushSave,
  forceSaveNow,
  getStorageStatus,
  getLastStorageError,
  clearStorageError,
  getLastSaved,
  undoLastToggle,
  redoLastUndo,
  mergeImportedData,
  reorderHabits,
  linkHabitToParent as linkHabitToParentStore,
  unlinkHabitFromParent as unlinkHabitFromParentStore,
  getMantras,
  getMantraSettings,
  updateMantraSettings,
  restoreFromBackupIfNewer,
  attemptFileRecovery,
  diagnoseStorage,
  createUpgradeBackup,
  pruneOldBackups,
  seedWellbeingDefaults,
  getDepressionProtocol,
  toggleRoutineStep,
  resetRoutineProgress,
  routineProgress,
  MOODS,
  setMood,
  getMood,
  getMonthMoods,
  setEnergy,
  getEnergy,
  getMonthEnergies,
  setConcentration,
  getConcentration,
  getMonthConcentrations,
  setDepression,
  getDepression,
  getMonthDepressions,
  getPreferences,
  updatePreferences,
  getActiveChallenges,
  getFeeds,
  getProtocols,
  getIngestedSources,
  applyFeedIngest,
  getDismissedRecs,
  getObsidianNotes,
  getEmotionalEvents,
  getEmotionalChecks,
  getChaosDimensions,
  toggleChaosTrigger,
  autoArchiveGhosts,
} from './store';
import { computeStreakStats, computeCompletionRate, computeWeightedScore, trackingStart, monthlyGoalStreak, monthlyGoalHistory } from './stats';
import { Heatmap, Sparkline } from './Heatmap';
import { StacksView } from './StacksView';
import SkillsView from './SkillsView';
import { DraggableHabitRow } from './components/DraggableHabitRow';
import { CapacitiesSummary } from './components/CapacitiesSummary';
import { DragDropContext, Droppable } from '@hello-pangea/dnd';
import './App.css';
import ChaosView from './ChaosView';
import AchievementsView from './AchievementsView';
import PrinciplesView from './PrinciplesView';
import EmotionalProcessingView from './EmotionalProcessingView';
import MantraView from './MantraView';
import SettingsView from './SettingsView';
import ShortcutsHelp from './ShortcutsHelp';
import ExperimentsView from './ExperimentsView';
import SupplementsView from './SupplementsView';
import JournalView from './JournalView';
import UrgeSurfingView from './UrgeSurfingView';
import UrgeQuickSos from './components/UrgeQuickSos';
import ProjectsView from './ProjectsView';
import KnowledgeView from './KnowledgeView';
import ObsidianView from './ObsidianView';
import AstoView from './AstoView';
import { syncVault } from './vaultSync';
import CorrelationsView from './CorrelationsView';
import { playCompletionSound, playLevelUpSound } from './audio';
import OnboardingHelp from './OnboardingHelp';
// (Mood view removed — emotional state is tracked via the 'emotional' chaos dimension.)
import { generateInsights } from './recommendations';
import { computeCorrelationAnalysis } from './correlations';
import PsychoanalysisView from './PsychoanalysisView';
import LeversView from './LeversView';
import { computeXp, levelForXp, rankForLevel } from './gamification';
import Confetti from './Confetti';
import { getDailyEntryMantra, todayStr, shouldShowMantraNotification, markMantraNotificationShown, MANTRA_DOMAINS, sendSystemNotification } from './mantras';
import { buildMorningPrincipleBody, buildEveningPrincipleBody } from './principleReminders';
import { buildMemoryReminder, buildOnThisDay } from './memories';
import { runFeedCycle, pickFetcher, enrichWithAi } from './autoIngest';
import { runAutoAsto } from './astoEngine';
import { runAutoKnowledge } from './knowledgeEngine';
import { rotateRecommendations } from './recRotation';
import { orderHabitsByCheckTime, checkTimeByHabit, formatCheckTime } from './checkOrder';
import { generateDeepInsights, type DeepInsight } from './deepInsights';
import InsightsHubView from './InsightsHubView';
import GraphsView from './GraphsView';
import { topInsights } from './insights';

// Detected at module load (window is always present in browser and Tauri).
// In test environments this is false. Module-level constant is acceptable
// because window.__TAURI_INTERNALS__ is attached by Tauri before app code runs.
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getDayLetter(year: number, month: number, day: number): string {
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return letters[new Date(year, month, day).getDay()];
}

function parseDateStr(year: number, month: number, day: number): string {
  return dateKeyFromParts(year, month + 1, day);
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// --- AI Coach structured output (v0.3.4) ---
// Types + parser live in ./aiAnalysis.ts (shared with tests).

// --- Habit Categories ---
const DEFAULT_CATEGORIES = [
  { id: 'health', name: 'Health', color: '#10b981', emoji: '💪' },
  { id: 'work', name: 'Work', color: '#6366f1', emoji: '💼' },
  { id: 'personal', name: 'Personal', color: '#f59e0b', emoji: '🌟' },
  { id: 'learning', name: 'Learning', color: '#8b5cf6', emoji: '📚' },
  { id: 'mindfulness', name: 'Mindfulness', color: '#ec4899', emoji: '🧘' },
  { id: 'finance', name: 'Finance', color: '#14b8a6', emoji: '💰' },
];

  export default function App() {
  const now = new Date();
  // Per-instance guard so React StrictMode's double-mount (or HMR remounts)
  // doesn't permanently disable auto-restore. Was a module-level `let` before,
  // which meant the second mount would skip restore even if the first did
  // nothing — latent bug fixed here.
  const autoRestoreCheckedRef = useRef(false);
  const [habits, setHabits] = useState<Habit[]>([]);
  // Archived habits: loaded too, otherwise "Voir archivées" shows nothing
  // and an archived habit becomes unfindable (the No PMO trap).
  const [archivedHabits, setArchivedHabits] = useState<Habit[]>([]);
  const allHabits = useMemo(() => [...habits, ...archivedHabits], [habits, archivedHabits]);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [newHabitName, setNewHabitName] = useState('');
  const [showNewHabitInput, setShowNewHabitInput] = useState(false);
  // Per-habit chaos config (optional)
  const [newHabitChaosEnabled, setNewHabitChaosEnabled] = useState(false);
  const [newHabitChaosDimension, setNewHabitChaosDimension] = useState<string>('physical');
  const [newHabitChaosImpact, setNewHabitChaosImpact] = useState<number>(50);
  const [newHabitChaosThreshold, setNewHabitChaosThreshold] = useState<number>(2);
  const [newHabitChaosPerWeek, setNewHabitChaosPerWeek] = useState<number>(7);
  const [checkIns, setCheckIns] = useState<Map<string, Map<number, boolean>>>(new Map());
  // All check-ins across all months/habits — needed by the Statistics view to
  // compute lifetime streaks (best, longest gap, etc.).
  const [allCheckIns, setAllCheckIns] = useState<CheckIn[]>([]);
  const [darkMode, setDarkMode] = useState(() => {
    // v0.3.2: Read from preferences (survives reinstall), fall back to legacy localStorage
    const prefs = getPreferences();
    if (prefs.darkMode) return true;
    try { return localStorage.getItem('lifetrack-darkmode') === '1'; } catch { return false; }
  });
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNoteContent, setNewNoteContent] = useState('');
  const [newNoteCategory, setNewNoteCategory] = useState('');
  const [showNewNoteInput, setShowNewNoteInput] = useState(false);
  // Per-day check-in note popup
  const [notePopup, setNotePopup] = useState<{ habitId: string; date: string; habitName: string; notes: string[] } | null>(null);
  const [notePopupText, setNotePopupText] = useState('');
  // Map of dateKey -> note for the currently hovered/visible habit (lazy loaded)
  const [checkInNotes, setCheckInNotes] = useState<Map<string, string[]>>(new Map());
  // Monthly moods
  const [monthMoods, setMonthMoods] = useState<Map<number, string>>(new Map());
  // Monthly energy levels (%)
  const [monthEnergies, setMonthEnergies] = useState<Map<number, number>>(new Map());
  const [monthConcentrations, setMonthConcentrations] = useState<Map<number, number>>(new Map());
  const [monthDepressions, setMonthDepressions] = useState<Map<number, number>>(new Map());
  // Energy precision picker (slider + exact % input)
  const [energyPicker, setEnergyPicker] = useState<{ dateKey: string; label: string; value: number } | null>(null);
  const [energyPickerInput, setEnergyPickerInput] = useState('');
  // Concentration precision picker (slider + exact % input)
  const [concPicker, setConcPicker] = useState<{ dateKey: string; label: string; value: number } | null>(null);
  const [concPickerInput, setConcPickerInput] = useState('');
  const [depPicker, setDepPicker] = useState<{ dateKey: string; label: string; value: number } | null>(null);
  const [depPickerInput, setDepPickerInput] = useState('');
  const [depThreshold, setDepThreshold] = useState(() => getPreferences().depressionAlertThreshold ?? 70);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editingGoalValue, setEditingGoalValue] = useState('');
  const [editingChaosHabitId, setEditingChaosHabitId] = useState<string | null>(null);
  const [editChaosLinks, setEditChaosLinks] = useState<{ dimension: string; impact: number; cause?: string }[]>([{ dimension: 'physical', impact: 50 }]);
  const [editChaosThreshold, setEditChaosThreshold] = useState(2);
  const [editChaosPerWeek, setEditChaosPerWeek] = useState(7);
  // Stack parent picker (which habit triggers this one)
  const [editingStackParentId, setEditingStackParentId] = useState<string | null>(null);
  // Intentions editor (why you do this habit)
  const [editingWhyHabitId, setEditingWhyHabitId] = useState<string | null>(null);
  const [editWhyText, setEditWhyText] = useState('');
  // Implementation-intention drafts (si-alors) for the open intentions panel
  const [editIfThenCue, setEditIfThenCue] = useState('');
  const [editIfThenAction, setEditIfThenAction] = useState('');

  function handleIfThenAdd(habitId: string) {
    const cue = editIfThenCue.trim();
    const action = editIfThenAction.trim();
    if (!cue || !action) return;
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return;
    const current = habit.ifThen ?? [];
    if (current.length >= MAX_IF_THEN) return;
    updateHabit(habitId, { ifThen: [...current, { cue, action }] });
    setEditIfThenCue('');
    setEditIfThenAction('');
  }
  // Sub-habits ("sous-coches") expansion + editor
  const [expandedSubs, setExpandedSubs] = useState<string[]>([]);
  const [editingSubsHabitId, setEditingSubsHabitId] = useState<string | null>(null);
  const [newSubText, setNewSubText] = useState('');
  // Full CheckIn records per habit+month (partial/doux flags + subIds)
  const [monthRecords, setMonthRecords] = useState<Map<string, Map<number, CheckIn>>>(new Map());
  // v0.3.2: Toggle to display archived habits in the grid
  const [showArchived, setShowArchived] = useState(false);
  // Quick habit search (accent-insensitive) — filters grid rows live
  const [habitSearch, setHabitSearch] = useState('');
  const habitSearchRef = useRef<HTMLInputElement | null>(null);
  // Grid-first checking: the month table scrolls, so we land on TODAY.
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  // Grid triage filter: with dozens of habits the month table becomes a wall.
  // 'todo' = not checked today · 'focus' = focus of the month · 'streaks' =
  // series to protect (≥3j) · 'ghosts' = phantom habits (<25% + 45j old).
  // Auto-triage: 12+ active habits on the current month opens straight into
  // 'todo' (the wall is what causes "la flemme dès l'ouverture"). Small
  // datasets keep 'all' so existing tests/DnD order are untouched.
  const [gridFilter, setGridFilter] = useState<'all' | 'todo' | 'focus' | 'streaks' | 'ghosts'>('all');
  // Touched flag is STATE (not a ref): resetting to the raw default ('all')
  // must still re-render, otherwise the UI stays stuck on auto-triage.
  const [gridFilterTouched, setGridFilterTouched] = useState(false);
  const pickGridFilter = (id: typeof gridFilter) => {
    setGridFilterTouched(true);
    setGridFilter((cur) => (cur === id ? 'all' : id));
  };
  const resetGridFilter = () => {
    setGridFilterTouched(true);
    setGridFilter('all');
    setHabitSearch('');
  };
  // Undo toast for accidental archive
  const [undoArchive, setUndoArchive] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!undoArchive) return;
    const t = setTimeout(() => setUndoArchive(null), 8000);
    return () => clearTimeout(t);
  }, [undoArchive]);
  // Auto-triage is DERIVED (not an effect): a big list opens filtered,
  // never as a wall — until the user picks a filter themselves.
  // effectiveGridFilter is declared after isCurrentMonth (TDZ order matters).
  const [view, setView] = useState<ViewKey>('grid');
  const [savedMsg, setSavedMsg] = useState('');
  // Shortcuts help + toast
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Gamification: level-up celebration (confetti + toast)
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [levelUpLabel, setLevelUpLabel] = useState('');
  const lastLevelRef = useRef<number | null>(null);
  const levelUpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3000);
  };

  // --- Mantra state ---
  const [showMantraBanner, setShowMantraBanner] = useState(false);
  const [dailyEntryMantra, setDailyEntryMantra] = useState<Mantra | null>(null);
  const mantraBannerShownRef = useRef(false);

  // --- Startup: diagnose storage + auto-restore from backup if needed ---
  useEffect(() => {
    diagnoseStorage();
    try {
      const seeded = seedWellbeingDefaults();
      if (seeded.outingGuard || seeded.protocol) {
        // updatePreferences() inside the seed already notifies subscribers,
        // which reloads habits/grid — no synchronous setState needed here.
        console.log('🌱 Seeded wellbeing defaults (user-approved one-shot)');
      }
    } catch { /* best-effort: seeds must never block boot */ }
    const restored = restoreFromBackupIfNewer();
    if (restored) {
      console.log('✅ Auto-restored data from backup');
    }
    // Rebuild/reinstall safety net: if localStorage is empty but a JSON copy
    // exists on disk (Documents/Desktop/AppData), recover it. Retried a few
    // times in case the plugin bridges are still warming up at first boot.
    const tryRecovery = (attempt: number) => {
      attemptFileRecovery().then((recovered) => {
        if (recovered) {
          console.log('🛟 Recovered data from filesystem backup');
          setHabits(getHabits());
          setArchivedHabits(getArchivedHabits());
        } else if (attempt < 2) {
          setTimeout(() => tryRecovery(attempt + 1), 3000);
        }
      }).catch(() => { /* best-effort */ });
    };
    tryRecovery(0);
    // Prune upgrade snapshots EVERY boot (not only when creating): each is a
    // full ~2MB copy and they piled up to 10+ keys, choking localStorage
    // quota — which then silently failed ALL envelope writes. Deep file
    // history (23+ timestamped backups) makes 3 local snapshots plenty.
    try { pruneOldBackups(3); } catch { /* best-effort */ }
    // Create a pre-upgrade safety snapshot once per day (survives code updates).
    // Check for ANY backup with today's date prefix (keys include HH-MM suffix).
    const todayPrefix = `lifetrack-upgrade-backup-${new Date().toISOString().slice(0, 10)}`;
    const todayExists = typeof localStorage !== 'undefined'
      && (() => { for (let i = 0; i < localStorage.length; i++) { if (localStorage.key(i)?.startsWith(todayPrefix)) return true; } return false; })();
    if (!todayExists) {
      const backupKey = createUpgradeBackup();
      if (backupKey) {
        console.log(`🔒 Daily safety backup: ${backupKey}`);
        try { pruneOldBackups(3); } catch { /* best-effort */ }
      }
    }
  }, []);

  // Show daily mantra banner on entry (once per session / once per day)
  useEffect(() => {
    const t = setTimeout(() => {
      if (mantraBannerShownRef.current) return;

      const settings = getMantraSettings();
      if (settings.showOnEntry) {
        const today = todayStr();
        if (settings.lastEntryDate !== today) {
          const allMantras = getMantras();
          const entryMantra = getDailyEntryMantra(allMantras);
          if (entryMantra) {
            mantraBannerShownRef.current = true;
            setDailyEntryMantra(entryMantra);
            setShowMantraBanner(true);
            updateMantraSettings({ lastEntryDate: today });
          }
        }
      }
    }, 300);
    return () => clearTimeout(t);
  }, []);

  // Periodic check for morning/evening notification times (every 30s)
  useEffect(() => {
    const checkNotifications = () => {
      const settings = getMantraSettings();
      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      // Morning notification (independent from entry banner)
      if (shouldShowMantraNotification(settings, 'morning') && currentTime >= settings.morningTime) {
        const updated = markMantraNotificationShown(settings, 'morning');
        updateMantraSettings({ lastMorningDate: updated.lastMorningDate });
        const allMantras = getMantras();
        const entryMantra = getDailyEntryMantra(allMantras);
        if (entryMantra) {
          setDailyEntryMantra(entryMantra);
          setShowMantraBanner(true);
          // Also try system notification
          sendSystemNotification(
            `🌅 Morning Mantra — ${MANTRA_DOMAINS.find((d) => d.id === entryMantra.domain)?.name ?? ''}`,
            entryMantra.text,
          );
        }
      }

      // Evening notification
      if (shouldShowMantraNotification(settings, 'evening') && currentTime >= settings.eveningTime) {
        const updated = markMantraNotificationShown(settings, 'evening');
        updateMantraSettings({ lastEveningDate: updated.lastEveningDate });
        const allMantras = getMantras();
        const entryMantra = getDailyEntryMantra(allMantras);
        if (entryMantra) {
          setDailyEntryMantra(entryMantra);
          setShowMantraBanner(true);
          // Also try system notification
          sendSystemNotification(
            `🌙 Evening Mantra — ${MANTRA_DOMAINS.find((d) => d.id === entryMantra.domain)?.name ?? ''}`,
            entryMantra.text,
          );
        }
      }
    };

    // Check every 30 seconds
    checkNotifications();
    const interval = setInterval(checkNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Daily "remember the past" system reminder (memoryReminder settings).
  useEffect(() => {
    const checkMemoryReminder = () => {
      const prefs = getPreferences();
      if (!prefs.memoryReminderEnabled) return;
      const time = prefs.memoryReminderTime ?? '20:00';
      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = todayStr();
      if (prefs.lastMemoryReminderDate === today || currentTime < time) return;
      try {
        const d = exportAllData();
        const recol = buildOnThisDay(d.habits ?? [], d.checkIns ?? [], d.notes ?? [], d.journalEntries ?? [], now);
        const msg = buildMemoryReminder(recol, now);
        sendSystemNotification(msg.title, msg.body);
      } catch { /* ignore */ }
      updatePreferences({ lastMemoryReminderDate: today });
    };
    checkMemoryReminder();
    const id = setInterval(checkMemoryReminder, 30000);
    return () => clearInterval(id);
  }, []);

  // Periodically refresh the "last saved" display
  useEffect(() => {
    const updateMsg = () => {
      const ts = getLastSaved();
      if (ts === 0) {
        setSavedMsg('Not saved yet');
      } else {
        setSavedMsg(`Saved ${Math.round((Date.now() - ts) / 1000)}s ago`);
      }
    };
    updateMsg();
    const id = setInterval(updateMsg, 5000);
    return () => clearInterval(id);
  }, []);

  // Emotional check-in nudge: at 21:00+, once per day, if an active event
  // still lacks today's intensity check. Opt-out via preferences.
  useEffect(() => {
    const checkEmotionalNudge = () => {
      try {
        const prefs = getPreferences();
        if (prefs.emotionalCheckReminder === false) return;
        const now = new Date();
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const today = todayStr();
        if (prefs.lastEmotionalReminderDate === today || currentTime < '21:00') return;
        const pending = getEmotionalEvents().filter((e) => {
          if (e.archived) return false;
          return !getEmotionalChecks(e.id).some((c) => c.date === today);
        });
        if (pending.length === 0) return;
        const names = pending.slice(0, 2).map((e) => `« ${e.title} »`).join(', ');
        const more = pending.length > 2 ? ` (+${pending.length - 2})` : '';
        sendSystemNotification(
          '💭 Check-in émotionnel',
          `Pas encore de coche aujourd'hui pour ${names}${more} — 10 secondes pour l'intensité du jour ?`,
        );
      } catch { /* ignore */ }
      try { updatePreferences({ lastEmotionalReminderDate: todayStr() }); } catch { /* ignore */ }
    };
    checkEmotionalNudge();
    const id = setInterval(checkEmotionalNudge, 30000);
    return () => clearInterval(id);
  }, []);

  // Principles reminders: morning shield recap + evening repair nudge.
  // Same schedule as the mantra notifications (no extra time settings).
  useEffect(() => {
    const checkPrincipleReminders = () => {
      try {
        const prefs = getPreferences();
        const mantra = getMantraSettings();
        const morningTime = mantra.morningTime ?? '08:00';
        const eveningTime = mantra.eveningTime ?? '20:00';
        const now = new Date();
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const today = todayStr();
        const updates: Partial<UserPreferences> = {};

        if (currentTime >= morningTime) {
          if (prefs.principleMorningReminder !== false && prefs.lastPrincipleMorningDate !== today) {
            const items = getChaosDimensions().flatMap((d) =>
              (d.triggers ?? []).map((t) => ({ dimName: d.name, label: t.label, weight: t.weight, cue: t.ifThen?.cue, action: t.ifThen?.action })),
            );
            const body = buildMorningPrincipleBody(items);
            if (body) sendSystemNotification(`🛡️ Principes à tenir (${items.length})`, body);
          }
          updates.lastPrincipleMorningDate = today;
        }
        if (currentTime >= eveningTime) {
          if (prefs.principleEveningReminder !== false && prefs.lastPrincipleEveningDate !== today) {
            const violated = getChaosDimensions().flatMap((d) =>
              (d.triggers ?? []).filter((t) => !t.active).map((t) => ({ dimName: d.name, label: t.label, weight: t.weight })),
            );
            const body = buildEveningPrincipleBody(violated);
            if (body) sendSystemNotification(`🌙 Principes violés (${violated.length})`, body);
          }
          updates.lastPrincipleEveningDate = today;
        }
        if (Object.keys(updates).length > 0) updatePreferences(updates);
      } catch { /* ignore */ }
    };
    checkPrincipleReminders();
    const id = setInterval(checkPrincipleReminders, 30000);
    return () => clearInterval(id);
  }, []);

  // Ghost auto-archive: once a day, dead 45d+ habits are archived.
  // Never silent: a persistent banner names them with 1-click restore-all
  // and an opt-out (an 8s toast is not enough for a boot-time action).
  const [autoArchivedNow, setAutoArchivedNow] = useState<{ id: string; name: string }[] | null>(null);
  useEffect(() => {
    const run = () => {
      try {
        const done = autoArchiveGhosts();
        if (done.length > 0) {
          setAutoArchivedNow((prev) => {
            const known = new Set((prev ?? []).map((d) => d.id));
            const fresh = done.filter((d) => !known.has(d.id));
            return [...(prev ?? []), ...fresh];
          });
        }
      } catch { /* ignore */ }
    };
    run();
    const id = setInterval(run, 30000);
    return () => clearInterval(id);
  }, []);

  // Auto-check for backup recovery on startup (desktop only, fresh install)
  useEffect(() => {
    if (!isTauri || autoRestoreCheckedRef.current) return;
    autoRestoreCheckedRef.current = true;

    const check = async () => {
      try {
        const existing = getHabits().filter(h => !h.archived);
        if (existing.length > 0) return; // Already has data, skip auto-restore

        const { invoke } = await import('@tauri-apps/api/core');
        const backup = await invoke<string | null>('find_latest_backup');
        if (!backup) return;

        const parsed = JSON.parse(backup);
        if (!parsed?.habits?.length) return;

        // Auto-restore silently — no prompt. User opted in via "I want them at reinstall".
        const result = mergeImportedData(parsed);
        console.info(
          `[LifeTrack] Auto-restored from backup: ${result.habitsCreated} habits, ${result.checkInsRestored} check-ins, ${result.notesCreated} notes.`
        );
        if (result.habitsCreated > 0 || result.checkInsRestored > 0) {
          alert(
            `Backup restored automatically:\n` +
            `• ${result.habitsCreated} habits added\n` +
            `• ${result.checkInsRestored} check-ins restored\n` +
            `• ${result.notesCreated} notes restored`
          );
        }
      } catch (e) {
        console.error('auto-restore failed:', e);
      }
    };
    const t = setTimeout(check, 500);
    return () => clearTimeout(t);
  }, []);

  // Auto-backup to app data directory every 30 minutes (desktop only)
  useEffect(() => {
    if (!isTauri) return;

    const runBackup = async () => {
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const allData = exportAllData();
        // Never persist an effectively empty store over real backups: at boot
        // the store may not be hydrated yet, and a fresh profile legitimately
        // has nothing worth snapshotting.
        const hasContent = allData.habits.length > 0 || allData.checkIns.length > 0
          || (allData.emotionalEvents ?? []).length > 0 || (allData.journalEntries ?? []).length > 0
          || (allData.notes ?? []).length > 0;
        if (!hasContent) {
          console.debug('Auto-backup skipped: store effectively empty');
          return;
        }
        const path = await invoke<string>('auto_backup', { jsonData: JSON.stringify(allData, null, 2) });
        console.debug('Auto-backup saved to', path);
      } catch (e) {
        console.error('auto_backup failed:', e);
      }
    };
    // Run once on mount, then every 30 min
    runBackup();
    const id = setInterval(runBackup, 30 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  const [theme, setTheme] = useState(() => {
    const prefs = getPreferences();
    if (prefs.theme) return prefs.theme;
    try { return localStorage.getItem('lifetrack-theme') || ''; } catch { return ''; }
  });

  // Apply theme class to <html> for CSS variable overrides
  useEffect(() => {
    const classes = ['theme-ocean', 'theme-forest', 'theme-sunset', 'theme-rose', 'theme-mono', 'theme-midnight', 'theme-emerald', 'theme-bw', 'theme-graph'];
    document.documentElement.classList.remove(...classes);
    if (theme) document.documentElement.classList.add(theme);
    updatePreferences({ theme });
    try { localStorage.setItem('lifetrack-theme', theme); } catch { /* nop */ }
  }, [theme]);

  const themes = ['', 'theme-ocean', 'theme-forest', 'theme-sunset', 'theme-rose', 'theme-mono', 'theme-midnight', 'theme-emerald', 'theme-bw', 'theme-graph'];
  const themeLabels = ['Default', 'Ocean', 'Forest', 'Sunset', 'Rose', 'Mono', 'Midnight', 'Emerald', 'Noir & Blanc', 'Graphes'];
  function cycleTheme() {
    const idx = themes.indexOf(theme);
    setTheme(themes[(idx + 1) % themes.length]);
  }

  // Keyboard navigation state
  const [focusDay, setFocusDay] = useState(1);
  const [focusHabitIdx, setFocusHabitIdx] = useState(0);
  const [keyboardUsed, setKeyboardUsed] = useState(false);

  // Key that changes when month changes — used to reset focus via remount
  const gridKey = `${year}-${month}`;

  const daysInMonth = getDaysInMonth(year, month);
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const todayDay = today.getDate();

  // Auto-triage derived value: 12+ active habits on the current month open
  // straight into 'todo' (the full wall is what causes flemme on arrival).
  // Stops applying the moment the user touches a filter or searches.
  const autoTriageOn = !gridFilterTouched && gridFilter === 'all'
    && isCurrentMonth && habits.filter((h) => !h.archived).length >= 12;
  const effectiveGridFilter = autoTriageOn ? 'todo' : gridFilter;

  // Minimal grid: with 12+ actives the banners and cell adornments go away
  // (storage errors and the ménage cure stay). Explicit choice wins.
  const gridMinimalPref = getPreferences().gridMinimal;
  const gridMinimal = gridMinimalPref ?? habits.filter((h) => !h.archived).length >= 12;

  // Archived visibility: forced on when nothing is active (otherwise an
  // all-archived dataset renders an empty grid with no way back).
  const showArchivedEffective = showArchived || habits.length === 0;

  // Learned check order: rows sort by WHEN you usually check (median
  // checkedAt, 30d). Undefined pref = auto with 12+ actives; the toggle
  // below persists an explicit choice. Manual drag needs auto OFF.
  const gridAutoPref = getPreferences().gridAutoOrder;
  const gridAutoOn = gridAutoPref ?? habits.filter((h) => !h.archived).length >= 12;
  const checkTimeMap = useMemo(
    () => {
      try { return checkTimeByHabit(allHabits, allCheckIns, new Date()); }
      catch { return new Map<string, number>(); }
    },
    [allHabits, allCheckIns],
  );
  const orderedHabits = useMemo(
    () => {
      try { return gridAutoOn ? orderHabitsByCheckTime(allHabits, allCheckIns, new Date()) : allHabits; }
      catch { return allHabits; }
    },
    [allHabits, allCheckIns, gridAutoOn],
  );

  // Grid-first checking: open the month table scrolled on today's column
  // (not day 1). Manual scrollLeft on the container only — no page jump.
  useEffect(() => {
    if (view !== 'grid' || !isCurrentMonth) return;
    const t = setTimeout(() => {
      const el = gridScrollRef.current;
      if (!el) return;
      const todayCell = el.querySelector('th.col-day.today') as HTMLElement | null;
      if (!todayCell) return;
      el.scrollLeft = Math.max(0, todayCell.offsetLeft - el.clientWidth / 2);
    }, 60);
    return () => clearTimeout(t);
  }, [view, gridKey, isCurrentMonth]);

  // Global keyboard shortcuts (placed after daysInMonth is defined)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Don't intercept when typing in inputs
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        const entry = undoLastToggle();
        if (entry) showToast(`↩ Undo: ${entry.previousState ? 'restored' : 'removed'} check-in`);
        return;
      }
      if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        const entry = redoLastUndo();
        if (entry) showToast(`↪ Redo: ${entry.previousState ? 'restored' : 'removed'} check-in`);
        return;
      }

      // Keyboard follows the DISPLAYED order (auto-learned when enabled),
      // restricted to visible rows (hidden archived habits are skipped).
      const kbList = showArchivedEffective ? orderedHabits : orderedHabits.filter((hh) => !hh.archived);
      if (view !== 'grid' || kbList.length === 0) return;

      const habit = kbList[Math.min(focusHabitIdx, kbList.length - 1)];
      if (!habit) return;

      if (e.key === 'ArrowLeft') { e.preventDefault(); setKeyboardUsed(true); setFocusDay(Math.max(1, focusDay - 1)); }
      if (e.key === 'ArrowRight') { e.preventDefault(); setKeyboardUsed(true); setFocusDay(Math.min(daysInMonth, focusDay + 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setKeyboardUsed(true); setFocusHabitIdx(Math.max(0, focusHabitIdx - 1)); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setKeyboardUsed(true); setFocusHabitIdx(Math.min(kbList.length - 1, focusHabitIdx + 1)); }

      if (e.key === ' ') {
        e.preventDefault();
        setKeyboardUsed(true);
        const dateStr = parseDateStr(year, month, focusDay);
        if (habit.multiClick === false) {
          toggleCheckIn(habit.id, dateStr);
        } else if (e.ctrlKey || e.metaKey) {
          resetCheckInCount(habit.id, dateStr);
        } else if (e.shiftKey) {
          decrementCheckInCount(habit.id, dateStr);
        } else {
          incrementCheckInCount(habit.id, dateStr);
        }
      }

      if (e.key === 'n' && ctrl) {
        e.preventDefault();
        setShowNewHabitInput(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, orderedHabits, showArchivedEffective, focusDay, focusHabitIdx, year, month, daysInMonth]);

  // Global keyboard shortcuts (tab switching, save) — active in all views
  useEffect(() => {
    function onGlobalKey(e: KeyboardEvent) {
      const ctrl = e.ctrlKey || e.metaKey;
      // Tab switching: Ctrl+1..9 + Ctrl+0
      if (ctrl && e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        // NOTE: 'graphs' then 'supplements' are appended (not inserted) so Ctrl+1..9 mappings above never shift.
        const tabs: string[] = ['settings', 'grid', 'stats', 'stacks', 'skills', 'insights', 'chaos', 'principles', 'emotions', 'mantras', 'experiments', 'journal', 'achievements', 'urges', 'psycho', 'projects', 'knowledge', 'obsidian', 'asto', 'graphs', 'supplements'];
        const idx = e.key === '0' ? 0 : parseInt(e.key, 10);
        const viewKey = tabs[idx] as typeof view;
        if (viewKey) setView(viewKey);
      }
      // Ctrl+S: save indicator (already auto-saved, but gives user confidence)
      if (ctrl && e.key === 's') {
        e.preventDefault();
        flushSave();
        setSavedMsg('Saved just now');
      }
      // Alt+←/→: previous/next month; T: jump to today (grid months)
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); prevMonth(); }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); nextMonth(); }
      // Ctrl+F / Cmd+F: focus the habit search (grid)
      if (ctrl && (e.key === 'f' || e.key === 'F')) {
        const tag = (e.target as HTMLElement).tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          setView('grid');
          setTimeout(() => habitSearchRef.current?.focus(), 50);
        }
      }
      if ((e.key === 't' || e.key === 'T') && !ctrl && !e.metaKey) {
        const tag = (e.target as HTMLElement).tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && view === 'grid') {
          const now = new Date();
          setYear(now.getFullYear());
          setMonth(now.getMonth());
        }
      }
      // ?: Show shortcuts help
      if (e.key === '?' && !ctrl && !e.metaKey) {
        const tag = (e.target as HTMLElement).tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          setShowShortcuts(prev => !prev);
        }
      }
    }
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    // Persist to BOTH preferences (survives reinstall) and legacy localStorage
    updatePreferences({ darkMode });
    try { localStorage.setItem('lifetrack-darkmode', darkMode ? '1' : '0'); } catch { /* nop */ }
  }, [darkMode]);

  useEffect(() => {
    function update() {
      const h = getHabits();
      setHabits(h);
      const arch = getArchivedHabits();
      setArchivedHabits(arch);
      const ci = new Map<string, Map<number, boolean>>();
      const rec = new Map<string, Map<number, CheckIn>>();
      for (const habit of [...h, ...arch]) {
        ci.set(habit.id, getMonthCheckIns(habit.id, year, month));
        rec.set(habit.id, getMonthCheckInRecords(habit.id, year, month));
      }
      setCheckIns(ci);
      setMonthRecords(rec);
      setNotes(getNotes());
      // Refresh the lifetime check-in cache so Stats view shows fresh records.
      setAllCheckIns(exportAllData().checkIns);
      // Load per-day check-in notes for the current month (for note indicator dots).
      const noteMap = new Map<string, string[]>();
      for (const habit of [...h, ...arch]) {
        const habitNotes = getMonthCheckInNotes(habit.id, year, month);
        for (const [day, notes] of habitNotes) {
          const dateKey = parseDateStr(year, month, day);
          noteMap.set(`${habit.id}::${dateKey}`, notes);
        }
      }
      setCheckInNotes(noteMap);
      // Load moods for current month
      setMonthMoods(getMonthMoods(year, month));
      // Load energy levels for current month
      setMonthEnergies(getMonthEnergies(year, month));
      // Load concentration levels for current month
      setMonthConcentrations(getMonthConcentrations(year, month));
      // Load depression levels for current month
      setMonthDepressions(getMonthDepressions(year, month));
    }
    update();
    return subscribe(update);
  }, [year, month]);

  // --- Permanent automated ingestion loop (v0.6.1) ---
  // While LifeTrack runs, its curated feeds refresh by themselves on a schedule,
  // are re-structured by the local AI (best-effort), and enrich the knowledge
  // library — nothing to paste, nothing to click. Skipped in the test runner so
  // the suite never touches the network.
  useEffect(() => {
    if (import.meta.env?.MODE === 'test') return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const run = async () => {
      try {
        if (cancelled) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        const prefs = getPreferences();
        if (prefs.autoIngestEnabled === false) return;
        const feeds = getFeeds().filter((f) => f.enabled);
        if (feeds.length === 0) return;
        const fetcher = await pickFetcher();
        const outcome = await runFeedCycle(feeds, getProtocols(), getIngestedSources(), fetcher, new Date());
        if (cancelled) return;
        const { outcome: enriched } = await enrichWithAi(outcome, {
          enabled: prefs.ingestAiEnabled !== false,
          model: prefs.aiModel,
          provider: prefs.aiProvider,
          apiKey: prefs.aiApiKey,
        });
        if (!cancelled) applyFeedIngest(enriched);
        // Sky-driven asto goals: weak-domain transits become asto goals by themselves.
        if (!cancelled) runAutoAsto();
        // Zero-touch knowledge: adopt the top suggested protocols (create habits).
        if (!cancelled) runAutoKnowledge();
      } catch {
        // Best-effort: a failed feed must never break the app.
      }
    };

    run();
    const hours = Math.max(1, getPreferences().autoIngestIntervalHours ?? 6);
    timer = setInterval(run, hours * 60 * 60 * 1000);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, []);

  // --- Zero-touch Obsidian vault sync (READ-ONLY, v0.7.0) ---
  // Runs app-wide (not only when the Obsidian view is open): once at startup,
  // then every 10 minutes. Never writes to the vault; only LifeTrack's local
  // store receives copies of new/changed notes.
  useEffect(() => {
    if (import.meta.env?.MODE === 'test') return;
    let cancelled = false;
    const sync = async () => {
      try {
        const prefs = getPreferences();
        if (!prefs.obsidianAutoSync || !prefs.obsidianVaultPath) return;
        await syncVault(prefs.obsidianVaultPath, getObsidianNotes(), {
          exclude: prefs.obsidianExcludeFolders,
          mirrorDeletions: prefs.obsidianMirrorDeletions === true,
        });
      } catch {
        // Best-effort: a failed vault read must never break the app.
      }
    };
    const startup = setTimeout(sync, 5000);
    const interval = setInterval(sync, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearTimeout(startup);
      clearInterval(interval);
      void cancelled;
    };
  }, []);

  // --- Zero-touch knowledge engine: register Windows logon start by default ---
  // so the ingestion loop keeps running even when LifeTrack is not open.
  useEffect(() => {
    if (import.meta.env?.MODE === 'test') return;
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && getPreferences().autostartEnabled !== false) {
      void import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('set_autostart', { enabled: true }))
        .catch(() => { /* best-effort */ });
    }
  }, []);

  // --- Zero-touch mission engine: create weak-domain transit missions once ---
  // at startup, even when the feed loop is offline or disabled.
  useEffect(() => {
    if (import.meta.env?.MODE === 'test') return;
    runAutoAsto();
    runAutoKnowledge();
  }, []);

  // Gamification: detect level-ups on every store change and celebrate.
  useEffect(() => {
    const checkLevelUp = () => {
      const all = exportAllData();
      const xp = computeXp(all.habits, all.checkIns, all.notes, all.challenges).total;
      const level = levelForXp(xp);
      if (lastLevelRef.current === null) {
        lastLevelRef.current = level; // initialise without celebrating
        return;
      }
      if (level > lastLevelRef.current) {
        lastLevelRef.current = level;
        const rank = rankForLevel(level);
        setLevelUpLabel(`${rank.rankEmoji} Level ${level} — ${rank.rankName}`);
        setShowLevelUp(true);
        showToast(`🎉 Level up! You reached level ${level}`);
        playLevelUpSound(getPreferences().soundEnabled !== false);
        if (levelUpTimerRef.current) clearTimeout(levelUpTimerRef.current);
        levelUpTimerRef.current = setTimeout(() => setShowLevelUp(false), 3600);
      } else {
        lastLevelRef.current = level;
      }
    };
    checkLevelUp();
    return subscribe(checkLevelUp);
  }, []);

  function prevMonth() {
    if (month === 0) {
      setYear(year - 1);
      setMonth(11);
    } else {
      setMonth(month - 1);
    }
  }

  function nextMonth() {
    if (month === 11) {
      setYear(year + 1);
      setMonth(0);
    } else {
      setMonth(month + 1);
    }
  }

  function handleCellClick(habitId: string, day: number, isMultiClick: boolean = true, ctrlKey: boolean = false, shiftKey: boolean = false) {
    const dateStr = parseDateStr(year, month, day);
    const soundOn = getPreferences().soundEnabled !== false;
    if (!isMultiClick) {
      // Simple toggle mode: just on/off, no count
      toggleCheckIn(habitId, dateStr);
      playCompletionSound(soundOn);
      return;
    }
    if (ctrlKey) {
      resetCheckInCount(habitId, dateStr);
    } else if (shiftKey) {
      decrementCheckInCount(habitId, dateStr);
    } else {
      incrementCheckInCount(habitId, dateStr);
      playCompletionSound(soundOn);
    }
  }

  // Right-click on a day cell: open the note popup for that habit+day.
  function handleCellContextMenu(e: React.MouseEvent, habitId: string, habitName: string, day: number) {
    e.preventDefault();
    const dateStr = parseDateStr(year, month, day);
    const existingNotes = getCheckInNotes(habitId, dateStr);
    setNotePopup({ habitId, date: dateStr, habitName, notes: existingNotes });
    setNotePopupText('');
  }

  // Save the note from the popup.
  function handleNotePopupSave() {
    if (!notePopup) return;
    const trimmed = notePopupText.trim();
    if (trimmed) {
      addCheckInNote(notePopup.habitId, notePopup.date, trimmed);
    }
    // Refresh local cache
    const updated = getCheckInNotes(notePopup.habitId, notePopup.date);
    setCheckInNotes((prev) => {
      const next = new Map(prev);
      const key = `${notePopup.habitId}::${notePopup.date}`;
      if (updated.length > 0) next.set(key, updated);
      else next.delete(key);
      return next;
    });
    setNotePopup(prev => prev ? { ...prev, notes: updated } : null);
    setNotePopupText('');
  }

  // Close the note popup without saving.
  function handleNotePopupClose() {
    setNotePopup(null);
    setNotePopupText('');
  }

  function handleAddHabit() {
    if (newHabitName.trim()) {
      const chaosOpts = newHabitChaosEnabled
        ? {
            chaosDimension: newHabitChaosDimension,
            chaosImpact: newHabitChaosImpact,
            chaosThresholdDays: newHabitChaosThreshold,
            chaosPerWeek: newHabitChaosPerWeek,
          }
        : undefined;
      addHabit(newHabitName.trim(), chaosOpts);
      resetNewHabitForm();
    }
  }

  function resetNewHabitForm() {
    setNewHabitName('');
    setNewHabitChaosEnabled(false);
    setNewHabitChaosDimension('physical');
    setNewHabitChaosImpact(50);
    setNewHabitChaosThreshold(2);
    setNewHabitChaosPerWeek(7);
    setShowNewHabitInput(false);
  }

  function handleHabitNameSave(habitId: string, name: string) {
    if (name.trim()) {
      updateHabit(habitId, { name: name.trim() });
    }
    setEditingHabitId(null);
  }

  function openChaosEditor(habit: Habit) {
    setEditingChaosHabitId(habit.id);
    // Use ?? (nullish coalescing) to preserve empty string for "None"
    const existing = (Array.isArray(habit.chaosLinks) && habit.chaosLinks.length > 0)
      ? habit.chaosLinks
      : habit.chaosDimension
        ? [{ dimension: habit.chaosDimension, impact: habit.chaosImpact ?? 50 }]
        : [];
    setEditChaosLinks(existing.length > 0 ? existing : [{ dimension: 'physical', impact: 50 }]);
    setEditChaosThreshold(habit.chaosThresholdDays ?? 2);
    setEditChaosPerWeek(habit.chaosPerWeek ?? 7);
  }

  function saveChaosEditor() {
    if (editingChaosHabitId) {
      const links = editChaosLinks.filter((l) => l.dimension && l.impact > 0);
      if (links.length === 0) {
        // Fully unlink: clear all chaos fields
        updateHabit(editingChaosHabitId, {
          chaosLinks: undefined,
          chaosDimension: undefined,
          chaosImpact: undefined,
          chaosThresholdDays: undefined,
          chaosPerWeek: undefined,
        });
      } else {
        updateHabit(editingChaosHabitId, {
          chaosLinks: links,
          chaosThresholdDays: editChaosThreshold,
          chaosPerWeek: editChaosPerWeek,
        });
      }
      setEditingChaosHabitId(null);
    }
  }

  // Track new note content per keystroke, no intermediate state needed beyond newNoteContent
  function handleAddNote() {
    if (newNoteContent.trim()) {
      addNote(newNoteContent.trim(), newNoteCategory || undefined);
      setNewNoteContent('');
      setNewNoteCategory('');
      // Keep panel open so user can see the note they just added
    }
  }

  function handleDeleteNote(id: string) {
    deleteNote(id);
  }

  function handleGoalClick(habitId: string, currentGoal: number) {
    setEditingGoalId(habitId);
    setEditingGoalValue(String(currentGoal));
  }

  function handleGoalSave(habitId: string) {
    const parsed = parseInt(editingGoalValue, 10);
    if (!isNaN(parsed) && parsed >= 0) {
      updateHabit(habitId, { goal: parsed });
    }
    setEditingGoalId(null);
    setEditingGoalValue('');
  }

  // Trigger a file download in the browser by creating a temporary anchor element.
  function downloadBlob(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportJSON() {
    const allData = exportAllData();
    const json = JSON.stringify(allData, null, 2);
    // Try Tauri native save dialog first, fall back to browser download
    import('@tauri-apps/api/core').then(({ invoke }) =>
      invoke('export_file', { jsonData: json }).catch(() => {
        // Fallback: browser download
        downloadBlob(json, `lifetrack-export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
      })
    ).catch(() => {
      downloadBlob(json, `lifetrack-export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    });
  }

  function handleExportCSV() {
    const allData = exportAllData();
    const habitById = new Map(allData.habits.map((h) => [h.id, h]));
    // Per-habit lifetime stats (using the same persistent records)
    const lifetimeStats = new Map<string, {
      current: number; best: number; rate30: number; total: number;
    }>();
    const allCheckIns = allData.checkIns;
    const now = new Date();
    for (const habit of allData.habits) {
      const stats = computeStreakStats(habit, allCheckIns, now);
      const rate30 = computeCompletionRate(habit, allCheckIns, 30, now);
      lifetimeStats.set(habit.id, {
        current: stats.current,
        best: stats.best,
        rate30,
        total: stats.totalCompleted,
      });
    }

    const quote = (v: string) =>
      /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;

    const header = [
      'date',
      'habit',
      'habit_id',
      'completed',
      'current_streak_at_date',
      'best_streak_at_date',
      'completion_rate_30d',
      'total_completed',
      'chaos_dimension',
    ].join(',');

    const rows = allData.checkIns.map((ci) => {
      const habit = habitById.get(ci.habitId);
      const ls = lifetimeStats.get(ci.habitId);
      const cols = [
        quote(ci.date),
        quote(habit?.name ?? ci.habitId),
        quote(ci.habitId),
        ci.completed ? '1' : '0',
        ls ? String(ls.current) : '',
        ls ? String(ls.best) : '',
        ls ? String(ls.rate30) : '',
        ls ? String(ls.total) : '',
        quote(habit?.chaosDimension ?? ''),
      ];
      return cols.join(',');
    });
    const csv = [header, ...rows].join('\n');
    downloadBlob(csv, `lifetrack-export-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
  }

  function performBrowserImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const raw = evt.target?.result as string;
        try {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') {
            alert('Invalid file format.');
            return;
          }
          const result = mergeImportedData(parsed);
          alert(`Import successful: ${result.habitsCreated} habits added, ${result.checkInsRestored} check-ins restored.`);
        } catch {
          alert('Failed to parse the file.');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function handleImportJSON() {
    if (isTauri) {
      import('@tauri-apps/api/core').then(({ invoke }) =>
        invoke<string>('import_file').then((raw) => {
          try {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
              alert('Invalid file format.');
              return;
            }
            const result = mergeImportedData(parsed);
            alert(`Import successful: ${result.habitsCreated} habits added, ${result.checkInsRestored} check-ins restored.`);
          } catch {
            alert('Failed to parse the file.');
          }
        }).catch((e) => {
          if (e !== 'Cancelled') alert('Import failed: ' + e);
        })
      ).catch(() => {
        performBrowserImport();
      });
    } else {
      performBrowserImport();
    }
  }

  // --- Streak & Statistics helpers ---
//
// Stats are computed from the persistent, persisted `bestStreak` / `longestGap`
// fields on each Habit (kept up-to-date by store.recalculateHabitRecords()).
// That avoids re-scanning every check-in on every render. We still call
// computeStreakStats() to derive the rolling-window rates (7d / 30d / …)
// and the weighted score.

  // Compute stats for all habits: current/best streak, longest gap, completion
  // rates for 7/30/90/365-day windows, and a weighted score.
  // Habits that act as stack PARENTS (some other habit hangs off them)
  const stackParentIds = useMemo(() => new Set(habits.map((h) => h.stackParent).filter(Boolean) as string[]), [habits]);

  // Self-compassion breaks (Neff): habits missed ≥2 days get kindness, not
  // a punishing ring. computeMissedStreak reads the live store; `habits` is
  // a fresh array on every store notification so this stays reactive.
  const compassionBreaks = useMemo(() => {
    const now = new Date();
    return habits
      .filter((h) => !h.archived)
      .map((h) => ({ habit: h, missed: computeMissedStreak(h, now) }))
      .filter((x) => x.missed >= 2)
      .sort((a, b) => b.missed - a.missed)
      .slice(0, 3)
      .map((x) => ({ habit: x.habit, missed: x.missed, brk: selfCompassionFor(x.habit.name, x.missed)! }));
  }, [habits]);

  // Low-mood doux mode: today's depression ≥ threshold → suggest the gentle
  // path (expand subs) and surface the si-alors plans exactly when needed.
  const lowMoodDoux = useMemo(() => {
    if (!isCurrentMonth) return null;
    const dep = monthDepressions.get(todayDay);
    if (dep === undefined || dep < (depThreshold ?? 70)) return null;
    const withSubs = habits.filter((h) => !h.archived && (h.subHabits?.length ?? 0) > 0);
    const ifThens: { habitName: string; cue: string; action: string }[] = [];
    for (const h of habits) {
      if (h.archived) continue;
      for (const p of h.ifThen ?? []) ifThens.push({ habitName: h.name, cue: p.cue, action: p.action });
    }
    return { dep, withSubs, ifThens: ifThens.slice(0, 4) };
  }, [monthDepressions, todayDay, isCurrentMonth, depThreshold, habits]);

  // habitId → set of ISO dates completed in the last 14 days (sparklines + recovery flag)
  const last14DoneByHabit = useMemo(() => {
    const m = new Map<string, Set<string>>();
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const dd = new Date(today);
      dd.setDate(dd.getDate() - i);
      const iso = `${dd.getFullYear()}-${pad(dd.getMonth() + 1)}-${pad(dd.getDate())}`;
      for (const ci of allCheckIns) {
        if (ci.date !== iso || !ci.completed) continue;
        let s = m.get(ci.habitId);
        if (!s) { s = new Set(); m.set(ci.habitId, s); }
        s.add(iso);
      }
    }
    return m;
  }, [allCheckIns]);

  const habitStats = useMemo(() => {    const now = new Date();
    return habits.map((habit) => {
      // Prefer the persisted record (kept in sync by store) to stay consistent
      // with what gets shown after a reload. Fall back to a live compute when
      // the record hasn't been written yet (shouldn't happen in practice).
      const stats = computeStreakStats(habit, allCheckIns, now);
      const current = stats.current;
      const longest = stats.best;
      const longestGap = stats.longestGap;
      const totalChecks = stats.totalCompleted;

      const completion7d = computeCompletionRate(habit, allCheckIns, 7, now);
      const completion30d = computeCompletionRate(habit, allCheckIns, 30, now);
      const completion90d = computeCompletionRate(habit, allCheckIns, 90, now);
      const completion365d = computeCompletionRate(habit, allCheckIns, 365, now);
      const score = computeWeightedScore(habit, allCheckIns, now);
      // Consecutive months with the monthly goal met (goal column streak).
      const monthlyStreak = monthlyGoalStreak(habit, allCheckIns, now);
      // Last 6 months at a glance (✅ met / ❌ raté / · non suivi) for the 🌙 tooltip.
      const monthlyHistory = monthlyGoalHistory(habit, allCheckIns, 6, now);
      // Days since tracking started (for reliability indicator)
      const start = trackingStart(habit, allCheckIns);
      const trackingDays = start
        ? Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86400000))
        : 0;

      return {
        habitId: habit.id,
        habitName: habit.name,
        habitColor: habit.color,
        currentStreak: current,
        longestStreak: longest,
        longestGap,
        totalChecks,
        completion7d,
        completion30d,
        completion90d,
        completion365d,
        score,
        trackingDays,
        monthlyStreak,
        monthlyHistory,
      };
    });
  }, [habits, allCheckIns]);

  // --- Drag and drop (habit reordering) ---
  // We pass DropResult through @hello-pangea/dnd's onDragEnd. If the user drops
  // outside any droppable (e.g. dragging onto the bottom-bar), destination is
  // null — we ignore that.
  function handleDragEnd(result: { source: { index: number }; destination?: { index: number } | null }) {
    if (!result.destination) return;
    // Filtered view: dnd indexes refer to the filtered subset, the store works
    // on the full visible list — reordering here would corrupt the order.
    if (habitSearch.trim()) { console.warn('[drag] ignoré pendant la recherche'); return; }
    if (effectiveGridFilter !== 'all') {
      showToast('Réordonne en vue complète (✕ Voir tout) — sinon l’ordre serait corrompu');
      return;
    }
    // Diagnostic: log to help chase the "1-2 lines off" report
    console.log('[drag] source', result.source.index, '→ dest', result.destination.index);
    // hello-pangea gives dest as post-removal index; reorderHabits handles that.
    reorderHabits(result.source.index, result.destination.index);
  }

  // Days headers with letters (+ weekend flag for rhythm shading)
  const dayHeaders: { day: number; letter: string; weekend: boolean }[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month, d).getDay();
    dayHeaders.push({ day: d, letter: getDayLetter(year, month, d), weekend: dow === 0 || dow === 6 });
  }

  // Compact grid effective state (auto-compact + densité)
  const compactPrefs = getPreferences();
  const activeHabitsCount = habits.filter((h) => !h.archived).length;
  const autoCompactOn = compactPrefs.autoCompact !== false && activeHabitsCount >= (compactPrefs.compactThreshold ?? 30);
  const effectiveCompact = compactPrefs.compactGrid === true || autoCompactOn;
  const densityCls = compactPrefs.compactLevel === 1 ? ' compact-density-1' : compactPrefs.compactLevel === 2 ? ' compact-density-2' : '';

  // --- Deep analysis hoisted to App level so the Grid can render the plans ---
  const deepInsights = useMemo((): DeepInsight[] => {
    try {
      const allData = exportAllData();
      return generateDeepInsights(habits, allCheckIns, allData.moods ?? {}, allData.energies ?? {}, new Date(), getProtocols());
    } catch { return []; }
  }, [habits, allCheckIns]);

  // Habits à l'arrêt (ménage + filtre Fantômes): fantômes du deep engine
  // (<25% + 45j) + dormantes 21j+ sans coche (même sans lignes de suivi).
  const stalledIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of deepInsights) {
      if (c.id.startsWith('archivecand|')) s.add(c.id.split('|')[1]);
    }
    const nowD = new Date();
    for (const h of habits) {
      if (h.archived || s.has(h.id)) continue;
      try { if (computeMissedStreak(h, nowD) >= 21) s.add(h.id); } catch { /* ignore */ }
    }
    return s;
  }, [habits, deepInsights]);

  // habitId → planned dates with kind ('go' action / 'risk' vigilance)
  const planDatesByHabit = useMemo(() => {
    const m = new Map<string, Map<string, 'go' | 'risk'>>();
    for (const c of deepInsights) {
      if (!c.plan || c.plan.dates.length === 0) continue;
      const hid = c.id.split('|')[1];
      if (!hid) continue;
      const set = m.get(hid) ?? new Map<string, 'go' | 'risk'>();
      const kind = c.plan.kind ?? 'go';
      for (const d of c.plan.dates) set.set(d, kind);
      m.set(hid, set);
    }
    return m;
  }, [deepInsights]);
  const plannedThisMonth = useMemo(() => {
    let n = 0;
    const mm = `${year}-${String(month + 1).padStart(2, '0')}`;
    for (const set of planDatesByHabit.values()) for (const d of set.keys()) if (d.startsWith(mm)) n++;
    return n;
  }, [planDatesByHabit, year, month]);

  // THE visible grid rows: learned order, then archived/search/triage
  // filters — one place, so keyboard, DnD indexes and rendering agree.
  // The order is ALIVE: in todo mode, today's checked habits sink dimmed
  // to the bottom (routine order on top). Nothing is ever hidden.
  const visibleHabits = useMemo(() => {
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list = orderedHabits
      .filter((habit) => {
        if (!habit.archived) return true;
        if (showArchivedEffective) return true;
        if (!habitSearch.trim()) return false;
        return norm(habit.name).includes(norm(habitSearch));
      })
      .filter((habit) => {
        if (!habitSearch.trim()) return true;
        return norm(habit.name).includes(norm(habitSearch)) || norm(habit.category ?? '').includes(norm(habitSearch));
      })
      .filter((habit) => {
        if (effectiveGridFilter === 'all' || effectiveGridFilter === 'todo') return true;
        if (effectiveGridFilter === 'focus') {
          const nd = new Date();
          const ck = `${nd.getFullYear()}-${String(nd.getMonth() + 1).padStart(2, '0')}`;
          return habit.focusMonth === ck;
        }
        if (effectiveGridFilter === 'streaks') {
          return (habitStats.find((s) => s.habitId === habit.id)?.currentStreak ?? 0) >= 3;
        }
        if (effectiveGridFilter === 'ghosts') {
          return stalledIds.has(habit.id);
        }
        return true;
      });
    if (effectiveGridFilter === 'todo' && isCurrentMonth) {
      const doneToday = (id: string) => (checkIns.get(id)?.get(todayDay) ? 1 : 0);
      list.sort((a, b) => doneToday(a.id) - doneToday(b.id));
    }
    return list;
  }, [orderedHabits, showArchivedEffective, habitSearch, effectiveGridFilter, isCurrentMonth, checkIns, todayDay, habitStats, stalledIds]);

  // --- ONE directive: the single highest-leverage action for TODAY ---
  const todayDirective = useMemo((): { icon: string; text: string } | null => {
    const t = new Date().toISOString().slice(0, 10);
    // 0. Vigilance day today? → arm the coping plan (abstinence habits).
    for (const c of deepInsights) {
      if (!c.plan || c.plan.kind !== 'risk') continue;
      const hid = c.id.split('|')[1];
      if (!hid || !c.plan.dates.includes(t)) continue;
      const name = habits.find((h) => h.id === hid)?.name ?? 'ton habitude';
      const cue = c.plan.ifThen ?? '';
      return { icon: '🛡️', text: `Aujourd'hui est un jour à risque pour « ${name} ». ${cue}` };
    }
    // 1. A planned day for today? → check it.
    for (const c of deepInsights) {
      if (!c.plan) continue;
      const hid = c.id.split('|')[1];
      if (!hid || !c.plan.dates.includes(t)) continue;
      const name = habits.find((h) => h.id === hid)?.name ?? 'ton habitude';
      return { icon: '🎯', text: `Aujourd'hui = jour planifié : coche « ${name} ». C'est LE geste du plan.` };
    }
    // 2. Streak at risk? → its mitigation.
    const risk = deepInsights.find((c) => c.id.startsWith('streakrisk'));
    if (risk) return { icon: risk.icon, text: risk.body.split('. ').slice(0, 2).join('.') + '.' };
    // 3. Interference? → avoid the cannibal pair today.
    const inter = deepInsights.find((c) => c.id.startsWith('cannibal'));
    if (inter) return { icon: inter.icon, text: inter.title.replace('Interférence : ', '') + ' — décale la seconde aujourd\'hui.' };
    return null;
  }, [deepInsights, habits]);

  return (
    <div className="app">
      {showLevelUp && <Confetti message={levelUpLabel} />}
      {undoArchive && (
        <div className="undo-toast" role="status">
          <span>« {undoArchive.name} » archivée</span>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              updateHabit(undoArchive.id, { archived: false });
              setUndoArchive(null);
            }}
          >
            ↺ Annuler
          </button>
        </div>
      )}
      {/* Skip link for keyboard users */}
      <a href="#main-content" className="skip-link">Skip to main content</a>
      {/* Navbar — minimal */}
      <nav className="navbar" aria-label="Main navigation">
        <span className="logo">
          <svg className="logo-icon" width="28" height="28" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Outer ring — represents the cycle of habit formation */}
            <circle cx="24" cy="24" r="21" stroke="url(#logoRing)" strokeWidth="3" fill="none" opacity="0.5" />
            {/* Inner circle — the daily commitment */}
            <circle cx="24" cy="24" r="14" stroke="url(#logoInner)" strokeWidth="2" fill="none" />
            {/* Ascending path — progress, growth, streak building */}
            <path d="M10 30 L17 22 L21 25 L27 15 L31 18 L37 8" stroke="url(#logoLine)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Checkmark — completion, satisfaction */}
            <circle cx="24" cy="24" r="5" fill="url(#logoDot)" />
            <defs>
              <linearGradient id="logoRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
              <linearGradient id="logoInner" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#7c3aed" />
              </linearGradient>
              <linearGradient id="logoLine" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
              <radialGradient id="logoDot" cx="0.4" cy="0.35">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#f59e0b" />
              </radialGradient>
            </defs>
          </svg>
          <span className="logo-text">
            <span className="logo-life">Life</span><span className="logo-track">Track</span>
          </span>
        </span>
        <div className="nav-actions">
          <button className="btn-icon" onClick={cycleTheme} title={`Theme: ${themeLabels[themes.indexOf(theme)]}`} aria-label={`Current theme: ${themeLabels[themes.indexOf(theme)]}. Click to switch.`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
          <div className="export-dropdown">
            <button className="btn-icon" title="Export data" aria-label="Export or restore data">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
            </button>
            <div className="export-menu">
              <button className="export-item" onClick={handleExportJSON}>Export JSON</button>
              <button className="export-item" onClick={handleExportCSV}>Export CSV</button>
              <div className="export-sep"></div>
              <button className="export-item" onClick={handleImportJSON}>Import JSON</button>
              <button className="export-item" onClick={() => {
                import('@tauri-apps/api/core').then(({ invoke }) =>
                  invoke<string | null>('find_latest_backup').then((backup) => {
                    if (!backup) { alert('No backup found.'); return; }
                    const parsed = JSON.parse(backup);
                    const habitCount = parsed?.habits?.length || 0;
                    const checkinCount = parsed?.checkIns?.length || 0;
                    if (!habitCount) { alert('Backup is empty.'); return; }
                    if (!window.confirm(`Restore ${habitCount} habits + ${checkinCount} check-ins from backup?\n\nExisting habits with the same name will be merged, not duplicated.`)) return;
                    const result = mergeImportedData(parsed);
                    alert(`Restore successful: ${result.habitsCreated} habits added, ${result.checkInsRestored} check-ins restored.`);
                  }).catch((e) => alert('Restore failed: ' + e))
                ).catch((e) => alert('Restore failed: ' + e));
              }}>Restore from Backup</button>
            </div>
          </div>
          <button className="btn-icon" onClick={() => setShowOnboarding(true)} title="How to use LifeTrack" aria-label="Open tutorial">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </button>
          <button className="btn-icon" onClick={() => setDarkMode(!darkMode)} title="Toggle dark mode" aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
            </svg>
          </button>
        </div>
      </nav>

      {/* Toolbar: month selector + tabs */}
      <div className="toolbar" id="main-content">
        <div className="month-selector">
          <button className="month-arrow" onClick={prevMonth} title="Previous month" aria-label="Previous month">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <span className="month-label" aria-live="polite">{MONTH_NAMES[month]}, {year}</span>
          <button className="month-arrow" onClick={nextMonth} title="Next month" aria-label="Next month">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
        <ViewTabs view={view} onView={setView} />
      </div>

      <div className="view-scroll">
      {view === 'grid' ? (
        <div className="grid-area" key={gridKey} onClick={() => setKeyboardUsed(false)}>
          {habits.length === 0 && archivedHabits.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">Aucune habitude</p>
              <p className="empty-hint">Clique ci-dessous ou presse <kbd>Ctrl+N</kbd> pour créer ta première habitude.</p>
              <div className="empty-suggestions">
                <button className="btn btn-sm btn-ghost" onClick={() => addHabit('Méditation')}>+ Méditation</button>
                <button className="btn btn-sm btn-ghost" onClick={() => addHabit('Sport')}>+ Sport</button>
                <button className="btn btn-sm btn-ghost" onClick={() => addHabit('Lecture')}>+ Lecture</button>
              </div>
              <p className="empty-hint" style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
                Astuce : essaie le thème <strong>Noir & Blanc</strong> dans Réglages → Apparence.
              </p>
            </div>
          ) : (
            <>
              {(() => {
                // ONE header row (was two + hint spans): counts, search, triage
                // pills — zero-count pills hidden — check-all, display toggles.
                const nowD = new Date();
                const curKey = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}`;
                const stalledCount = stalledIds.size;
                const streakCount = habitStats.filter((s) => s.currentStreak >= 3).length;
                const todoCount = isCurrentMonth
                  ? habits.filter((h) => !h.archived && !(checkIns.get(h.id)?.get(todayDay))).length
                  : 0;
                const focusCount = habits.filter((h) => !h.archived && h.focusMonth === curKey).length;
                const a = habits.filter((h) => !h.archived).length;
                const b = archivedHabits.length;
                const pill = (id: typeof gridFilter, label: string, n?: number, title?: string) => (
                  <button
                    key={id}
                    className={`btn btn-sm ${effectiveGridFilter === id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => pickGridFilter(id)}
                    title={title ?? label}
                    aria-pressed={effectiveGridFilter === id}
                  >
                    {label}{typeof n === 'number' ? ` (${n})` : ''}
                  </button>
                );
                return (
                  <div className="grid-toolbar">
                    <span className="grid-toolbar-info">
                      {`${a} active${a > 1 ? 's' : ''} · ${b} archivée${b > 1 ? 's' : ''}`}
                    </span>
                    {!gridMinimal && plannedThisMonth > 0 && (
                      <span className="grid-plan-banner" title="Jours planifiés par ton plan d'objectif (voir Insights)">
                        🎯 {plannedThisMonth} jour{plannedThisMonth > 1 ? 's' : ''} planifié{plannedThisMonth > 1 ? 's' : ''}
                      </span>
                    )}
                    <input
                      ref={habitSearchRef}
                      className="habit-search"
                      type="search"
                      value={habitSearch}
                      onChange={(e) => setHabitSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') { setHabitSearch(''); (e.target as HTMLInputElement).blur(); }
                        e.stopPropagation();
                      }}
                      placeholder="🔎 Rechercher…"
                      aria-label="Rechercher une habitude"
                    />
                    {habitSearch.trim() && (
                      <span className="grid-search-count">
                        {habits.filter((h) => (showArchived || !h.archived)
                          && (() => { const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return n(h.name).includes(n(habitSearch)) || n(h.category ?? '').includes(n(habitSearch)); })()).length} trouvée(s)
                      </span>
                    )}
                    {pill('todo', '☑ À cocher', isCurrentMonth ? todoCount : undefined, isCurrentMonth ? 'Habitudes non cochées aujourd’hui (Espace = cocher, flèches = naviguer)' : 'Reviens sur le mois en cours pour voir le reste à cocher')}
                    {focusCount > 0 && pill('focus', '🎯 Focus', focusCount, 'Focus du mois')}
                    {streakCount > 0 && pill('streaks', '🔥 Séries', streakCount, 'Séries ≥ 3 jours à protéger')}
                    {stalledCount > 0 && pill('ghosts', '📦 À l’arrêt', stalledCount, 'Habitudes à l’arrêt (< 25% sur 30j, ou 21j+ sans coche) : à archiver ou réduire')}
                    <button
                      className={`btn btn-sm ${gridAutoOn ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => {
                        const next = !gridAutoOn;
                        updatePreferences({ gridAutoOrder: next });
                        showToast(next ? '⇅ Auto-ordre ON : la grille apprend ton ordre de coche' : '⇅ Auto-ordre OFF : ordre manuel (drag & drop)');
                      }}
                      title={gridAutoOn ? 'Auto-ordre actif : les lignes suivent ton heure habituelle de coche. Cliquer pour repasser en manuel.' : 'Ordre manuel. Cliquer pour que la grille apprenne ton ordre de coche.'}
                      aria-pressed={gridAutoOn}
                    >
                      ⇅ Auto-ordre
                    </button>
                    <button
                      className={`btn btn-sm ${gridMinimal ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => {
                        const next = !gridMinimal;
                        updatePreferences({ gridMinimal: next });
                        showToast(next ? '✨ Épuré ON : que l’essentiel, le reste est masqué' : '✨ Épuré OFF : tout réaffiché (bannières, pastilles, compteurs)');
                      }}
                      title={gridMinimal ? 'Mode épuré actif : bannières et décorations masquées. Cliquer pour tout réafficher.' : 'Afficher la grille complète. Cliquer pour le mode épuré (bannières et décorations masquées).'}
                      aria-pressed={gridMinimal}
                    >
                      ✨ Épuré
                    </button>
                    {isCurrentMonth && todoCount > 0 && (
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          for (const h of habits) {
                            if (h.archived) continue;
                            if (checkIns.get(h.id)?.get(todayDay)) continue;
                            handleCellClick(h.id, todayDay, h.multiClick !== false);
                          }
                          showToast(`✓ ${todoCount} habitudes cochées`);
                        }}
                        title="Cocher d’un coup tout le reste d’aujourd’hui"
                      >
                        Tout cocher ✓
                      </button>
                    )}
                    {effectiveGridFilter !== 'all' && (
                      <button className="btn btn-sm btn-ghost" onClick={resetGridFilter} title="Revenir à la grille complète">
                        ✕ Voir tout
                      </button>
                    )}
                    {autoTriageOn && (
                      <span className="grid-toolbar-info" title="Avec 12+ habitudes, la grille s'ouvre sur le reste à cocher au lieu du mur complet">
                        ✨ auto
                      </span>
                    )}
                    <button
                      className={`btn btn-sm ${effectiveCompact ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => updatePreferences({ compactGrid: !getPreferences().compactGrid })}
                      title={effectiveCompact ? (autoCompactOn && !compactPrefs.compactGrid ? `Grille compacte : auto (≥${compactPrefs.compactThreshold ?? 30} habitudes) — cliquer pour forcer` : 'Grille compacte : oui — cliquer pour revenir en densité normale') : 'Grille compacte : non — cellules resserrées pour voir plus d\u2019habitudes'}
                      aria-pressed={effectiveCompact}
                    >
                      ⚡ Compact
                    </button>
                    <UrgeQuickSos onGoToUrges={() => setView('urges')} />
                {habits.length > 0 && (
                <button
                  className={`btn btn-sm ${showArchivedEffective ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setShowArchived((v) => !v)}
                  title="Afficher ou masquer les habitudes archivées"
                >
                  {showArchivedEffective ? 'Masquer archivées' : 'Voir archivées'}
                </button>
                )}
                  </div>
                );
              })()}
              {autoArchivedNow && autoArchivedNow.length > 0 && (
                <div className="grid-banner auto-archive-banner" role="status" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="doux-banner-icon">📦</span>
                  <div className="doux-banner-text" style={{ flex: '1 1 220px' }}>
                    <strong>{autoArchivedNow.length} archivée{autoArchivedNow.length > 1 ? 's' : ''} auto — inactives depuis 45j+.</strong>
                    <span> {autoArchivedNow.slice(0, 3).map((d) => `« ${d.name} »`).join(' · ')}{autoArchivedNow.length > 3 ? ` · +${autoArchivedNow.length - 3}` : ''}</span>
                  </div>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      for (const d of autoArchivedNow) {
                        try { unarchiveHabit(d.id); } catch { /* ignore */ }
                      }
                      setAutoArchivedNow(null);
                      showToast('↩ Habitudes restaurées');
                    }}
                    title="Restaurer toutes les habitudes archivées automatiquement"
                  >
                    Tout restaurer
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      updatePreferences({ autoArchiveGhosts: false });
                      setAutoArchivedNow(null);
                      showToast('Archivage auto désactivé (Réglages → Grid pour le réactiver)');
                    }}
                    title="Ne plus archiver automatiquement (modifiable dans Réglages → Grid)"
                  >
                    Ne plus auto-archiver
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => setAutoArchivedNow(null)}
                    title="Garder archivées et masquer"
                    aria-label="Masquer le bandeau"
                  >
                    ✕
                  </button>
                </div>
              )}
              {(() => {
                // Grand ménage: 20+ habits = the list itself causes flemme.
                // stalledIds = ghosts (<25% + 45j) + dormant 21j+ sans coche.
                // 1-click archive per item, undoable via the toast.
                const activeCount = habits.filter((h) => !h.archived).length;
                if (activeCount < 12) return null;
                const nowD = new Date();
                const missedOf = (h: Habit): number => {
                  try { return computeMissedStreak(h, nowD); } catch { return 0; }
                };
                const items: { habit: Habit; stat: string }[] = [];
                for (const id of stalledIds) {
                  const h = habits.find((x) => x.id === id && !x.archived);
                  if (!h) continue;
                  const card = deepInsights.find((c) => c.id === `archivecand|${id}`);
                  const stat = card?.stat ?? `${missedOf(h)}j sans coche`;
                  items.push({ habit: h, stat });
                  if (items.length >= 6) break;
                }
                const shown = items.slice(0, 3);
                if (shown.length === 0) return null;
                return (
                  <div className="grid-banner" role="status" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="doux-banner-icon">📦</span>
                    <div className="doux-banner-text" style={{ flex: '1 1 220px' }}>
                      <strong>Grand ménage : {items.length} habitude{items.length > 1 ? 's' : ''} à l'arrêt.</strong>
                      <span> {activeCount} actives, c'est trop pour un quotidien — archive ce qui ne prend plus, la liste redevient un moteur.</span>
                    </div>
                    {shown.map(({ habit, stat }) => (
                      <span key={habit.id} style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '0.25rem 0.4rem' }}>
                        <span title={stat} style={{ fontSize: '0.82rem', fontWeight: 600 }}>{habit.name}</span>
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            archiveHabit(habit.id);
                            setUndoArchive({ id: habit.id, name: habit.name });
                          }}
                          title={`Archiver « ${habit.name} » (${stat}) — annulable`}
                        >
                          Archiver
                        </button>
                      </span>
                    ))}
                  </div>
                );
              })()}
              {(() => {
                // Discovery card, collapsed to one line: the seed runs silently
                // at boot, but a permanent 3-line banner is visual noise.
                // Shown until explicitly acknowledged (persisted pref).
                // Hidden in minimal mode.
                if (gridMinimal) return null;
                let prefs: { outingGuardSeeded?: boolean; depressionProtocolSeeded?: boolean; wellbeingNewSeen?: boolean };
                try { prefs = getPreferences(); } catch { return null; }
                if ((!prefs.outingGuardSeeded && !prefs.depressionProtocolSeeded) || prefs.wellbeingNewSeen) return null;
                return (
                  <details className="grid-banner discovery-banner" role="status">
                    <summary className="doux-banner-text" style={{ cursor: 'pointer' }}>
                      <strong>🌱 Nouveautés installées</strong>
                      <span> — garde-fou sorties + protocole dépression (détails ici)</span>
                    </summary>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.82rem' }}>Garde-fou « sorties impromptues » (Chaos → Structurel → Principes) + protocole jour dépression en 6 phases.</span>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => setView('principles')}
                        title="Voir les principes et le protocole"
                      >
                        Voir
                      </button>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => updatePreferences({ wellbeingNewSeen: true })}
                        title="Ne plus afficher"
                      >
                        OK, compris
                      </button>
                    </div>
                  </details>
                );
              })()}
              {(() => {
                const storageErr = getLastStorageError();
                if (!storageErr) return null;
                return (
                  <div className="grid-banner storage-banner" role="alert">
                    <span className="storage-banner-icon">⚠️</span>
                    <div className="doux-banner-text">
                      <strong>Sauvegarde locale en échec.</strong>
                      <span> {storageErr.message}</span>
                    </div>
                    <button className="btn btn-sm btn-primary" onClick={handleExportJSON} title="Télécharger toutes tes données en JSON maintenant">
                      Exporter JSON
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => { clearStorageError(); forceSaveNow(); }}
                      title="Réessayer la sauvegarde locale"
                    >
                      Réessayer
                    </button>
                  </div>
                );
              })()}
              {!gridMinimal && lowMoodDoux && (
                <div className="grid-banner doux-banner" role="status">
                  <span className="doux-banner-icon">🌗</span>
                  <div className="doux-banner-text">
                    <strong>Dépression à {lowMoodDoux.dep}% aujourd'hui — mode doux suggéré.</strong>
                    <span> Pas d'héroïsme : une sous-coche vaut mieux qu'un zéro. Tes plans prévus pour ces jours-là :</span>
                    {lowMoodDoux.ifThens.length > 0 ? (
                      <ul className="doux-ifthen-list">
                        {lowMoodDoux.ifThens.map((p, i) => (
                          <li key={i}><em>Si {p.cue}</em> → <strong>{p.action}</strong> <span className="doux-ifthen-habit">({p.habitName})</span></li>
                        ))}
                      </ul>
                    ) : (
                      <span> Ajoute un plan « si-alors » à une habitude (bouton ⓘ → Si… alors…) pour les jours comme celui-ci.</span>
                    )}
                    {(() => {
                      const proto = getDepressionProtocol();
                      if (!proto) return null;
                      const prog = routineProgress(proto);
                      const steps = [...proto.steps].sort((a, b) => a.order - b.order);
                      const doneSet = new Set(proto.progress?.doneStepIds ?? []);
                      return (
                        <div className="doux-protocol">
                          <div className="doux-protocol-head">
                            <strong>🌧️ {proto.name} — {prog.done}/{prog.total}</strong>
                            {prog.done > 0 && prog.next && (
                              <span className="doux-protocol-resume">▶ Reprendre : phase {steps.findIndex((s) => s.id === prog.next!.id) + 1} — {prog.next.label.split('—')[0].trim()}</span>
                            )}
                            {!prog.next && prog.total > 0 && <span className="doux-protocol-done">✓ Journée protocole terminée — repose-toi, c'est mérité.</span>}
                            {prog.done > 0 && (
                              <button
                                className="btn btn-sm btn-ghost"
                                onClick={() => resetRoutineProgress(proto.id)}
                                title="Tout décocher et recommencer le protocole"
                              >
                                Recommencer
                              </button>
                            )}
                          </div>
                          <ul className="doux-protocol-steps">
                            {steps.map((s, idx) => (
                              <li key={s.id} className={doneSet.has(s.id) ? 'is-done' : (prog.next?.id === s.id ? 'is-next' : '')}>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={doneSet.has(s.id)}
                                    onChange={() => toggleRoutineStep(proto.id, s.id)}
                                  />
                                  <span className="doux-protocol-num">{idx + 1}</span>
                                  <span className="doux-protocol-label">{s.label}</span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })()}
                  </div>
                  {lowMoodDoux.withSubs.length > 0 && (
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => setExpandedSubs((prev) => [...new Set([...prev, ...lowMoodDoux.withSubs.map((h) => h.id)])])}
                      title="Déplier toutes les sous-coches pour cocher en mode doux"
                    >
                      Déplier le mode doux
                    </button>
                  )}
                </div>
              )}
              {!gridMinimal && compassionBreaks.length > 0 && (
                <div className="grid-banner compassion-banner" role="status">
                  {compassionBreaks.filter((x) => x.brk.mode !== 'dormant').map(({ habit, missed, brk }) => (
                    <div key={habit.id} className="compassion-break compassion-lapse">
                      <p className="compassion-title">{brk.title}</p>
                      <ul className="compassion-phrases">
                        {brk.phrases.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                      <p className="compassion-cta">{brk.cta}</p>
                      {(habit.subHabits?.length ?? 0) > 0 && !expandedSubs.includes(habit.id) && (
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => setExpandedSubs((prev) => [...prev, habit.id])}
                          title={`Voir les options douces de ${habit.name}`}
                        >
                          Voir mes options douces ({missed}j manqués)
                        </button>
                      )}
                    </div>
                  ))}
                  {(() => {
                    // Paused habits share ONE folded line (was one line each).
                    const paused = compassionBreaks.filter((x) => x.brk.mode === 'dormant');
                    if (paused.length === 0) return null;
                    return (
                      <details className="compassion-break compassion-dormant">
                        <summary className="compassion-title" style={{ cursor: 'pointer' }}>
                          💤 {paused.length} en pause — {paused.map((d) => `${d.habit.name} (${d.missed}j)`).join(' · ')}
                        </summary>
                        {paused.map(({ habit, brk }) => (
                          <div key={habit.id} style={{ marginTop: '0.4rem' }}>
                            <p className="compassion-title">{brk.title}</p>
                            <ul className="compassion-phrases">
                              {brk.phrases.map((p, i) => <li key={i}>{p}</li>)}
                            </ul>
                            <p className="compassion-cta">{brk.cta}</p>
                          </div>
                        ))}
                      </details>
                    );
                  })()}
                </div>
              )}
              {(() => {
                // Principles checklist: same checkbox gestures as habits — every
                // trigger is checkable right here (cocher = tenu, décocher =
                // violé). Never hidden, even in minimal mode.
                let dims: { id: string; name: string; triggers: { id: string; label: string; weight: number; active: boolean }[] }[];
                try {
                  dims = getChaosDimensions().map((d) => ({
                    id: d.id,
                    name: d.name,
                    triggers: (d.triggers ?? []).map((t) => ({ id: t.id, label: t.label, weight: t.weight, active: t.active })),
                  }));
                } catch {
                  return null;
                }
                const allTriggers = dims.flatMap((d) => d.triggers.map((t) => ({ ...t, dimId: d.id, dimName: d.name })));
                const violated = allTriggers.filter((t) => !t.active);
                if (allTriggers.length === 0) {
                  return null;
                }
                if (violated.length === 0) {
                  return (
                    <div className="grid-banner principles-strip principles-clean" role="status">
                      <span className="principles-strip-icon">🛡️</span>
                      <div className="doux-banner-text">
                        <span>Principes tenus</span>
                      </div>
                      <div className="principles-grid-checks">
                        {allTriggers.map((t) => (
                          <label key={t.id} className="principles-grid-check is-held" title={`${t.dimName} · +${t.weight}% si violé`}>
                            <input
                              type="checkbox"
                              checked
                              onChange={() => toggleChaosTrigger(t.dimId, t.id)}
                              aria-label={`Marquer ${t.label} comme violé`}
                            />
                            <span>{t.label}</span>
                          </label>
                        ))}
                      </div>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => setView('principles')}
                        title="Ouvrir les principes"
                      >
                        Principes →
                      </button>
                    </div>
                  );
                }
                const total = Math.min(100, violated.reduce((s, v) => s + v.weight, 0));
                return (
                  <div className="grid-banner principles-strip" role="status">
                    <span className="principles-strip-icon">⚡</span>
                    <div className="doux-banner-text">
                      <strong>{violated.length} principe{violated.length > 1 ? 's' : ''} violé{violated.length > 1 ? 's' : ''} (+{total}%)</strong>
                      <span> — {violated.slice(0, 3).map((v) => `${v.label} (${v.dimName})`).join(' · ')}{violated.length > 3 ? ` · +${violated.length - 3}` : ''}</span>
                    </div>
                    <div className="principles-grid-checks">
                      {allTriggers.map((t) => (
                        <label key={t.id} className={`principles-grid-check${t.active ? ' is-held' : ' is-violated'}`} title={`${t.dimName} · +${t.weight}% si violé`}>
                          <input
                            type="checkbox"
                            checked={t.active}
                            onChange={() => toggleChaosTrigger(t.dimId, t.id)}
                            aria-label={`Marquer ${t.label} comme ${t.active ? 'violé' : 'tenu'}`}
                          />
                          <span>{t.label}</span>
                        </label>
                      ))}
                    </div>
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => setView('chaos')}
                      title="Ouvrir le Chaos pour recocher après réparation"
                    >
                      Voir
                    </button>
                  </div>
                );
              })()}
              <DragDropContext onDragEnd={handleDragEnd}>
                <div ref={gridScrollRef} className={`table-scroll${effectiveCompact ? ' compact-grid' : ''}${densityCls}`}>
                  <table className="habit-grid">
              <thead>
                <tr>
                  <th className="col-drag-handle"></th>
                  <th className="col-habits">Habits</th>
                  {dayHeaders.map((h) => (
                    <th
                      key={h.day}
                      className={`col-day ${isCurrentMonth && h.day === todayDay ? 'today' : ''} ${h.weekend ? 'weekend' : ''}`}
                    >
                      <span className="day-letter">{h.letter}</span>
                      <span className="day-number">{h.day}</span>
                    </th>
                  ))}
                  <th className="col-goal" title="Objectif mensuel">Objectif</th>
                  <th className="col-achieved">Fait</th>
                </tr>
              </thead>
              <Droppable droppableId="habit-list">
                {(dropProvided) => (
                  <tbody
                    ref={dropProvided.innerRef}
                    {...dropProvided.droppableProps}
                  >
                    {visibleHabits
                      .map((habit, habitIdx) => {
                      const habitChecks = checkIns.get(habit.id) || new Map();
                  const hs = habitStats.find(s => s.habitId === habit.id);
                  const streakLevel = hs ? (hs.currentStreak >= 30 ? 3 : hs.currentStreak >= 7 ? 2 : hs.currentStreak >= 3 ? 1 : 0) : 0;
                  // Never-miss-twice flag: missed yesterday → today deserves a ring
                  const missedYesterday = (() => {
                    const doneSet = last14DoneByHabit.get(habit.id);
                    if (!doneSet || doneSet.size === 0) return false;
                    const pad = (n: number) => String(n).padStart(2, '0');
                    const yd = new Date();
                    yd.setDate(yd.getDate() - 1);
                    return !doneSet.has(`${yd.getFullYear()}-${pad(yd.getMonth() + 1)}-${pad(yd.getDate())}`);
                  })();
                  // Count total executions this month (sum of counts across all days)
                  let totalExecs = 0;
                  for (let d = 1; d <= daysInMonth; d++) {
                    if (habitChecks.get(d)) {
                      const dateKey = parseDateStr(year, month, d);
                      totalExecs += getCheckInCount(habit.id, dateKey);
                    }
                  }
                  // Days with at least one execution
                  let activeDays = 0;
                  for (let d = 1; d <= daysInMonth; d++) {
                    if (habitChecks.get(d)) activeDays++;
                  }
                  const goal = habit.goal || daysInMonth;
                  // Unit of the monthly goal: 'days' counts active days,
                  // 'executions' (default) sums counts. "1 jour de no-fap/mois"
                  // needs 'days' — 3 clicks on one day are NOT 3 days.
                  const goalUnitDays = habit.goalUnit === 'days';
                  const goalValue = goalUnitDays ? activeDays : totalExecs;

                  return (
                    <React.Fragment key={habit.id}>
                    <DraggableHabitRow habitId={habit.id} index={habitIdx} dragDisabled={gridAutoOn} style={{ '--habit-color': habit.color } as React.CSSProperties} className={`${habit.stackParent ? 'has-stack' : ''} ${stackParentIds.has(habit.id) ? 'is-stack-parent' : ''} ${gridAutoOn ? 'auto-ordered' : ''} ${habit.archived ? 'is-archived' : ''} ${effectiveGridFilter === 'todo' && isCurrentMonth && checkIns.get(habit.id)?.get(todayDay) ? 'done-today' : ''}`}>
                      <td className={`col-habits streak-level-${streakLevel}`}>
                        <div className="habit-row">
                          <span className="habit-colorbar" style={{ background: habit.color }} aria-hidden="true" />
                          {(habit.subHabits?.length ?? 0) > 0 && (
                            <button
                              type="button"
                              className="habit-subs-expand"
                              onClick={() => setExpandedSubs((prev) => prev.includes(habit.id) ? prev.filter((id) => id !== habit.id) : [...prev, habit.id])}
                              title={expandedSubs.includes(habit.id) ? 'Replier les sous-coches' : `Déplier les sous-coches (${habit.subHabits!.length})`}
                              aria-label={expandedSubs.includes(habit.id) ? 'Replier les sous-coches' : 'Déplier les sous-coches'}
                            >
                              {expandedSubs.includes(habit.id) ? '▾' : '▸'}
                            </button>
                          )}
                          {editingHabitId === habit.id ? (
                            <input
                              className="habit-name-input"
                              defaultValue={habit.name}
                              autoFocus
                              onBlur={(e) => handleHabitNameSave(habit.id, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleHabitNameSave(habit.id, (e.target as HTMLInputElement).value);
                                if (e.key === 'Escape') setEditingHabitId(null);
                              }}
                            />
                          ) : (
                            <span
                              className="habit-name"
                              onClick={() => setEditingHabitId(habit.id)}
                              title={`${habit.name} — cliquer pour renommer`}
                            >
                              {habit.name}
                              {hs && hs.currentStreak >= 3 && (
                                <span className="flame-chip" title={`Série en cours : ${hs.currentStreak} j`}>🔥{hs.currentStreak}</span>
                              )}
                              {gridAutoOn && (() => {
                                const m = checkTimeMap.get(habit.id);
                                return m !== undefined ? (
                                  <span className="checktime-chip" title={`Tu coches « ${habit.name} » vers ${formatCheckTime(m)} en général — la grille suit cet ordre`}>
                                    ~{formatCheckTime(m)}
                                  </span>
                                ) : null;
                              })()}
                              {habit.focusMonth && (
                                <span className="focus-badge" title={`Focus of ${habit.focusMonth}`}><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg></span>
                              )}
                              {(() => {
                                const hs = habitStats.find(s => s.habitId === habit.id);
                                if (hs && hs.currentStreak >= 30) return <span className="streak-badge streak-30" title="30+ day streak!"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9H4.5a2.5 2.5 0 010-5C7 4 6 9 6 9z"/><path d="M18 9h1.5a2.5 2.5 0 000-5C17 4 18 9 18 9z"/><path d="M4 22h16"/><path d="M10 22V2h4v20"/></svg></span>;
                                if (hs && hs.currentStreak >= 7) return <span className="streak-badge streak-7" title="7+ day streak!"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.62 0-6 .03-.18.06-.36.1-.54A9.98 9.98 0 0012 2a10 10 0 100 20 9.98 9.98 0 006.9-2.46"/></svg></span>;
                                return null;
                              })()}
                            </span>
                          )}
                          {habit.stackParent && (() => {
                            const parent = habits.find((h) => h.id === habit.stackParent);
                            if (!parent) return null;
                            const whenLabel = habit.stackWhen === 'before' ? '↑' : habit.stackWhen === 'with' ? '↔' : '↓';
                            return (
                              <span
                                className="habit-stack-badge"
                                title={`${whenLabel} ${parent.name}`}
                                onClick={() => setFocusHabitIdx(orderedHabits.findIndex((h) => h.id === parent.id))}
                              >
                                {whenLabel} {parent.name}
                              </span>
                            );
                          })()}
                          <select
                            className="habit-category-select"
                            value={habit.category ?? ''}
                            onChange={(e) => updateHabit(habit.id, { category: e.target.value || undefined })}
                            title={habit.category ? `Category: ${habit.category}` : 'Set category'}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <option value="">—</option>
                            {DEFAULT_CATEGORIES.map(c => (
                              <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                            ))}
                          </select>
                          {habit.archived ? (
                            <button
                              className="habit-restore"
                              onClick={() => {
                                updateHabit(habit.id, { archived: false });
                                showToast(`↩ « ${habit.name} » restaurée`);
                              }}
                              title={`Restaurer « ${habit.name} » dans les actives`}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 102.13-9.36L1 10"/>
                              </svg>
                            </button>
                          ) : (
                            <button
                              className="habit-archive"
                              onClick={() => {
                                archiveHabit(habit.id);
                                setUndoArchive({ id: habit.id, name: habit.name });
                              }}
                              title="Archive"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                              </svg>
                            </button>
                          )}
                          <button
                            className={`habit-chaos-btn ${(habit.chaosLinks?.length ?? 0) > 0 || habit.chaosDimension ? 'linked' : ''}`}
                            onClick={() => openChaosEditor(habit)}
                            title={(habit.chaosLinks && habit.chaosLinks.length > 0)
                              ? `Chaos: ${habit.chaosLinks.map((l) => `${l.dimension}+${l.impact}%`).join(', ')}`
                              : habit.chaosDimension
                                ? `Chaos: ${habit.chaosDimension} +${habit.chaosImpact}%`
                                : 'Link to chaos'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
                            </svg>
                          </button>
                          <button
                            className={`habit-stack-btn ${habit.stackParent ? 'linked' : ''}`}
                            onClick={() => setEditingStackParentId(editingStackParentId === habit.id ? null : habit.id)}
                            title={habit.stackParent ? `${habit.stackWhen === 'before' ? 'Before' : habit.stackWhen === 'with' ? 'With' : 'After'}: ${habits.find((h) => h.id === habit.stackParent)?.name ?? '?'}` : 'Add to a stack'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                            </svg>
                          </button>
                          <button
                            className={`habit-multiclick-btn ${habit.multiClick === true ? 'active' : ''}`}
                            onClick={() => updateHabit(habit.id, { multiClick: !habit.multiClick })}
                            title={habit.multiClick === true ? 'Multi-click: ON (click to disable)' : 'Multi-click: OFF — simple toggle'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                          </button>
                          <button
                            className={`habit-focus-btn ${habit.focusMonth ? 'active' : ''}`}
                            onClick={() => {
                              const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                              const isFocused = habit.focusMonth === thisMonth;
                              updateHabit(habit.id, { focusMonth: isFocused ? undefined : thisMonth });
                            }}
                            title={habit.focusMonth ? `Focus: ${habit.focusMonth}` : 'Set as monthly focus'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
                          </button>
                          <button
                            className={`habit-why-btn ${(habit.why?.length ?? 0) > 0 ? 'has-intentions' : ''}`}
                            onClick={() => {
                              const isOpening = editingWhyHabitId !== habit.id;
                              setEditingWhyHabitId(isOpening ? habit.id : null);
                              setEditWhyText(''); // always reset when toggling
                              setEditIfThenCue('');
                              setEditIfThenAction('');
                            }}
                            title={(habit.why?.length ?? 0) > 0 ? `${habit.why!.length} intention(s)` : 'Add intentions (why?)'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9.66 2.97a10 10 0 104.68 0"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
                          </button>
                          <button
                            className={`habit-subs-btn ${(habit.subHabits?.length ?? 0) > 0 ? 'has-subs' : ''}`}
                            onClick={() => {
                              const isOpening = editingSubsHabitId !== habit.id;
                              setEditingSubsHabitId(isOpening ? habit.id : null);
                              setNewSubText(''); // always reset when toggling
                              if (isOpening && (habit.subHabits?.length ?? 0) > 0 && !expandedSubs.includes(habit.id)) {
                                setExpandedSubs((prev) => [...prev, habit.id]);
                              }
                            }}
                            title={(habit.subHabits?.length ?? 0) > 0 ? `${habit.subHabits!.length} sous-coche(s) — ex : working while depressed` : 'Ajouter des sous-coches (validation douce 🌗)'}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
                          </button>
                        </div>
                        {editingWhyHabitId === habit.id && (
                          <div className="habit-why-edit">
                            <div className="why-header">Pourquoi fais-tu « {habit.name} » ?</div>
                            {(habit.why ?? []).map((w, i) => (
                              <div key={i} className="why-row">
                                <span className="why-text">{w}</span>
                                <button
                                  className="why-remove"
                                  onClick={() => {
                                    const updated = (habit.why ?? []).filter((_, j) => j !== i);
                                    updateHabit(habit.id, { why: updated.length > 0 ? updated : undefined });
                                  }}
                                  title="Retirer"
                                >×</button>
                              </div>
                            ))}
                            {(habit.why?.length ?? 0) < 5 && (
                              <div className="why-add-row">
                                <input
                                  className="why-input"
                                  placeholder="ex. Pour me sentir énergique…"
                                  value={editWhyText}
                                  onChange={(e) => setEditWhyText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && editWhyText.trim()) {
                                      const current = habit.why ?? [];
                                      updateHabit(habit.id, { why: [...current, editWhyText.trim()] });
                                      setEditWhyText('');
                                    }
                                    if (e.key === 'Escape') setEditingWhyHabitId(null);
                                  }}
                                />
                                <button
                                  className="btn btn-sm btn-primary"
                                  onClick={() => {
                                    if (editWhyText.trim()) {
                                      const current = habit.why ?? [];
                                      updateHabit(habit.id, { why: [...current, editWhyText.trim()] });
                                      setEditWhyText('');
                                    }
                                  }}
                                >Ajouter</button>
                              </div>
                            )}
                            <div className="why-ifthen-section">
                              <div className="why-header" title="Intentions d'implémentation (Gollwitzer) : lier un signal à une micro-action double le suivi">Si… alors… <span className="why-ifthen-hint">(se déclenche tout seul les mauvais jours)</span></div>
                              {(habit.ifThen ?? []).map((p, i) => (
                                <div key={i} className="why-row">
                                  <span className="why-text">Si <em>{p.cue}</em> → <strong>{p.action}</strong></span>
                                  <button
                                    className="why-remove"
                                    onClick={() => {
                                      const updated = (habit.ifThen ?? []).filter((_, j) => j !== i);
                                      updateHabit(habit.id, { ifThen: updated.length > 0 ? updated : undefined });
                                    }}
                                    title="Retirer"
                                  >×</button>
                                </div>
                              ))}
                              {(habit.ifThen?.length ?? 0) < MAX_IF_THEN && (
                                <div className="why-add-row ifthen-add-row">
                                  <input
                                    className="why-input"
                                    placeholder="Si… (ex. je suis vidé le soir)"
                                    value={editIfThenCue}
                                    onChange={(e) => setEditIfThenCue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleIfThenAdd(habit.id);
                                      if (e.key === 'Escape') setEditingWhyHabitId(null);
                                    }}
                                  />
                                  <input
                                    className="why-input"
                                    placeholder="…alors (ex. j'ouvre Work-doux 10 min)"
                                    value={editIfThenAction}
                                    onChange={(e) => setEditIfThenAction(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleIfThenAdd(habit.id);
                                      if (e.key === 'Escape') setEditingWhyHabitId(null);
                                    }}
                                  />
                                  <button className="btn btn-sm btn-primary" onClick={() => handleIfThenAdd(habit.id)}>Ajouter</button>
                                </div>
                              )}
                            </div>
                            <button className="why-close" onClick={() => setEditingWhyHabitId(null)}>Terminé</button>
                          </div>
                        )}
                        {editingSubsHabitId === habit.id && (
                          <div className="habit-subs-edit">
                            <div className="why-header">Sous-coches de "{habit.name}" — cocher = validation douce 🌗 (le streak survit)</div>
                            {(habit.subHabits ?? []).map((s) => (
                              <div key={s.id} className="why-row">
                                <span className="why-text">↳ {s.label}</span>
                                <button
                                  className="why-remove"
                                  onClick={() => deleteSubHabit(habit.id, s.id)}
                                  title="Supprimer cette sous-coche"
                                >×</button>
                              </div>
                            ))}
                            {(habit.subHabits?.length ?? 0) < MAX_SUB_HABITS && (
                              <div className="why-add-row">
                                <input
                                  className="why-input"
                                  placeholder="ex. working while depressed · 10 min"
                                  value={newSubText}
                                  onChange={(e) => setNewSubText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && newSubText.trim()) {
                                      addSubHabit(habit.id, newSubText.trim());
                                      setNewSubText('');
                                    }
                                    if (e.key === 'Escape') setEditingSubsHabitId(null);
                                  }}
                                />
                                <button
                                  className="btn btn-sm btn-primary"
                                  onClick={() => {
                                    if (newSubText.trim()) {
                                      addSubHabit(habit.id, newSubText.trim());
                                      setNewSubText('');
                                    }
                                  }}
                                >Ajouter</button>
                              </div>
                            )}
                            <button className="why-close" onClick={() => setEditingSubsHabitId(null)}>Terminé</button>
                          </div>
                        )}
                        {editingChaosHabitId === habit.id && (
                          <div className="habit-chaos-edit">
                            <div className="chaos-edit-links">
                              {editChaosLinks.map((link, i) => (
                                <div className="chaos-edit-link" key={i}>
                                  <select
                                    value={link.dimension}
                                    onChange={(e) => {
                                      const next = [...editChaosLinks];
                                      next[i] = { ...next[i], dimension: e.target.value };
                                      setEditChaosLinks(next);
                                    }}
                                    className="chaos-select-sm"
                                  >
                                    <option value="">— Aucune (délier) —</option>
                                    {getChaosDimensions().map((d) => (
                                      <option key={d.id} value={d.id}>{d.name}</option>
                                    ))}
                                  </select>
                                  <input
                                    type="number" min="1" max="100"
                                    value={Number.isFinite(link.impact) ? link.impact : ''}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const next = [...editChaosLinks];
                                      next[i] = { ...next[i], impact: raw === '' ? NaN : parseInt(raw, 10) };
                                      setEditChaosLinks(next);
                                    }}
                                    className="chaos-input-sm" title="Impact %"
                                  />
                                  <textarea
                                    className="chaos-cause-input"
                                    rows={2}
                                    placeholder="Pourquoi cette habitude déstabilise ? (ex : je saute un repas → irritabilité le soir)"
                                    value={link.cause ?? ''}
                                    onChange={(e) => {
                                      const next = [...editChaosLinks];
                                      next[i] = { ...next[i], cause: e.target.value };
                                      setEditChaosLinks(next);
                                    }}
                                    title="Cause / pourquoi"
                                  />
                                  {editChaosLinks.length > 1 && (
                                    <button
                                      className="btn btn-sm btn-ghost"
                                      onClick={() => setEditChaosLinks((prev) => prev.filter((_, idx) => idx !== i))}
                                      title="Retirer cette zone"
                                      style={{ padding: '0 0.3rem', fontSize: '0.75rem' }}
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              ))}
                              {editChaosLinks.length < 2 && (
                                <button
                                  className="btn btn-sm btn-ghost"
                                  onClick={() => setEditChaosLinks((prev) => [...prev, { dimension: 'physical', impact: 50 }])}
                                  title="Ajouter une seconde zone de chaos"
                                  style={{ fontSize: '0.75rem' }}
                                >
                                  + zone
                                </button>
                              )}
                            </div>
                            <span className="chaos-edit-label">si manquée ≥</span>
                            <input type="number" min="1" max="90" value={Number.isFinite(editChaosThreshold) ? editChaosThreshold : ''} onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') { setEditChaosThreshold(NaN); return; }
                              setEditChaosThreshold(parseInt(raw, 10));
                            }} className="chaos-input-sm" title={editChaosPerWeek < 7 ? 'Séances manquées' : 'Jours manqués'} />
                            <span className="chaos-edit-label">{editChaosPerWeek < 7 ? 'séances' : 'jours'}</span>
                            <select
                              className="chaos-select-sm"
                              value={editChaosPerWeek}
                              onChange={(e) => setEditChaosPerWeek(parseInt(e.target.value, 10))}
                              title="Fréquence attendue : une habitude 3×/sem ne doit pas chauffer après 2 jours calendaires"
                            >
                              <option value={7}>Quotidien</option>
                              <option value={6}>6×/sem</option>
                              <option value={5}>5×/sem</option>
                              <option value={4}>4×/sem</option>
                              <option value={3}>3×/sem</option>
                              <option value={2}>2×/sem</option>
                              <option value={1}>1×/sem</option>
                            </select>
                            <button className="btn btn-sm btn-primary" onClick={saveChaosEditor}>OK</button>
                            <button className="btn btn-sm btn-ghost" onClick={() => setEditingChaosHabitId(null)}>Annuler</button>
                          </div>
                        )}
                        {editingStackParentId === habit.id && (
                          <div className="habit-stack-edit">
                            <span className="stack-edit-label">Quand :</span>
                            <select
                              className="stack-select-sm"
                              value={habit.stackWhen ?? 'after'}
                              onChange={(e) => {
                                if (habit.stackParent) {
                                  linkHabitToParentStore(habit.id, habit.stackParent, e.target.value as 'before' | 'after' | 'with');
                                }
                              }}
                            >
                              <option value="before">⬆ Avant</option>
                              <option value="after">⬇ Après</option>
                              <option value="with">↔ Avec</option>
                            </select>
                            <span className="stack-edit-label">de :</span>
                            <select
                              className="stack-select-sm"
                              value={habit.stackParent ?? ''}
                              onChange={(e) => {
                                const newParent = e.target.value;
                                if (newParent === '') {
                                  unlinkHabitFromParentStore(habit.id);
                                } else {
                                  linkHabitToParentStore(habit.id, newParent, habit.stackWhen ?? 'after');
                                }
                              }}
                            >
                              <option value="">— Aucune (retirer) —</option>
                              {habits
                                .filter((h) => h.id !== habit.id && !h.archived)
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map((h) => (
                                  <option key={h.id} value={h.id}>{h.name}</option>
                                ))}
                            </select>
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() => setEditingStackParentId(null)}
                            >
                              Terminé
                            </button>
                          </div>
                        )}
                      </td>
                      {dayHeaders.map((h) => {
                        const checked = habitChecks.get(h.day) || false;
                        const isToday = isCurrentMonth && h.day === todayDay;
                        const isFocused = keyboardUsed && focusDay === h.day && focusHabitIdx === habitIdx;
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const dayRecord = monthRecords.get(habit.id)?.get(h.day);
                        const partial = !!dayRecord && isPartialCheckIn(dayRecord);
                        const currentCount = checked ? getCheckInCount(habit.id, dateKey) : 0;
                        // Note indicator
                        const noteKey = `${habit.id}::${dateKey}`;
                        const cellNotes = checkInNotes.get(noteKey);
                        const hasNote = !!cellNotes && cellNotes.length > 0;
                        const noteCount = cellNotes?.length ?? 0;
                        const noteTooltip = hasNote ? `📝 ${cellNotes!.join(' | ')}` : '';
                        const isMultiClick = habit.multiClick === true; // OFF by default, user opts IN
                        // Count badge only shown when multi-click is on: in simple
                        // toggle mode the count is always 1 (or 0) and a number
                        // next to the checkmark would just be visual noise.
                        // NOTE: the count is STATE, not decoration — it stays
                        // visible even in minimal mode (hiding it made
                        // multi-click look "disappeared").
                        const showCount = isMultiClick && currentCount >= 1;
                        // Goal-plan circle: this day is part of a catch-up/next-month
                        // plan computed by the deep engine for THIS habit.
                        const cellIso = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const planKind = !gridMinimal && !checked ? planDatesByHabit.get(habit.id)?.get(cellIso) : undefined;
                        return (
                          <td
                            key={h.day}
                            className={`col-day ${isToday ? 'today' : ''} ${isFocused ? 'focused' : ''} ${h.weekend ? 'weekend' : ''}`}
                            onClick={(e) => handleCellClick(habit.id, h.day, isMultiClick, e.ctrlKey || e.metaKey, e.shiftKey)}
                            onContextMenu={(e) => handleCellContextMenu(e, habit.id, habit.name, h.day)}
                            title={partial ? `Partiel (doux) 🌗 — validé via sous-coche(s) · clic = validation complète · Clic droit = note` : hasNote ? noteTooltip : isMultiClick ? `Clic +1 · Maj+Clic −1 · Ctrl+Clic reset · Clic droit = note` : `Cliquer pour cocher · Clic droit pour noter`}
                          >
                            <div className={`day-cell ${checked ? 'checked' : ''} ${partial ? 'partial' : ''} ${!gridMinimal && hasNote ? 'has-note' : ''} ${planKind === 'go' ? 'plan-target' : ''} ${planKind === 'risk' ? 'plan-risk' : ''} ${!gridMinimal && missedYesterday && isToday && !checked ? 'recovery-day' : ''}`}>
                              {checked && (
                                <svg className="check-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="5,13 10,18 19,7"/>
                                </svg>
                              )}
                              {showCount && (
                                <span className="day-cell-count">{currentCount}</span>
                              )}
                              {!gridMinimal && hasNote && <span className="day-cell-note-dot" title={noteTooltip}>{noteCount > 1 ? noteCount : '●'}</span>}
                            </div>
                          </td>
                        );
                      })}
                      <td className="col-goal">
                        {editingGoalId === habit.id ? (
                          <input
                            className="goal-input"
                            type="number"
                            min="0"
                            value={editingGoalValue}
                            onChange={(e) => setEditingGoalValue(e.target.value)}
                            autoFocus
                            onBlur={() => handleGoalSave(habit.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleGoalSave(habit.id);
                              if (e.key === 'Escape') { setEditingGoalId(null); setEditingGoalValue(''); }
                            }}
                          />
                        ) : (
                          <span
                            className="goal-number"
                            onClick={() => handleGoalClick(habit.id, goal)}
                            title="Cliquer pour définir l'objectif"
                          >
                            {goal}
                          </span>
                        )}
                        {goal > 0 && (
                          <button
                            type="button"
                            className="goal-unit-toggle"
                            onClick={(e) => { e.stopPropagation(); updateHabit(habit.id, { goalUnit: goalUnitDays ? 'executions' : 'days' }); }}
                            title={goalUnitDays
                              ? "Objectif compté en JOURS réussis ce mois-ci (ex : no-fap → 1 jour réussi/mois) — cliquer pour compter les exécutions"
                              : "Objectif compté en EXÉCUTIONS ce mois-ci — cliquer pour compter les jours réussis"}
                          >
                            {goalUnitDays ? 'jours' : 'fois'}
                          </button>
                        )}
                        {hs && hs.monthlyStreak >= 1 && (
                          <span
                            className="goal-monthly-streak"
                            title={`${hs.monthlyStreak} mois d'affilée avec l'objectif mensuel atteint — la série survit aux jours ratés\nDerniers mois : ${hs.monthlyHistory.map((m) => m.tracked ? (m.met ? '✅' : (m.inProgress ? '…' : '❌')) : '·').join(' ')}`}
                          >
                            🌙{hs.monthlyStreak}
                          </span>
                        )}
                        {(() => {
                          const ch = getActiveChallenges().find((c) => c.habitId === habit.id);
                          if (!ch) return null;
                          return (
                            <span
                              className="grid-challenge-chip"
                              title={`Active challenge: ${ch.name} — day ${Math.min(ch.days, 1 + Math.round((Date.now() - new Date(ch.startDate).getTime()) / 86400000))} of ${ch.days}`}
                            >
                              🎯
                            </span>
                          );
                        })()}
                      </td>
                      <td className="col-achieved">
                        <div className="achieved-cell">
                          {(() => {
                            let doux = 0;
                            for (const rec of (monthRecords.get(habit.id)?.values() ?? [])) {
                              if (isPartialCheckIn(rec)) doux++;
                            }
                            if (doux === 0) return null;
                            return (
                              <span
                                className="achieved-doux"
                                title={`${doux} validation${doux > 1 ? 's' : ''} douce${doux > 1 ? 's' : ''} ce mois-ci — le streak a survécu aux mauvais jours. C'est une réussite, pas un rabais.`}
                              >
                                🌗{doux}
                              </span>
                            );
                          })()}
                          <span
                            className="achieved-number"
                            title={goalUnitDays
                              ? `${activeDays} jour${activeDays !== 1 ? 's' : ''} actif${activeDays !== 1 ? 's' : ''} · ${totalExecs} exécution${totalExecs !== 1 ? 's' : ''} au total`
                              : `${activeDays}j actifs · ${totalExecs} au total`}
                          >
                            {goal > 0 ? `${goalValue}/${goal}` : `${goalValue}`}
                          </span>
                          {goal > 0 && (
                            <div className="achieved-bar" style={{ '--pct': `${Math.min(100, Math.round((goalValue / goal) * 100))}%` } as React.CSSProperties}>
                              <div className="achieved-bar-fill" />
                            </div>
                          )}
                        </div>
                      </td>
                    </DraggableHabitRow>
                    {expandedSubs.includes(habit.id) && (habit.subHabits ?? []).map((sub) => (
                      <tr key={sub.id} className="sub-habit-row">
                        <td className="col-drag-handle" />
                        <td className="col-habits sub-habit-cell" title={sub.label}>
                          <span className="sub-habit-label">↳ {sub.label}</span>
                        </td>
                        {dayHeaders.map((dh) => {
                          const subRec = monthRecords.get(habit.id)?.get(dh.day);
                          const subDone = !!subRec?.subIds?.includes(sub.id);
                          const subDateKey = parseDateStr(year, month, dh.day);
                          const subIsToday = isCurrentMonth && dh.day === todayDay;
                          return (
                            <td
                              key={dh.day}
                              className={`col-day sub-day ${subIsToday ? 'today' : ''} ${dh.weekend ? 'weekend' : ''}`}
                              onClick={() => { toggleSubCheck(habit.id, sub.id, subDateKey); }}
                              title={`${sub.label} — ${subDone ? 'cochée, cliquer pour décocher' : 'cocher en mode doux 🌗'} · ${subDateKey}`}
                            >
                              <div className={`day-cell sub-cell ${subDone ? 'checked' : ''}`}>
                                {subDone && (
                                  <svg className="check-icon" viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="5,13 10,18 19,7"/>
                                  </svg>
                                )}
                              </div>
                            </td>
                          );
                        })}
                        <td className="col-goal" />
                        <td className="col-achieved" />
                      </tr>
                    ))}
                    </React.Fragment>
                  );
                })}
                    {/* Mood tracker row */}
                    <tr className="mood-row">
                      <td className="col-drag-handle"></td>
                      <td className="col-habits">
                        <span className="mood-label">Mood</span>
                      </td>
                      {dayHeaders.map((h) => {
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const moodId = monthMoods.get(h.day);
                        const mood = moodId ? MOODS.find(m => m.id === moodId) : null;
                        const isToday = isCurrentMonth && h.day === todayDay;
                        return (
                          <td
                            key={h.day}
                            className={`col-day mood-cell ${isToday ? 'today' : ''} ${h.weekend ? 'weekend' : ''}`}
                            onClick={() => {
                              const currentMood = getMood(dateKey);
                              const currentIdx = currentMood ? MOODS.findIndex(m => m.id === currentMood) : -1;
                              const nextIdx = (currentIdx + 1) % MOODS.length;
                              setMood(dateKey, MOODS[nextIdx].id);
                              setMonthMoods(getMonthMoods(year, month));
                            }}
                            title={mood ? mood.label : 'Click to set mood'}
                          >
                            <div className="day-cell mood-display" style={mood ? { background: mood.color + '22', color: mood.color } : {}}>
                              {mood ? mood.emoji : '·'}
                            </div>
                          </td>
                        );
                      })}
                      <td className="col-goal"></td>
                      <td className="col-achieved"></td>
                    </tr>
                    {/* Energy tracker row (% precision) */}
                    <tr className="energy-row">
                      <td className="col-drag-handle"></td>
                      <td className="col-habits">
                        <span className="mood-label energy-label">Énergie</span>
                      </td>
                      {dayHeaders.map((h) => {
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const energy = monthEnergies.get(h.day);
                        const isToday = isCurrentMonth && h.day === todayDay;
                        const color = energy === undefined ? undefined : energy >= 70 ? '#10b981' : energy >= 40 ? '#f59e0b' : '#ef4444';
                        return (
                          <td
                            key={h.day}
                            className={`col-day mood-cell energy-cell ${isToday ? 'today' : ''} ${h.weekend ? 'weekend' : ''}`}
                            onClick={() => {
                              const cur = getEnergy(dateKey);
                              setEnergyPicker({ dateKey, label: `Jour ${h.day}`, value: cur ?? 50 });
                              setEnergyPickerInput(String(cur ?? 50));
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              const cur = getEnergy(dateKey);
                              setEnergy(dateKey, cur === undefined || cur <= 10 ? null : cur - 10);
                              setMonthEnergies(getMonthEnergies(year, month));
                            }}
                            title={energy !== undefined ? `Énergie : ${energy}% (clic = saisie précise, clic droit -10)` : 'Définir l’énergie (clic = saisie précise, clic droit -10)'}
                          >
                            <div className="day-cell energy-display" style={color ? { background: color + '22', color } : {}}>
                              {energy !== undefined ? `${energy}%` : '·'}
                            </div>
                          </td>
                        );
                      })}
                      <td className="col-goal"></td>
                      <td className="col-achieved"></td>
                    </tr>
                    {/* Concentration tracker row (% precision) */}
                    <tr className="energy-row">
                      <td className="col-drag-handle"></td>
                      <td className="col-habits">
                        <span className="mood-label energy-label">🎯 Concentration</span>
                      </td>
                      {dayHeaders.map((h) => {
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const conc = monthConcentrations.get(h.day);
                        const isToday = isCurrentMonth && h.day === todayDay;
                        const color = conc === undefined ? undefined : conc >= 70 ? '#10b981' : conc >= 40 ? '#f59e0b' : '#ef4444';
                        return (
                          <td
                            key={h.day}
                            className={`col-day mood-cell energy-cell ${isToday ? 'today' : ''} ${h.weekend ? 'weekend' : ''}`}
                            onClick={() => {
                              const cur = getConcentration(dateKey);
                              setConcPicker({ dateKey, label: `Jour ${h.day}`, value: cur ?? 50 });
                              setConcPickerInput(String(cur ?? 50));
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              const cur = getConcentration(dateKey);
                              setConcentration(dateKey, cur === undefined || cur <= 10 ? null : cur - 10);
                              setMonthConcentrations(getMonthConcentrations(year, month));
                            }}
                            title={conc !== undefined ? `Concentration : ${conc}% (clic = saisie précise, clic droit -10)` : 'Définir la concentration (clic = saisie précise, clic droit -10)'}
                          >
                            <div className="day-cell energy-display" style={color ? { background: color + '22', color } : {}}>
                              {conc !== undefined ? `${conc}%` : '·'}
                            </div>
                          </td>
                        );
                      })}
                      <td className="col-goal"></td>
                      <td className="col-achieved"></td>
                    </tr>
                    {/* Depression tracker row (% precision, high = bad) */}
                    <tr className="energy-row">
                      <td className="col-drag-handle"></td>
                      <td className="col-habits">
                        <span className="mood-label energy-label">🌧️ Dépression</span>
                      </td>
                      {dayHeaders.map((h) => {
                        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(h.day).padStart(2, '0')}`;
                        const dep = monthDepressions.get(h.day);
                        const isToday = isCurrentMonth && h.day === todayDay;
                        const color = dep === undefined ? undefined : dep >= 70 ? '#ef4444' : dep >= 40 ? '#f59e0b' : '#10b981';
                        return (
                          <td
                            key={h.day}
                            className={`col-day mood-cell energy-cell ${isToday ? 'today' : ''} ${h.weekend ? 'weekend' : ''}`}
                            onClick={() => {
                              const cur = getDepression(dateKey);
                              setDepPicker({ dateKey, label: `Jour ${h.day}`, value: cur ?? 20 });
                              setDepPickerInput(String(cur ?? 20));
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              const cur = getDepression(dateKey);
                              setDepression(dateKey, cur === undefined || cur <= 10 ? null : cur - 10);
                              setMonthDepressions(getMonthDepressions(year, month));
                            }}
                            title={dep !== undefined ? `Dépression : ${dep}% (clic = saisie précise, clic droit -10)` : 'Définir la dépression (clic = saisie précise, clic droit -10)'}
                          >
                            <div className="day-cell energy-display" style={color ? { background: color + '22', color } : {}}>
                              {dep !== undefined ? `${dep}%` : '·'}
                            </div>
                          </td>
                        );
                      })}
                      <td className="col-goal"></td>
                      <td className="col-achieved"></td>
                    </tr>
                    {dropProvided.placeholder}
                  </tbody>
                )}
              </Droppable>
            </table>
          </div>
        </DragDropContext>
            </>
          )}
        </div>

      ) : view === 'stats' ? (
        <>
          {/* Statistics View */}
          <div className="stats-container">
            {habits.length === 0 ? (
              <p className="stats-empty">Add habits to see statistics.</p>
            ) : (
              <table className="stats-table">
                <thead>
                  <tr>
                    <th>Habit</th>
                    <th>Score</th>
                    <th>Current</th>
                    <th>Best</th>
                    <th>Gap</th>
                    <th>7d</th>
                    <th>30d</th>
                    <th>90d</th>
                    <th>365d</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {habitStats.map((stat) => (
                    <tr key={stat.habitId}>
                      <td className="stats-habit-name">
                        <span
                          className="stats-color-dot"
                          style={{ backgroundColor: stat.habitColor }}
                        />
                        {stat.habitName}
                      </td>
                      <td className="stats-number stats-score">
                        <span className="score-value">{stat.score}</span>
                      </td>
                      <td className="stats-number stats-streak">
                        {stat.currentStreak > 0 ? (
                          <span className="streak-badge">{stat.currentStreak}d</span>
                        ) : (
                          <span className="streak-zero">--</span>
                        )}
                      </td>
                      <td className="stats-number">
                        {stat.longestStreak}d
                        {stat.longestStreak > 0 && (
                          <span className="stats-best-tag" title="All-time best"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>
                        )}
                      </td>
                      <td className="stats-number stats-gap">
                        {stat.longestGap > 0 ? `${stat.longestGap}d` : '—'}
                      </td>
                      <td className="stats-number">{stat.trackingDays >= 7 ? `${stat.completion7d}%` : '—'}</td>
                      <td className="stats-number">{stat.trackingDays >= 14 ? `${stat.completion30d}%` : '—'}</td>
                      <td className="stats-number">{stat.trackingDays >= 30 ? `${stat.completion90d}%` : '—'}</td>
                      <td className="stats-number">{stat.trackingDays >= 60 ? `${stat.completion365d}%` : '—'}</td>
                      <td className="stats-number">{stat.totalChecks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* Per-habit heatmaps + sparklines for visual context */}
            {habits.length > 0 && (
              <div className="stats-heatmaps">
                <h3 className="stats-section-title">Activity (last 365 days)</h3>
                <p className="stats-section-hint">
                  Pastel cells = completed days. Grey outline = explicit miss. Pale = before tracking started.
                </p>
                {habits.map((habit) => (
                  <div key={habit.id} className="stats-heatmap-row">
                    <div className="stats-heatmap-label">
                      <span
                        className="stats-color-dot"
                        style={{ backgroundColor: habit.color }}
                      />
                      <span className="stats-heatmap-name">{habit.name}</span>
                    </div>
                    <div className="stats-heatmap-and-spark">
                      <Heatmap habit={habit} checkIns={allCheckIns} />
                      <Sparkline habit={habit} checkIns={allCheckIns} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Life Aspect Ratings (Capacities) — v0.3.2 */}
            <CapacitiesSummary habits={habits} allCheckIns={allCheckIns} />
          </div>
        </>
      ) : view === 'stacks' ? (
        <StacksView
          checkIns={allCheckIns}
          habits={habits}
          onSetParent={(childId, parentId, when) => {
            if (parentId) linkHabitToParentStore(childId, parentId, when ?? 'after');
            else unlinkHabitFromParentStore(childId);
          }}
        />
      ) : view === 'insights' ? (
        <InsightsHubRoute habits={habits} checkIns={allCheckIns} deepInsights={deepInsights} todayDirective={todayDirective} onView={(newView) => setView(newView)} />
      ) : view === 'graphs' ? (
        <GraphsView habits={habits} checkIns={allCheckIns} archivedHabits={archivedHabits} deepInsights={deepInsights} />
      ) : view === 'mantras' ? (
        <MantraView />
      ) : view === 'achievements' ? (
        <AchievementsView />
      ) : view === 'settings' ? (
        <SettingsView
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
          theme={theme}
          onSetTheme={setTheme}
          onExportJSON={handleExportJSON}
          onExportCSV={handleExportCSV}
          onImportJSON={handleImportJSON}
          onRestoreBackup={() => {
            // First: try localStorage backup (instant, no Tauri needed)
            const restored = restoreFromBackupIfNewer();
            if (restored) {
              alert('✅ Restored from localStorage backup! Your data should be back.');
              diagnoseStorage();
              return;
            }
            // Second: try Tauri file backup
            import('@tauri-apps/api/core').then(({ invoke }) =>
              invoke<string | null>('find_latest_backup').then((backup) => {
                if (!backup) { alert('No backup found in files or localStorage.'); return; }
                const parsed = JSON.parse(backup);
                const habitCount = parsed?.habits?.length || 0;
                const checkinCount = parsed?.checkIns?.length || 0;
                if (!habitCount) { alert('Backup is empty.'); return; }
                if (!window.confirm(`Restore ${habitCount} habits + ${checkinCount} check-ins from file backup?\n\nExisting habits with the same name will be merged, not duplicated.`)) return;
                const result = mergeImportedData(parsed);
                const suppMsg = result.supplementsImported > 0
                  ? `, ${result.supplementsImported} supplements + ${result.supplementLogsImported} intake days restored`
                  : '';
                alert(`Restore successful: ${result.habitsCreated} habits added, ${result.checkInsRestored} check-ins restored${suppMsg}.`);
              }).catch((e) => alert('Restore failed: ' + e))
            ).catch((e) => alert('Restore failed: ' + e));
          }}
          onViewMantras={() => setView('mantras')}
        />
      ) : view === 'skills' ? (
        <SkillsView />
      ) : view === 'experiments' ? (
        <ExperimentsView />
      ) : view === 'supplements' ? (
        <SupplementsView />
      ) : view === 'urges' ? (
        <UrgeSurfingView />
      ) : view === 'journal' ? (
        <JournalView />
      ) : view === 'psycho' ? (
        <div className="psycho-window">
          <div className="psycho-window-header">
            <h2>🧠 Psychoanalyse</h2>
            <p className="journal-subtitle">
              Vos mécanismes psychologiques vus à travers plusieurs écoles, et ce qui fonctionne pour vous.
            </p>
          </div>
          <PsychoanalysisView />
          <LeversView />
        </div>
      ) : view === 'projects' ? (
        <ProjectsView />
      ) : view === 'knowledge' ? (
        <KnowledgeView />
      ) : view === 'obsidian' ? (
        <ObsidianView />
      ) : view === 'asto' ? (
        <AstoView />
      ) : view === 'correlations' ? (
        <CorrelationsView />
      ) : view === 'principles' ? (
        <PrinciplesView />
      ) : view === 'emotions' ? (
        <EmotionalProcessingView />
      ) : (
        <ChaosView />
      )}
      </div>

      {/* Energy precision picker modal */}
      {energyPicker && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 300, padding: '1rem' }}
          onClick={() => setEnergyPicker(null)}
        >
          <div
            className="energy-picker-modal"
            style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: '14px', maxWidth: '380px', width: '100%', padding: '1.25rem 1.5rem', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Saisie précise de l'énergie"
          >
            <button
              onClick={() => setEnergyPicker(null)}
              style={{ position: 'absolute', top: '0.75rem', right: '0.9rem', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.1rem', cursor: 'pointer' }}
              aria-label="Fermer"
            >✕</button>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>⚡ Énergie — {energyPicker.label}</h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Niveau d’énergie précis (0-100 %)
            </p>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={energyPicker.value}
              onChange={(e) => {
                const v = Number(e.target.value);
                setEnergyPicker({ ...energyPicker, value: v });
                setEnergyPickerInput(String(v));
              }}
              style={{ width: '100%', accentColor: 'var(--primary)' }}
              aria-label="Slider énergie"
            />
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem' }}>
              <input
                type="number"
                min={0}
                max={100}
                value={energyPickerInput}
                onChange={(e) => {
                  setEnergyPickerInput(e.target.value);
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setEnergyPicker({ ...energyPicker, value: Math.max(0, Math.min(100, v)) });
                }}
                style={{ width: '80px', padding: '0.4rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '1rem', fontWeight: 700, textAlign: 'center' }}
                aria-label="Valeur exacte en pourcent"
              />
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--primary)' }}>{energyPicker.value}%</span>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setEnergy(energyPicker.dateKey, null);
                  setMonthEnergies(getMonthEnergies(year, month));
                  setEnergyPicker(null);
                }}
                style={{ marginLeft: 'auto' }}
              >Effacer</button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.1rem' }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setEnergy(energyPicker.dateKey, energyPicker.value);
                  setMonthEnergies(getMonthEnergies(year, month));
                  setEnergyPicker(null);
                }}
              >Enregistrer</button>
            </div>
          </div>
        </div>
      )}

      {/* Concentration precision picker modal */}
      {concPicker && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 300, padding: '1rem' }}
          onClick={() => setConcPicker(null)}
        >
          <div
            className="energy-picker-modal"
            style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: '14px', maxWidth: '380px', width: '100%', padding: '1.25rem 1.5rem', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Saisie précise de la concentration"
          >
            <button
              onClick={() => setConcPicker(null)}
              style={{ position: 'absolute', top: '0.75rem', right: '0.9rem', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.1rem', cursor: 'pointer' }}
              aria-label="Fermer"
            >✕</button>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>🎯 Concentration — {concPicker.label}</h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Niveau de concentration précis (0-100 %)
            </p>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={concPicker.value}
              onChange={(e) => {
                const v = Number(e.target.value);
                setConcPicker({ ...concPicker, value: v });
                setConcPickerInput(String(v));
              }}
              style={{ width: '100%', accentColor: 'var(--primary)' }}
              aria-label="Slider concentration"
            />
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem' }}>
              <input
                type="number"
                min={0}
                max={100}
                value={concPickerInput}
                onChange={(e) => {
                  setConcPickerInput(e.target.value);
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setConcPicker({ ...concPicker, value: Math.max(0, Math.min(100, v)) });
                }}
                style={{ width: '80px', padding: '0.4rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '1rem', fontWeight: 700, textAlign: 'center' }}
                aria-label="Valeur exacte en pourcent"
              />
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--primary)' }}>{concPicker.value}%</span>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setConcentration(concPicker.dateKey, null);
                  setMonthConcentrations(getMonthConcentrations(year, month));
                  setConcPicker(null);
                }}
                style={{ marginLeft: 'auto' }}
              >Effacer</button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.1rem' }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setConcentration(concPicker.dateKey, concPicker.value);
                  setMonthConcentrations(getMonthConcentrations(year, month));
                  setConcPicker(null);
                }}
              >Enregistrer</button>
            </div>
          </div>
        </div>
      )}

      {/* Depression precision picker modal + alert threshold */}
      {depPicker && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 300, padding: '1rem' }}
          onClick={() => setDepPicker(null)}
        >
          <div
            className="energy-picker-modal"
            style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: '14px', maxWidth: '380px', width: '100%', padding: '1.25rem 1.5rem', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Saisie précise de la dépression"
          >
            <button
              onClick={() => setDepPicker(null)}
              style={{ position: 'absolute', top: '0.75rem', right: '0.9rem', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '1.1rem', cursor: 'pointer' }}
              aria-label="Fermer"
            >✕</button>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem' }}>🌧️ Dépression — {depPicker.label}</h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Niveau de dépression perçu (0-100 %) — élevé = vigilance.
            </p>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={depPicker.value}
              onChange={(e) => {
                const v = Number(e.target.value);
                setDepPicker({ ...depPicker, value: v });
                setDepPickerInput(String(v));
              }}
              style={{ width: '100%', accentColor: 'var(--primary)' }}
              aria-label="Slider dépression"
            />
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '1rem' }}>
              <input
                type="number"
                min={0}
                max={100}
                value={depPickerInput}
                onChange={(e) => {
                  setDepPickerInput(e.target.value);
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setDepPicker({ ...depPicker, value: Math.max(0, Math.min(100, v)) });
                }}
                style={{ width: '80px', padding: '0.4rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: '1rem', fontWeight: 700, textAlign: 'center' }}
                aria-label="Valeur exacte en pourcent"
              />
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ef4444' }}>{depPicker.value}%</span>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setDepression(depPicker.dateKey, null);
                  setMonthDepressions(getMonthDepressions(year, month));
                  setDepPicker(null);
                }}
                style={{ marginLeft: 'auto' }}
              >Effacer</button>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.7rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Alerte si la dépression du jour ≥
              <input
                type="number"
                min={0}
                max={100}
                value={depThreshold}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  const clamped = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
                  setDepThreshold(clamped);
                  updatePreferences({ depressionAlertThreshold: clamped });
                }}
                style={{ width: '64px', padding: '0.3rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontWeight: 700, textAlign: 'center' }}
                aria-label="Seuil d'alerte dépression"
              />
              %
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.1rem' }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setDepression(depPicker.dateKey, depPicker.value);
                  setMonthDepressions(getMonthDepressions(year, month));
                  setDepPicker(null);
                }}
              >Enregistrer</button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Mantra Banner */}
      {showMantraBanner && dailyEntryMantra && (
        <div className="mantra-banner">
          <div className="mantra-banner-content">
            <span className="mantra-banner-domain">
              {MANTRA_DOMAINS.find((d) => d.id === dailyEntryMantra.domain)?.icon} {' '}
              {MANTRA_DOMAINS.find((d) => d.id === dailyEntryMantra.domain)?.name}
            </span>
            <blockquote className="mantra-banner-text">
              "{dailyEntryMantra.text}"
            </blockquote>
          </div>
          <button
            className="mantra-banner-close"
            onClick={() => setShowMantraBanner(false)}
            title="Dismiss"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      )}

      {/* Bottom bar: add habit + notes toggle */}
      <div className="bottom-bar">
        <div className="add-section">
          {showNewHabitInput ? (
            <div className="add-habit-form-wrap">
            <div className="add-habit-form">
              <input
                className="new-habit-input"
                placeholder="Nom de l'habitude..."
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddHabit();
                  if (e.key === 'Escape') { resetNewHabitForm(); }
                }}
              />
              <button className="btn btn-sm btn-primary" onClick={handleAddHabit}>Ajouter</button>
              <button className="btn btn-sm btn-ghost" onClick={resetNewHabitForm}>Annuler</button>
            </div>
            <div className="new-habit-chaos">
              <label className="chaos-toggle">
                <input
                  type="checkbox"
                  checked={newHabitChaosEnabled}
                  onChange={(e) => setNewHabitChaosEnabled(e.target.checked)}
                />
                <span>Lier à une dimension Chaos</span>
              </label>
              {newHabitChaosEnabled && (
                <div className="chaos-config">
                  <select
                    className="chaos-select"
                    value={newHabitChaosDimension}
                    onChange={(e) => setNewHabitChaosDimension(e.target.value)}
                  >
                    {getChaosDimensions().map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                  <label className="chaos-field">
                    Impact %
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={newHabitChaosImpact}
                      onChange={(e) => setNewHabitChaosImpact(Math.max(1, Math.min(100, parseInt(e.target.value || '1', 10))))}
                    />
                  </label>
                  <label className="chaos-field">
                    Fréquence
                    <select
                      className="chaos-select"
                      value={newHabitChaosPerWeek}
                      onChange={(e) => setNewHabitChaosPerWeek(parseInt(e.target.value, 10))}
                      title="Combien de fois par semaine cette habitude devrait-elle être faite ?"
                    >
                      <option value={7}>Quotidien</option>
                      <option value={6}>6×/sem</option>
                      <option value={5}>5×/sem</option>
                      <option value={4}>4×/sem</option>
                      <option value={3}>3×/sem</option>
                      <option value={2}>2×/sem</option>
                      <option value={1}>1×/sem</option>
                    </select>
                  </label>
                  <label className="chaos-field">
                    Manquée ≥ {newHabitChaosPerWeek < 7 ? 'séances' : 'jours'}
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={newHabitChaosThreshold}
                      onChange={(e) => setNewHabitChaosThreshold(Math.max(1, Math.min(90, parseInt(e.target.value || '1', 10))))}
                    />
                  </label>
                  <span className="chaos-hint">
                    {newHabitChaosPerWeek < 7
                      ? `Rater ${newHabitChaosThreshold} séance${newHabitChaosThreshold > 1 ? 's' : ''} (${newHabitChaosPerWeek}×/sem attendues) ajoute +${newHabitChaosImpact}% à ${newHabitChaosDimension}.`
                      : `Manquer cette habitude ${newHabitChaosThreshold} jour${newHabitChaosThreshold > 1 ? 's' : ''} ajoute +${newHabitChaosImpact}% à ${newHabitChaosDimension}.`}
                  </span>
                </div>
              )}
            </div>
            </div>
          ) : (
            <button className="btn btn-ghost" onClick={() => setShowNewHabitInput(true)}>
              + Nouvelle habitude
            </button>
          )}
        </div>
        <div className="notes-toggle">
          <button
            className={`btn btn-ghost ${showNewNoteInput ? 'active' : ''}`}
            onClick={() => setShowNewNoteInput(!showNewNoteInput)}
            title="Toggle notes"
          >
            Notes
          </button>
          <span className={`storage-indicator storage-${getStorageStatus()}`} title={`Storage: ${getStorageStatus()}`}>
            <svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="currentColor"/></svg>
          </span>
          <span
            className="saved-info"
            title="Click to save now"
            onClick={() => { flushSave(); }}
          >
            {savedMsg || 'Not saved yet'}
          </span>
        </div>
      </div>

      {/* Expandable notes panel */}
      {showNewNoteInput && (
        <div className="notes-panel">
          <div className="add-note-form">
            <textarea
              className="new-note-input"
              placeholder="Write a note..."
              value={newNoteContent}
              onChange={(e) => setNewNoteContent(e.target.value)}
              autoFocus
              rows={2}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.ctrlKey) handleAddNote();
                if (e.key === 'Escape') { setShowNewNoteInput(false); setNewNoteContent(''); setNewNoteCategory(''); }
              }}
            />
            <div className="add-note-row">
              <select
                className="note-category-select"
                value={newNoteCategory}
                onChange={(e) => setNewNoteCategory(e.target.value)}
                title="Tag this note as an achievement"
              >
                <option value="">— Not an achievement —</option>
                {getAchievementCategories().map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
                ))}
              </select>
              <button className="btn btn-sm btn-primary" onClick={handleAddNote}>Save</button>
            </div>
          </div>
          {notes.length > 0 && (
            <ul className="notes-list">
              {notes.map((note) => {
                const catId = note.achievementCategory;
                const cat = catId ? getAchievementCategories().find((c) => c.id === catId) : undefined;
                return (
                  <li key={note.id} className="notes-item">
                    <span className="notes-content">{note.content}</span>
                    <select
                      className={`note-category-badge ${cat ? 'tagged' : ''}`}
                      value={catId ?? ''}
                      onChange={(e) => tagNoteAchievement(note.id, e.target.value || null)}
                      title={cat ? `Achievement: ${cat.name}` : 'Tag as achievement'}
                      aria-label="Achievement category"
                      style={cat ? { background: cat.color } : undefined}
                    >
                      <option value="">Tag…</option>
                      {getAchievementCategories().map((c) => (
                        <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
                      ))}
                    </select>
                    <span className="notes-date">
                      {new Date(note.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                    </span>
                    <button className="notes-delete" onClick={() => handleDeleteNote(note.id)} title="Delete">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Toast notification */}
      {toastMsg && (
        <div className="toast">{toastMsg}</div>
      )}

      {/* Shortcuts help modal */}
      {showShortcuts && (
        <ShortcutsHelp onClose={() => setShowShortcuts(false)} />
      )}

      {/* Per-day check-in note popup */}
      {notePopup && (
        <div className="note-popup-overlay" onClick={handleNotePopupClose}>
          <div className="note-popup" onClick={(e) => e.stopPropagation()}>
            <div className="note-popup-header">
              <span className="note-popup-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{verticalAlign:'middle',marginRight:4}}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> {notePopup.habitName} — {notePopup.date}
              </span>
              <button className="note-popup-close" onClick={handleNotePopupClose} title="Close">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>
            {/* Existing notes list */}
            {notePopup.notes.length > 0 && (
              <div className="note-popup-list">
                {notePopup.notes.map((n, i) => (
                  <div key={i} className="note-popup-item">
                    <span className="note-popup-item-text">{n}</span>
                    <button
                      className="note-popup-item-del"
                      onClick={() => {
                        removeCheckInNote(notePopup.habitId, notePopup.date, i);
                        const updated = getCheckInNotes(notePopup.habitId, notePopup.date);
                        setNotePopup(prev => prev ? { ...prev, notes: updated } : null);
                        setCheckInNotes(prev => {
                          const next = new Map(prev);
                          const key = `${notePopup.habitId}::${notePopup.date}`;
                          if (updated.length > 0) next.set(key, updated);
                          else next.delete(key);
                          return next;
                        });
                      }}
                      title="Delete note"
                    >×</button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              className="note-popup-input"
              placeholder="Add a note... (Ctrl+Enter to save)"
              value={notePopupText}
              onChange={(e) => setNotePopupText(e.target.value)}
              autoFocus
              rows={3}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.ctrlKey) handleNotePopupSave();
                if (e.key === 'Escape') handleNotePopupClose();
              }}
            />
            <div className="note-popup-actions">
              <span className="note-popup-hint">Ctrl+Enter to add</span>
              <button className="btn btn-sm btn-primary" onClick={handleNotePopupSave}>Add Note</button>
              <button className="btn btn-sm btn-ghost" onClick={handleNotePopupClose}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Onboarding tutorial */}
      {showOnboarding && <OnboardingHelp onDismiss={() => setShowOnboarding(false)} />}

    </div>
  );
}

// --- Insights Hub Route : nouvelle partie Insights (refonte complete) ---
// Fusionne recos + deep + correlations top en 1 hub range.
// L'ancien InsightsView reste plus bas (compat, non utilise par la nav).
function InsightsHubRoute({
  habits,
  checkIns,
  deepInsights,
  todayDirective,
  onView,
}: {
  habits: Habit[];
  checkIns: CheckIn[];
  deepInsights: DeepInsight[];
  todayDirective: { icon: string; text: string } | null;
  onView: (v: 'grid' | 'stats' | 'correlations' | 'journal' | 'knowledge' | 'stacks') => void;
}) {
  const [storeTick, setStoreTick] = useState(0);
  useEffect(() => subscribe(() => setStoreTick((t) => t + 1)), []);

  const { recommendations, generatedAt } = useMemo(() => {
    try {
      const allData = exportAllData();
      return generateInsights(habits, checkIns, new Date(), allData.moods ?? {}, {
        urges: allData.urges ?? [],
        capacities: allData.capacities ?? [],
        capacityRatings: allData.capacityRatings ?? [],
        experiments: allData.experiments ?? [],
        notes: allData.notes ?? [],
        journalEntries: allData.journalEntries ?? [],
        reflections: allData.reflections ?? [],
      });
    } catch { return generateInsights(habits, checkIns); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits, checkIns, storeTick]);

  const visibleRecs = useMemo(() => {
    try {
      const dismissed = getDismissedRecs();
      return rotateRecommendations(recommendations, dismissed, new Date(), 10);
    } catch { return recommendations.slice(0, 10); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recommendations, storeTick]);

  // Correlations top fiables (meme source que l'onglet Corr., sans le jargon).
  const corrTopReal = useMemo(() => {
    try {
      const allData = exportAllData();
      const caps = (allData.capacities ?? []).map((c) => ({ id: c.id, name: c.name }));
      const analysis = computeCorrelationAnalysis(
        habits.filter((h) => !h.archived), checkIns,
        allData.moods ?? {}, caps, allData.capacityRatings ?? [],
        allData.energies ?? {}, allData.concentrations ?? {},
      );
      return topInsights(analysis, 4);
    } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habits, checkIns, storeTick]);

  return (
    <InsightsHubView
      habits={habits}
      checkIns={checkIns}
      deepInsights={deepInsights}
      recommendations={visibleRecs}
      corrTop={corrTopReal}
      todayDirective={todayDirective}
      generatedAt={generatedAt}
      onView={onView}
    />
  );
}
