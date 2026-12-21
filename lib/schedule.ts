// Training split. A profile owns its own ordered list of gym-day variants —
// not a fixed A1/B1/A2/B2 set — so days can be renamed and more of them
// added (see WorkoutDayPlan). DEFAULT_LIFT_DAYS is just the starting point
// for a brand new profile that hasn't saved anything yet.

import { daysBetween, addDays, dateOnly } from "@/lib/date";
import type { ProfileSlug } from "@/lib/types";
import { PLAN_RUN_VARIANT_BY_WEEKDAY, PLAN_START, PLAN_TEMPLATES, planActive, planLiftDayKey } from "@/lib/trainingPlan";

export type DayKey = string;

/**
 * One line of a lift day. Either a body part with the exercises that can fill
 * it, written "Chest: Dumbbell bench | Bench press | Chest press", so the
 * exercise can be picked on the day; or a plain single exercise, written as
 * just its name (bodyPart null). The first option is the day's default.
 * Each option is still logged and progressed as its own exercise.
 */
export type LiftSlot = { bodyPart: string | null; options: string[] };

/** `exercises` is every option across all slots, flattened and de-duplicated, for places that just need the list (the "Log a lift" picker). */
export type LiftDayDef = { dayKey: DayKey; label: string; slots: LiftSlot[]; exercises: string[] };

export function parseLiftSlots(text: string): LiftSlot[] {
  return parseExercisesText(text)
    .map((line): LiftSlot => {
      const colon = line.indexOf(":");
      if (colon < 0) return { bodyPart: null, options: [line] };
      const options = line
        .slice(colon + 1)
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      return { bodyPart: line.slice(0, colon).trim() || null, options };
    })
    .filter((slot) => slot.options.length > 0);
}

export function formatLiftSlots(slots: LiftSlot[]): string {
  return slots.map((s) => (s.bodyPart ? `${s.bodyPart}: ${s.options.join(" | ")}` : s.options[0])).join("\n");
}

function liftDayFromText(dayKey: DayKey, label: string, text: string): LiftDayDef {
  const slots = parseLiftSlots(text);
  return { dayKey, label, slots, exercises: [...new Set(slots.flatMap((s) => s.options))] };
}

export const DEFAULT_LIFT_DAYS: LiftDayDef[] = [
  liftDayFromText("A1", "Day A1", "Dumbbell bench\nBulgarian split squat\nPreacher curl\nAbs\nLateral raise"),
  liftDayFromText("B1", "Day B1", "RDL\nChest supported row\nSkull crusher\nFace pulls\nLat pulldown"),
  liftDayFromText("A2", "Day A2", "Bench press\nHack squat\nBicep curl\nAbs\nLateral raise"),
  liftDayFromText("B2", "Day B2", "Hamstring curl\nBent over row\nTricep pushdown\nShoulder press\nPull ups"),
];

/** A profile's own saved day list, in order — or the defaults if they haven't saved any yet. */
export function resolveLiftDays(rows: { dayKey: string; label: string; exercises: string; sortOrder: number }[]): LiftDayDef[] {
  if (rows.length === 0) return DEFAULT_LIFT_DAYS;
  return [...rows].sort((a, b) => a.sortOrder - b.sortOrder).map((r) => liftDayFromText(r.dayKey, r.label, r.exercises));
}

/** A lift day's text split into its trimmed, non-empty lines (one slot or exercise per line). */
export function parseExercisesText(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---- Two-week schedule ----------------------------------------------------
// A repeating 14-day cycle of activity slots (0-13). The built-in default is
// 6 gym, 5 run, 2 bike (bike on Saturday) and a rest day on the cycle's last
// Sunday (slot 13), but every slot, rest included, is editable. Turning any
// single date into rest is a one-day override (see effectiveEntryForDate)
// that never moves anything else.
//
// The template is *versioned* (see CycleTemplateVersion): saving a new one
// starts applying it from a given date onward, and every earlier date keeps
// resolving against whichever version was in effect back then. So switching
// to e.g. a winter split never rewrites past calendar days, never
// reclassifies past runs as long/short, and never jumps the lift-day
// rotation (see gymSlotsBefore). Gym rotates
// continuously through the profile's lift days (front1/back1/front2/back2/...)
// *across* cycle boundaries rather than resetting every two weeks — so which
// lift day lands on a given date depends on how many gym slots have come
// before it since CYCLE_ANCHOR, not just its position within its own cycle.
// Run is different: its long/short variant is a fixed property of the
// weekday (see RUN_VARIANT_BY_WEEKDAY below) — Monday/Tuesday/Friday runs
// are always long, Wednesday/Thursday always short (Wednesday being the
// earliest workday, no room for a long run) — rather than a rotating count,
// since a rotating count over an odd number of run slots per cycle (5) would
// silently flip every weekday's variant every other cycle.
//
// CYCLE_ANCHOR is a fixed Monday that always starts slot 0 — the cycle is
// computed from how many days a given date is from this anchor, so it never
// drifts regardless of when the app is opened.
const CYCLE_ANCHOR = "2026-08-17"; // a Monday

export type ScheduleDayType = "GYM" | "RUN" | "BIKE" | "ROW" | "SWIM" | "REST" | "OTHER";
export type RunVariant = "LONG" | "SHORT";

export const RUN_VARIANT_LABEL: Record<RunVariant, string> = { LONG: "Long run", SHORT: "5k pace" };

/**
 * A saved per-date override (or, in ScheduleExtra's case, a second/"extra"
 * workout on the same date) — customLabel only applies when type is
 * "OTHER". dayKey picks a specific lift day when type is "GYM"; runVariant
 * picks long/short when type is "RUN". Both are optional on an *override* —
 * left unset, GYM/RUN fall back to whatever the template already had for
 * that date — but effectively required on an *extra*, since there's no
 * template to fall back to for a second, purely ad hoc workout.
 */
export type ScheduleOverrideInfo = { type: ScheduleDayType; customLabel: string | null; dayKey?: string | null; runVariant?: RunVariant | null };

export type ScheduleEntry = { type: ScheduleDayType; dayKey: DayKey | null; customLabel?: string | null; runVariant?: RunVariant | null };

// The 14 slots (0-13) of the base pattern, the last being the default rest
// day described above. Only the *type* per slot is a built-in default; a
// profile can rearrange it slot by slot
// through the edit view (see ScheduleTemplate / resolveCycleTemplate), and
// each profile's choices are saved independently (a plain default here never
// overrides anyone who has already customized their own). Which specific
// gym-day variant lands on a given slot is always a continuous rotation (see
// gymDayKeyForGlobalRank) — so adding a 5th lift day just spreads the
// rotation across five variants instead of four, no separate redesign
// needed. A RUN slot's long/short variant is fixed by its weekday instead
// (see RUN_VARIANT_BY_WEEKDAY) — this default template only puts RUN on
// Tuesday/Thursday, so it reads as a plain alternation without leaning on
// any one person's specific weekly constraints.
export const DEFAULT_CYCLE_TYPE_TEMPLATE: ScheduleDayType[] = [
  "GYM", // Week 1 Mon
  "RUN", // Week 1 Tue — long run
  "GYM", // Week 1 Wed
  "RUN", // Week 1 Thu — 5k pace
  "GYM", // Week 1 Fri
  "BIKE", // Week 1 Sat
  "GYM", // Week 1 Sun
  "GYM", // Week 2 Mon
  "RUN", // Week 2 Tue — long run
  "GYM", // Week 2 Wed
  "RUN", // Week 2 Thu — 5k pace
  "GYM", // Week 2 Fri
  "BIKE", // Week 2 Sat
  "REST", // Week 2 Sun
];

export const CYCLE_LENGTH = DEFAULT_CYCLE_TYPE_TEMPLATE.length; // 14

/**
 * One version of a profile's two-week template: `template` applies to every
 * date from `effectiveFrom` ("YYYY-MM-DD") up to the next version's
 * effectiveFrom. A profile's versions are always sorted oldest first, and the
 * first one always starts at CYCLE_ANCHOR (see resolveCycleTemplates), so
 * every date has exactly one version in effect.
 */
export type CycleTemplateVersion = { effectiveFrom: string; template: ScheduleDayType[] };

/** Rows of one saved version, slot by slot, falling back to the built-in default for any slot it doesn't cover (e.g. slot 13 on templates saved before rest became editable). */
function resolveSlots(rows: { slotIndex: number; dayType: string }[]): ScheduleDayType[] {
  const bySlot = new Map(rows.map((r) => [r.slotIndex, r.dayType as ScheduleDayType]));
  return DEFAULT_CYCLE_TYPE_TEMPLATE.map((defaultType, i) => bySlot.get(i) ?? defaultType);
}

/**
 * A profile's saved template versions, oldest first. With nothing saved, or nothing saved as early as CYCLE_ANCHOR, the built-in default covers everything before the first saved version.
 * For "ME", the 2027 training plan's versions (lib/trainingPlan.ts) slot in by date too; a version saved on the same date wins.
 */
export function resolveCycleTemplates(rows: { slotIndex: number; dayType: string; effectiveFrom: string }[], profileSlug?: ProfileSlug): CycleTemplateVersion[] {
  const saved = resolveSavedTemplates(rows);
  if (profileSlug !== "ME") return saved;
  const savedDates = new Set(saved.map((v) => v.effectiveFrom));
  return [...saved, ...PLAN_TEMPLATES.filter((v) => !savedDates.has(v.effectiveFrom)).map((v) => ({ ...v, template: [...v.template] }))].sort((a, b) =>
    a.effectiveFrom < b.effectiveFrom ? -1 : a.effectiveFrom > b.effectiveFrom ? 1 : 0
  );
}

function resolveSavedTemplates(rows: { slotIndex: number; dayType: string; effectiveFrom: string }[]): CycleTemplateVersion[] {
  const byStart = new Map<string, { slotIndex: number; dayType: string }[]>();
  for (const row of rows) {
    const start = row.effectiveFrom < CYCLE_ANCHOR ? CYCLE_ANCHOR : row.effectiveFrom;
    byStart.set(start, [...(byStart.get(start) ?? []), row]);
  }
  const versions = [...byStart.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([effectiveFrom, versionRows]) => ({ effectiveFrom, template: resolveSlots(versionRows) }));
  if (versions.length === 0 || versions[0].effectiveFrom > CYCLE_ANCHOR) {
    versions.unshift({ effectiveFrom: CYCLE_ANCHOR, template: [...DEFAULT_CYCLE_TYPE_TEMPLATE] });
  }
  return versions;
}

/** Index of the version in effect on `isoDate`: the latest one starting on or before it (or the first, for dates before CYCLE_ANCHOR). */
function versionIndexForDate(isoDate: string, versions: CycleTemplateVersion[]): number {
  let index = 0;
  for (let i = 1; i < versions.length; i++) {
    if (versions[i].effectiveFrom <= isoDate) index = i;
  }
  return index;
}

/** The two-week template in effect on `isoDate`. Also what the edit view shows and saves over, called with today's date. */
export function templateForDate(isoDate: string, versions: CycleTemplateVersion[]): ScheduleDayType[] {
  return versions[versionIndexForDate(isoDate, versions)].template;
}

/** Human label for a cycle slot, e.g. "Week 1 — Monday", for the edit view. */
export function cycleSlotLabel(slotIndex: number): string {
  const week = slotIndex < 7 ? "Week 1" : "Week 2";
  const weekday = dateOnly(addDays(CYCLE_ANCHOR, slotIndex)).toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" });
  return `${week} — ${weekday}`;
}

/** Which slot (0-13) of the two-week cycle `isoDate` falls on. */
export function cycleSlotForDate(isoDate: string): number {
  return mod(daysBetween(CYCLE_ANCHOR, isoDate), CYCLE_LENGTH);
}

/** How many `type` slots `template` puts on the days from CYCLE_ANCHOR up to (not including) `isoDate`. Negative for dates before the anchor. Closed form, so it's cheap at any distance. */
function typeSlotsSinceAnchor(template: ScheduleDayType[], type: ScheduleDayType, isoDate: string): number {
  const diff = daysBetween(CYCLE_ANCHOR, isoDate);
  const fullCycles = Math.floor(diff / CYCLE_LENGTH);
  const perCycle = template.filter((t) => t === type).length;
  const partial = template.slice(0, diff - fullCycles * CYCLE_LENGTH).filter((t) => t === type).length;
  return fullCycles * perCycle + partial;
}

/**
 * How many template GYM slots came before `isoDate`, counted across every
 * template version that was in effect along the way. Each version only
 * contributes the gym days of its own date range, which is what keeps the
 * lift-day rotation continuous when the template changes: the first gym day
 * under a new template picks up right after the last one under the old.
 */
function gymSlotsBefore(isoDate: string, versions: CycleTemplateVersion[]): number {
  const current = versionIndexForDate(isoDate, versions);
  let count = 0;
  for (let i = 0; i <= current; i++) {
    const start = i === 0 ? CYCLE_ANCHOR : versions[i].effectiveFrom;
    const end = i === current ? isoDate : versions[i + 1].effectiveFrom;
    count += typeSlotsSinceAnchor(versions[i].template, "GYM", end) - typeSlotsSinceAnchor(versions[i].template, "GYM", start);
  }
  // (A date before the anchor only ever has version 0 in effect, and comes
  // out negative here, the same as the single-template formula used to give.)
  return count;
}

/** Positive modulo — JS's `%` keeps the sign of its left operand, which breaks wraparound for ranks that could go negative. */
function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** The lift day for the `globalRank`-th GYM slot since CYCLE_ANCHOR — continuous across cycles, so cycle 2 picks up rotating right where cycle 1 left off instead of restarting at the first lift day. */
function gymDayKeyForGlobalRank(globalRank: number, liftDays: LiftDayDef[]): DayKey | null {
  if (liftDays.length === 0) return null;
  return liftDays[mod(globalRank, liftDays.length)].dayKey;
}

// Reda actually did Back 2 on 2026-09-06, not the rotation's Back 1 — this
// shifts every GYM slot's phase by a constant so the rotation continues from
// what really happened instead of drifting out of sync with it. A flat
// offset doesn't disturb the rotation's continuity (each slot still picks up
// exactly where the previous one left off), it just relabels every slot by
// the same number of turns. Reda-specific, like RUN_VARIANT_BY_WEEKDAY.
const GYM_ROTATION_OFFSET = 2;

// Run variant is a fixed property of the weekday, not a rotating counter —
// Monday/Tuesday/Friday runs are always long, Wednesday/Thursday always
// short (an alternating L,S,L,S,L across the base week: Tue,Thu,Mon,Wed,Fri).
// A rotating cross-cycle counter was tried first, but 5 run slots per cycle
// is odd, so it silently flipped every fixed weekday's variant every other
// cycle — which is exactly how a Wednesday run ended up long, and a Friday
// one short, in the first place. The winter split (gym Mon/Tue/Thu/Fri, runs
// on the weekend, from 2026-12-03) makes Saturday the long run and Sunday the
// 5k-pace one. No template before that put a run on a Sunday, so making
// Sunday SHORT doesn't reclassify any past run.
const RUN_VARIANT_BY_WEEKDAY: RunVariant[] = ["LONG", "LONG", "SHORT", "SHORT", "LONG", "LONG", "SHORT"]; // Mon, Tue, Wed, Thu, Fri, Sat, Sun

/** The run variant for base-template slot `i` (0 = Monday of week 1) — a pure function of its weekday, so it never drifts cycle to cycle. From the 2027 plan on, its own weekday table applies (Saturday tempo, Sunday long, Tuesday short). */
function runVariantForBaseSlot(i: number, isoDate: string): RunVariant {
  return isoDate >= PLAN_START ? PLAN_RUN_VARIANT_BY_WEEKDAY[i % 7] : RUN_VARIANT_BY_WEEKDAY[i % 7];
}

/**
 * The template's default schedule entry for a date, before any user swap,
 * from whichever template version was in effect on that date. The long/short
 * run distinction is Reda's own personal schedule preference (see
 * RUN_VARIANT_BY_WEEKDAY), not a general app feature, so it only applies to
 * the "ME" profile. Everyone else gets a plain "RUN", since it's not clear
 * another profile would want the same weekday split.
 */
export function templateEntryForDate(
  isoDate: string,
  liftDays: LiftDayDef[],
  templates: CycleTemplateVersion[],
  profileSlug: ProfileSlug
): ScheduleEntry {
  const slot = cycleSlotForDate(isoDate);
  const type = templateForDate(isoDate, templates)[slot];
  if (type === "GYM") {
    // The 2027 plan fixes which lift day each gym weekday gets.
    const planned = planActive(profileSlug, isoDate) ? planLiftDayKey(isoDate) : null;
    if (planned && liftDays.some((d) => d.dayKey === planned)) return { type: "GYM", dayKey: planned };
    const globalRank = gymSlotsBefore(isoDate, templates) + (profileSlug === "ME" ? GYM_ROTATION_OFFSET : 0);
    return { type: "GYM", dayKey: gymDayKeyForGlobalRank(globalRank, liftDays) };
  }
  if (type === "RUN") {
    return { type: "RUN", dayKey: null, runVariant: profileSlug === "ME" ? runVariantForBaseSlot(slot, isoDate) : null };
  }
  return { type, dayKey: null };
}

/**
 * The effective schedule entry for a date once a user swap is applied.
 * Swapping to GYM/RUN uses the override's own explicit dayKey/runVariant if
 * it set one (picking a specific lift day or run variant directly, however
 * that date was templated); otherwise it carries over the template's own
 * dayKey/runVariant if the template's type already matched, or falls back to
 * a generic "gym day"/variant-less run. Swapping to REST just makes that one
 * date a rest day — no other date in the calendar moves.
 */
export function effectiveEntryForDate(
  isoDate: string,
  liftDays: LiftDayDef[],
  templates: CycleTemplateVersion[],
  scheduleOverrideByDate: Map<string, ScheduleOverrideInfo>,
  profileSlug: ProfileSlug
): ScheduleEntry {
  const template = templateEntryForDate(isoDate, liftDays, templates, profileSlug);
  const override = scheduleOverrideByDate.get(isoDate) ?? null;
  if (override == null) return template;
  if (override.type === "GYM") {
    return { type: "GYM", dayKey: override.dayKey ?? (template.type === "GYM" ? template.dayKey : null) };
  }
  if (override.type === "RUN") {
    return { type: "RUN", dayKey: null, runVariant: override.runVariant ?? (template.type === "RUN" ? template.runVariant ?? null : null) };
  }
  if (override.type === template.type) return template;
  return { type: override.type, dayKey: null, customLabel: override.type === "OTHER" ? override.customLabel : null };
}

/**
 * A date's second, additive workout (added via the calendar's "+"), if any —
 * fully explicit about dayKey/runVariant since there's no rotation to fall
 * back to for an ad hoc extra the way effectiveEntryForDate can fall back to
 * the template.
 */
export function extraEntryForDate(isoDate: string, scheduleExtraByDate: Map<string, ScheduleOverrideInfo>): ScheduleEntry | null {
  const extra = scheduleExtraByDate.get(isoDate);
  if (!extra) return null;
  if (extra.type === "GYM") return { type: "GYM", dayKey: extra.dayKey ?? null };
  if (extra.type === "RUN") return { type: "RUN", dayKey: null, runVariant: extra.runVariant ?? null };
  return { type: extra.type, dayKey: null, customLabel: extra.type === "OTHER" ? extra.customLabel : null };
}

/** Every scheduled entry for a date — just the primary one, or [primary, extra] on a two-workout day. */
export function effectiveEntriesForDate(
  isoDate: string,
  liftDays: LiftDayDef[],
  templates: CycleTemplateVersion[],
  scheduleOverrideByDate: Map<string, ScheduleOverrideInfo>,
  scheduleExtraByDate: Map<string, ScheduleOverrideInfo>,
  profileSlug: ProfileSlug
): ScheduleEntry[] {
  const primary = effectiveEntryForDate(isoDate, liftDays, templates, scheduleOverrideByDate, profileSlug);
  const extra = extraEntryForDate(isoDate, scheduleExtraByDate);
  return extra ? [primary, extra] : [primary];
}

/**
 * The scheduled run variant for a date, if it resolves to a RUN day (primary
 * or extra) — used to classify a *logged* run as long vs. short after the
 * fact, since CardioLog itself has no notion of variant, only
 * distance/duration. An ad hoc swap into RUN with no explicit variant has no
 * variant (null), same as effectiveEntryForDate itself.
 */
export function runVariantForDate(
  isoDate: string,
  templates: CycleTemplateVersion[],
  scheduleOverrideByDate: Map<string, ScheduleOverrideInfo>,
  scheduleExtraByDate: Map<string, ScheduleOverrideInfo>,
  profileSlug: ProfileSlug
): RunVariant | null {
  const primary = effectiveEntryForDate(isoDate, [], templates, scheduleOverrideByDate, profileSlug);
  if (primary.type === "RUN") return primary.runVariant ?? null;
  const extra = extraEntryForDate(isoDate, scheduleExtraByDate);
  return extra?.type === "RUN" ? extra.runVariant ?? null : null;
}

/** Display label for an entry — the run variant's own label, the custom text for an "OTHER" day, or the type's fixed name. */
export function entryLabel(entry: ScheduleEntry): string {
  if (entry.type === "OTHER") return entry.customLabel || "Other";
  if (entry.type === "RUN" && entry.runVariant) return RUN_VARIANT_LABEL[entry.runVariant];
  return SCHEDULE_TYPE_LABEL[entry.type];
}

export const SCHEDULE_TYPE_LABEL: Record<ScheduleDayType, string> = {
  GYM: "Gym",
  RUN: "Run",
  BIKE: "Bike",
  ROW: "Row",
  SWIM: "Swim",
  REST: "Rest",
  OTHER: "Other",
};
