# Testing

Three layers. Each change updates the layers it touches, in the same PR.

| Layer | Tool | Where | Runs |
|---|---|---|---|
| Unit | Jest | `src/**/*.test.ts` next to the code | pre-commit (related tests), CI |
| Screen | Jest + `expo-router/testing-library` | `src/__tests__/screens.*.test.tsx`, `src/components/*.test.tsx` | pre-commit, CI |
| End to end | Maestro | `.maestro/*.yaml` | CI: smoke flows on UI PRs, all flows nightly and on release (Android emulator). Locally on demand |

## Rules

1. **New feature**: unit tests for its logic, a screen test for its main path, and a Maestro flow (new file or a new step in an existing flow).
2. **Bug fix**: first write a test that fails because of the bug, then fix it. Name the test after the behavior and add a `// Regression:` comment that says what broke (see `src/db/live.test.tsx`). If the bug was only visible on a device, add the reproduction steps to a Maestro flow.
3. **Changed behavior**: update the tests and flows that describe it. Never delete a failing test to make CI green.
4. **Coverage only goes up.** Floors live in `coverage-thresholds.json`. After adding tests, run `npm run test:ci` then `npm run coverage:ratchet` and commit the raised floors.
5. **Every interactive element a flow or test uses gets a `testID`** (`<screen>-<element>`, an index for list rows: `plans-template-0`, `today-meal-0-eaten`). Tests select by `testID` or accessibility label, not by layout.

CI enforces rules 1 and 3 loosely: the **PR checks** workflow fails when `src/` code changes without a `*.test.ts(x)` change, or when `src/app` / `src/components` change without a `.maestro/` change. Labels `no-tests-needed` and `no-e2e-needed` skip it for pure refactors or styling. Use them rarely.

## Unit and screen tests (Jest)

```powershell
npm test                          # all tests
npx jest src/data/plans.test.ts   # one file
npm run test:ci                   # with coverage + thresholds (what CI runs)
```

- **Real SQLite.** `expo-sqlite` is mapped to `src/test/fakeExpoSqlite.ts`, which runs the same SQL on Node's built-in `node:sqlite`. Constraints, foreign keys, cascades, transactions and change events behave like on the device. It also copies one SQLite quirk: a bare `DELETE FROM t` (no `WHERE`) fires no change event.
- **Fresh database per test.** Call `beforeEach(resetTestDb)` (from `@/test/db`). It drops every table and runs all migrations.
- **Build data with factories** from `@/test/factories` (`makeFood`, `makeTemplate`, `makeMeal`, `makeMealWithFood`, `makeExercise`, `makeWorkout`). They go through the real repositories.
- **Screens**: `renderRouter({ 'meal/[id]': MealScreen, ... }, { initialUrl })` from `expo-router/testing-library` renders real screens with real navigation. See `src/__tests__/screens.plan.test.tsx`.
- **Mocks**: only for native modules with no JS behavior (notifications, haptics, share sheet) and the network (`fetch`). Never mock `src/data` or `src/domain` in a test of their callers.
- **Fake timers and live queries**: `renderRouter` turns on fake timers. `src/test/setupAfterEnv.ts` flushes pending timers before each render and after each test, so live queries keep updating across tests. Screens with intervals (the rest timer) are tested with `jest.advanceTimersByTime`.
- Reanimated is replaced by `src/test/reanimatedMock.tsx` (animations render as plain views). If the app starts using a new Reanimated API, add it there.

## End-to-end flows (Maestro)

Flows drive the real app on an emulator: real native tabs, keyboard, notifications permission, SQLite on disk.

```text
.maestro/
  config.yaml              # runs every *.yaml at the top level, in name order
  subflows/                # reusable steps (fresh launch, onboarding, create a plan)
  01-onboarding.yaml       # one file per feature, tagged
  ...
  12-train-workout.yaml    # Train: library filters, workout, week, live session (typed weight), Today (smoke)
  13-train-history.yaml    # Train: an off-plan session and History
  14-train-burned.yaml     # Train: done row on Today matches the day's Burned total
  15-today-quick-wins.yaml # Today: energy left, water, earlier day + Ate as planned + Undo, log again (smoke)
  16-plans-train-quick-wins.yaml # Copy a meal, duplicate template/workout, free limit, PR badge, session note
  17-sleep-goals.yaml      # Sleep sheet, water goal in ml, sleep goal, targets on Today (smoke)
  18-week-shopping.yaml    # Plan followed calendar, shopping list (smoke)
  19-import-first-run.yaml # Sample plan at onboarding, setup checklist, plan import
  user-guide-train/        # Train user guide screenshots (not in the regular run)
```

Run locally (needs the [Maestro CLI](https://docs.maestro.dev) and an Android emulator or iOS simulator with a build of the app installed):

```powershell
npx expo run:android      # build and install once
npm run e2e               # all flows
npm run e2e:smoke         # flows tagged smoke only
maestro test .maestro/03-today-log-meal.yaml
maestro studio            # inspect elements and ids
```

Writing flows:

- Start from `subflows/onboard.yaml` (fresh state, English UI) so flows don't depend on each other.
- Select by `id:` (the `testID`). Tabs have ids too (`tab-today`, `tab-week`, `tab-plans`, `tab-train`, `tab-settings`): tab names also appear as screen text ("Today" on Train), so never tap a tab by its text. Use visible text only for native UI with no id (system alerts) or to assert content.
- Flows run in English, so text assertions use `src/i18n/en.ts` strings.
- Add `tags: [smoke]` to the few flows that cover the core loop.

CI runs flows on an Android API 34 emulator with a release build (`.github/workflows/e2e-android.yml`; all flows take about an hour, smoke about 35 min):

- **PRs** that touch screens, components, theme, i18n, `.maestro/`, app config or dependencies run the `smoke` flows (`e2e-pr.yml`). It is not a required check, but don't merge a red one without a reason.
- **Nightly** on `main` runs every flow (`e2e-nightly.yml`). A failure opens an issue labelled `e2e-nightly`. Fix it first, before new work.
- **Release tags** run every flow before the EAS build (`release.yml`).
- **On demand**: Actions > E2E (Maestro, Android) > Run workflow, optionally with tags.

Reports and screenshots of failures are uploaded as the `maestro` artifact.

## User guide screenshots

The screenshots in [`user-guide.md`](user-guide.md) come from the flows in `.maestro/user-guide/`, not from the regular E2E run. They share state (onboarding, then a demo plan, then each feature) and take screenshots in dark mode and English. `10-sleep-goals-week.yaml` covers the setup checklist, sleep, goals, targets, the adherence calendar, the shopping list, History meals and sleep, and import. A feature that changes what users see adds or updates steps there, and updates the guide in the same PR (Definition of done in `context.md`). How to run them: "Updating this guide" at the end of the guide.

The CI emulator is slow. Wait for elements with `extendedWaitUntil` after a launch, and use `scrollUntilVisible` for anything that may be below the fold or under the keyboard.

Apple Health, Health Connect and the widget/Live Activity are native: Jest covers the services with mocks (`src/services/health.test.ts`, `widgets.test.ts`); check them on a device build.

## Train user guide screenshots

The screenshots in [`user-guide/train.md`](user-guide/train.md) come from `.maestro/user-guide-train/`, a self-contained flow (fresh install as Alex, body profile, a workout, a session, Today, History, credits). Run it in dark mode: Actions > E2E (Maestro, Android) > Run workflow with flows `.maestro/user-guide-train` and dark mode on, or locally `adb shell cmd uimode night yes` and `maestro test .maestro/user-guide-train`. Then `python scripts/user-guide-images.py <artifact folder>`.
