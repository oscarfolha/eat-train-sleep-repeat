# Project context

Meal-plan app (Expo SDK 58, React Native 0.88, TypeScript strict). Local-only: no backend, no account. Product scope: `PLAN.md`. Expo rules: `AGENTS.md`.

## Commands
- `npm start`: dev server (needs a dev build, not Expo Go, for notification actions)
- `npm run mobile`: dev server for Expo Go on a phone (no notification actions)
- `npm run check`: typecheck + lint + tests. Run before finishing any task.
- `npm run db:generate`: after editing `src/db/schema.ts`, creates a migration in `drizzle/`
- Node 24 (`.nvmrc`). Add native packages with `npx expo install`.

## Layout (`src/`)
- `app/`: Expo Router routes only. `(tabs)/` = Today, Week, Plans, Settings (NativeTabs). Stack screens: `template/[id]`, `meal/[id]`, `meal/new` (sheet), `week/[weekday]` (sheet), `food/picker` and `food/edit` (modals), `onboarding`. `_layout.tsx` runs migrations, boots the store, and uses `Stack.Protected` to gate on `onboarded`.
- `domain/`: pure logic, no React and no DB. Nutrition math, reminder schedule, meal states, validation, OFF mapping. All unit tested (`*.test.ts`).
- `db/`: `schema.ts` (Drizzle), `client.ts` (single sync connection, WAL, FKs on), `live.ts` (`useLiveQuery` + `subscribeToTables`), `seed.ts` + `seedFoods.ts` (built-in foods).
- `data/`: repositories. Plain sync functions over Drizzle (`foods`, `plans`, `week`, `logs`, `settings`). Multi-row writes use `db.transaction`.
- `services/`: `notifications.ts` (expo-notifications), `openFoodFacts.ts` (online product search).
- `stores/settings.ts`: Zustand mirror of the `settings` table. SQLite is the source of truth.
- `i18n/`: `en.ts` is the source of keys. `es`, `fr`, `pt` (pt-PT) and `de` must have every key (type + test enforce this). `useT()`, plurals via `key_one` / `key_other`.
- `theme/` (tokens, `useTheme`, `makeStyles`) and `components/ui/` (design-system primitives).

## Key conventions
- Data flow: screens read with `useLiveQuery(read, tables, deps)`, which re-runs sync queries when the listed tables change. Writes call `data/*` functions directly, and the UI updates through the change listener. No manual refetch.
- Meal model: meal → groups → options → items. A group with 1 option is a plain item; more options are alternatives. `is_default` marks the planned option. Choices are stored per log in `meal_log_choices`.
- Nutrition is per 100 g/ml, or per piece when `unit = 'unit'`.
- Weekday index: Monday = 0 … Sunday = 6. Dates are local `YYYY-MM-DD`.
- Foods: `name` is canonical. `names` (JSON) holds localized names for built-ins; display with `localizedFoodName`. `search_name` indexes every language plus the brand. Sources: `builtin` (seed, upserted by `SEED_VERSION`), `user`, `off` (saved when picked).
- Reminders: `requestReminderSync()` is debounced and diff-based. It keeps a rolling 7-day window, capped at 56 (iOS limit is 64). IDs: `meal-<date>-<mealId>`, snoozes `snooze-…`. Re-run on plan, log or settings change and on app foreground (`components/NotificationBridge.tsx`).
- Free tier: `FREE_TEMPLATE_LIMIT = 2`, enforced in `createTemplate` inside a transaction.
- Security: validate all user and external input in `domain/validation.ts` and `domain/openFoodFacts.ts`. Parse route params defensively. Escape LIKE wildcards. Never interpolate SQL.
- React Compiler is on (Metro and Jest): it caches calls made during render by argument identity. Never read SQLite/mutable state directly in render outside `useLiveQuery` (which opts out with `'use no memo'`).
- Hermes runtime lacks some `Intl` APIs (no `Intl.PluralRules`); avoid them or add a fallback. Jest runs on Node, so it won't catch this.
- UI: dark-first, lime accent (`#C6F432`). Fonts: Space Grotesk (display and numbers), Manrope (body). Use `makeStyles` + theme tokens, never hard-coded colors. Every user-visible string goes through `t()`.

## Known gaps / next
- App icon and splash are still the Expo placeholders.
- The Snooze action with the app killed on iOS is unverified; test on a device.
- Android uses inexact alarms (may be delayed in Doze). Exact alarms come in Phase 2.
- OFF search is limited to 8 searches/min client-side (OFF allows 10/min per IP).
