import { requireActiveProfile } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { submitWeight, updateProfileSettings, resetProgressCounts } from "@/app/actions";
import { computePace, buildCardioPoints, buildGymDayVolumes } from "@/lib/progress";
import { today, toDateInputValue, addDays, daysBetween, mondayOfWeek, weekdayName, dateOnly, formatDateLabel } from "@/lib/date";
import { cmToFeetInches, kgToLb, formatPace } from "@/lib/units";
import { getMealPlan, getBeefRicePlan, beefRicePlanActive, beefRiceSwitches, beefRiceLevel, type BeefRiceLevel, buildOverrideMap, buildMealPlanSwapMap, buildFoodSwapMap, applyDailyModifications, type MealKey } from "@/lib/nutrition";
import { buildFoodLogMap, getLoggedItems, sumLoggedMacros } from "@/lib/foodLog";
import WeightChart from "@/app/components/WeightChart";
import CardioChart from "@/app/components/CardioChart";
import BmiCalculator from "@/app/components/BmiCalculator";
import Row from "@/app/components/Row";
import SubmitButton from "@/app/components/SubmitButton";
import TextSizeSlider from "@/app/components/TextSizeSlider";
import { cookies } from "next/headers";
import { TEXT_SCALE_COOKIE, parseTextScale } from "@/lib/textScale";

function toInputDate(date: Date | null): string {
  return date ? toDateInputValue(date) : "";
}

export default async function ProgressPage() {
  const profile = await requireActiveProfile();

  const todayStr = today();
  const monday = mondayOfWeek(todayStr);
  const textScale = parseTextScale((await cookies()).get(TEXT_SCALE_COOKIE)?.value);

  const [
    logs,
    checkIns,
    overrideRows,
    weekFoodLogRows,
    weekdaySwapRows,
    weekDateSwapRows,
    customFoodItems,
    extraItemRows,
    weekDateExtraRows,
    weekRemovalRows,
    lifts,
    cardio,
    standingRemovalRows,
    skippedRows,
  ] = await Promise.all([
    prisma.weightLog.findMany({
      where: { profileId: profile.id },
      orderBy: { date: "asc" },
    }),
    prisma.dailyCheckIn.findMany({
      where: { profileId: profile.id },
      select: { date: true, stuckToFitnessPlan: true, stuckToMealPlan: true, bmrReadingKcal: true },
    }),
    prisma.mealPlanItemOverride.findMany({ where: { profileId: profile.id } }),
    prisma.foodLog.findMany({ where: { profileId: profile.id, date: { gte: dateOnly(monday), lte: dateOnly(todayStr) } } }),
    prisma.mealPlanItemSwap.findMany({ where: { profileId: profile.id } }),
    prisma.foodItemSwap.findMany({ where: { profileId: profile.id, date: { gte: dateOnly(monday), lte: dateOnly(todayStr) } } }),
    prisma.customFoodItem.findMany({ where: { profileId: profile.id } }),
    prisma.mealPlanExtraItem.findMany({ where: { profileId: profile.id }, include: { customFoodItem: true } }),
    prisma.foodItemExtra.findMany({ where: { profileId: profile.id, date: { gte: dateOnly(monday), lte: dateOnly(todayStr) } } }),
    prisma.foodItemRemoval.findMany({ where: { profileId: profile.id, date: { gte: dateOnly(monday), lte: dateOnly(todayStr) } } }),
    prisma.liftLog.findMany({ where: { profileId: profile.id }, orderBy: { date: "desc" } }),
    prisma.cardioLog.findMany({ where: { profileId: profile.id }, orderBy: { date: "desc" } }),
    prisma.mealPlanItemRemoval.findMany({ where: { profileId: profile.id } }),
    prisma.skippedDay.findMany({ where: { profileId: profile.id }, select: { date: true } }),
  ]);

  const gymDayVolumes = buildGymDayVolumes(lifts);
  const runPoints = buildCardioPoints(cardio.filter((c) => c.type === "RUN"));
  const bikePoints = buildCardioPoints(cardio.filter((c) => c.type === "BIKE"));

  // Counted from the last "Reset counts", if there's been one.
  const statsFrom = profile.statsFrom ? toDateInputValue(profile.statsFrom) : null;
  const countedCheckIns = statsFrom ? checkIns.filter((c) => toDateInputValue(c.date) >= statsFrom) : checkIns;
  // Every calendar day counts, opened or not (set 2026-12-21): a day with no
  // check-in is a miss. The range runs through yesterday — today only once
  // it has a check-in — and a skipped day (Home's "Skip") is left out of the
  // diet tally entirely.
  const checkInDates = countedCheckIns.map((c) => toDateInputValue(c.date)).sort();
  const countFrom = statsFrom ?? checkInDates[0] ?? todayStr;
  const countTo = checkInDates.includes(todayStr) ? todayStr : addDays(todayStr, -1);
  const countedDates: string[] = [];
  for (let d = countFrom; d <= countTo; d = addDays(d, 1)) countedDates.push(d);
  const skippedDates = new Set(skippedRows.map((r) => toDateInputValue(r.date)));
  const checkInByDate = new Map(countedCheckIns.map((c) => [toDateInputValue(c.date), c]));
  const totalDays = countedDates.length;
  const fitnessSuccessDays = countedDates.filter((d) => checkInByDate.get(d)?.stuckToFitnessPlan).length;
  const dietDates = countedDates.filter((d) => !skippedDates.has(d));
  const dietTotalDays = dietDates.length;
  const dietSuccessDays = dietDates.filter((d) => checkInByDate.get(d)?.stuckToMealPlan).length;

  const avgKcal = (rows: { bmrReadingKcal: number | null }[]): number | null => {
    const values = rows.map((r) => r.bmrReadingKcal).filter((v): v is number => v != null);
    return values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
  };
  const sevenDaysAgo = addDays(todayStr, -6); // 7-day window inclusive of today
  const avgCaloriesAllTime = avgKcal(countedCheckIns);
  const avgCaloriesLast7Days = avgKcal(checkIns.filter((c) => toDateInputValue(c.date) >= sevenDaysAgo));

  // Weekly deficit: burned (from check-ins) minus eaten (from the food log),
  // summed Monday->today, resetting each Monday. A day only counts once it
  // has both a burned reading and at least one logged food item, and only
  // if that day wasn't marked "didn't stick to the meal plan" — see below.
  const overrides = buildOverrideMap(overrideRows);
  const weekdaySwaps = buildMealPlanSwapMap(weekdaySwapRows);
  const mealPlanByDay = new Map<string, ReturnType<typeof getMealPlan>[number]>(
    getMealPlan(overrides, weekdaySwaps, customFoodItems, extraItemRows, standingRemovalRows).map((d) => [d.day, d])
  );
  // Dates on the ground beef and rice plan use it instead, without the weekly plan's standing edits.
  const beefRiceByLevel = Object.fromEntries(
    (["cut", "gentle", "maintenance"] as const).map((level) => [level, new Map(getBeefRicePlan(customFoodItems, level).map((d) => [d.day, d]))])
  ) as Record<BeefRiceLevel, Map<string, ReturnType<typeof getBeefRicePlan>[number]>>;
  const switches = beefRiceSwitches(logs.map((l) => ({ date: toDateInputValue(l.date), weightKg: l.weightKg })));
  const noOverrides = new Map<string, number>();
  const burnedByDate = new Map(checkIns.map((c) => [toDateInputValue(c.date), c.bmrReadingKcal]));
  const stuckToMealPlanByDate = new Map(checkIns.map((c) => [toDateInputValue(c.date), c.stuckToMealPlan]));

  // One entry per calendar day of the week (Mon-Sun), not just up to today —
  // future days stay null so the grid always shows all 7 columns.
  type DayDeficit = { date: string; deficit: number | null };
  const dailyDeficits: DayDeficit[] = [];
  let weeklyDeficit = 0;
  let daysCounted = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    const burned = d <= todayStr ? burnedByDate.get(d) : null;
    const beefRice = beefRicePlanActive(profile.slug, d);
    const dayPlan = (beefRice ? beefRiceByLevel[beefRiceLevel(d, switches)] : mealPlanByDay).get(weekdayName(d));
    // A day marked "didn't stick to the meal plan" means that day's logged
    // food isn't a reliable read of what was actually eaten — voiding both
    // sides (burned and eaten) rather than just eaten, since a deficit built
    // from only one real number isn't meaningful either.
    if (d > todayStr || burned == null || !dayPlan || stuckToMealPlanByDate.get(d) === false || skippedDates.has(d)) {
      dailyDeficits.push({ date: d, deficit: null });
      continue;
    }

    // That date's own swap/add/remove customizations layer on top of the
    // standing weekday plan above, same as Home — otherwise a logged,
    // swapped item wouldn't match any item in the plan and would silently
    // drop out of the sum.
    const dateSwaps = buildFoodSwapMap(
      dayPlan.day,
      weekDateSwapRows.filter((r) => toDateInputValue(r.date) === d)
    );
    const dateExtras = weekDateExtraRows.filter((r) => toDateInputValue(r.date) === d);
    const dateRemovals = weekRemovalRows.filter((r) => toDateInputValue(r.date) === d);
    const foodLogMap = buildFoodLogMap(weekFoodLogRows.filter((r) => toDateInputValue(r.date) === d));
    const mealGroups: { meal: MealKey; items: typeof dayPlan.breakfast }[] = (["breakfast", "lunch", "dinner"] as const).map((meal) => ({
      meal,
      items: applyDailyModifications(dayPlan[meal], meal, dayPlan.day, dateSwaps, beefRice ? noOverrides : overrides, customFoodItems, dateExtras, dateRemovals, beefRice ? [] : standingRemovalRows),
    }));
    const eaten = sumLoggedMacros(getLoggedItems(mealGroups, foodLogMap));

    // Added items have no separate "logged" state (see FoodItemExtra) — their amount always counts.
    const addedItems = mealGroups.flatMap((g) => g.items.filter((it) => it.extraItemId));
    const addedCalories = Math.round(addedItems.reduce((sum, it) => sum + it.proteinG * 4 + it.carbG * 4 + it.fatG * 9, 0));
    if (eaten.itemsLogged === 0 && addedItems.length === 0) {
      dailyDeficits.push({ date: d, deficit: null });
      continue;
    }

    const deficit = burned - (eaten.calories + addedCalories);
    dailyDeficits.push({ date: d, deficit });
    weeklyDeficit += deficit;
    daysCounted++;
  }

  const pace = computePace(profile, logs);
  const height = cmToFeetInches(profile.heightCm);
  const chartPoints = logs.map((l) => ({ id: l.id, date: l.date, weightLb: kgToLb(l.weightKg) }));
  const currentWeightLb =
    pace.actualWeightKg != null ? kgToLb(pace.actualWeightKg) : profile.startWeightKg != null ? kgToLb(profile.startWeightKg) : 0;

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-extrabold mb-5">Progress</h1>

        <div className="mb-6 space-y-1">
          <div className="text-lg font-bold">
            Successful fitness days: <span className="font-extrabold">{fitnessSuccessDays}</span>/{totalDays}
          </div>
          <div className="text-lg font-bold">
            Successful diet days: <span className="font-extrabold">{dietSuccessDays}</span>/{dietTotalDays}
          </div>
          <form action={resetProgressCounts} className="flex items-center gap-3 pt-1 text-xs opacity-70">
            <span>Every day since {formatDateLabel(dateOnly(countFrom))}{skippedDates.size > 0 ? " (skipped days left out of diet)" : ""}</span>
            <SubmitButton className="border border-theme-accent/50 px-2 py-0.5 hover:opacity-100">Reset counts</SubmitButton>
          </form>
        </div>

        <div className="grid grid-cols-2 gap-y-4 mb-2">
          <Stat label={statsFrom ? `Avg. calorie burn (since ${formatDateLabel(dateOnly(statsFrom))})` : "Avg. calorie burn (all time)"} value={avgCaloriesAllTime != null ? `${avgCaloriesAllTime} kcal` : "—"} />
          <Stat label="Avg. calorie burn (7 days)" value={avgCaloriesLast7Days != null ? `${avgCaloriesLast7Days} kcal` : "—"} />
        </div>

        <div className="mb-6">
          <div className="text-xs font-bold opacity-60 uppercase tracking-wide mb-2">
            Calorie deficit — {daysCounted > 0 ? `${weeklyDeficit} kcal this week` : "no days logged yet this week"}
          </div>
          <DeficitGrid days={dailyDeficits} />
          <p className="text-xs font-semibold opacity-50 mt-2">
            Burned minus eaten, {daysCounted} of {daysBetween(monday, todayStr) + 1} days logged this week. Red = a surplus day. Resets every
            Monday.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-y-4 mb-6">
          <Stat label="Days to goal" value={pace.daysRemaining != null ? `${pace.daysRemaining}` : "—"} />
          <Stat label="Current weight" value={pace.actualWeightKg != null ? `${kgToLb(pace.actualWeightKg)}lb` : "—"} />
          <Stat label="Expected weight" value={pace.expectedWeightKg != null ? `${kgToLb(pace.expectedWeightKg)}lb` : "—"} />
          <Stat
            label="Pace"
            value={
              pace.status === "unknown"
                ? "Set goal below"
                : pace.status === "on-track"
                ? "On track"
                : pace.status === "ahead"
                ? `Ahead by ${kgToLb(Math.abs(pace.deltaKg ?? 0))}lb`
                : `Behind by ${kgToLb(Math.abs(pace.deltaKg ?? 0))}lb`
            }
          />
        </div>

        <WeightChart points={chartPoints} />
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">BMI calculator</h2>
        <BmiCalculator initialFeet={height.feet} initialInches={height.inches} initialWeightLb={currentWeightLb} />
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Weekly weigh-in</h2>
        <form action={submitWeight}>
          <Row>
            <label htmlFor="w-date" className="text-lg font-bold opacity-70">
              Date
            </label>
            <input
              id="w-date"
              type="date"
              name="date"
              defaultValue={today()}
              max={today()}
              className="text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <Row>
            <label htmlFor="w-lb" className="text-lg font-bold opacity-70">
              Weight (lb)
            </label>
            <input
              id="w-lb"
              type="number"
              step="0.1"
              name="weightLb"
              required
              className="w-28 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <SubmitButton className="w-full mt-6 px-6 py-4 rounded-full bg-theme-accent text-theme-own text-lg font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition">
            Log weight
          </SubmitButton>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Goal settings</h2>
        <form action={updateProfileSettings}>
          <Row>
            <span className="text-lg font-bold opacity-70">Height</span>
            <div className="flex items-center gap-2">
              <input
                id="heightFeet"
                type="number"
                name="heightFeet"
                min={0}
                defaultValue={height.feet || ""}
                className="w-14 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
              />
              <label htmlFor="heightFeet" className="text-sm font-bold opacity-70">
                ft
              </label>
              <input
                id="heightInches"
                type="number"
                name="heightInches"
                min={0}
                max={11.5}
                step={0.5}
                defaultValue={height.inches || ""}
                className="w-14 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
              />
              <label htmlFor="heightInches" className="text-sm font-bold opacity-70">
                in
              </label>
            </div>
          </Row>
          <Row>
            <label htmlFor="birthDate" className="text-lg font-bold opacity-70">
              Birth date
            </label>
            <input
              id="birthDate"
              type="date"
              name="birthDate"
              defaultValue={toInputDate(profile.birthDate)}
              className="text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <Row>
            <label htmlFor="startWeightLb" className="text-lg font-bold opacity-70">
              Start weight (lb)
            </label>
            <input
              id="startWeightLb"
              type="number"
              step="0.1"
              name="startWeightLb"
              defaultValue={profile.startWeightKg != null ? kgToLb(profile.startWeightKg) : ""}
              className="w-28 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <Row>
            <label htmlFor="goalWeightLb" className="text-lg font-bold opacity-70">
              Goal weight (lb)
            </label>
            <input
              id="goalWeightLb"
              type="number"
              step="0.1"
              name="goalWeightLb"
              defaultValue={profile.goalWeightKg != null ? kgToLb(profile.goalWeightKg) : ""}
              className="w-28 text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <Row>
            <label htmlFor="goalDate" className="text-lg font-bold opacity-70">
              Goal date
            </label>
            <input
              id="goalDate"
              type="date"
              name="goalDate"
              defaultValue={toInputDate(profile.goalDate)}
              className="text-right text-lg font-extrabold bg-transparent border-b-2 border-theme-accent/30 focus:border-theme-accent outline-none py-1"
            />
          </Row>
          <SubmitButton className="w-full mt-6 px-6 py-4 rounded-full bg-theme-accent text-theme-own text-lg font-extrabold shadow-sm hover:opacity-90 active:scale-95 transition">
            Save goal settings
          </SubmitButton>
        </form>
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Activity totals</h2>
        <div className="grid grid-cols-3 gap-y-4">
          <Stat label="Gym sessions" value={`${gymDayVolumes.length}`} />
          <Stat label="Runs" value={`${runPoints.length}`} />
          <Stat label="Bike rides" value={`${bikePoints.length}`} />
        </div>
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Runs</h2>
        {runPoints.length === 0 && <p className="text-lg font-bold opacity-70">No runs logged yet.</p>}
        {runPoints.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 py-3.5 border-b-2 border-theme-accent/15 text-lg font-bold">
            <span>{formatDateLabel(p.date)}</span>
            <span className="font-extrabold opacity-80">
              {p.distanceKm}km
              {p.durationMin != null ? ` — ${p.durationMin}min` : ""}
              {p.paceMinPerKm != null ? ` — ${formatPace(p.paceMinPerKm)}` : ""}
            </span>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Bike rides</h2>
        {bikePoints.length === 0 && <p className="text-lg font-bold opacity-70">No bike rides logged yet.</p>}
        {bikePoints.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-4 py-3.5 border-b-2 border-theme-accent/15 text-lg font-bold">
            <span>{formatDateLabel(p.date)}</span>
            <span className="font-extrabold opacity-80">
              {p.distanceKm}km
              {p.durationMin != null ? ` — ${p.durationMin}min` : ""}
              {p.paceMinPerKm != null ? ` — ${formatPace(p.paceMinPerKm)}` : ""}
            </span>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Gym — total weight lifted</h2>
        {gymDayVolumes.length === 0 && <p className="text-lg font-bold opacity-70">No lifts logged yet.</p>}
        {gymDayVolumes.map((g) => (
          <div key={toDateInputValue(g.date)} className="flex items-center justify-between gap-4 py-3.5 border-b-2 border-theme-accent/15 text-lg font-bold">
            <span>{formatDateLabel(g.date)}</span>
            <span className="font-extrabold opacity-80">{Math.round(g.totalWeightLb).toLocaleString()}lb</span>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Cardio trends</h2>
        <CardioChart runs={runPoints} bikes={bikePoints} />
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-3">Text size</h2>
        <TextSizeSlider initial={textScale} />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs font-bold opacity-60 uppercase tracking-wide">{label}</div>
      <div className="text-xl font-extrabold">{value}</div>
    </div>
  );
}

const WEEKDAY_LETTERS = ["M", "T", "W", "R", "F", "St", "Su"]; // Mon..Sun, matching dailyDeficits' order

/** One cell per day of the current week (Mon-Sun) — the day's calorie deficit (burned minus eaten), red once it flips to a surplus. A day with no reading yet (including any day still to come) shows a dash. */
function DeficitGrid({ days }: { days: { date: string; deficit: number | null }[] }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((d, i) => (
        <div key={d.date} className="flex flex-col items-center gap-1">
          <span className="text-[10px] font-bold opacity-40">{WEEKDAY_LETTERS[i]}</span>
          <div
            className={`w-full aspect-square rounded-lg flex items-center justify-center text-[11px] font-extrabold leading-none ${
              d.deficit == null ? "bg-theme-accent/5 opacity-30" : d.deficit < 0 ? "bg-red-500/15 text-red-500" : "bg-theme-accent/10"
            }`}
          >
            {d.deficit != null ? d.deficit.toLocaleString() : "—"}
          </div>
        </div>
      ))}
    </div>
  );
}
