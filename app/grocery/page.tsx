import { requireActiveProfile } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getGroceryList, getMealPlan, buildOverrideMap, buildMealPlanSwapMap, getBeefRicePlan, beefRicePlanActive, groceryListFor, BEEF_RICE_FROM, BEEF_RICE_TO, type MacroItem } from "@/lib/nutrition";
import { addDays, dateOnly, formatDateLabel, today } from "@/lib/date";
import { getBeefRiceMaintenanceFrom } from "@/lib/mealPlanState";
import { deleteCustomFoodItem } from "@/app/actions";
import EditableMealPlan from "@/app/components/EditableMealPlan";
import AddCustomFoodForm from "@/app/components/AddCustomFoodForm";
import SubmitButton from "@/app/components/SubmitButton";

export default async function GroceryPage() {
  const profile = await requireActiveProfile();

  const [overrideRows, swapRows, customFoodItems, extraItemRows, removalRows] = await Promise.all([
    prisma.mealPlanItemOverride.findMany({ where: { profileId: profile.id } }),
    prisma.mealPlanItemSwap.findMany({ where: { profileId: profile.id } }),
    prisma.customFoodItem.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "desc" } }),
    prisma.mealPlanExtraItem.findMany({ where: { profileId: profile.id }, include: { customFoodItem: true } }),
    prisma.mealPlanItemRemoval.findMany({ where: { profileId: profile.id } }),
  ]);
  const overrides = buildOverrideMap(overrideRows);
  const swaps = buildMealPlanSwapMap(swapRows);

  const groceryList = getGroceryList(overrides, swaps, customFoodItems, extraItemRows, removalRows);
  const mealPlan = getMealPlan(overrides, swaps, customFoodItems, extraItemRows, removalRows);

  // The ground beef and rice plan (lib/nutrition.ts): shown instead while it's
  // on, and as an upcoming list in the two weeks before it starts.
  const todayStr = today();
  const beefRiceNow = beefRicePlanActive(profile.slug, todayStr);
  const beefRiceSoon = !beefRiceNow && beefRicePlanActive(profile.slug, BEEF_RICE_FROM) && todayStr < BEEF_RICE_FROM && addDays(todayStr, 14) >= BEEF_RICE_FROM;
  if (beefRiceNow || beefRiceSoon) {
    const maintenanceFrom = beefRiceNow ? await getBeefRiceMaintenanceFrom(profile.id) : null;
    const plan = getBeefRicePlan(customFoodItems, maintenanceFrom != null && todayStr >= maintenanceFrom);
    const block = <BeefRiceSection days={plan} upcoming={beefRiceSoon} />;
    if (beefRiceNow) return <div className="space-y-10">{block}<MyFoods customFoodItems={customFoodItems} /></div>;
    return (
      <div className="space-y-10">
        {block}
        <CurrentPlan groceryList={groceryList} mealPlan={mealPlan} overrideRows={overrideRows} customFoodItems={customFoodItems} />
        <MyFoods customFoodItems={customFoodItems} />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <CurrentPlan groceryList={groceryList} mealPlan={mealPlan} overrideRows={overrideRows} customFoodItems={customFoodItems} />
      <MyFoods customFoodItems={customFoodItems} />
    </div>
  );
}

function BeefRiceSection({ days, upcoming }: { days: ReturnType<typeof getBeefRicePlan>; upcoming: boolean }) {
  const list = groceryListFor(days);
  const one = days[0];
  const range = `${formatDateLabel(dateOnly(BEEF_RICE_FROM))} – ${formatDateLabel(dateOnly(BEEF_RICE_TO))}`;
  const meals: { label: string; items: MacroItem[] }[] = [
    { label: "Breakfast", items: one.breakfast },
    { label: "Lunch", items: one.lunch },
    { label: "Dinner", items: one.dinner },
  ];
  return (
    <section>
      <h1 className="text-2xl font-extrabold mb-1">{upcoming ? `From ${formatDateLabel(dateOnly(BEEF_RICE_FROM))}: ground beef and rice` : "Grocery list"}</h1>
      <p className="text-xs font-semibold opacity-50 mb-2">
        The same every day, {range}. A week&apos;s shopping{upcoming ? " for it" : ""}:
      </p>
      <div>
        <MacroHeaderRow />
        {list.map((row) => (
          <MacroRow key={row.item} item={row.item} amount={row.amount} unit={row.unit} carbG={row.carbG} proteinG={row.proteinG} fatG={row.fatG} />
        ))}
      </div>
      <h2 className="text-lg font-extrabold mt-6 mb-1">Every day</h2>
      <p className="text-sm font-semibold opacity-70 mb-2">
        {Math.round(one.total.proteinG)}P {Math.round(one.total.carbG)}C {Math.round(one.total.fatG)}F, about{" "}
        {Math.round(one.total.proteinG * 4 + one.total.carbG * 4 + one.total.fatG * 9)} cal, plus vegetables. Swap or add to a single day from Home.
      </p>
      {meals.map((m) => (
        <div key={m.label} className="mb-3">
          <div className="text-xs font-bold uppercase tracking-wide opacity-50">{m.label}</div>
          {m.items.map((it) => (
            <MacroRow key={it.groceryId} item={it.item} amount={it.amount} unit={it.unit} carbG={it.carbG} proteinG={it.proteinG} fatG={it.fatG} />
          ))}
        </div>
      ))}
    </section>
  );
}

function CurrentPlan({
  groceryList,
  mealPlan,
  overrideRows,
  customFoodItems,
}: {
  groceryList: ReturnType<typeof getGroceryList>;
  mealPlan: ReturnType<typeof getMealPlan>;
  overrideRows: Parameters<typeof EditableMealPlan>[0]["overrideRows"];
  customFoodItems: Parameters<typeof EditableMealPlan>[0]["customFoodItems"];
}) {
  return (
    <>
      <section>
        <h1 className="text-2xl font-extrabold mb-5">Grocery list</h1>

        <p className="text-xs font-semibold opacity-50 mb-2">Summed straight from the meal plan below — edit a serving size there and this updates too.</p>
        <div>
          <MacroHeaderRow />
          {groceryList.map((row) => (
            <MacroRow key={row.item} item={row.item} amount={row.amount} unit={row.unit} carbG={row.carbG} proteinG={row.proteinG} fatG={row.fatG} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-extrabold mb-1">Daily meal plan</h2>
        <p className="text-sm font-semibold opacity-70 mb-4">
          Tap any serving size to change it — its protein/carb/fat, the day&apos;s totals, and the grocery list above all
          update from that.
        </p>
        <EditableMealPlan days={mealPlan} overrideRows={overrideRows} customFoodItems={customFoodItems} />
      </section>
    </>
  );
}

function MyFoods({ customFoodItems }: { customFoodItems: Awaited<ReturnType<typeof prisma.customFoodItem.findMany>> }) {
  return (
    <>

      <section>
        <h2 className="text-lg font-extrabold mb-1">My foods</h2>
        <p className="text-sm font-semibold opacity-70 mb-4">
          Add any food with its own P/F/C — per a given weight (raw or cooked), or per unit if you&apos;d rather count it
          (like running gels).
        </p>

        <AddCustomFoodForm />

        {customFoodItems.map((food) => {
          const calories = Math.round(food.proteinG * 4 + food.carbG * 4 + food.fatG * 9);
          return (
            <div key={food.id} className="flex items-center justify-between gap-3 py-3 border-b-2 border-theme-accent/15">
              <div className="min-w-0">
                <div className="font-extrabold truncate">{food.name}</div>
                <div className="text-xs font-semibold opacity-60">
                  {food.unit === "g" ? `${food.amountG}g (${food.state}, ${food.category})` : `1 ${food.unit} (${food.category})`} — {calories} cal —{" "}
                  {food.proteinG}P {food.carbG}C {food.fatG}F
                </div>
              </div>
              <form action={deleteCustomFoodItem}>
                <input type="hidden" name="id" value={food.id} />
                <SubmitButton
                  pendingLabel="Deleting…"
                  savedLabel="Deleted"
                  className="shrink-0 px-3 py-1.5 rounded-full border-2 border-red-500/40 text-red-500 text-xs font-extrabold hover:bg-red-500/10 active:scale-95 transition"
                >
                  Delete
                </SubmitButton>
              </form>
            </div>
          );
        })}
      </section>
    </>
  );
}

const GRID_COLS = "grid-cols-[1fr_4.5rem_2.25rem_2.25rem_2.25rem]";

function MacroHeaderRow() {
  return (
    <div className={`grid ${GRID_COLS} items-center gap-2 pb-2 text-[10px] font-bold uppercase tracking-wide opacity-50`}>
      <span />
      <span className="text-right">Wt</span>
      <span className="text-right">C</span>
      <span className="text-right">P</span>
      <span className="text-right">F</span>
    </div>
  );
}

function MacroRow({
  item,
  amount,
  unit,
  carbG,
  proteinG,
  fatG,
}: {
  item: string;
  amount: number;
  unit: string;
  carbG: number;
  proteinG: number;
  fatG: number;
}) {
  return (
    <div className={`grid ${GRID_COLS} items-center gap-2 py-3.5 text-lg border-b-2 border-theme-accent/15 font-bold`}>
      <span className="truncate">{item}</span>
      <span className="text-right font-extrabold whitespace-nowrap">
        {amount} {unit}
      </span>
      <span className="text-right text-sm opacity-70">{carbG}C</span>
      <span className="text-right text-sm opacity-70">{proteinG}P</span>
      <span className="text-right text-sm opacity-70">{fatG}F</span>
    </div>
  );
}
