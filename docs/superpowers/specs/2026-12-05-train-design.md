# Train epic: design

> Status: draft for approval (2026-12-05). One pull request, built as four commits (sections 5.1–5.4).

## 1. Intent

The app's name promises *eat, train, sleep, repeat*, but today it only covers eating. This epic adds training next to the meal plan, so one app holds the whole routine: what to eat, what to train, whether you did it, and whether it is working (getting stronger, body weight moving the right way).

For now **users build their own workouts**. Plans written by others (coach or trainer plans, ready-made programs) come later, so the data must be able to take an imported plan without redesign.

The owner wants the app to grow into a **global product with users and a backend**. Everything built here must be easy to move onto a server later: stable IDs for built-in content, media referenced by key rather than file path, and history stored as snapshots.

## 2. Goals

1. A **Train** tab (5th tab) with the user's workouts, this week's training, and a way into History.
2. A **built-in exercise library** with photos, covering gym (strength, powerlifting, olympic lifts, plyometrics, stretching) and **cardio**, searchable and filterable, in all 5 app languages (names and how-to steps). Users can add their own exercises.
3. **Workouts**: an ordered list of exercises with sets × reps (strength) or minutes (cardio), optional target weight, and rest time. Users can reorder them. **Free tier: 3 workouts**; premium: unlimited (no payments yet, same as the meal-template limit).
4. **Assign workouts to weekdays.** No reminders. Each assigned workout gets a **done / not done** check per date.
5. **Calories burned** per workout, estimated from the user's weight, height, age and sex.
6. **Live session logging**: each set starts filled in with the last weight and reps; the user adjusts and ticks it; a **rest timer** starts. During a session they can **swap, add or skip exercises without changing the saved workout**.
7. **Today** shows the day's workout(s) and calories eaten vs. burned.
8. **Week** shows each day's meal template *and* workout(s): this is the meal–training link.
9. **History**: streaks, and a **month vs. month** comparison of strength (per exercise) and body weight.
10. **Body check-in reminder**: a notification when the user has not logged a weigh-in for 14 days. Can be turned off.
11. Docs: `PLAN.md`, `context.md` and the user guide updated (user rule: every feature updates the guide, with dark-mode English screenshots).

## 3. Non-goals (this epic)

- Payments or a real premium purchase. Premium only means "no limit" behind one check.
- Accounts, sync, backend. Only the *shape* is made migration-friendly.
- Importing plans from trainers, sharing workouts.
- Workout reminders or alarms (explicitly not wanted).
- Video, GPS tracking for runs, heart-rate or wearable integration, Apple Health / Health Connect.
- Periodization, auto-progression ("add 2.5 kg next week"), or AI-generated programs.
- Changing meal targets from calories burned (no "eat back your calories" logic).

## 4. Anti-goals (a failure even if it works)

- **Shipping images we have no right to distribute.** For a global app, a takedown or claim is worse than having fewer photos.
- History that changes when the user edits a workout later. The past must stay as it happened.
- Logging that is slow at the gym: more than one tap to tick a set, or typing a weight that hasn't changed since last time.
- A burned-calories number presented as exact. It is an estimate and must be labeled that way, like the existing maintenance estimate.
- Breaking the offline promise: the Train tab must work fully with no network.

## 5. Approaches considered

### Exercise media (decided: A, behind an indirection)

| | Approach | Trade-off |
|---|---|---|
| **A** ✅ | Bundle exercise data and resized photos (WebP, ~480 px wide) in the app | Fully offline from the first launch; with wger's ~400 photos the app grows by roughly 10 MB (estimate, measured during the build) |
| B | Bundle data only; download each photo on first view and cache it | Small app; photos missing offline until seen once; depends on a third-party host we don't control |
| C | Bundle small previews; download full photos on demand | Always some picture offline; most work; same hosting risk for the full photos |

Picked **A** because the app is built around offline use and gyms often have bad signal. To make the move to a backend cheap:
- Every built-in exercise has a **permanent text key** (`external_id`, e.g. `barbell-bench-press`), and `source = 'builtin'`. This is the same pattern as built-in foods.
- Photos are stored as **image keys** (`barbell-bench-press/0`). A single resolver, `exerciseImage(key)`, maps a key to an image source. Today that is a bundled `require`; later it becomes a CDN URL. That's a one-file change, and no stored data moves.

### Translations (decided: names and how-to steps, all 5 languages)

Stored per language like food names (`names` JSON, plus `instructions` JSON per locale). Adding a 6th language later means adding data, not changing code. Search indexes every language.

### Packaging (decided: one PR, four commits)

The owner wants one pull request because the parts are connected and CI runs once. It is built and reviewed as four commits (5.1–5.4 below), each green on `npm run check`.

## 6. The design

### 6.1 Exercise library (commit 1)

**Source (owner's choice: option 4).** [wger](https://wger.de) exercise database, fetched once at build time and pinned. As of 2026-12-05 it has:
- **979 exercises**, including **53 cardio**.
- **402 images** (sparse: most exercises have none).
- Categories: abs, arms, back, calves, cardio, chest, legs, shoulders.
- Muscles (primary and secondary, with front/back SVG diagrams) and equipment.
- Translations: English 100%, Spanish ~66%, German ~65%, French ~60%, Portuguese ~44%.

**Licensing.** This is not legal advice; it records the rules we follow.
- Licences are **per record** (exercise text, translation, image): CC0, CC-BY 3/4, CC-BY-SA 3/4, ODbL.
- We include **only CC0, CC-BY and CC-BY-SA records**. Any image or translation under another licence is dropped.
- **Attribution.**
  - Under each photo: a small line with the author and licence.
  - Settings > About > **Exercise credits**: every image and text author, with the licence and a link to the source. This is generated by the build script.
  - Author values that look like email addresses are replaced with "wger contributor".
- **Share-alike.** Our derived exercise data (edits and the translations we add) is published under CC-BY-SA 4.0 in `assets/exercises/LICENSE.md`. It covers the exercise data only, not the app code.
- Images flagged `is_ai_generated` are kept, but marked in the credits.

**Gaps.**
- An exercise with no photo shows its **muscle diagram**: a front/back body with the primary muscles highlighted and the secondary ones tinted, built from wger's muscle SVGs. If the licence of those SVGs is unclear, the builder draws a simple body-outline SVG of our own instead.
- Missing translations are written by Claude.
- If the cardio list lacks common items (treadmill, stair climber, rowing machine, jump rope, swimming, HIIT, walking, hiking), we add them as our own built-ins, with MET values from the Compendium of Physical Activities.

**Build script.** `scripts/build-exercises.ts` (run by hand, never at app runtime):
1. Pages the public wger API politely: throttled, with responses cached to disk. The site has a bot check; if scripted access is blocked, look for an official data export or fixture in the wger GitHub repo.
2. Filters by licence, removes duplicates, and converts HTML descriptions to plain-text steps.
3. Converts the photos to WebP (~480 px) into `assets/exercises/<key>/<n>.webp`.
4. Generates `src/db/seedExercises.ts`, `src/db/exerciseImages.ts` (the static `require` map) and `src/db/exerciseCredits.ts`.
5. Merges wger translations with our gap-filling translations from `src/db/exercises/i18n/{es,fr,pt,de}.json`.

The stable key is `wger-<uuid>` for wger exercises and `ets-<slug>` for our own.

**Data model.** `exercises` table:

| Column | Meaning |
|---|---|
| `id` | |
| `source` | `builtin` / `user` |
| `external_id` | Stable key; unique together with `source` |
| `name`, `names` (JSON) | Canonical name and localized names |
| `instructions` (JSON) | Localized lists of steps |
| `search_name` | Every language, folded |
| `category` | |
| `tracking` | `reps` / `time`: how sets are logged |
| `equipment`, `level` | |
| `primary_muscles`, `secondary_muscles` (JSON) | |
| `images` (JSON keys) | |
| `met` | Intensity used for the calorie estimate |
| `created_at` | |

Built-ins are upserted by `EXERCISE_SEED_VERSION`, like foods.

**Screens.**
- `exercise/picker` (modal): search, plus filters for muscle, equipment and category. A row shows a thumbnail, the name and the main muscle.
- `exercise/[id]`: both photos, muscles, equipment, and the how-to steps.
- `exercise/edit` (modal): create a user exercise (name, category, tracking, muscles; no photo). User exercises that are used in a workout or in history cannot be deleted, the same rule as foods.

### 6.2 Workouts, week, calories, Train tab (commit 2)

**Tables.**

| Table | Columns |
|---|---|
| `workouts` | `id, name, color, sort_order, created_at`. `FREE_WORKOUT_LIMIT = 3` is enforced in `createWorkout` inside a transaction (`LimitReachedError`). |
| `workout_exercises` | `id, workout_id (cascade), exercise_id (restrict), sort_order, sets, reps, duration_sec, target_weight_kg, rest_sec (default 90), note`. Reordering works like meals. |
| `week_workouts` | `weekday, workout_id`. Primary key on both, so **more than one workout per day** is allowed (e.g. strength + cardio). |

**Train tab** (`(tabs)/train.tsx`):
- A strip for this week: Mon–Sun with that day's workout(s) and a done mark.
- Today's workout card with a **Start** button and a done checkbox.
- The list of workouts, with an add button. At the limit, the add button shows the premium message.
- A **History** button.

**Screens.**
- `workout/[id]`: the workout editor. Name, color, ordered exercises (drag or arrows, the same pattern as the meal editor), and per exercise: sets, reps or minutes, target weight and rest. It also has an "Assign to days" multi-select, and shows the estimated duration and kcal.

**Week tab.** Each day row adds a line with that day's workout name(s). In the `week/[weekday]` sheet, a workout section lets you pick zero or more workouts.

**Calories** (`domain/training.ts`, pure and unit tested):
- **Body data used.** Weight comes from the latest weigh-in, or else the body profile. Height, age and sex come from the body profile. Without a body profile, show "Add your body details to see calories" with a link.
- **Personal MET.** `kcal = MET × (BMR_kcal/day ÷ 1440) × minutes`, with the BMR from the existing Mifflin-St Jeor `bmr()`. One MET is your own resting burn per minute, so height, age and sex count through the BMR. (The textbook "corrected MET" steps, written out, cancel back to `MET × 3.5 × kg ÷ 200`, which ignores them.)
- **Duration.**
  - Strength: `sets × (40 s work + rest_sec)`.
  - Cardio: its minutes.
  - A logged session uses the sets that were actually logged, not elapsed wall time (people leave the app open).
- **MET values.** Strength exercises: 5.0 (Compendium, vigorous resistance training). Cardio: the value per exercise (default 7.0). wger has no stretching or plyometrics category, so there are no separate defaults for them.
- **Display.** Always labeled as an estimate (`≈`) and shown in the user's energy unit (kcal / kJ).

### 6.3 Sessions, live logging, rest timer, Today (commit 3)

**Tables.** These are snapshots, so later edits to a workout never rewrite history.

| Table | Columns |
|---|---|
| `workout_sessions` | `id, date, workout_id (set null), workout_name, status (in_progress / done / skipped), started_at, completed_at, kcal`. Unique on `(date, workout_id)`. |
| `session_exercises` | `id, session_id (cascade), exercise_id (restrict), workout_exercise_id (set null), sort_order, origin (planned / added / swapped), skipped, rest_sec` |
| `session_sets` | `id, session_exercise_id (cascade), set_index, reps, weight_kg, duration_sec, completed_at` |

**Session screen** (`session/[id]`, full screen):
- Exercises in order, each with a photo thumbnail and its set rows.
- Each set row is **prefilled**: from the last completed set of the same exercise in any earlier session, or else the planned target. **One tap ticks it.** Tapping the numbers edits them with steppers (±2.5 kg / ±1 rep) or by typing.
- Ticking a set starts the **rest timer**: a banner with the countdown, +15 s, and Skip. If the app is in the background, one local notification fires when the rest is over (ID `rest-<sessionId>`, cancelled on return). This is a rest alert, not a workout reminder.
- Per exercise: **Swap** (opens the picker; origin becomes `swapped`), **Skip**, **Add set**. There is also **Add exercise** at the bottom. None of these touch `workout_exercises`.
- **Finish**: marks the session done and stores the kcal. Leaving an unfinished session keeps it `in_progress` and resumable that day.

**Quick done check** (Train tab, Today, week strip): creates a `done` session with the planned sets copied in and marked complete. In History, these count toward streaks and calories. Sets with no weight don't count for strength.

**Today.** A **Training** section under the meals shows each assigned workout with a done checkbox, Start/Resume, and ≈ kcal. The day summary adds "Burned ≈ X" next to "Eaten Y". Meal targets don't change.

### 6.4 History, body check-in reminder, docs (commit 4)

**History** (`train/history`):
- **Streak**: consecutive *assigned* days that are done, counting back from today. Days with nothing assigned don't break it. Also shows the best streak and the workouts done this month.
- **Month vs. month**: two month pickers, defaulting to this month and the previous one.
  - **Body weight**: monthly average, with the difference in the user's unit. This reuses weigh-ins and `weightTrend`.
  - **Training**: sessions done, total ≈ kcal burned, and total volume (Σ weight × reps).
  - **Strength**: for each exercise trained in both months, the best **estimated one-rep max** (Epley: `w × (1 + reps/30)`, only sets of 1–12 reps), shown as A → B with ±%. Sorted by the biggest change. Tapping an exercise opens its month-by-month chart, which reuses the `WeightChart` style.
- Empty states for "no data yet" and "no common exercises".

**Body check-in reminder:**
- New setting `checkInReminder` (default on), in Settings > Reminders.
- `domain/schedule.ts` adds the rule: if the last weigh-in is 14 or more days old (or there is none, and a body profile exists), schedule one notification at 09:00 on the next eligible day in the rolling window. It repeats every 14 days until a weigh-in is logged. ID `checkin-<date>`. It counts toward the 56 cap, and meals win if the cap is hit.
- Tapping it opens `log/weight`. Logging a weigh-in re-syncs the reminders through the existing `requestReminderSync()`.

**Docs:**
- `PLAN.md`: training moves from Phase 3 into the current scope, and the decisions above are recorded.
- `context.md`: layout, tables, limits and conventions.
- `docs/user-guide.md`: a Train section, plus History and the check-in reminder, with dark-mode English screenshots.

### 6.5 Cross-cutting

- **Layers.** Same as today: math in `domain/training.ts` and `domain/strength.ts`; repositories in `data/exercises.ts`, `data/workouts.ts` and `data/sessions.ts`; screens read with `useLiveQuery`.
- **Validation.** Names via `cleanText`. Sets 1–20, reps 1–100, weight 0–500 kg, minutes 1–600, rest 0–600 s, all in `domain/validation.ts`. Route params are parsed defensively. Search escapes LIKE wildcards.
- **Units.** Weights are stored in kg and shown in kg or lb by `unitSystem`. In lb mode the steppers move 5 lb.
- **i18n.** Every new string in `en` plus `es/fr/pt/de`. Exercise content as in section 5.
- **Tests.**
  - Unit tests: calories, e1RM, streaks, month comparison, prefill, check-in schedule, validation, and the workout limit.
  - Repository tests: real SQLite.
  - Screen tests: Train tab, workout editor, session (tick, swap, skip, finish), History.
  - Maestro flows: `12-train-workout.yaml` (create, assign, start, log, finish) and `13-train-history.yaml`, plus a smoke step.
  - Coverage ratchet.
- **Migrations.** One `npm run db:generate` per commit that changes the schema.
- **Error boundaries.** On every new route.
- **testIDs.** `train-…`, `workout-…`, `session-…`, `history-…`, `exercise-…`.

## 7. Constraints

- Expo SDK 58 / RN 0.88, local SQLite, no backend. Hermes (no `Intl.PluralRules`). React Compiler rules (no SQLite reads during render outside `useLiveQuery`).
- iOS caps pending notifications at 64 (the app uses 56).
- App size grows by the photo bundle. Measure it, and drop to ~360 px if it's over 35 MB.
- The PR must include screenshots of the feature (also sent to the owner) and update the user guide.

## 7b. Calls made after the builder check (author's calls, owner may override)

- **Translations.** Claude writes the es/fr/pt/de translations of every built-in exercise (names and steps) as committed JSON, all inside this PR, and the owner spot-checks a sample. The i18n completeness test extends to built-in exercises: each one must have all 5 locales. A runtime fallback to English exists only as a safety net.
- **Assignment history.** `week_workouts` gets `effective_from` (date). Changing a day's workouts adds new rows from today instead of overwriting, so past days keep what was assigned then. Streaks and past done/not-done marks read the assignment that applied on that date.
- **Streak rule.**
  - A day with assignments counts as done only when **all** its assigned workouts are done.
  - A `skipped` session **breaks** the streak.
  - Today does not break the streak until the day is over.
- **Off-plan sessions are allowed.**
  - Every workout in the Train tab has **Start**, and there's a **Start empty workout** button.
  - `workout_sessions.workout_id` stays nullable, and the unique `(date, workout_id)` constraint is **dropped**, so the same workout can be done twice in a day.
  - Off-plan sessions show on Today and in the week strip, and count toward calories, volume, strength and "workouts done". They don't affect streaks, which measure sticking to the plan.

## 8. Left to the builder

- Exact visual layout of the Train tab, session screen and History, within the existing design system (dark-first, lime accent, Space Grotesk numbers).
- WebP quality and width within the size budget.
- Icon choice per category (SF Symbols / Material).
- Wording of strings (tone matching the existing app).

## 9. Decisions log

- Image source: free-exercise-db rejected (photo provenance unknown). Owner chose **wger** (option 4) over shipping without photos or buying a licensed pack. A licensed pack can replace or add photos later through the image-key resolver.
