import { RUN_VARIANT_LABEL } from "@/lib/schedule";
import { suggestionForExercise } from "@/lib/overload";
import { liftSets } from "@/lib/liftFormat";
import { addDays, weekdayName } from "@/lib/date";
import { resolveDayEntry, resolveDayEntries, latestLiftFor, runTargetFor, bikeTargetFor, type DayEntryInfo } from "@/lib/fitnessView";
import type { FitnessData } from "@/lib/fitnessData";

/**
 * The morning "here's today's workout" notification (sent by
 * app/api/cron/morning-workout), built from the same schedule and
 * progressive-overload targets the Today card shows, so the two never
 * disagree. Pure over FitnessData: no Prisma, no network.
 */
export type MorningWorkoutMessage = { title: string; body: string; tags: string[] };

/** Short name for one scheduled activity: the lift day's own label, the run variant, or the type. */
function activityName(info: DayEntryInfo): string {
  if (info.liftDay) return info.liftDay.label;
  if (info.isGenericGymDay) return "Gym";
  if (info.isRunDay) return info.runVariant ? RUN_VARIANT_LABEL[info.runVariant] : "Run";
  if (info.isBikeDay) return "Bike";
  if (info.isRowDay) return "Row";
  if (info.isSwimDay) return "Swim";
  if (info.entry.type === "OTHER") return info.entry.customLabel || "Other";
  return "Rest day";
}

/** ntfy tag shortcodes, which the app renders as emoji next to the title. */
function activityTag(info: DayEntryInfo): string {
  if (info.entry.type === "GYM") return "muscle";
  if (info.isRunDay) return "running_shoe";
  if (info.isBikeDay) return "bike";
  if (info.isRowDay) return "rowboat";
  if (info.isSwimDay) return "swimmer";
  if (info.entry.type === "REST") return "zzz";
  return "calendar";
}

/** The detail lines under an activity: each exercise's target for a lift day, or the distance target for cardio. */
function activityLines(data: FitnessData, info: DayEntryInfo, dateStr: string): string[] {
  if (info.liftDay) {
    // One line per body part, with the day's default exercise for it and
    // that exercise's target, e.g. "• Chest (Dumbbell bench): 50lb × 9 × 3".
    return info.liftDay.slots.map((slot) => {
      const name = slot.options[0];
      const last = latestLiftFor(data, name);
      const suggestion = suggestionForExercise(name, last ? liftSets(last) : null, info.incrementLb(name));
      const label = slot.bodyPart ? `${slot.bodyPart} (${name})` : name;
      return suggestion ? `• ${label}: ${suggestion.weightLb}lb × ${suggestion.reps} × ${suggestion.sets}` : `• ${label}: first time, pick a starting weight`;
    });
  }
  if (info.isGenericGymDay) return ["No preset exercise list, so log whatever you lift."];
  if (info.isRunDay) {
    return [`Target: ${runTargetFor(data, dateStr, info.runVariant).distanceKm}km`];
  }
  if (info.isBikeDay) {
    const target = bikeTargetFor(data, dateStr);
    return [`Target: ${target.distanceKm}km`, ...(target === data.bikeSuggestion ? [] : [target.rationale])];
  }
  if (info.isRowDay) return [`Target: ${data.rowSuggestion.distanceKm}m`];
  if (info.isSwimDay) return [`Target: ${data.swimSuggestion.distanceKm}m`];
  return [];
}

/** On a rest day, the next scheduled workout within the coming week, e.g. "Thursday: Front 2". */
function nextWorkoutLine(data: FitnessData, dateStr: string): string | null {
  for (let i = 1; i <= 7; i++) {
    const date = addDays(dateStr, i);
    const info = resolveDayEntry(data, date);
    if (info.entry.type !== "REST") return `Next up ${i === 1 ? "tomorrow" : weekdayName(date)}: ${activityName(info)}`;
  }
  return null;
}

export function buildMorningWorkoutMessage(data: FitnessData, dateStr: string, note?: string | null): MorningWorkoutMessage {
  const [primary, secondary] = resolveDayEntries(data, dateStr);
  const isRest = primary.entry.type === "REST" && !secondary;

  const title = isRest
    ? `${weekdayName(dateStr)}: Rest day`
    : `${weekdayName(dateStr)}: ${activityName(primary)}${secondary ? ` + ${activityName(secondary)}` : ""}`;

  const lines: string[] = [];
  if (isRest) {
    lines.push("Nothing scheduled today. Recover well.");
    const next = nextWorkoutLine(data, dateStr);
    if (next) lines.push(next);
  } else {
    lines.push(...activityLines(data, primary, dateStr));
    if (secondary) {
      lines.push("", `Also: ${activityName(secondary)}`, ...activityLines(data, secondary, dateStr));
    }
  }

  // The profile's own line (set on the Fitness tab), last.
  if (note?.trim()) lines.push("", note.trim());

  const tags = [activityTag(primary), ...(secondary ? [activityTag(secondary)] : [])];
  return { title, body: lines.join("\n"), tags: [...new Set(tags)] };
}
