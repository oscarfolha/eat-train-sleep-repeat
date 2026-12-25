# eat-train-sleep-repeat — Product & MVP Plan

> Status: draft v1 (2026-12-04). Working name; may change.

## 1. Problem

People who follow a nutritionist's meal plan usually keep it in a spreadsheet or PDF.
They miss meal times and have to keep re-opening the file to check what to eat.

## 2. Vision

A mobile app (iOS + Android) where you build your weekly meal plan once, get reminded
at each meal time, tick meals off as you eat them, and see calories/macros for the day.
Workouts sit alongside the meals: plan them on weekdays, log each set, and see calories
burned next to calories eaten.

## 3. Core concepts

| Concept | Description |
|---|---|
| **Food** | An item with nutrition per 100 g/ml (or per unit): kcal, protein, carbs, fat. From the built-in database or created by the user. |
| **Meal item** | A food + quantity inside a meal. |
| **Option group** | A set of interchangeable alternatives within a meal (e.g. "bread OR toast"). A meal item is either a single food or an option group. The model must stay open: groups can have any number of options, and each option can itself be several foods. |
| **Meal** | Name, time, list of meal items / option groups, reminder settings. |
| **Day template** | An ordered list of meals (e.g. "Training day", "Rest day"). |
| **Week plan** | Maps each weekday (Mon–Sun, weekend optional) to a day template. |
| **Meal log** | For a given date and meal: done/skipped, which option was chosen, timestamp. Drives the daily calorie total. |
| **Exercise** | From the built-in library (gym and cardio, with photos) or created by the user. Tracked by reps and weight, or by time. Has a MET value for calorie estimates. |
| **Workout** | An ordered list of exercises with sets, reps (or minutes), target weight and rest. Assigned to weekdays, dated so past days keep their old plan. |
| **Session** | One time a workout was trained, on a date. A snapshot: swapping, adding or skipping exercises changes the session only, never the saved workout. Can be off-plan. |

## 4. MVP scope (v1)

1. **Day templates** — create/edit meals with time, foods, quantities and alternatives (option groups).
2. **Week plan** — assign a template to one or more weekdays ("Apply to…" multi-select). Weekend days included and optional.
3. **Today view** — the day's meals in time order, next meal highlighted, tap to check off, pick which alternative was eaten.
4. **Reminders** — local notification at each meal time, with "Snooze 10 min" and "Done" actions. Per-meal on/off.
5. **Calories & macros** — per meal and per day, planned vs. eaten, computed from the selected foods/options.
6. **Food database** — user-created foods + a starter set of generic foods.
7. **Local only** — no account, all data on device.
8. **Free tier limit** — max 2 day templates (enforced in code, but no payments yet).

### Out of scope for MVP
Drag-and-drop between days, real alarms, accounts/sync, payments, imports.

### Training (current scope)
9. **Train tab** — workouts (free tier: 3, `FREE_WORKOUT_LIMIT`), a week strip with done dots, today's workouts with a one-tap done check.
10. **Exercise library** — about 1,000 gym and cardio exercises from wger (CC-BY-SA), with Everkinetic drawings (CC-BY-SA) for the common ones and a muscle map otherwise. Custom exercises. Image credits in Settings.
11. **Sessions** — log weight and reps (or minutes) per set, prefilled from last time; swap, add or skip exercises without changing the workout; rest timer with a notification when the app is in the background.
12. **Calories burned** — MET × resting burn from the body profile (weight, height, age, sex) and the latest weigh-in. Shown on Today next to calories eaten.
13. **History** — streaks, and a month-to-month comparison of body weight, training totals and best estimated 1RM per exercise.
14. **Weigh-in reminder** — after 14 days without a weigh-in, at 09:00 (Settings toggle).
15. **Workout screen** — elapsed time and sets done, "Last time" per exercise, a progressive overload suggestion (+2.5 kg / +5 lb when every set hit its reps), keep awake, Live Activity for the rest timer (iOS).

### Shipped after MVP
- **Targets** — daily energy and macro targets (e.g. from a nutritionist) override the plan's numbers for "Left".
- **Sleep** — bed and wake time per night, quality, goal, streak, bedtime reminder, impact on eating and training in History.
- **Water goal** — in ml or glasses, glass size, suggestion from body weight.
- **Adherence** — plan-followed calendar on Week (5 weeks) and a meals section in History.
- **Shopping list** — from the week plan, by aisle, share.
- **Plan import** — paste a text plan (`Day / meal time / food qty`), preview, then create templates.
- **First run** — optional sample plan at onboarding and a setup checklist on Today.
- **Apple Health / Health Connect** — writes weigh-ins and workouts, reads sleep.
- **Home screen widget** — next meal and energy left.
- **Accessibility** — labelled tabs, P/C/F spelled out, labels on icon-only buttons.

## 5. Future phases

### Phase 2
- **Real alarms** (optional per meal): iOS AlarmKit (iOS 26+), Android exact alarms + full-screen intent.
- **Drag-and-drop** a day's plan onto other days.
- **Import plan** from Excel/CSV or a photo of the nutritionist's plan (AI-assisted parsing); text import shipped.
- **AI calorie estimate** from free text ("a plate of rice with chicken") or a photo.
- **Barcode scanning** via Open Food Facts.
- **Pro tier** — unlimited day templates, plus Phase 2 premium features. Payments via RevenueCat (to confirm).

### Phase 3
- Accounts + cloud sync (multi-device, backup).
- Exercise library from a backend (stable exercise keys and the image resolver are ready for it).
- Share plan / progress with the nutritionist.
- Health: read workouts and weigh-ins back (writes and sleep reads shipped).

## 6. Technical decisions

| Area | Decision | Notes |
|---|---|---|
| Framework | **Expo (React Native) + TypeScript** | Single codebase, good notification/SQLite support, OTA updates. Use development builds (needed later for native alarm modules). Latest stable Expo SDK at scaffold time. |
| Navigation | Expo Router | File-based routing. |
| Storage | **SQLite** (expo-sqlite), with a typed query layer (e.g. Drizzle ORM) and migrations | Local-only in MVP; schema designed so it can sync later. |
| State | Lightweight store (e.g. Zustand) + DB as source of truth | |
| Reminders (MVP) | **Local notifications** (expo-notifications) | Reschedule on plan change and on app open. iOS caps pending local notifications at 64, so schedule a rolling window (next ~7 days). |
| Alarms (Phase 2) | iOS AlarmKit / Android AlarmManager exact alarms | Needs native modules; Android needs `USE_EXACT_ALARM`/`SCHEDULE_EXACT_ALARM` justification on Play Store. |
| Food data | Starter set from Portugal's INSA food composition table (licence to confirm) + user foods; Open Food Facts in Phase 2 | Store nutrition per 100 g. |
| Backend | None in MVP. Supabase (or similar) considered for Phase 3. | |
| i18n | English source strings, structured for translation (Portuguese later). | |
| Testing | Jest + React Native Testing Library for logic and key screens. | Calorie calculation and scheduling logic fully unit-tested. |
| Exercise data | **wger** (CC-BY-SA 4.0), bundled at build time | Stable `key` per exercise; photos resolved by key, so a backend can serve them later. Every bundled photo keeps its author and licence for the credits screen. |
| Workouts | Week assignments dated by `effective_from`; sessions are snapshots | Past days and history never change when the plan or a workout is edited or deleted. |
| Calories burned | MET × BMR/1440 × minutes | Strength minutes = sets × (40 s + rest). Shown as estimates (≈), hidden without a body profile. |

## 7. Draft data model (SQLite)

```
foods(id, name, brand?, unit, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, source, created_at)
day_templates(id, name, color, sort_order)
meals(id, day_template_id, name, time_hhmm, reminder_enabled, sort_order)
meal_groups(id, meal_id, label?, sort_order)            -- a group with 1 option = a plain item
meal_options(id, meal_group_id, label?, sort_order, is_default)
meal_option_items(id, meal_option_id, food_id, quantity, unit)
week_plan(weekday 0-6, day_template_id NULL)            -- NULL = no plan that day
meal_logs(id, date, meal_id, status, completed_at)
meal_log_choices(meal_log_id, meal_group_id, meal_option_id)
settings(key, value)
exercises(id, key, name, names, search_name, category, tracking, equipment, primary/secondary muscles, met, source)
workouts(id, name, color, sort_order)
workout_exercises(id, workout_id, exercise_id, sort_order, sets, reps, duration_sec, target_weight_kg, rest_sec, note)
week_workouts(id, weekday, workout_id, effective_from)
workout_sessions(id, date, workout_id NULL, workout_name, status, started_at, completed_at, kcal)
session_exercises(id, session_id, exercise_id, workout_exercise_id NULL, exercise_name, sort_order, origin, skipped)
session_sets(id, session_exercise_id, set_index, reps, weight_kg, duration_sec, completed_at)
```

## 8. MVP screens

1. **Today** — timeline of meals, check-off, daily kcal/macros bar.
2. **Week** — Mon–Sun with assigned template; tap to change, "Apply to…".
3. **Templates** — list (limit 2 on free) → template editor → meal editor (foods, quantities, alternatives).
4. **Food picker / food editor** — search database, create custom food.
5. **Settings** — reminders, weekend on/off, units.
6. **Train** — week strip, today, workouts → workout editor → exercise picker / detail; session; history.

## 9. Milestones

1. Scaffold Expo + TypeScript project, lint/format, tests, folder structure.
2. Database schema, migrations, seed foods.
3. Templates + meal editor (with alternatives).
4. Week plan assignment.
5. Today view + check-off + calorie totals.
6. Local notification scheduling.
7. Polish, empty states, run on real iOS + Android devices.

## 10. Open questions

- Final app name.
- INSA food table licence terms for bundling.
- Pro pricing and which Phase 2 features are Pro-only.
- Show calorie targets (from the nutritionist) vs. just totals?
