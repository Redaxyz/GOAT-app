// Locked, 7-day meal plan — only used for dates before Dec 21, 2026 now (see
// the ground beef and rice plan below). Every item below has a baseline serving size,
// but any of them can be overridden per profile (see MealPlanItemOverride) —
// editing a serving size on the Grocery page recomputes that item's P/C/F
// live, which rolls up into the day's totals and the weekly grocery list.

// Cooking yields — raw purchase weight ≈ cooked weight ÷ yield. Only used to
// size the weekly grocery list; meals themselves are portioned by cooked
// weight. Salmon needs no such conversion — tracked at raw weight, same as
// it's eaten.
const CHICKEN_THIGH_COOKING_YIELD = 0.75;
const GROUND_BEEF_COOKING_YIELD = 0.75;
const TOP_SIRLOIN_COOKING_YIELD = 0.75;

// Per-100g macro rates. Cooked-basis rates apply to cooked-equivalent grams,
// not raw purchase grams — same convention as before.
const CHICKEN_THIGH_PER_100G_COOKED = { protein: 25, carb: 0, fat: 11 };
const GROUND_BEEF_93_7_PER_100G_COOKED = { protein: 28.2, carb: 0, fat: 8.1 }; // chosen over 90/10 — same protein at meaningfully less fat
const TOP_SIRLOIN_PER_100G_COOKED = { protein: 29, carb: 0, fat: 8.5 };
const SALMON_PER_100G_RAW = { protein: 20.3, carb: 0, fat: 13.1 };
const BASMATI_RICE_PER_100G_RAW = { protein: 7.13, carb: 78.13, fat: 0.44 };
const PASTA_PER_100G_DRY = { protein: 17.637, carb: 67.022, fat: 1.7637 }; // 10p/38c/1f per 2oz/56.7g
const RAO_SAUCE_PER_100G = { protein: 1.6, carb: 6.5, fat: 4.8 }; // Rao's Homemade, ~90cal/2p/8c/6f per 1/2 cup (124g) serving
const YOGURT_PER_100G = { protein: 10, carb: 4.12, fat: 0 };
const GRANOLA_PER_100G = { protein: 5 / 0.28, carb: 17 / 0.28, fat: 3 / 0.28 }; // 28g serving: 5P/17C/3F
const FRUIT_PER_100G = { protein: 0.9, carb: 15.5, fat: 0.3 };
const EGG_PER_100G_COOKED = { protein: 12.6, carb: 1.2, fat: 9.6 }; // ~2 large eggs per 100g cooked
const TOAST_PER_100G_BREAD = { protein: 12, carb: 50, fat: 4 }; // standard sandwich bread, ~25g/slice
const AVOCADO_PER_100G = { protein: 2, carb: 8.5, fat: 14.7 };
const MILK_2_PERCENT_PER_100G = { protein: 3.4, carb: 4.9, fat: 2 }; // ~240g (1 cup): 8P/12C/5F, ~120 cal
const SWEET_POTATO_PER_100G_COOKED = { protein: 2, carb: 20.7, fat: 0.2 }; // baked, skin on
const RED_PEPPER_PER_100G = { protein: 1, carb: 6, fat: 0.3 }; // red bell pepper

// Alternatives a logged item can be swapped for on a given day (see
// MacroItem.slot/alternatives and FoodItemSwap) — same shape as a plan row's
// per100g rate, just not tied to a fixed baseline amount since the swap
// carries over whatever amount the original item already had.
const FAGE_YOGURT_PER_100G = { protein: 18 / 1.7, carb: 5 / 1.7, fat: 0 }; // Fage, 0F/18P/5C per 170g serving
const TUNA_PER_100G = { protein: 25.5, carb: 0, fat: 0.8 }; // canned in water, drained

export type MacroRate = { protein: number; carb: number; fat: number };
/** "protein"/"carb" entries join the lunch/dinner meat/carb swap dropdowns (built-in ones already sorted into place; see meatAlternatives/carbAlternatives); "other" only ever shows up in the full catalog (allFoodOptions). */
export type FoodCategory = "protein" | "carb" | "other";
export type SwapOption = {
  groceryId: string;
  item: string;
  per100g: MacroRate;
  category: FoodCategory;
  /** What the amount counts — "g" when omitted; a unit name (e.g. "gel") for a unit-based custom food. */
  unit?: string;
  /** Starting amount when this is swapped in for an item measured in a different unit (a gram amount makes no sense carried over to a count of gels). */
  defaultAmount?: number;
};

const BREAKFAST_YOGURT_ALTERNATIVES: SwapOption[] = [
  { groceryId: "yogurt", item: "Greek yogurt (Oikos Triple Zero Vanilla)", per100g: YOGURT_PER_100G, category: "other" },
  { groceryId: "fageYogurt", item: "Fage Yogurt", per100g: FAGE_YOGURT_PER_100G, category: "other" },
];

// Shared by lunch and dinner — same slots, same options, since (per the
// user) they're "the same exact meals".
const MEAT_ALTERNATIVES: SwapOption[] = [
  { groceryId: "chickenThigh", item: "Chicken thigh, cooked", per100g: CHICKEN_THIGH_PER_100G_COOKED, category: "protein" },
  { groceryId: "groundBeef", item: "Ground beef 93/7, cooked", per100g: GROUND_BEEF_93_7_PER_100G_COOKED, category: "protein" },
  { groceryId: "salmon", item: "Salmon, Atlantic, raw", per100g: SALMON_PER_100G_RAW, category: "protein" },
  { groceryId: "steak", item: "Top sirloin, cooked", per100g: TOP_SIRLOIN_PER_100G_COOKED, category: "protein" },
  { groceryId: "tuna", item: "Tuna, canned in water", per100g: TUNA_PER_100G, category: "protein" },
];

const CARB_ALTERNATIVES: SwapOption[] = [
  { groceryId: "rice", item: "Basmati rice, raw", per100g: BASMATI_RICE_PER_100G_RAW, category: "carb" },
  { groceryId: "pasta", item: "Protein pasta, dry", per100g: PASTA_PER_100G_DRY, category: "carb" },
];

/** A CustomFoodItem row, as read from the DB (or the subset of fields needed to convert one). */
export type CustomFoodRow = { id: string; name: string; amountG: number; proteinG: number; carbG: number; fatG: number; category: string; unit?: string };

function normalizeCategory(raw: string): FoodCategory {
  return raw === "protein" || raw === "carb" ? raw : "other";
}

/** A custom food's macros are given for a reference weight, not per-100g — convert once so it can flow through the same per100g-based math (macroGrams, applyFoodSwaps) as every built-in food. */
function customFoodPer100g(food: { amountG: number; proteinG: number; carbG: number; fatG: number }): MacroRate {
  if (food.amountG <= 0) return { protein: 0, carb: 0, fat: 0 };
  return {
    protein: (food.proteinG / food.amountG) * 100,
    carb: (food.carbG / food.amountG) * 100,
    fat: (food.fatG / food.amountG) * 100,
  };
}

export function customFoodToOption(food: CustomFoodRow): SwapOption {
  const unit = food.unit ?? "g";
  return {
    groceryId: food.id,
    item: food.name,
    per100g: customFoodPer100g(food),
    category: normalizeCategory(food.category),
    ...(unit !== "g" ? { unit, defaultAmount: food.amountG } : {}),
  };
}

function sortOptions(options: SwapOption[]): SwapOption[] {
  return [...options].sort((a, b) => a.item.localeCompare(b.item));
}

/** The lunch/dinner meat slot's alternatives — built-ins plus any saved "protein" custom foods, alphabetized. */
function meatAlternatives(customFoods: CustomFoodRow[]): SwapOption[] {
  return sortOptions([...MEAT_ALTERNATIVES, ...customFoods.filter((f) => normalizeCategory(f.category) === "protein").map(customFoodToOption)]);
}

/** The lunch/dinner carb slot's alternatives — built-ins plus any saved "carb" custom foods, alphabetized. */
function carbAlternatives(customFoods: CustomFoodRow[]): SwapOption[] {
  return sortOptions([...CARB_ALTERNATIVES, ...customFoods.filter((f) => normalizeCategory(f.category) === "carb").map(customFoodToOption)]);
}

// Every food in the plan catalog, flattened into one list, plus every saved
// custom food — used for the Snacks picker on Home and the Grocery page's
// per-meal "+ Add" picker, so either can pull from anything without
// redefining its macro rate. "Fruit (any, average)" is FRUIT_PER_100G under
// a clearer name for this context: no single rate is exactly right for
// every fruit, but averaged across common ones (apple/banana/orange/
// berries/grapes all land within ~1g P, ~4g C, ~0.3g F of these per 100g)
// it's a reasonable stand-in when you don't want to pick a specific one.
export function allFoodOptions(customFoods: CustomFoodRow[] = []): SwapOption[] {
  const builtIn: SwapOption[] = [
    ...BREAKFAST_YOGURT_ALTERNATIVES,
    { groceryId: "granola", item: "Granola", per100g: GRANOLA_PER_100G, category: "other" },
    { groceryId: "fruit", item: "Fruit (any, average)", per100g: FRUIT_PER_100G, category: "other" },
    { groceryId: "eggs", item: "Eggs, cooked", per100g: EGG_PER_100G_COOKED, category: "other" },
    { groceryId: "toast", item: "Bread, toast", per100g: TOAST_PER_100G_BREAD, category: "other" },
    { groceryId: "avocado", item: "Avocado", per100g: AVOCADO_PER_100G, category: "other" },
    // The ground beef and rice plan's own sides, so Home's pickers can show them.
    { groceryId: "milk2", item: "2% milk", per100g: MILK_2_PERCENT_PER_100G, category: "other" },
    { groceryId: "sweetPotato", item: "Sweet potato, cooked", per100g: SWEET_POTATO_PER_100G_COOKED, category: "carb" },
    { groceryId: "redPepper", item: "Red bell pepper", per100g: RED_PEPPER_PER_100G, category: "other" },
    ...MEAT_ALTERNATIVES,
    ...CARB_ALTERNATIVES,
    { groceryId: "sauce", item: "Rao's tomato sauce", per100g: RAO_SAUCE_PER_100G, category: "other" },
  ];
  return [...builtIn, ...customFoods.map(customFoodToOption)];
}

export type FoodOptionGroup = { category: FoodCategory; label: string; options: SwapOption[] };
const CATEGORY_ORDER: FoodCategory[] = ["protein", "carb", "other"];
const CATEGORY_LABEL: Record<FoodCategory, string> = { protein: "Protein", carb: "Carbs", other: "Other" };

/** Groups a food list into Protein/Carbs/Other, each alphabetized — for any picker mixing foods across categories (empty groups omitted). */
export function groupFoodOptions(options: SwapOption[]): FoodOptionGroup[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    label: CATEGORY_LABEL[category],
    options: options.filter((o) => o.category === category).sort((a, b) => a.item.localeCompare(b.item)),
  })).filter((g) => g.options.length > 0);
}

/** Shared by both the server (initial render) and the client (live recompute as a serving size changes). */
export function macroGrams(amountG: number, per100g: MacroRate) {
  return {
    proteinG: Math.round((amountG / 100) * per100g.protein),
    carbG: Math.round((amountG / 100) * per100g.carb),
    fatG: Math.round((amountG / 100) * per100g.fat),
  };
}

// ---- Baseline serving sizes — the starting point before any per-item edit -
const YOGURT_DAILY = 200;
const GRANOLA_DAILY = 40;
const FRUIT_DAILY = 200;
const EGG_G = 100; // ~2 large eggs
const TOAST_G = 25; // 1 slice
const AVOCADO_G = 100; // ~1/2 avocado
const LUNCH_RICE_G = 70; // raw basmati
const SAUCE_G = 125; // Rao's tomato sauce, ~1/2 cup — pairs with pasta, whichever meal it's chosen for

// 350g chicken thigh + 70g rice is the user's actual established lunch.
// Ground beef's lunch amount matches it for protein (350g thigh = 87.5g
// protein; 310g of 93/7 ground beef carries the same 87.5g).
const LUNCH_CHICKEN_THIGH_G = 350; // Mon/Wed/Fri
const LUNCH_GROUND_BEEF_G = 310; // Tue/Thu/Sat/Sun

// Dinner baselines — solved once against a 180p/164c/70f day (weekday) and a
// relaxed weekend ceiling, back when this was still a fixed plan; now just
// the starting point every profile can adjust from.
const DINNER_SIRLOIN_WEEKDAY_G = 173; // Mon/Wed/Fri
const DINNER_SALMON_WEEKDAY_G = 229; // Tue/Thu
const DINNER_PASTA_WEEKDAY_G = 54;
const DINNER_SALMON_WEEKEND_G = 86; // Sat
const DINNER_SIRLOIN_WEEKEND_G = 132; // Sun
const DINNER_PASTA_WEEKEND_G = 118;

type BreakfastKind = "standard" | "eggToast";
type LunchKind = "chickenThigh" | "groundBeef";
type DinnerKind = "sirloin" | "salmon";
export type MealKey = "breakfast" | "lunch" | "dinner";

// Locked day-by-day plan, straight from the user's spec.
export const WEEKLY_MEAL_PLAN = [
  { day: "Monday", breakfast: "standard", lunch: "chickenThigh", dinner: "sirloin" },
  { day: "Tuesday", breakfast: "standard", lunch: "groundBeef", dinner: "salmon" },
  { day: "Wednesday", breakfast: "standard", lunch: "chickenThigh", dinner: "sirloin" },
  { day: "Thursday", breakfast: "standard", lunch: "groundBeef", dinner: "salmon" },
  { day: "Friday", breakfast: "standard", lunch: "chickenThigh", dinner: "sirloin" },
  { day: "Saturday", breakfast: "eggToast", lunch: "groundBeef", dinner: "salmon" },
  { day: "Sunday", breakfast: "eggToast", lunch: "groundBeef", dinner: "sirloin" },
] as const satisfies { day: string; breakfast: BreakfastKind; lunch: LunchKind; dinner: DinnerKind }[];

export type MacroItem = {
  item: string;
  groceryId: string;
  amount: number;
  unit: string;
  per100g: MacroRate;
  proteinG: number;
  carbG: number;
  fatG: number;
  /** Stable slot id ("yogurt" | "meat" | "carb") — present only on items that can be swapped for an alternative on a given day. */
  slot?: string;
  alternatives?: SwapOption[];
  /** Present only on an extra item added to a meal beyond the fixed plan (see MealPlanExtraItem) — its id, for editing/removing it directly rather than through the override/swap machinery. */
  extraItemId?: string;
};

/** Key an item's saved override by day + meal + groceryId. */
export function overrideKey(day: string, meal: MealKey, groceryId: string): string {
  return `${day}|${meal}|${groceryId}`;
}

export function buildOverrideMap(rows: { day: string; meal: string; groceryId: string; amountG: number }[]): Map<string, number> {
  return new Map(rows.map((r) => [overrideKey(r.day, r.meal as MealKey, r.groceryId), r.amountG]));
}

function row(
  day: string,
  meal: MealKey,
  item: string,
  groceryId: string,
  baselineAmount: number,
  unit: string,
  per100g: MacroRate,
  overrides: Map<string, number>,
  swap?: { slot: string; alternatives: SwapOption[] }
): MacroItem {
  const amount = overrides.get(overrideKey(day, meal, groceryId)) ?? baselineAmount;
  return { item, groceryId, amount, unit, per100g, ...macroGrams(amount, per100g), ...(swap ?? {}) };
}

function breakfastItems(day: string, kind: BreakfastKind, overrides: Map<string, number>): MacroItem[] {
  if (kind === "standard") {
    return [
      row(day, "breakfast", "Greek yogurt (Oikos Triple Zero Vanilla)", "yogurt", YOGURT_DAILY, "g", YOGURT_PER_100G, overrides, {
        slot: "yogurt",
        alternatives: BREAKFAST_YOGURT_ALTERNATIVES,
      }),
      row(day, "breakfast", "Granola", "granola", GRANOLA_DAILY, "g", GRANOLA_PER_100G, overrides),
      row(day, "breakfast", "Mixed fruit", "fruit", FRUIT_DAILY, "g", FRUIT_PER_100G, overrides),
    ];
  }
  return [
    row(day, "breakfast", "Eggs (2)", "eggs", EGG_G, "g", EGG_PER_100G_COOKED, overrides),
    row(day, "breakfast", "Toast", "toast", TOAST_G, "g", TOAST_PER_100G_BREAD, overrides),
    row(day, "breakfast", "Avocado (1/2)", "avocado", AVOCADO_G, "g", AVOCADO_PER_100G, overrides),
  ];
}

function lunchItems(day: string, kind: LunchKind, overrides: Map<string, number>, customFoods: CustomFoodRow[]): MacroItem[] {
  const meatSwap = { slot: "meat", alternatives: meatAlternatives(customFoods) };
  const protein =
    kind === "chickenThigh"
      ? row(day, "lunch", "Chicken thigh, cooked", "chickenThigh", LUNCH_CHICKEN_THIGH_G, "g", CHICKEN_THIGH_PER_100G_COOKED, overrides, meatSwap)
      : row(day, "lunch", "Ground beef 93/7, cooked", "groundBeef", LUNCH_GROUND_BEEF_G, "g", GROUND_BEEF_93_7_PER_100G_COOKED, overrides, meatSwap);
  const carb = row(day, "lunch", "Basmati rice, raw", "rice", LUNCH_RICE_G, "g", BASMATI_RICE_PER_100G_RAW, overrides, {
    slot: "carb",
    alternatives: carbAlternatives(customFoods),
  });
  // Rice is lunch's default carb, so no sauce row by default — applyFoodSwaps
  // adds one (see sauceRow) when the carb slot is switched to pasta.
  return [protein, carb];
}

function dinnerItems(day: string, kind: DinnerKind, breakfastKind: BreakfastKind, overrides: Map<string, number>, customFoods: CustomFoodRow[]): MacroItem[] {
  const isWeekday = breakfastKind === "standard";
  const pastaG = isWeekday ? DINNER_PASTA_WEEKDAY_G : DINNER_PASTA_WEEKEND_G;
  const meatSwap = { slot: "meat", alternatives: meatAlternatives(customFoods) };
  const protein =
    kind === "sirloin"
      ? row(
          day,
          "dinner",
          "Top sirloin, cooked",
          "sirloin",
          isWeekday ? DINNER_SIRLOIN_WEEKDAY_G : DINNER_SIRLOIN_WEEKEND_G,
          "g",
          TOP_SIRLOIN_PER_100G_COOKED,
          overrides,
          meatSwap
        )
      : row(
          day,
          "dinner",
          "Salmon, Atlantic, raw",
          "salmon",
          isWeekday ? DINNER_SALMON_WEEKDAY_G : DINNER_SALMON_WEEKEND_G,
          "g",
          SALMON_PER_100G_RAW,
          overrides,
          meatSwap
        );
  const carb = row(day, "dinner", "Protein pasta, dry", "pasta", pastaG, "g", PASTA_PER_100G_DRY, overrides, {
    slot: "carb",
    alternatives: carbAlternatives(customFoods),
  });
  // Pasta is dinner's default carb, so the sauce row ships by default —
  // applyFoodSwaps removes it if the carb slot is switched to rice.
  return [protein, carb, sauceRow(day, "dinner", overrides)];
}

/** The pasta-pairing sauce row — present by default at dinner, added/removed at either meal by applyFoodSwaps as the carb slot's resolved choice changes. */
function sauceRow(day: string, meal: MealKey, overrides: Map<string, number>): MacroItem {
  return row(day, meal, "Rao's tomato sauce", "sauce", SAUCE_G, "g", RAO_SAUCE_PER_100G, overrides);
}

/** Key a saved swap by day + meal + slot — the slot id is stable regardless of which groceryId is the day's current default. */
export function foodSwapKey(day: string, meal: MealKey, slot: string): string {
  return `${day}|${meal}|${slot}`;
}

/** For FoodItemSwap rows — all scoped to one specific date, so `day` (the weekday name that date falls on) is passed once rather than read per-row. */
export function buildFoodSwapMap(day: string, rows: { meal: string; slot: string; groceryId: string }[]): Map<string, string> {
  return new Map(rows.map((r) => [foodSwapKey(day, r.meal as MealKey, r.slot), r.groceryId]));
}

/** For MealPlanItemSwap rows — the standing plan, so every row carries its own weekday. */
export function buildMealPlanSwapMap(rows: { day: string; meal: string; slot: string; groceryId: string }[]): Map<string, string> {
  return new Map(rows.map((r) => [foodSwapKey(r.day, r.meal as MealKey, r.slot), r.groceryId]));
}

/**
 * Applies any selected alternative to one meal's items, recomputing that
 * item's macros at its existing amount. Also keeps the pasta-pairing sauce
 * row in sync with the carb slot's resolved choice (lunch and dinner only):
 * added if it's missing and the carb is now pasta, removed if it's present
 * and the carb is now rice.
 */
export function applyFoodSwaps(
  items: MacroItem[],
  day: string,
  meal: MealKey,
  swaps: Map<string, string>,
  overrides: Map<string, number>,
  /** groceryIds removed from this meal on the standing plan — the sauce row is never re-added if it's one of them. */
  removedIds: Set<string> = new Set()
): MacroItem[] {
  let result = items.map((it) => {
    if (!it.slot || !it.alternatives) return it;
    const selectedId = swaps.get(foodSwapKey(day, meal, it.slot));
    if (!selectedId || selectedId === it.groceryId) return it;
    const alt = it.alternatives.find((a) => a.groceryId === selectedId);
    if (!alt) return it;
    const unit = alt.unit ?? "g";
    // A different unit means the carried-over amount is meaningless (350g of
    // chicken is not 350 gels) — start from the food's own reference amount.
    const amount = unit !== it.unit && alt.defaultAmount != null ? alt.defaultAmount : it.amount;
    return { ...it, item: alt.item, groceryId: alt.groceryId, per100g: alt.per100g, unit, amount, ...macroGrams(amount, alt.per100g) };
  });

  const carbItem = result.find((it) => it.slot === "carb");
  if (carbItem) {
    const wantsSauce = carbItem.groceryId === "pasta";
    const hasSauce = result.some((it) => it.groceryId === "sauce");
    if (wantsSauce && !hasSauce && !removedIds.has("sauce")) result = [...result, sauceRow(day, meal, overrides)];
    else if (!wantsSauce && hasSauce) result = result.filter((it) => it.groceryId !== "sauce");
  }

  return result;
}

/** A MealPlanExtraItem row, joined with its CustomFoodItem. */
export type ExtraItemRow = { id: string; day: string; meal: string; amountG: number; customFoodItem: CustomFoodRow };

/** Extra items added to one day's meal beyond the fixed plan (see MealPlanExtraItem) — appended after the plan's own items, not swappable themselves. */
function extrasFor(day: string, meal: MealKey, extraItems: ExtraItemRow[]): MacroItem[] {
  return extraItems
    .filter((e) => e.day === day && e.meal === meal)
    .map((e) => {
      const per100g = customFoodPer100g(e.customFoodItem);
      return {
        item: e.customFoodItem.name,
        groceryId: e.customFoodItem.id,
        amount: e.amountG,
        unit: e.customFoodItem.unit ?? "g",
        per100g,
        ...macroGrams(e.amountG, per100g),
        extraItemId: e.id,
      };
    });
}

/**
 * Makes every item in a meal alterable to ANY food, not just its usual
 * restricted category — used only for Home's fully-modular "today" view,
 * never the standing Grocery plan. An item that already has its own slot
 * (yogurt/meat/carb) keeps it, so previously-saved swaps still resolve; one
 * that doesn't gets its own groceryId as a self-referential slot. Either
 * way its alternatives become the full catalog, grouped by category.
 */
export function makeFullySwappable(items: MacroItem[], customFoods: CustomFoodRow[] = []): MacroItem[] {
  const catalog = allFoodOptions(customFoods);
  return items.map((it) => ({ ...it, slot: it.slot ?? it.groceryId, alternatives: catalog }));
}

/** A FoodItemExtra row — Home's per-date counterpart to ExtraItemRow above; groceryId can be either a built-in catalog id or a custom food's id (see allFoodOptions). */
export type DateExtraRow = { id: string; meal: string; groceryId: string; amountG: number };

/** A FoodItemRemoval row. */
export type RemovalRow = { meal: string; groceryId: string };

/** Extra items added to one meal for a specific date (see FoodItemExtra) — always appended last, after removals are applied, so re-adding something you'd removed always shows it again. */
export function appendDailyExtras(items: MacroItem[], meal: MealKey, extras: DateExtraRow[], customFoods: CustomFoodRow[] = []): MacroItem[] {
  const catalog = allFoodOptions(customFoods);
  const extraItems = extras
    .filter((e) => e.meal === meal)
    .map((e): MacroItem | null => {
      const option = catalog.find((o) => o.groceryId === e.groceryId);
      if (!option) return null; // the food it referenced no longer exists — skip rather than crash
      return { item: option.item, groceryId: option.groceryId, amount: e.amountG, unit: option.unit ?? "g", per100g: option.per100g, ...macroGrams(e.amountG, option.per100g), extraItemId: e.id };
    })
    .filter((it): it is MacroItem => it != null);
  return [...items, ...extraItems];
}

/** Hides one meal's plan/swapped items that have been removed for a specific date (see FoodItemRemoval) — keyed by whatever's currently shown, i.e. after any swap has already been applied. Never touches FoodItemExtra rows; those are removed by deleting the row itself. */
export function removeDailyItems(items: MacroItem[], meal: MealKey, removals: RemovalRow[]): MacroItem[] {
  const removedIds = new Set(removals.filter((r) => r.meal === meal).map((r) => r.groceryId));
  return items.filter((it) => !removedIds.has(it.groceryId));
}

/**
 * The full pipeline behind Home's fully-modular "today" view for one meal:
 * every item becomes swappable to anything -> today's own swap (if any) is
 * applied -> anything removed today is hidden -> anything added today is
 * appended. Order matters for the last two: filtering removals before
 * appending extras means re-adding something you'd removed shows it again
 * rather than having it immediately filtered back out.
 */
export function applyDailyModifications(
  items: MacroItem[],
  meal: MealKey,
  day: string,
  swaps: Map<string, string>,
  overrides: Map<string, number>,
  customFoods: CustomFoodRow[],
  extras: DateExtraRow[],
  removals: RemovalRow[],
  /** The standing plan's own removals (see MealPlanItemRemoval) — only needed so a standing-removed sauce isn't re-added by the carb slot's pasta logic. */
  standingRemovals: MealPlanRemovalRow[] = []
): MacroItem[] {
  let result = makeFullySwappable(items, customFoods);
  result = applyFoodSwaps(result, day, meal, swaps, overrides, removedIdsFor(standingRemovals, day, meal));
  result = removeDailyItems(result, meal, removals);
  result = appendDailyExtras(result, meal, extras, customFoods);
  return result;
}

/** A MealPlanItemRemoval row. */
export type MealPlanRemovalRow = { day: string; meal: string; groceryId: string };

function removedIdsFor(removals: MealPlanRemovalRow[], day: string, meal: MealKey): Set<string> {
  return new Set(removals.filter((r) => r.day === day && r.meal === meal).map((r) => r.groceryId));
}

export function sumMacros(items: MacroItem[][]) {
  let proteinG = 0,
    carbG = 0,
    fatG = 0;
  for (const group of items) {
    for (const it of group) {
      proteinG += it.proteinG;
      carbG += it.carbG;
      fatG += it.fatG;
    }
  }
  const calories = Math.round(proteinG * 4 + carbG * 4 + fatG * 9);
  return { proteinG, carbG, fatG, calories };
}

/**
 * `swaps` — standing per-weekday swaps (see MealPlanItemSwap); a
 * date-specific swap layers on top via a second applyFoodSwaps call.
 * `customFoods` extends the meat/carb slots' alternatives with any saved
 * "protein"/"carb" custom foods. `extraItems` appends whole extra rows
 * added to a meal beyond the fixed plan (see MealPlanExtraItem). `removals`
 * hides plan items from a weekday's meal for good (see MealPlanItemRemoval)
 * — applied after swaps, so it matches whatever's shown for that slot; the
 * hidden items come back in `removed` so they can be offered for restoring.
 */
export function getMealPlan(
  overrides: Map<string, number>,
  swaps: Map<string, string> = new Map(),
  customFoods: CustomFoodRow[] = [],
  extraItems: ExtraItemRow[] = [],
  removals: MealPlanRemovalRow[] = []
) {
  return WEEKLY_MEAL_PLAN.map(({ day, breakfast, lunch, dinner }) => {
    const resolve = (meal: MealKey, base: MacroItem[]) => {
      const removedIds = removedIdsFor(removals, day, meal);
      const swapped = applyFoodSwaps(base, day, meal, swaps, overrides, removedIds);
      return {
        shown: [...swapped.filter((it) => !removedIds.has(it.groceryId)), ...extrasFor(day, meal, extraItems)],
        removed: swapped.filter((it) => removedIds.has(it.groceryId)),
      };
    };
    const b = resolve("breakfast", breakfastItems(day, breakfast, overrides));
    const l = resolve("lunch", lunchItems(day, lunch, overrides, customFoods));
    const d = resolve("dinner", dinnerItems(day, dinner, breakfast, overrides, customFoods));
    return {
      day,
      breakfast: b.shown,
      lunch: l.shown,
      lunchNote: "+ assorted vegetables (not tracked)",
      dinner: d.shown,
      removed: { breakfast: b.removed, lunch: l.removed, dinner: d.removed },
      total: sumMacros([b.shown, l.shown, d.shown]),
    };
  });
}

// ---- Ground beef and rice (Reda) ------------------------------------------
// Set 2026-12-21: from Dec 21, 2026 on (no end date), the "ME" profile's plan
// is the same every day: fruit and a glass of 2% milk for breakfast, then
// lunch and dinner each 300g cooked 93/7 ground beef, 80g raw basmati rice
// (about 240g cooked), 50g sweet potato and 75g red pepper. Sized to about
// 2,000 cal a day, a ~500 cal deficit; training-day sugar drinks aren't
// part of the plan. It's the only plan now (the weekly plan above and its
// grocery list were dropped 2026-12-21; it's kept for earlier dates). It replaces it, and
// the standing per-weekday edits made to that plan don't carry over to it;
// a single day's swaps and additions on Home still do.
// Easing off (set 2026-12-21): from the first weigh-in at or under 185lb on
// the plan, every later day uses a ~2,250 cal version, a gentler ~250 cal
// deficit (about 1/2lb a week), instead of the ~2,000 cal cut. From the
// first at or under 180lb, the goal, a ~2,500 cal maintenance version
// (taking 2,000 as a 500 cal deficit). Each switch stays on once made,
// whatever later weigh-ins say.
export const BEEF_RICE_FROM = "2026-12-21";
const BEEF_RICE_BEEF_G = 300;
const BEEF_RICE_RICE_RAW_G = 80;
const BEEF_RICE_FRUIT_G = 150;
const BEEF_RICE_MILK_G = 240; // one glass
const BEEF_RICE_SWEET_POTATO_G = 50; // cooked, per meal
const BEEF_RICE_RED_PEPPER_G = 75; // about half a pepper, per meal
export type BeefRiceLevel = "cut" | "gentle" | "maintenance";
// Per meal raw rice and cooked sweet potato, and milk for the day, at each level.
const BEEF_RICE_LEVELS: Record<BeefRiceLevel, { riceG: number; sweetPotatoG: number; milkG: number }> = {
  cut: { riceG: BEEF_RICE_RICE_RAW_G, sweetPotatoG: BEEF_RICE_SWEET_POTATO_G, milkG: BEEF_RICE_MILK_G }, // ~2,020 cal
  gentle: { riceG: 105, sweetPotatoG: 80, milkG: 240 }, // ~2,250 cal
  maintenance: { riceG: 120, sweetPotatoG: 100, milkG: 480 }, // ~2,530 cal
};
export const GENTLE_AT_LB = 185;
export const MAINTENANCE_AT_LB = 180;
const LB_KG = 0.45359237;

/** When each switch happened: the date of the first weigh-in on the plan at or under 185lb (gentle) and 180lb (maintenance), or null. */
export type BeefRiceSwitches = { gentleFrom: string | null; maintenanceFrom: string | null };

export function beefRiceSwitches(logs: { date: string; weightKg: number }[]): BeefRiceSwitches {
  const firstAtOrUnder = (lb: number) => {
    const hits = logs.filter((l) => l.date >= BEEF_RICE_FROM && l.weightKg <= lb * LB_KG + 1e-6).map((l) => l.date);
    return hits.length ? hits.sort()[0] : null;
  };
  return { gentleFrom: firstAtOrUnder(GENTLE_AT_LB), maintenanceFrom: firstAtOrUnder(MAINTENANCE_AT_LB) };
}

export function beefRiceLevel(isoDate: string, switches: BeefRiceSwitches | null): BeefRiceLevel {
  if (switches?.maintenanceFrom && isoDate >= switches.maintenanceFrom) return "maintenance";
  if (switches?.gentleFrom && isoDate >= switches.gentleFrom) return "gentle";
  return "cut";
}

export function beefRicePlanActive(profileSlug: string, isoDate: string): boolean {
  return profileSlug === "ME" && isoDate >= BEEF_RICE_FROM;
}

/** The ground beef and rice plan, one row per weekday in the same shape as getMealPlan's. */
export function getBeefRicePlan(customFoods: CustomFoodRow[] = [], level: BeefRiceLevel = "cut") {
  const none = new Map<string, number>();
  const { riceG, sweetPotatoG, milkG } = BEEF_RICE_LEVELS[level];
  return WEEKLY_MEAL_PLAN.map(({ day }) => {
    const meal = (key: MealKey) => [
      row(day, key, "Ground beef 93/7, cooked", "groundBeef", BEEF_RICE_BEEF_G, "g", GROUND_BEEF_93_7_PER_100G_COOKED, none, {
        slot: "meat",
        alternatives: meatAlternatives(customFoods),
      }),
      row(day, key, `Basmati rice, raw (about ${riceG * 3}g cooked)`, "rice", riceG, "g", BASMATI_RICE_PER_100G_RAW, none, {
        slot: "carb",
        alternatives: carbAlternatives(customFoods),
      }),
      row(day, key, "Sweet potato, cooked", "sweetPotato", sweetPotatoG, "g", SWEET_POTATO_PER_100G_COOKED, none),
      row(day, key, "Red bell pepper", "redPepper", BEEF_RICE_RED_PEPPER_G, "g", RED_PEPPER_PER_100G, none),
    ];
    const breakfast = [
      row(day, "breakfast", "Mixed fruit", "fruit", BEEF_RICE_FRUIT_G, "g", FRUIT_PER_100G, none),
      row(day, "breakfast", milkG > 240 ? "2% milk (2 glasses)" : "2% milk (1 glass)", "milk2", milkG, "g", MILK_2_PERCENT_PER_100G, none),
    ];
    const lunch = meal("lunch");
    const dinner = meal("dinner");
    return {
      day,
      breakfast,
      lunch,
      lunchNote: "+ any other vegetables (not tracked)",
      dinner,
      removed: { breakfast: [] as MacroItem[], lunch: [] as MacroItem[], dinner: [] as MacroItem[] },
      total: sumMacros([breakfast, lunch, dinner]),
    };
  });
}

/** The plan in effect on a date: ground beef and rice when it covers that date, otherwise the weekly plan with its standing edits. */
export function mealPlanForDate(
  isoDate: string,
  profileSlug: string,
  overrides: Map<string, number>,
  swaps: Map<string, string> = new Map(),
  customFoods: CustomFoodRow[] = [],
  extraItems: ExtraItemRow[] = [],
  removals: MealPlanRemovalRow[] = [],
  /** From beefRiceSwitches: when the plan eased off, if it has. */
  switches: BeefRiceSwitches | null = null
) {
  return beefRicePlanActive(profileSlug, isoDate)
    ? getBeefRicePlan(customFoods, beefRiceLevel(isoDate, switches))
    : getMealPlan(overrides, swaps, customFoods, extraItems, removals);
}

// Raw purchase weight needs cooked weight ÷ yield for these three; every
// other grocery item is tracked at the same weight it's eaten.
const GROCERY_DISPLAY: Record<string, { label: string; cookingYield?: number }> = {
  chickenThigh: { label: "Chicken thigh, boneless skinless (raw)", cookingYield: CHICKEN_THIGH_COOKING_YIELD },
  groundBeef: { label: "Ground beef, 93/7 (raw)", cookingYield: GROUND_BEEF_COOKING_YIELD },
  sirloin: { label: "Top sirloin (raw)", cookingYield: TOP_SIRLOIN_COOKING_YIELD },
  steak: { label: "Top sirloin (raw)", cookingYield: TOP_SIRLOIN_COOKING_YIELD }, // same cut as sirloin — tracked separately since it's picked via the meat swap rather than the default plan
  salmon: { label: "Salmon, Atlantic, raw" },
  tuna: { label: "Tuna, canned in water" },
  rice: { label: "Basmati rice, raw" },
  pasta: { label: "Protein pasta, dry" },
  sauce: { label: "Rao's tomato sauce" },
  yogurt: { label: "Greek yogurt (Oikos Triple Zero Vanilla)" },
  fageYogurt: { label: "Fage Yogurt" },
  granola: { label: "Granola" },
  fruit: { label: "Mixed fruit" },
  milk2: { label: "2% milk" },
  sweetPotato: { label: "Sweet potato (cooked weight)" },
  redPepper: { label: "Red bell pepper" },
  eggs: { label: "Eggs" },
  toast: { label: "Bread, toast" },
  avocado: { label: "Avocado" },
};

const GROCERY_ORDER = Object.keys(GROCERY_DISPLAY);

/**
 * Weekly grocery list — summed straight from the locked meal plan (with any
 * per-item edits, standing swaps, and extra items applied), so it can never
 * drift out of sync with it. Fixed catalog items (with a known cooking
 * yield to apply) are listed first in their usual order; anything else —
 * a custom food picked as a swap alternative, or added as an extra item —
 * follows, summed at face value and sorted alphabetically.
 */
export function getGroceryList(
  overrides: Map<string, number>,
  swaps: Map<string, string> = new Map(),
  customFoods: CustomFoodRow[] = [],
  extraItems: ExtraItemRow[] = [],
  removals: MealPlanRemovalRow[] = []
) {
  return groceryListFor(getMealPlan(overrides, swaps, customFoods, extraItems, removals));
}

/** A week's grocery list summed from any plan's seven days (see getGroceryList). */
export function groceryListFor(days: { breakfast: MacroItem[]; lunch: MacroItem[]; dinner: MacroItem[] }[]) {
  const totals = new Map<string, { amount: number; proteinG: number; carbG: number; fatG: number; label: string; unit: string }>();
  for (const day of days) {
    for (const it of [...day.breakfast, ...day.lunch, ...day.dinner]) {
      const existing = totals.get(it.groceryId) ?? { amount: 0, proteinG: 0, carbG: 0, fatG: 0, label: it.item, unit: it.unit };
      existing.amount += it.amount;
      existing.proteinG += it.proteinG;
      existing.carbG += it.carbG;
      existing.fatG += it.fatG;
      totals.set(it.groceryId, existing);
    }
  }

  const known = GROCERY_ORDER.map((groceryId) => {
    const t = totals.get(groceryId);
    if (!t) return null;
    totals.delete(groceryId);
    const display = GROCERY_DISPLAY[groceryId];
    const rawAmount = display.cookingYield ? t.amount / display.cookingYield : t.amount;
    return { item: display.label, amount: Math.round(rawAmount), unit: "g", proteinG: t.proteinG, carbG: t.carbG, fatG: t.fatG };
  }).filter((row): row is NonNullable<typeof row> => row != null);

  const extra = Array.from(totals.values())
    // A counted unit (gels) can be fractional, so it keeps a decimal; grams round to whole.
    .map((t) => ({
      item: t.label,
      amount: t.unit === "g" ? Math.round(t.amount) : Math.round(t.amount * 10) / 10,
      unit: t.unit,
      proteinG: t.proteinG,
      carbG: t.carbG,
      fatG: t.fatG,
    }))
    .sort((a, b) => a.item.localeCompare(b.item));

  return [...known, ...extra];
}
