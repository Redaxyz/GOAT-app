import { effectiveEntryForDate, extraEntryForDate, type LiftDayDef, type LiftSlot, type RunVariant, type ScheduleEntry, type ScheduleOverrideInfo } from "@/lib/schedule";
import { DEFAULT_WEIGHT_INCREMENT_LB } from "@/lib/overload";
import { toDateInputValue } from "@/lib/date";
import { exerciseKey } from "@/lib/liftFormat";
import type { FitnessData } from "@/lib/fitnessData";
import { planActive, planBikeTarget, planRunTarget } from "@/lib/trainingPlan";

/**
 * The distance target for a run or ride on a date: the 2027 plan's own
 * number when it covers that date (lib/trainingPlan.ts), otherwise the usual
 * progressive-overload suggestion.
 */
export function runTargetFor(data: FitnessData, dateStr: string, variant: RunVariant | null): { distanceKm: number; rationale: string } {
  if (planActive(data.profileSlug, dateStr)) return planRunTarget(dateStr, variant);
  return variant === "LONG" ? data.longRunSuggestion : data.runSuggestion;
}

export function bikeTargetFor(data: FitnessData, dateStr: string): { distanceKm: number; rationale: string } {
  return (planActive(data.profileSlug, dateStr) ? planBikeTarget(dateStr) : null) ?? data.bikeSuggestion;
}

/**
 * Pure view logic over FitnessData, kept out of lib/fitnessData.ts (which
 * imports Prisma for getFitnessData) so it can be called from
 * TodayWorkoutCard, a "use client" component, without dragging Prisma into
 * the client bundle — the `FitnessData` import above is type-only and is
 * erased at compile time either way.
 */
export type DayEntryInfo = {
  entry: ScheduleEntry;
  override: ScheduleOverrideInfo | null;
  liftDay: LiftDayDef | null;
  isRunDay: boolean;
  runVariant: RunVariant | null;
  isBikeDay: boolean;
  isRowDay: boolean;
  isSwimDay: boolean;
  isGenericGymDay: boolean;
  ranToday: boolean;
  bikedToday: boolean;
  rowedToday: boolean;
  swamToday: boolean;
  loggedToday: (exerciseName: string) => boolean;
  incrementLb: (exerciseName: string) => number;
};

/** The most recent log of an exercise, matched case-insensitively (see exerciseKey). */
export function latestLiftFor(data: FitnessData, name: string) {
  return data.latestByExercise.get(exerciseKey(name)) ?? null;
}

/** Whether an exercise's most recent log is on `dateStr`. */
export function liftLoggedOn(data: FitnessData, name: string, dateStr: string): boolean {
  const log = latestLiftFor(data, name);
  return log != null && toDateInputValue(log.date) === dateStr;
}

/** The weight jump to suggest for an exercise: the one last actually taken, or the 5lb default. */
export function incrementFor(data: FitnessData, name: string): number {
  return data.incrementByExercise.get(exerciseKey(name)) ?? DEFAULT_WEIGHT_INCREMENT_LB;
}

/**
 * Which of a body-part slot's exercises to show first on a given day: the one
 * already logged that day if any (so a finished slot shows what was actually
 * done), otherwise the slot's first option, the day's default.
 */
export function defaultSlotOption(data: FitnessData, slot: LiftSlot, dateStr: string): string {
  return slot.options.find((name) => liftLoggedOn(data, name, dateStr)) ?? slot.options[0];
}

function buildDayEntryInfo(data: FitnessData, dateStr: string, entry: ScheduleEntry, override: ScheduleOverrideInfo | null): DayEntryInfo {
  const liftDay = entry.dayKey ? data.liftDays.find((d) => d.dayKey === entry.dayKey) ?? null : null;

  return {
    entry,
    override,
    liftDay,
    isRunDay: entry.type === "RUN",
    runVariant: entry.runVariant ?? null,
    isBikeDay: entry.type === "BIKE",
    isRowDay: entry.type === "ROW",
    isSwimDay: entry.type === "SWIM",
    isGenericGymDay: entry.type === "GYM" && !liftDay,
    ranToday: data.latestRun != null && toDateInputValue(data.latestRun.date) === dateStr,
    bikedToday: data.latestBike != null && toDateInputValue(data.latestBike.date) === dateStr,
    rowedToday: data.latestRow != null && toDateInputValue(data.latestRow.date) === dateStr,
    swamToday: data.latestSwim != null && toDateInputValue(data.latestSwim.date) === dateStr,
    loggedToday: (name: string) => liftLoggedOn(data, name, dateStr),
    incrementLb: (name: string) => incrementFor(data, name),
  };
}

/** Resolves the effective schedule entry (and today-specific "already logged?" flags) for one date. Works for any date, not just today. */
export function resolveDayEntry(data: FitnessData, dateStr: string): DayEntryInfo {
  const entry = effectiveEntryForDate(dateStr, data.liftDays, data.scheduleTemplates, data.scheduleOverrideByDate, data.profileSlug);
  const override = data.scheduleOverrideByDate.get(dateStr) ?? null;
  return buildDayEntryInfo(data, dateStr, entry, override);
}

/** Both scheduled entries for a date — just [primary], or [primary, secondary] on a two-workout day (added via the calendar's "+"). */
export function resolveDayEntries(data: FitnessData, dateStr: string): DayEntryInfo[] {
  const primary = resolveDayEntry(data, dateStr);
  const extra = extraEntryForDate(dateStr, data.scheduleExtraByDate);
  return extra ? [primary, buildDayEntryInfo(data, dateStr, extra, null)] : [primary];
}
