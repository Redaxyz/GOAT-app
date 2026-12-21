import { prisma } from "@/lib/prisma";
import { suggestNextRun, suggestNextBike, suggestNextRow, suggestNextSwim } from "@/lib/overload";
import { resolveLiftDays, resolveCycleTemplates, templateForDate, runVariantForDate, type ScheduleDayType, type ScheduleOverrideInfo } from "@/lib/schedule";
import { toDateInputValue, today } from "@/lib/date";
import { exerciseKey } from "@/lib/liftFormat";
import type { ProfileSlug } from "@/lib/types";

/**
 * Everything both the Home and Fitness pages need to render a "today's
 * workout" card and (on Fitness) the full suggestions/history lists —
 * fetched once here so neither page re-derives the same maps independently.
 */
export async function getFitnessData(profileId: string, profileSlug: ProfileSlug) {
  const [lifts, cardio, dayPlanRows, incrementRows, scheduleOverrideRows, scheduleExtraRows, scheduleTemplateRows] = await Promise.all([
    prisma.liftLog.findMany({ where: { profileId }, orderBy: { date: "desc" } }),
    prisma.cardioLog.findMany({ where: { profileId }, orderBy: { date: "desc" } }),
    prisma.workoutDayPlan.findMany({ where: { profileId } }),
    prisma.exerciseIncrement.findMany({ where: { profileId } }),
    prisma.scheduleOverride.findMany({ where: { profileId } }),
    prisma.scheduleExtra.findMany({ where: { profileId } }),
    prisma.scheduleTemplate.findMany({ where: { profileId } }),
  ]);

  // Both keyed by exerciseKey (case-insensitive), not the raw name.
  const incrementByExercise = new Map(incrementRows.map((row) => [exerciseKey(row.exerciseName), row.incrementLb]));

  const scheduleOverrideByDate = new Map<string, ScheduleOverrideInfo>();
  for (const row of scheduleOverrideRows) {
    scheduleOverrideByDate.set(toDateInputValue(row.date), {
      type: row.dayType as ScheduleDayType,
      customLabel: row.customLabel,
      dayKey: row.dayKey,
      runVariant: row.runVariant as ScheduleOverrideInfo["runVariant"],
    });
  }

  const scheduleExtraByDate = new Map<string, ScheduleOverrideInfo>();
  for (const row of scheduleExtraRows) {
    scheduleExtraByDate.set(toDateInputValue(row.date), {
      type: row.dayType as ScheduleDayType,
      customLabel: row.customLabel,
      dayKey: row.dayKey,
      runVariant: row.runVariant as ScheduleOverrideInfo["runVariant"],
    });
  }

  const latestByExercise = new Map<string, (typeof lifts)[number]>();
  for (const lift of lifts) {
    const key = exerciseKey(lift.exerciseName);
    if (!latestByExercise.has(key)) latestByExercise.set(key, lift);
  }

  // Every saved version of the two-week template, so each date resolves
  // against whichever one was in effect then; cycleTemplate is just the one
  // in effect today (what the edit view shows and saves over).
  const scheduleTemplates = resolveCycleTemplates(
    scheduleTemplateRows.map((r) => ({ slotIndex: r.slotIndex, dayType: r.dayType, effectiveFrom: toDateInputValue(r.effectiveFrom) })),
    profileSlug
  );
  const cycleTemplate = templateForDate(today(), scheduleTemplates);

  const latestRun = cardio.find((c) => c.type === "RUN") ?? null;
  // Long-run distance escalates off the *biggest* recent long run, not just
  // whichever one happened most recently — an easier/shorter long-run day
  // (cut short for time, weather, etc.) shouldn't drag the target back down.
  const longRuns = cardio.filter(
    (c) =>
      c.type === "RUN" &&
      runVariantForDate(toDateInputValue(c.date), scheduleTemplates, scheduleOverrideByDate, scheduleExtraByDate, profileSlug) === "LONG"
  );
  const latestLongRun = longRuns.length > 0 ? longRuns.reduce((best, cur) => (cur.distanceKm > best.distanceKm ? cur : best)) : null;
  const bikeLogs = cardio.filter((c) => c.type === "BIKE");
  const latestBike = bikeLogs[0] ?? null;
  const latestRow = cardio.find((c) => c.type === "ROW") ?? null;
  const latestSwim = cardio.find((c) => c.type === "SWIM") ?? null;

  return {
    profileSlug,
    lifts,
    cardio,
    liftDays: resolveLiftDays(dayPlanRows),
    scheduleTemplates,
    cycleTemplate,
    incrementByExercise,
    scheduleOverrideByDate,
    scheduleExtraByDate,
    latestByExercise,
    latestRun,
    bikeLogs,
    latestBike,
    latestRow,
    latestSwim,
    runSuggestion: suggestNextRun(latestRun),
    longRunSuggestion: suggestNextRun(latestLongRun),
    bikeSuggestion: suggestNextBike(bikeLogs),
    rowSuggestion: suggestNextRow(latestRow),
    swimSuggestion: suggestNextSwim(latestSwim),
  };
}

export type FitnessData = Awaited<ReturnType<typeof getFitnessData>>;
