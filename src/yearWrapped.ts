// Year Wrapped — annual recap computed locally from the user's real data.
// Pure module (no store side effects) so it is easy to test and reuse.
import type { AppData } from './types';

export interface WrappedHabit {
  id: string;
  name: string;
  color: string;
  completions: number;
  bestStreak: number;
}

export interface YearWrappedData {
  year: number;
  totalCheckIns: number;
  activeDays: number;
  activeHabits: number;
  totalHabits: number;
  monthly: number[];
  bestMonth: number | null; // 0-11
  bestDay: { date: string; count: number } | null;
  bestStreak: number;
  bestStreakHabit: string | null;
  habits: WrappedHabit[];
  moodDays: number;
  moods: { id: string; count: number }[];
  avgEnergy: number | null;
  avgConcentration: number | null;
  notesCount: number;
  achievementsCount: number;
  journalCount: number;
  emotionalEvents: number;
  emotionalClosures: number;
  boostsDone: number;
  hasData: boolean;
}

function dayNumber(dateKey: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? Math.floor(t / 86400000) : null;
}

function bestStreakOf(dates: string[]): number {
  const nums = Array.from(new Set(dates))
    .map(dayNumber)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < nums.length; i++) {
    if (nums[i] === nums[i - 1] + 1) {
      cur++;
      best = Math.max(best, cur);
    } else {
      cur = 1;
    }
  }
  return best;
}

function averageOf(map: Record<string, number> | undefined, prefix: string): number | null {
  if (!map) return null;
  const values = Object.entries(map)
    .filter(([date, v]) => date.startsWith(prefix) && typeof v === 'number' && Number.isFinite(v))
    .map(([, v]) => v);
  if (values.length === 0) return null;
  return Math.round(values.reduce((s, v) => s + v, 0) / values.length);
}

export function computeYearWrapped(data: AppData, year: number): YearWrappedData {
  const prefix = `${year}-`;
  const yearStr = String(year);

  const habitsById = new Map(data.habits.map((h) => [h.id, h]));
  const monthly = Array.from({ length: 12 }, () => 0) as number[];
  const activeDates = new Set<string>();
  const countsByDay = new Map<string, number>();
  const habitDates = new Map<string, string[]>();
  let totalCheckIns = 0;

  for (const c of data.checkIns) {
    if (!c.completed || !c.date.startsWith(prefix)) continue;
    totalCheckIns++;
    activeDates.add(c.date);
    countsByDay.set(c.date, (countsByDay.get(c.date) ?? 0) + 1);
    const month = Number(c.date.slice(5, 7)) - 1;
    if (month >= 0 && month < 12) monthly[month]++;
    if (!habitsById.has(c.habitId)) continue; // orphan record: counted in totals only
    const arr = habitDates.get(c.habitId) ?? [];
    arr.push(c.date);
    habitDates.set(c.habitId, arr);
  }

  const habits: WrappedHabit[] = [];
  for (const [id, dates] of habitDates) {
    const h = habitsById.get(id)!;
    habits.push({
      id,
      name: h.name,
      color: h.color,
      completions: dates.length,
      bestStreak: bestStreakOf(dates),
    });
  }
  habits.sort((a, b) => b.completions - a.completions || b.bestStreak - a.bestStreak || a.name.localeCompare(b.name));

  const bestStreakHabit = habits.reduce<WrappedHabit | null>(
    (best, h) => (!best || h.bestStreak > best.bestStreak ? h : best),
    null,
  );

  let bestDay: YearWrappedData['bestDay'] = null;
  for (const [date, count] of countsByDay) {
    if (!bestDay || count > bestDay.count || (count === bestDay.count && date < bestDay.date)) {
      bestDay = { date, count };
    }
  }

  let bestMonth: number | null = null;
  let bestMonthCount = 0;
  monthly.forEach((count, idx) => {
    if (count > bestMonthCount) {
      bestMonthCount = count;
      bestMonth = idx;
    }
  });

  const moodEntries = Object.entries(data.moods ?? {})
    .filter(([date, mood]) => date.startsWith(prefix) && typeof mood === 'string' && mood);
  const moodCounts = new Map<string, number>();
  for (const [, mood] of moodEntries) moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
  const moods = Array.from(moodCounts.entries())
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));

  const inYear = (iso: string | undefined) => typeof iso === 'string' && iso.slice(0, 4) === yearStr;
  const yearNotes = data.notes.filter((n) => inYear(n.createdAt));
  const yearEvents = (data.emotionalEvents ?? []).filter((e) => inYear(e.createdAt));
  const boostsDone = (data.chaosBoosts ?? []).filter((b) => typeof b.doneAt === 'string' && b.doneAt.startsWith(prefix)).length;

  const avgEnergy = averageOf(data.energies, prefix);
  const avgConcentration = averageOf(data.concentrations, prefix);

  return {
    year,
    totalCheckIns,
    activeDays: activeDates.size,
    activeHabits: habits.length,
    totalHabits: data.habits.length,
    monthly,
    bestMonth,
    bestDay,
    bestStreak: bestStreakHabit?.bestStreak ?? 0,
    bestStreakHabit: bestStreakHabit?.name ?? null,
    habits,
    moodDays: moodEntries.length,
    moods,
    avgEnergy,
    avgConcentration,
    notesCount: yearNotes.length,
    achievementsCount: yearNotes.filter((n) => !!n.achievementCategory).length,
    journalCount: (data.journalEntries ?? []).filter((j) => inYear(j.createdAt)).length,
    emotionalEvents: yearEvents.length,
    emotionalClosures: yearEvents.filter((e) => !!e.closureNote).length,
    boostsDone,
    hasData: totalCheckIns > 0 || moodEntries.length > 0 || yearNotes.length > 0
      || (data.journalEntries ?? []).some((j) => inYear(j.createdAt))
      || yearEvents.length > 0 || boostsDone > 0,
  };
}

/** Years that contain data (newest first), always including the current year. */
export function yearWrappedYears(data: AppData, currentYear = new Date().getFullYear()): number[] {
  const years = new Set<number>([currentYear]);
  const add = (v: string | undefined) => {
    if (typeof v !== 'string') return;
    const y = Number(v.slice(0, 4));
    if (Number.isInteger(y) && y >= 2000 && y <= 2100) years.add(y);
  };
  for (const c of data.checkIns) add(c.date);
  for (const d of Object.keys(data.moods ?? {})) add(d);
  for (const d of Object.keys(data.energies ?? {})) add(d);
  for (const d of Object.keys(data.concentrations ?? {})) add(d);
  for (const n of data.notes) add(n.createdAt);
  for (const j of data.journalEntries ?? []) add(j.createdAt);
  for (const e of data.emotionalEvents ?? []) add(e.createdAt);
  for (const b of data.chaosBoosts ?? []) add(b.doneAt ?? b.createdAt);
  return Array.from(years).sort((a, b) => b - a);
}
