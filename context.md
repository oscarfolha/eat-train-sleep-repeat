# Project context

Meal-plan and training app (Expo SDK 58, React Native 0.88, TypeScript strict). Local-only: no backend, no account. Product scope: `PLAN.md`. Expo rules: `AGENTS.md`. What users see, feature by feature: `docs/user-guide.md`.

## Commands
- `npm start`: dev server (needs a dev build, not Expo Go, for notification actions)
- `npm run mobile`: dev server for Expo Go on a phone (no notification actions)
- `npm run check`: typecheck + lint + format + tests with coverage gate. Run before finishing any task.
- `npm run coverage:ratchet`: after `npm run test:ci`, raises the floors in `coverage-thresholds.json`. Commit them.
- `npm run e2e` / `npm run e2e:smoke`: Maestro flows in `.maestro/` (needs an emulator with the app installed). CI: smoke flows on UI PRs, all flows nightly and on release tags (`docs/testing.md`).
- `npm run e2e:guide`: the user guide screenshot flows in `.maestro/user-guide/` (Train: `.maestro/user-guide-train/`; emulator in dark mode). Then `python scripts/user-guide-images.py <screenshots>`.
- `npm run db:generate`: after editing `src/db/schema.ts`, creates a migration in `drizzle/`
- `npm run exercises:build`: rebuilds the exercise library from wger (by hand, never at runtime; see `scripts/build-exercises.mjs`). Only CC0 / CC-BY / CC-BY-SA records; every image and text keeps author and licence for the credits screen. Bump the exercise seed version when the output changes. Drawings come only from Everkinetic (`scripts/exercise-drawings.mjs` maps them by hand: same movement and equipment). Never bundle wger's own pictures: many were copied from other sites. `npm run splash:build` redraws the splash.
- Node 24 (`.nvmrc`). Add native packages with `npx expo install`.
- `overrides` in `package.json` pin patched `minimatch`, `glob`, `test-exclude` and drizzle-kit's nested `esbuild` (npm audit advisories in dev tooling). `css-select`, `css-what` and `domutils` are pinned for `react-native-svg` (advisories in what ships; the app does not use its CSS support), `parse5` for jsdom (tests only). Drop each one once its parent package (jest, jest-expo, drizzle-kit, expo) ships the fix, and re-run `npm audit`.
- `react-native-reanimated` is one patch ahead of what Expo asks for (`expo.install.exclude`): 4.7.2 fixes entering views that stayed invisible on Android. Remove the exclusion once Expo expects 4.7.2 or later. Never put an `entering` animation around content the user must see right after an action.

## Layout (`src/`)
- `app/`: Expo Router routes only (never tests: every file there is a route; screen tests go in `src/__tests__/`). `(tabs)/` = Today, Week, Plans, Train, Settings (NativeTabs). Stack screens: `template/[id]`, `meal/[id]`, `meal/new` (sheet), `week/[weekday]` (sheet), `food/picker` and `food/edit` (modals), `onboarding`, `workout/[id]`, `session/[id]`, `exercise/[id]`, `exercise/picker` and `exercise/edit` (modals), `exercise/credits`, `train/history`, `log/sleep` (sheet), `targets`, `shopping`, `import`. `_layout.tsx` runs migrations, boots the store, and uses `Stack.Protected` to gate on `onboarded`.
- `domain/`: pure logic, no React and no DB. Nutrition math, reminder and check-in schedule, meal states, validation, OFF mapping. Training: `training.ts` (calories burned: MET × BMR/1440 × minutes), `strength.ts` (e1RM, set prefill), `restTimer.ts`, `history.ts` (streaks, month comparisons). Also `targets.ts`, `sleep.ts`, `water.ts` (goal in ml), `adherence.ts`, `shopping.ts` + `aisles.ts`, `planImport.ts` (text parser), `samplePlan.ts`, `widget.ts`, `exerciseSearch.ts` (matching and ranking). All unit tested (`*.test.ts`).
- `db/`: `schema.ts` (Drizzle), `client.ts` (single sync connection, WAL, FKs on), `live.ts` (`useLiveQuery` + `subscribeToTables`), `seed.ts` + `seedFoods.ts` (built-in foods), `seedExercises.ts` + `exercises/seed.json` (built-in exercises, upserted by key), `exerciseImages.ts` (photos resolved by exercise key; generated) and `exerciseCredits.ts` (generated).
- `test/`: Jest helpers. `fakeExpoSqlite.ts` (real SQLite via `node:sqlite`), `db.ts` (`resetTestDb`, `countRows`), `factories.ts`, mocks.
- `data/`: repositories. Plain sync functions over Drizzle (`foods`, `plans`, `week`, `logs`, `settings`, `errorLog`, `exercises`, `workouts`, `sessions`, `history`, `water`, `sleep`, `adherence`, `shopping`, `planImport`, `samplePlan`). Multi-row writes use `db.transaction`.
- `services/`: `notifications.ts` (expo-notifications), `openFoodFacts.ts` (online product search), `crashReporter.ts` (error log, global handler, share), `health.ts` (Apple Health via `@kingstinct/react-native-healthkit`, Health Connect via `react-native-health-connect`: writes weigh-ins and workouts, reads sleep; every call is guarded and fails soft), `widgets.ts` (`expo-widgets`: home screen widget and the rest-timer Live Activity; layouts in `src/widgets/`), `nativeModules.ts` (check a native module exists before `require`-ing its package: Metro reports a failed `require` as a global error, so `try/catch` does not protect Expo Go).
- `stores/settings.ts`: Zustand mirror of the `settings` table. SQLite is the source of truth.
- `stores/toast.ts` + `components/UndoToast.tsx`: one toast at a time, with an optional Undo, pinned under the top safe area. A screen that shows toasts renders `<UndoToast />` (modal sheets and stack screens pass `inset={false}`). Deletes that offer Undo keep the deleted row and put it back (`restoreFoodLog`, `restoreWeighIn`).
- `i18n/`: `en.ts` is the source of keys. `es`, `fr`, `pt` (pt-PT) and `de` must have every key (type + test enforce this). `useT()`, plurals via `key_one` / `key_other`.
- `theme/` (tokens, `useTheme`, `makeStyles`) and `components/ui/` (design-system primitives).

## Definition of done (every task)
Testing guide: `docs/testing.md`. These are not optional, also for small changes.
1. **Feature**: unit tests for its logic (`*.test.ts` next to the code), a screen test for the main path (`src/__tests__/screens.*.test.tsx`), and a Maestro flow in `.maestro/` (new file or new steps). New interactive elements get a `testID` (`<screen>-<element>`).
2. **Bug fix**: write the failing test first, then fix. Add a `// Regression:` comment saying what broke. Device-only bugs also get Maestro steps.
3. **Changed behavior**: update the tests and flows that describe it. Never delete or skip a failing test to get green.
4. `npm run check` passes. If coverage went up, run `npm run coverage:ratchet` and commit `coverage-thresholds.json`. Floors never go down.
5. Schema change: `npm run db:generate`, commit `drizzle/`, and keep `src/test/db.ts` migrations working.
6. New user-visible text: key in `en.ts` and all 4 other locales.
7. **User guide and docs**: every feature (or change users can see) updates the user guide in the same PR: its section in `docs/user-guide.md`, or its own page under `docs/user-guide/` linked from there (like `train.md`), with text and screenshots in dark mode and English (`<feature>-<n>-<what>.png` in `docs/user-guide/images/`, captured by Maestro flows in `.maestro/user-guide*/`; see "Updating this guide" at the end of the guide). Also update any other `.md` doc it affects (`README.md`, `context.md`, `docs/testing.md`).

## Layers (enforced by ESLint, see `eslint.config.js`)
- `domain/` imports nothing from React, React Native, Expo, the DB or other layers. Pass data in.
- `data/` and `db/` import no React, UI, services or stores.
- `app/`, `components/`, `hooks/` never import `drizzle-orm`, `expo-sqlite` or `@/db/client`. Only types from `@/db/schema`. Read with `useLiveQuery` + `data/*`.
- In UI code, no hard-coded colors (`#...`, `rgb(...)`): use theme tokens. No literal text in JSX: use `t()`. Brand strings live in `i18n/brand.ts`.

## Errors
- Every route re-exports `RouteErrorBoundary` as `ErrorBoundary` (add the line to new routes). It logs to the local `error_log` table and offers Retry / Go to Today.
- Uncaught JS errors are logged by `installGlobalErrorHandler()` (root layout). Users share the log from Settings > Diagnostics. Report caught-but-unexpected errors with `reportError()` from `services/crashReporter.ts`.

## Key conventions
- Data flow: screens read with `useLiveQuery(read, tables, deps)`, which re-runs sync queries when the listed tables change. Writes call `data/*` functions directly, and the UI updates through the change listener. No manual refetch.
- Meal model: meal → groups → options → items. A group with 1 option is a plain item; more options are alternatives. `is_default` marks the planned option. Choices are stored per log in `meal_log_choices`.
- Nutrition is per 100 g/ml, or per piece when `unit = 'unit'`.
- Weekday index: Monday = 0 … Sunday = 6. Dates are local `YYYY-MM-DD`.
- Foods: `name` is canonical. `names` (JSON) holds localized names for built-ins; display with `localizedFoodName`. `search_name` indexes every language plus the brand. Sources: `builtin` (seed, upserted by `SEED_VERSION`), `user`, `off` (saved when picked).
- Exercise search matches names in the app language and in English (plus wger aliases), and words that name a muscle, equipment or category. Lists show the English name under a translated one.
- Today's focus is meals and training: water and sleep stay folded in `HabitsCard` (`habitsOpen` setting). Shopping list and import sit below the main content of Week and Plans.
- Reminders: `requestReminderSync()` is debounced and diff-based. It keeps a rolling 7-day window, capped at 56 (iOS limit is 64). IDs: `meal-<date>-<mealId>`, snoozes `snooze-…`, weigh-in check-ins `checkin-<date>`, bedtime wind-down `bedtime-<date>` (they take their slots first, so meals get 56 minus check-ins). Re-run on plan, log, weigh-in or settings change and on app foreground (`components/NotificationBridge.tsx`). The rest timer is separate: `rest-<sessionId>`, scheduled only while the app is in the background.
- Free tier: `FREE_TEMPLATE_LIMIT = 2`, enforced in `createTemplate` and `duplicateTemplate` inside a transaction. `FREE_WORKOUT_LIMIT = 3`, enforced in `createWorkout` and `duplicateWorkout`.
- Today shows up to `MAX_DAYS_BACK` (7) earlier days: every read and write takes the selected date, and a meal logged for an earlier day is stored as eaten at its planned time. "Ate as planned" (`logMealsAsPlanned`) logs only meals without a log that are due, with no stored choices (the defaults count).
- Training model: exercise → workout (ordered `workout_exercises`) → weekdays via `week_workouts` (dated by `effective_from`, so past days keep their plan). A session is a snapshot (`workout_sessions` → `session_exercises` → `session_sets`, names copied): swap, add and skip change the session only, and history survives deleting a workout. Exercises have a stable `key` (`wger-<uuid>` or `user-…`) for a future backend.
- Calories burned are estimates (≈) and are hidden without a body profile. Stored on a session when it is finished.
- Security: validate all user and external input in `domain/validation.ts` and `domain/openFoodFacts.ts`. Parse route params defensively. Escape LIKE wildcards. Never interpolate SQL.
- SQLite skips change events for `DELETE FROM t` with no `WHERE` (truncate optimization). Always add a `WHERE` when live queries must refresh.
- React Compiler is on (Metro and Jest): it caches calls made during render by argument identity. Never read SQLite/mutable state directly in render outside `useLiveQuery` (which opts out with `'use no memo'`).
- Hermes runtime lacks some `Intl` APIs (no `Intl.PluralRules`); avoid them or add a fallback. Jest runs on Node, so it won't catch this.
- UI: dark-first, lime accent (`#C6F432`). Fonts: Space Grotesk (display and numbers), Manrope (body). Use `makeStyles` + theme tokens, never hard-coded colors. Every user-visible string goes through `t()`.

## Known gaps / next
- App icon is still the Expo placeholder.
- The Snooze action with the app killed on iOS is unverified; test on a device.
- Android uses inexact alarms (may be delayed in Doze). Exact alarms come in Phase 2.
- OFF search is limited to 8 searches/min client-side (OFF allows 10/min per IP).
- Apple Health, Health Connect, the widget and the Live Activity are verified by unit tests with mocks only; check them on a device build.
