// Reda's 2027 training plan (the "ME" profile only), set 2026-12-21:
//
//   Dec 28 - Feb 28: gym Mon (Front 1), Tue (Back 1), Wed (Front 2),
//                   Thu (Back 2); Fri rest; Sat 5k tempo; Sun long run.
//   From Mar 1:     Mon gym front, Tue short run, Wed gym back, Thu swim,
//                   Fri rest, Sat bike, Sun long run. The front and back
//                   days alternate between their two versions week to week
//                   (Front 1 / Back 1, then Front 2 / Back 2).
//
// Long run: Sundays, 6km on Jan 3 rising evenly to 23km on May 30 (the last
// Sunday before June 1), then held at 23km. Tempo/short run: a flat 5km.
// Bike: alternating weeks from Mar 1, a 45km sprint then a 90km long ride.
//
// Kept in code rather than as saved template rows so the whole plan is in
// one place; lib/schedule.ts adds PLAN_TEMPLATES as template versions, so a
// template saved later from the Fitness tab still takes over from its own
// date as usual.
import { daysBetween } from "@/lib/date";
import type { ScheduleDayType, CycleTemplateVersion } from "@/lib/schedule";
import type { ProfileSlug } from "@/lib/types";

export const PLAN_START = "2026-12-28"; // moved up from Jan 1 at the user's request (2026-12-21)
export const SPRING_START = "2027-03-01"; // a Monday

export function planActive(profileSlug: ProfileSlug, isoDate: string): boolean {
  return profileSlug === "ME" && isoDate >= PLAN_START;
}

const week = (days: ScheduleDayType[]) => [...days, ...days]; // two identical weeks, Monday first

export const PLAN_TEMPLATES: CycleTemplateVersion[] = [
  { effectiveFrom: PLAN_START, template: week(["GYM", "GYM", "GYM", "GYM", "REST", "RUN", "RUN"]) },
  { effectiveFrom: SPRING_START, template: week(["GYM", "RUN", "GYM", "SWIM", "REST", "BIKE", "RUN"]) },
];

/** Monday = 0 ... Sunday = 6. */
function weekdayIndex(isoDate: string): number {
  return (new Date(`${isoDate}T00:00:00.000Z`).getUTCDay() + 6) % 7;
}

/** Whole weeks since Mar 1, 2027, for the week-to-week alternations. */
function springWeek(isoDate: string): number {
  return Math.floor(daysBetween(SPRING_START, isoDate) / 7);
}

/** The lift day (Front 1 = A1, Back 1 = B1, Front 2 = A2, Back 2 = B2) a plan gym day gets, or null off the plan's gym days. */
export function planLiftDayKey(isoDate: string): string | null {
  const day = weekdayIndex(isoDate);
  if (isoDate < SPRING_START) return (["A1", "B1", "A2", "B2"] as const)[day] ?? null;
  const first = springWeek(isoDate) % 2 === 0;
  if (day === 0) return first ? "A1" : "A2";
  if (day === 2) return first ? "B1" : "B2";
  return null;
}

/** Long/short by weekday from Jan 1: Saturday tempo and Tuesday are short, Sunday is the long run. */
export const PLAN_RUN_VARIANT_BY_WEEKDAY = ["LONG", "SHORT", "SHORT", "SHORT", "LONG", "SHORT", "LONG"] as const; // Mon..Sun

const LONG_RUN_FIRST = "2027-01-03";
const LONG_RUN_LAST = "2027-05-30";
const LONG_RUN_START_KM = 6;
const LONG_RUN_GOAL_KM = 23;
export const TEMPO_RUN_KM = 5;

/** The plan's long run for a date: rising evenly week by week, rounded to the nearest 0.5km. */
export function longRunTargetKm(isoDate: string): number {
  const weeks = daysBetween(LONG_RUN_FIRST, LONG_RUN_LAST) / 7;
  const n = Math.min(Math.max(Math.round(daysBetween(LONG_RUN_FIRST, isoDate) / 7), 0), weeks);
  const km = LONG_RUN_START_KM + ((LONG_RUN_GOAL_KM - LONG_RUN_START_KM) * n) / weeks;
  return Math.round(km * 2) / 2;
}

export type PlanTarget = { distanceKm: number; rationale: string };

export function planRunTarget(isoDate: string, variant: "LONG" | "SHORT" | null): PlanTarget {
  if (variant === "LONG") {
    const km = longRunTargetKm(isoDate);
    return { distanceKm: km, rationale: km >= LONG_RUN_GOAL_KM ? `Goal distance: ${LONG_RUN_GOAL_KM}km.` : `Building to ${LONG_RUN_GOAL_KM}km by June 1.` };
  }
  return { distanceKm: TEMPO_RUN_KM, rationale: isoDate < SPRING_START ? "Tempo: a fast 5km." : "Short run: 5km." };
}

/** From Mar 1, alternating weeks: a 45km sprint, then a 90km long ride. Null before then. */
export function planBikeTarget(isoDate: string): PlanTarget | null {
  if (isoDate < SPRING_START) return null;
  return springWeek(isoDate) % 2 === 0
    ? { distanceKm: 45, rationale: "Sprint week: 45km, fast." }
    : { distanceKm: 90, rationale: "Long-ride week: 90km." };
}
