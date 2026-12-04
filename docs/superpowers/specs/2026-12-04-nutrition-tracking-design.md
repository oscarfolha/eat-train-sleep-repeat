# Nutrition tracking: competitive parity and body profile

Date: 2026-12-04. Status: approved to build (5 stacked PRs).

## Why

Users follow a nutritionist's plan. To keep them in the app (not Cronometer,
MyFitnessPal or MacroFactor), tracking must be as complete and as fast as
those apps, while keeping our edge: the plan is built once and checked off.

## What competitors do that we did not

| App | Strength we adopt |
|---|---|
| Cronometer | Fiber, sugar, saturated fat, sodium per food; daily totals vs guidance. |
| MyFitnessPal | Log anything (off-plan), quick add, recent foods, serving sizes, barcode scan. |
| MacroFactor | Weight trend (smoothed) and adaptive maintenance estimate from intake vs trend. |

## Goals

1. **Whole-meal versions** (PR 1). Nutritionists write "Breakfast A or Breakfast B".
   A meal can hold versions; each has its own foods. Today asks which version was eaten.
2. **Body profile + plan verdict** (PR 2). Height (cm or ft/in), weight (kg or lb),
   birth year, sex, activity. Details screen: BMR (Mifflin-St Jeor), maintenance,
   plan weekly average, gap, verdict cut / maintain / bulk (±5 %), protein g/kg,
   expected weekly weight change (7700 kcal per kg).
3. **Off-plan logging** (PR 3). "Extras" on Today: food from search/barcode with
   quantity or a serving, or quick add (kcal + macros). Counts in "eaten".
   Recent foods in the picker. Serving sizes from Open Food Facts.
4. **Richer food data** (PR 4). Fiber, sugar, saturated fat, sodium (nullable)
   for built-ins (USDA SR Legacy), Open Food Facts and user foods.
   Today shows a nutrients card: eaten vs guidance (fiber ≥ 14 g/1000 kcal and
   ≥ 25 g; saturated fat < 10 % of energy; sodium < 2000 mg, WHO), plus the
   plan's amount. Sugars have no limit: labels give total sugars, guidance is
   for free sugars. Unknown values stay null, never zero; totals that miss data
   are marked. The food form takes salt (EU labels) or sodium (US labels).
5. **Weigh-ins + adaptive maintenance** (PR 5). Log weight; trend = exponential
   moving average; once 14+ days of weigh-ins and intake exist, maintenance =
   average intake − trend change × 7700 / days.
   Trend: daily EWMA (α = 0.1). Window: last 28 days, at least 14, with 4+
   weigh-ins and 10+ days of food logged (unlogged days are unknown, not zero).
   Results outside 1000–6000 kcal are treated as incomplete logs. Once
   measured, it replaces the formula in the verdict; the formula stays visible.
   Weigh-ins can be added up to 30 days back; the profile weight follows the
   newest weigh-in.

## Non-goals

Accounts, sync, recipes, micronutrients beyond the four above, coaching.

## Anti-goals

- Never block the plan check-off flow behind profile data.
- Never present health numbers as medical advice; show method and ranges.

## Approaches

- **Meal versions.** (a) New `meal_versions` table between meal and groups:
  clean, but changes every query and log. (b) Reuse the existing tree: a
  `versioned` meal has one group whose options are versions. Chosen: (b), one
  column, logging and totals already work.
- **Profile storage.** (a) Settings key/values. (b) New table. Chosen: (a), it is
  one record and the settings store already mirrors it.
- **Delivery.** Parallel branches would conflict on migrations and the five
  locale files. Chosen: stacked PRs, built in order.

## Calls made by the builder

- Verdict thresholds: below −5 % of maintenance = cut, above +5 % = bulk.
- Per-food alternatives inside a meal version are not supported (model has no
  room); meals with per-food alternatives keep the old editor.
- Screenshots for PRs come from Maestro `takeScreenshot` steps (tag
  `screenshots`) on the CI emulator.
