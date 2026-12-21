"use client";

import { useState, type ReactNode } from "react";
import { submitLift, submitCardio, setScheduleOverride, clearScheduleOverride } from "@/app/actions";
import { suggestionForExercise, MAX_LIFT_SETS, type LiftSuggestion } from "@/lib/overload";
import { SCHEDULE_TYPE_LABEL, RUN_VARIANT_LABEL, type ScheduleDayType, type LiftSlot } from "@/lib/schedule";
import { formatDateLabel, dateOnly } from "@/lib/date";
import type { FitnessData } from "@/lib/fitnessData";
import { resolveDayEntries, runTargetFor, bikeTargetFor, latestLiftFor, liftLoggedOn, incrementFor, defaultSlotOption, type DayEntryInfo } from "@/lib/fitnessView";
import { liftSets, formatSetsLb } from "@/lib/liftFormat";
import SubmitButton from "@/app/components/SubmitButton";

/**
 * The "what's scheduled today, and let me log it right here" card — shared
 * between Home (today only) and the Fitness tab's own Today card, so the
 * two never drift apart. Renders a second activity block, with its own log
 * form, when the calendar's "+" has added a second workout for the date.
 */
export default function TodayWorkoutCard({ data, dateStr, label = "Today" }: { data: FitnessData; dateStr: string; label?: string }) {
  const [primary, secondary] = resolveDayEntries(data, dateStr);

  return (
    <div className="border-2 border-theme-accent rounded-3xl p-5 mb-8 bg-theme-accent/5">
      <div className="text-xs font-bold uppercase tracking-wide text-theme-accent mb-1">
        {label} — {formatDateLabel(dateOnly(dateStr))}
      </div>

      <ActivityBlock data={data} info={primary} dateStr={dateStr} />

      <SwapDayControls dateStr={dateStr} activeType={primary.entry.type} isOverridden={primary.override != null} />

      {secondary && (
        <>
          <div className="text-xs font-bold uppercase tracking-wide text-theme-accent mt-6 mb-1">Second workout</div>
          <ActivityBlock data={data} info={secondary} dateStr={dateStr} />
        </>
      )}
    </div>
  );
}

/** One scheduled activity's title + loggable content — the lift list for a gym day, or a single CardioRow for run/bike/row/swim. Used once for the day's primary entry, and again for its second workout if one was added via the calendar's "+". */
function ActivityBlock({ data, info, dateStr }: { data: FitnessData; info: DayEntryInfo; dateStr: string }) {
  return (
    <>
      <h2 className="text-xl font-extrabold mb-1">
        {info.liftDay
          ? info.liftDay.label
          : info.isRunDay
          ? info.runVariant
            ? RUN_VARIANT_LABEL[info.runVariant]
            : "Run day"
          : info.isBikeDay
          ? "Bike day"
          : info.isRowDay
          ? "Row day"
          : info.isSwimDay
          ? "Swim day"
          : info.isGenericGymDay
          ? "Gym day"
          : info.entry.type === "OTHER"
          ? info.entry.customLabel || "Other"
          : "Rest day"}
      </h2>

      {info.liftDay && <LiftDaySlots data={data} slots={info.liftDay.slots} dateStr={dateStr} isToday logForm />}

      {info.isGenericGymDay && <p className="text-base font-bold opacity-60 mt-2">No preset exercise list for today — log any lift below.</p>}

      {info.isRunDay && (
        <CardioRow
          label={info.runVariant ? RUN_VARIANT_LABEL[info.runVariant] : "Run"}
          isToday
          doneToday={info.ranToday}
          lastLog={data.latestRun}
          suggestion={runTargetFor(data, dateStr, info.runVariant)}
          logForm
          dateStr={dateStr}
          cardioType="RUN"
        />
      )}

      {info.isBikeDay && (
        <CardioRow
          label="Bike"
          isToday
          doneToday={info.bikedToday}
          lastLog={data.latestBike}
          suggestion={bikeTargetFor(data, dateStr)}
          logForm
          dateStr={dateStr}
          cardioType="BIKE"
        />
      )}

      {info.isRowDay && (
        <CardioRow
          label="Row"
          isToday
          doneToday={info.rowedToday}
          lastLog={data.latestRow}
          suggestion={data.rowSuggestion}
          logForm
          dateStr={dateStr}
          cardioType="ROW"
        />
      )}

      {info.isSwimDay && (
        <CardioRow
          label="Swim"
          isToday
          doneToday={info.swamToday}
          lastLog={data.latestSwim}
          suggestion={data.swimSuggestion}
          logForm
          dateStr={dateStr}
          cardioType="SWIM"
        />
      )}

      {!info.liftDay &&
        !info.isRunDay &&
        !info.isBikeDay &&
        !info.isRowDay &&
        !info.isSwimDay &&
        !info.isGenericGymDay &&
        info.entry.type !== "OTHER" && <p className="text-base font-bold opacity-60 mt-2">Rest day.</p>}
    </>
  );
}

const SWAP_TYPES: ScheduleDayType[] = ["GYM", "RUN", "BIKE", "ROW", "SWIM", "REST"];

/** Lets a date's schedule type be swapped on the fly — tap a different type to override, tap "Reset" to go back to the two-week default. */
export function SwapDayControls({ dateStr, activeType, isOverridden }: { dateStr: string; activeType: ScheduleDayType; isOverridden: boolean }) {
  return (
    <div className="flex items-center gap-2 flex-wrap mb-4 mt-1">
      {SWAP_TYPES.map((t) => (
        <form key={t} action={setScheduleOverride}>
          <input type="hidden" name="date" value={dateStr} />
          <input type="hidden" name="dayType" value={t} />
          <button
            type="submit"
            disabled={t === activeType}
            className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition active:scale-95 ${
              t === activeType ? "bg-theme-accent text-theme-own" : "bg-theme-accent/10 hover:bg-theme-accent/20"
            }`}
          >
            {SCHEDULE_TYPE_LABEL[t]}
          </button>
        </form>
      ))}
      {isOverridden && (
        <form action={clearScheduleOverride}>
          <input type="hidden" name="date" value={dateStr} />
          <button type="submit" className="px-3 py-1.5 rounded-full text-xs font-bold opacity-50 hover:opacity-80 transition underline">
            Reset
          </button>
        </form>
      )}
    </div>
  );
}

/** Every slot of one lift day, in order. Used for the day being trained (with log forms) and for the other days' "next targets" (without). */
export function LiftDaySlots({
  data,
  slots,
  dateStr,
  isToday,
  logForm = false,
}: {
  data: FitnessData;
  slots: LiftSlot[];
  dateStr: string;
  isToday: boolean;
  logForm?: boolean;
}) {
  return (
    <>
      {slots.map((slot, i) => (
        <LiftSlotRow key={`${i}-${slot.bodyPart ?? slot.options[0]}`} data={data} slot={slot} dateStr={dateStr} isToday={isToday} logForm={logForm} />
      ))}
    </>
  );
}

/**
 * One body-part slot (e.g. Chest): a dropdown to pick which exercise fills it
 * today, then that exercise's own last session, target and log form. Each
 * exercise keeps its own progress history; the dropdown only picks which one
 * you're doing. A plain single-exercise line renders as before, no dropdown.
 */
function LiftSlotRow({ data, slot, dateStr, isToday, logForm }: { data: FitnessData; slot: LiftSlot; dateStr: string; isToday: boolean; logForm: boolean }) {
  const [selected, setSelected] = useState(() => defaultSlotOption(data, slot, dateStr));
  // Fall back if the slot's options change underneath (e.g. after editing the day).
  const name = slot.options.includes(selected) ? selected : slot.options[0];

  const heading = slot.bodyPart ? (
    <div className="flex items-center justify-between gap-3 mb-1">
      <span className="text-lg font-extrabold">{slot.bodyPart}</span>
      {slot.options.length > 1 ? (
        <select
          aria-label={`${slot.bodyPart} exercise`}
          value={name}
          onChange={(e) => setSelected(e.target.value)}
          className="max-w-[60%] text-right text-base font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
        >
          {slot.options.map((option) => (
            <option key={option} value={option}>
              {option}
              {isToday && liftLoggedOn(data, option, dateStr) ? " ✓" : ""}
            </option>
          ))}
        </select>
      ) : (
        <span className="text-base font-extrabold opacity-70">{name}</span>
      )}
    </div>
  ) : undefined;

  return (
    <LiftRow
      // Keyed by exercise so switching the dropdown resets the log form to the new exercise's target.
      key={name}
      name={name}
      heading={heading}
      lastLog={latestLiftFor(data, name)}
      isToday={isToday}
      doneToday={isToday && liftLoggedOn(data, name, dateStr)}
      incrementLb={incrementFor(data, name)}
      logForm={logForm}
      dateStr={dateStr}
    />
  );
}

export function LiftRow({
  name,
  heading,
  lastLog,
  isToday,
  doneToday,
  incrementLb,
  logForm = false,
  dateStr,
}: {
  name: string;
  /** Replaces the plain exercise-name title, e.g. with a body part and exercise picker. */
  heading?: ReactNode;
  lastLog: { sets: unknown } | null;
  isToday: boolean;
  doneToday: boolean;
  incrementLb: number;
  logForm?: boolean;
  dateStr?: string;
}) {
  const lastSets = lastLog ? liftSets(lastLog) : null;
  const suggestion = suggestionForExercise(name, lastSets, incrementLb);
  // Once today's set is already logged, the suggestion is for the *next*
  // session — showing it as "today's target" would misleadingly imply
  // today's set still needs to happen.
  const targetLabel = isToday && !doneToday ? "Today's target" : "Next target";
  return (
    <div className="py-3.5 border-b-2 border-theme-accent/15">
      {heading ?? <div className="text-lg font-extrabold mb-1">{name}</div>}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-bold opacity-50 uppercase tracking-wide">Last</div>
          {lastSets ? (
            <div className="font-bold opacity-70">{formatSetsLb(lastSets)}</div>
          ) : (
            <div className="font-bold opacity-50">Not logged yet</div>
          )}
        </div>
        <div>
          <div className="text-xs font-bold opacity-50 uppercase tracking-wide">{targetLabel}</div>
          {suggestion ? (
            <div className="font-bold opacity-70">
              {suggestion.weightLb}lb × {suggestion.reps} × {suggestion.sets}
            </div>
          ) : (
            <div className="font-bold opacity-50">Log a set first</div>
          )}
        </div>
      </div>

      {logForm && dateStr && <LiftLogForm dateStr={dateStr} name={name} suggestion={suggestion} doneToday={doneToday} />}
    </div>
  );
}

/**
 * The set-logging form for one exercise — collapses to a persistent "Saved"
 * once today's sets are in, so re-opening the app later shows at a glance
 * what's already done vs. still pending, rather than an always-blank form
 * that gives no indication either way. "Edit" reopens it to log again/fix
 * a mistake. Mirrors YesterdayCard's collapse-after-submit pattern.
 */
function LiftLogForm({ dateStr, name, suggestion, doneToday }: { dateStr: string; name: string; suggestion: LiftSuggestion | null; doneToday: boolean }) {
  const [expanded, setExpanded] = useState(!doneToday);

  if (!expanded) {
    return (
      <div className="flex items-center gap-3 mt-3">
        <span className="px-4 py-1.5 rounded-full bg-theme-accent/15 text-theme-accent text-sm font-extrabold">Saved ✓</span>
        <button type="button" onClick={() => setExpanded(true)} className="text-sm font-bold opacity-50 hover:opacity-80 transition underline underline-offset-4">
          Edit
        </button>
      </div>
    );
  }

  return (
    <form action={submitLift} className="mt-3">
      <input type="hidden" name="date" value={dateStr} />
      <input type="hidden" name="exerciseName" value={name} />
      <div className="flex flex-col gap-2">
        {Array.from({ length: MAX_LIFT_SETS }, (_, i) => i + 1).map((setNum) => (
          <div key={setNum} className="flex items-end gap-2 flex-wrap">
            <span className="text-[10px] font-bold opacity-40 uppercase tracking-wide w-10">Set {setNum}</span>
            <InlineNumberField
              label="lb"
              name={`setWeightLb${setNum}`}
              step="0.5"
              required={setNum === 1}
              defaultValue={suggestion && setNum <= suggestion.sets ? suggestion.weightLb : undefined}
            />
            <InlineNumberField
              label="reps"
              name={`setReps${setNum}`}
              required={setNum === 1}
              defaultValue={suggestion && setNum <= suggestion.sets ? suggestion.reps : undefined}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3 mt-2">
        <SubmitButton
          onSettled={() => setTimeout(() => setExpanded(false), 1500)}
          className="px-4 py-2 rounded-full bg-theme-accent text-theme-own text-sm font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition"
        >
          Log
        </SubmitButton>
        {doneToday && (
          <button type="button" onClick={() => setExpanded(false)} className="text-sm font-bold opacity-50 hover:opacity-80 transition">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function CardioRow({
  label,
  isToday,
  doneToday,
  lastLog,
  suggestion,
  logForm = false,
  dateStr,
  cardioType,
}: {
  label: string;
  isToday: boolean;
  doneToday: boolean;
  lastLog: { distanceKm: number } | null;
  suggestion: { distanceKm: number; rationale: string };
  logForm?: boolean;
  dateStr?: string;
  cardioType?: "RUN" | "BIKE" | "ROW" | "SWIM";
}) {
  // Once today's scheduled session is already logged, the suggestion is for
  // the *next* session — showing it as "today's target" would misleadingly
  // imply today's run/ride still needs to happen.
  const targetLabel = isToday && !doneToday ? "Today's target" : "Next target";
  // Row/swim are tracked in meters, not km (see lib/overload.ts).
  const unit = cardioType === "ROW" || cardioType === "SWIM" ? "m" : "km";
  return (
    <div className="py-3.5 border-b-2 border-theme-accent/15">
      <div className="text-lg font-extrabold mb-1">
        {label}
        {isToday && <span className="ml-2 text-xs font-bold opacity-60 normal-case">• {doneToday ? "Done today" : "Today"}</span>}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-bold opacity-50 uppercase tracking-wide">Last</div>
          <div className="font-bold opacity-70">{lastLog ? `${lastLog.distanceKm}${unit}` : "Not logged yet"}</div>
        </div>
        <div>
          <div className="text-xs font-bold opacity-50 uppercase tracking-wide">{targetLabel}</div>
          <div className="font-bold opacity-70">{suggestion.distanceKm}{unit}</div>
        </div>
      </div>
      <div className="text-sm font-semibold opacity-50 mt-1">{suggestion.rationale}</div>

      {logForm && dateStr && cardioType && (
        <CardioLogForm dateStr={dateStr} cardioType={cardioType} unit={unit} suggestedDistance={suggestion.distanceKm} doneToday={doneToday} />
      )}
    </div>
  );
}

/** The distance/duration logging form for one cardio type — collapses to a persistent "Saved" once today's session is in, same pattern as LiftLogForm above. */
function CardioLogForm({
  dateStr,
  cardioType,
  unit,
  suggestedDistance,
  doneToday,
}: {
  dateStr: string;
  cardioType: "RUN" | "BIKE" | "ROW" | "SWIM";
  unit: string;
  suggestedDistance: number;
  doneToday: boolean;
}) {
  const [expanded, setExpanded] = useState(!doneToday);

  if (!expanded) {
    return (
      <div className="flex items-center gap-3 mt-3">
        <span className="px-4 py-1.5 rounded-full bg-theme-accent/15 text-theme-accent text-sm font-extrabold">Saved ✓</span>
        <button type="button" onClick={() => setExpanded(true)} className="text-sm font-bold opacity-50 hover:opacity-80 transition underline underline-offset-4">
          Edit
        </button>
      </div>
    );
  }

  return (
    <form action={submitCardio} className="flex items-end gap-2 flex-wrap mt-3">
      <input type="hidden" name="date" value={dateStr} />
      <input type="hidden" name="type" value={cardioType} />
      <InlineNumberField label={unit} name="distanceKm" step={unit === "m" ? "1" : "0.1"} defaultValue={suggestedDistance} />
      <InlineNumberField label="min" name="durationMin" step="1" required={false} />
      <SubmitButton
        onSettled={() => setTimeout(() => setExpanded(false), 1500)}
        className="px-4 py-2 rounded-full bg-theme-accent text-theme-own text-sm font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition"
      >
        Log
      </SubmitButton>
      {doneToday && (
        <button type="button" onClick={() => setExpanded(false)} className="text-sm font-bold opacity-50 hover:opacity-80 transition">
          Cancel
        </button>
      )}
    </form>
  );
}

export function InlineNumberField({
  label,
  name,
  defaultValue,
  step,
  required = true,
}: {
  label: string;
  name: string;
  defaultValue?: number;
  step?: string;
  required?: boolean;
}) {
  return (
    <label className="flex flex-col text-[10px] font-bold opacity-50 uppercase tracking-wide">
      {label}
      <input
        type="number"
        name={name}
        step={step}
        required={required}
        defaultValue={defaultValue ?? ""}
        className="w-16 text-center text-base font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1 mt-0.5"
      />
    </label>
  );
}
