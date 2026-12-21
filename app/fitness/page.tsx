import Link from "next/link";
import { requireActiveProfile } from "@/lib/session";
import { submitLift, updateWorkoutDayPlans, addWorkoutDay, updateScheduleTemplate, setMorningMessage } from "@/app/actions";
import { MAX_LIFT_SETS } from "@/lib/overload";
import { getFitnessData } from "@/lib/fitnessData";
import { resolveDayEntry, runTargetFor } from "@/lib/fitnessView";
import { liftSets, formatSetsLb, liftDayAbbr, exerciseKey } from "@/lib/liftFormat";
import {
  effectiveEntryForDate,
  extraEntryForDate,
  cycleSlotLabel,
  cycleSlotForDate,
  formatLiftSlots,
  SCHEDULE_TYPE_LABEL,
  RUN_VARIANT_LABEL,
  type LiftDayDef,
  type ScheduleDayType,
  type ScheduleEntry,
} from "@/lib/schedule";
import { today, formatDateLabel, toDateInputValue, dateOnly, addDays } from "@/lib/date";
import type { CardioType, ProfileSlug } from "@/lib/types";
import { PencilIcon } from "@/app/components/icons";
import Row from "@/app/components/Row";
import SubmitButton from "@/app/components/SubmitButton";
import MonthCalendar, { type CalendarCell } from "@/app/components/MonthCalendar";
import TodayWorkoutCard, { LiftDaySlots, CardioRow } from "@/app/components/TodayWorkoutCard";
import LogCardioForm from "@/app/components/LogCardioForm";

const CARDIO_TYPE_LABEL: Record<CardioType, string> = { RUN: "Run", BIKE: "Bike", ROW: "Row", SWIM: "Swim" };

export default async function FitnessPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const profile = await requireActiveProfile();
  const { edit } = await searchParams;

  const data = await getFitnessData(profile.id, profile.slug as ProfileSlug);

  if (edit === "1") {
    return <EditView liftDays={data.liftDays} cycleTemplate={data.cycleTemplate} todaySlot={cycleSlotForDate(today())} />;
  }

  const todayStr = today();
  // Every exercise ever logged, most recently done first, grouped
  // case-insensitively (see exerciseKey), including ones no longer in any
  // lift day, so swapping exercises around never hides old progress.
  const liftHistory = new Map<string, { name: string; logs: typeof data.lifts }>();
  for (const lift of data.lifts) {
    const key = exerciseKey(lift.exerciseName);
    const group = liftHistory.get(key) ?? { name: lift.exerciseName, logs: [] };
    group.logs.push(lift);
    liftHistory.set(key, group);
  }
  const info = resolveDayEntry(data, todayStr);
  const otherLiftDays = data.liftDays.filter((d) => d.dayKey !== info.entry.dayKey);
  // Cardio types the current template no longer schedules (e.g. bike over
  // the winter) drop out of the suggestions list. Their history stays below
  // and on Progress, and they can still be swapped in for a single day.
  const scheduledTypes = new Set(data.cycleTemplate);

  const calendarMonth = dateOnly(todayStr);
  const year = calendarMonth.getUTCFullYear();
  const month = calendarMonth.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstOfMonthStr = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const leadingBlanks = dateOnly(firstOfMonthStr).getUTCDay();
  // Shared by primary and secondary calendar entries — which lift day (if
  // any) an entry resolves to, and its display label (a specific lift day's
  // full name, a run variant's label with the projected long-run distance,
  // or whatever custom text an "OTHER" entry carries).
  const describeEntry = (entry: ScheduleEntry, date: string): { liftDay: LiftDayDef | null; label: string | null } => {
    const liftDay = entry.type === "GYM" && entry.dayKey ? data.liftDays.find((d) => d.dayKey === entry.dayKey) ?? null : null;
    const label =
      entry.type === "RUN" && entry.runVariant
        ? entry.runVariant === "LONG"
          ? `${RUN_VARIANT_LABEL.LONG} — ${runTargetFor(data, date, "LONG").distanceKm}km`
          : RUN_VARIANT_LABEL[entry.runVariant]
        : liftDay
        ? liftDay.label
        : entry.customLabel ?? null;
    return { liftDay, label };
  };

  const calendarCells: CalendarCell[] = Array.from({ length: daysInMonth }, (_, i) => {
    const date = addDays(firstOfMonthStr, i);
    const entry = effectiveEntryForDate(date, data.liftDays, data.scheduleTemplates, data.scheduleOverrideByDate, data.profileSlug);
    const override = data.scheduleOverrideByDate.get(date) ?? null;
    const primary = describeEntry(entry, date);
    // Short runs get a small "(s)" marker in the calendar; long runs show the
    // actual projected distance (the same +0.5km-off-the-last-long-run value
    // as the Today card's target); gym days show which specific lift day it
    // is (e.g. "G - F2") instead of a plain "Gym" abbreviation.
    const note =
      entry.type === "RUN" && entry.runVariant === "SHORT"
        ? "R(s)"
        : entry.type === "RUN" && entry.runVariant === "LONG"
        ? `${runTargetFor(data, date, "LONG").distanceKm}km`
        : primary.liftDay
        ? `G - ${liftDayAbbr(primary.liftDay.label)}`
        : null;

    const extraEntry = extraEntryForDate(date, data.scheduleExtraByDate);
    const secondary = extraEntry
      ? {
          type: extraEntry.type,
          dayKey: extraEntry.dayKey ?? null,
          runVariant: extraEntry.runVariant ?? null,
          label: describeEntry(extraEntry, date).label || SCHEDULE_TYPE_LABEL[extraEntry.type],
        }
      : null;

    return {
      date,
      day: i + 1,
      type: entry.type,
      dayKey: entry.dayKey ?? null,
      runVariant: entry.runVariant ?? null,
      customLabel: primary.label,
      note,
      isToday: date === todayStr,
      isOverridden: override != null,
      secondary,
    };
  });
  const monthLabel = calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-10">
      <section>
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-2xl font-extrabold">Fitness</h1>
          <Link
            href="/fitness?edit=1"
            aria-label="Edit workout days"
            title="Edit workout days"
            className="p-2 rounded-full hover:bg-theme-accent/10 active:scale-95 transition"
          >
            <PencilIcon className="w-5 h-5" />
          </Link>
        </div>

        <MonthCalendar monthLabel={monthLabel} cells={calendarCells} leadingBlanks={leadingBlanks} liftDays={data.liftDays} />

        <TodayWorkoutCard data={data} dateStr={todayStr} />

        <h2 className="text-lg font-extrabold mb-3">Suggested next targets</h2>
        {otherLiftDays.map((day) => (
          <div key={day.dayKey} className="mb-5">
            <div className="text-sm font-bold opacity-60 uppercase tracking-wide mb-1">{day.label}</div>
            <LiftDaySlots data={data} slots={day.slots} dateStr={todayStr} isToday={false} />
          </div>
        ))}

        {!info.isRunDay && (
          <CardioRow label="Run" isToday={false} doneToday={false} lastLog={data.latestRun} suggestion={data.runSuggestion} cardioType="RUN" />
        )}
        {!info.isBikeDay && scheduledTypes.has("BIKE") && (
          <CardioRow label="Bike" isToday={false} doneToday={false} lastLog={data.latestBike} suggestion={data.bikeSuggestion} cardioType="BIKE" />
        )}
        {!info.isRowDay && (
          <CardioRow label="Row" isToday={false} doneToday={false} lastLog={data.latestRow} suggestion={data.rowSuggestion} cardioType="ROW" />
        )}
        {!info.isSwimDay && (
          <CardioRow label="Swim" isToday={false} doneToday={false} lastLog={data.latestSwim} suggestion={data.swimSuggestion} cardioType="SWIM" />
        )}
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-1">Morning notification</h2>
        <p className="text-sm font-semibold opacity-70 mb-3">
          Sent at 7 AM with the day&apos;s workout. Anything you write here goes at the end of it, every day, until you change it.
        </p>
        <form action={setMorningMessage} className="space-y-3">
          <textarea
            name="morningMessage"
            defaultValue={profile.morningMessage ?? ""}
            maxLength={500}
            rows={3}
            placeholder="e.g. Magnesium and omega-3 with breakfast."
            className="w-full rounded-2xl border-2 border-theme-accent/30 bg-transparent p-3 font-semibold"
          />
          <SubmitButton className="px-4 py-2 rounded-full bg-theme-accent text-theme-own font-extrabold active:scale-95 transition">Save message</SubmitButton>
        </form>
      </section>

      <section className="grid sm:grid-cols-2 gap-x-10 gap-y-10">
        <div>
          <h2 className="text-lg font-extrabold mb-3">Log a lift</h2>
          <form action={submitLift}>
            <Row>
              <label htmlFor="exerciseName" className="text-lg font-bold opacity-70">
                Exercise
              </label>
              <select
                id="exerciseName"
                name="exerciseName"
                required
                defaultValue=""
                className="text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
              >
                <option value="" disabled>
                  Select exercise
                </option>
                {data.liftDays.map((day) => (
                  <optgroup key={day.dayKey} label={day.label}>
                    {day.exercises.map((ex) => (
                      <option key={ex} value={ex}>
                        {ex}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Row>
            <Row>
              <label htmlFor="lift-date" className="text-lg font-bold opacity-70">
                Date
              </label>
              <input
                id="lift-date"
                type="date"
                name="date"
                defaultValue={today()}
                max={today()}
                className="text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
              />
            </Row>
            <p className="text-xs font-semibold opacity-60 mt-2 mb-1">Set 1 is required — leave the rest blank to skip them.</p>
            {Array.from({ length: MAX_LIFT_SETS }, (_, i) => i + 1).map((setNum) => (
              <Row key={setNum}>
                <span className="text-lg font-bold opacity-70">Set {setNum}</span>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={`Set ${setNum} weight (lb)`}
                    type="number"
                    step="0.5"
                    name={`setWeightLb${setNum}`}
                    required={setNum === 1}
                    placeholder="lb"
                    className="w-16 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
                  />
                  <input
                    aria-label={`Set ${setNum} reps`}
                    type="number"
                    name={`setReps${setNum}`}
                    required={setNum === 1}
                    placeholder="reps"
                    className="w-16 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
                  />
                </div>
              </Row>
            ))}
            <SubmitButton className="w-full mt-6 px-6 py-3.5 rounded-full bg-theme-accent text-theme-own text-base font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition">
              Log lift
            </SubmitButton>
          </form>
        </div>

        <div>
          <h2 className="text-lg font-extrabold mb-3">Log cardio</h2>
          <LogCardioForm />
        </div>
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Every logged lift</h2>
        {data.lifts.length === 0 && <p className="text-lg font-bold opacity-70">No lifts logged yet.</p>}
        {[...liftHistory.entries()].map(([key, { name, logs }]) => (
          <div key={key} className="py-3.5 border-b-2 border-theme-accent/15">
            <div className="text-lg font-extrabold mb-1">{name}</div>
            {logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-4 text-sm font-bold opacity-70">
                <span>{formatDateLabel(l.date)}</span>
                <span>{formatSetsLb(liftSets(l))}</span>
              </div>
            ))}
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Every logged cardio session</h2>
        {data.cardio.length === 0 && <p className="text-lg font-bold opacity-70">No cardio logged yet.</p>}
        {data.cardio.map((c) => {
          const unit = c.type === "ROW" || c.type === "SWIM" ? "m" : "km";
          return (
            <div key={c.id} className="flex items-center justify-between gap-4 py-3.5 border-b-2 border-theme-accent/15 text-lg font-bold">
              <span>{CARDIO_TYPE_LABEL[c.type as CardioType]}</span>
              <span className="font-extrabold opacity-80">
                {formatDateLabel(c.date)} — {c.distanceKm}
                {unit}
                {c.durationMin ? ` in ${c.durationMin}min` : ""}
              </span>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function EditView({ liftDays, cycleTemplate, todaySlot }: { liftDays: LiftDayDef[]; cycleTemplate: ScheduleDayType[]; todaySlot: number }) {
  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-extrabold">Edit fitness</h1>
        <Link href="/fitness" className="text-sm font-bold underline underline-offset-4">
          Cancel
        </Link>
      </div>

      <div>
        <h2 className="text-lg font-extrabold mb-1">Two-week calendar</h2>
        <p className="text-xs font-semibold opacity-60 mb-4">
          Rearrange which days are gym, run, bike or rest. Changes apply from today onward; past days keep the plan they
          had. Which gym day (and long run vs. 5k pace) lands on each slot still rotates automatically, carrying on from
          where it left off. To skip a single day, use the Rest button on that date instead.
        </p>
        <form action={updateScheduleTemplate} className="space-y-2">
          {cycleTemplate.map((type, slotIndex) => (
            <Row key={slotIndex}>
              <label htmlFor={`slot__${slotIndex}`} className="text-base font-bold opacity-70">
                {cycleSlotLabel(slotIndex)}
                {slotIndex === todaySlot && " · today"}
              </label>
              <select
                id={`slot__${slotIndex}`}
                name={`slot__${slotIndex}`}
                defaultValue={type}
                className="text-right text-base font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
              >
                {/* "Other" is per-date only (see the calendar above) — not valid for the recurring template. */}
                {(Object.keys(SCHEDULE_TYPE_LABEL) as ScheduleDayType[])
                  .filter((t) => t !== "OTHER")
                  .map((t) => (
                    <option key={t} value={t}>
                      {SCHEDULE_TYPE_LABEL[t]}
                    </option>
                  ))}
              </select>
            </Row>
          ))}
          <SubmitButton className="w-full mt-4 px-6 py-4 rounded-full bg-theme-accent text-theme-own text-lg font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition">
            Save calendar
          </SubmitButton>
        </form>
      </div>

      <div>
        <h2 className="text-lg font-extrabold mb-4">Workout days</h2>
        <form action={updateWorkoutDayPlans} className="space-y-6">
          <input type="hidden" name="dayKeys" value={liftDays.map((d) => d.dayKey).join(",")} />
          {liftDays.map((day) => (
            <div key={day.dayKey}>
              <label htmlFor={`label__${day.dayKey}`} className="block text-xs font-bold uppercase tracking-wide opacity-50 mb-1">
                Day name
              </label>
              <input
                id={`label__${day.dayKey}`}
                name={`label__${day.dayKey}`}
                type="text"
                defaultValue={day.label}
                className="w-full text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1 mb-2"
              />
              <p className="text-xs font-semibold opacity-60 mb-2">
                One line per body part, as <span className="font-extrabold">Body part: exercise | exercise</span>, to pick
                the exercise on the day (the first is the default). A line with just an exercise name works too.
              </p>
              <textarea
                id={`exercises__${day.dayKey}`}
                name={`exercises__${day.dayKey}`}
                rows={6}
                defaultValue={formatLiftSlots(day.slots)}
                className="w-full text-base font-semibold bg-transparent border-2 border-theme-accent/20 rounded-2xl px-3 py-2 focus:border-theme-accent outline-none"
              />
            </div>
          ))}
          <SubmitButton className="w-full px-6 py-4 rounded-full bg-theme-accent text-theme-own text-lg font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition">
            Save workout days
          </SubmitButton>
        </form>
        <form action={addWorkoutDay} className="mt-4">
          <SubmitButton className="w-full px-6 py-3.5 rounded-full border-2 border-theme-accent/30 text-theme-accent text-base font-extrabold hover:bg-theme-accent/10 active:scale-95 transition">
            + Add a workout day
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}
