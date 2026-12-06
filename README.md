# Eat Train Sleep Repeat

Mobile app (iOS + Android) for following a nutritionist's meal plan: build day templates once, assign them to weekdays, get reminded at meal times, tick meals off and see calories and macros for the day. Also: daily targets, a shopping list, a plan-followed calendar, plan import from text, sleep logging, workouts with progressive overload, Apple Health / Health Connect sync and a home screen widget.

**[User guide](docs/user-guide.md)**: every feature, step by step, with screenshots.

Built with Expo SDK 58, Expo Router, SQLite (Drizzle ORM), Zustand, Reanimated and expo-notifications. All data stays on the device. Available in English, Spanish, French, Portuguese and German.

## Getting started

Requires Node 24 (`nvm use 24`).

```bash
npm install
npx expo run:android   # or: npx expo run:ios (macOS) — builds a development client
npm start              # dev server for the development client
```

Notification actions (Snooze / Mark as eaten) need a development build. Expo Go is not enough.

## Scripts

| Command | What it does |
|---|---|
| `npm run check` | Typecheck, lint, format and Jest with the coverage gate |
| `npm run mobile` | Dev server for Expo Go on your phone (same Wi-Fi; scan the QR code) |
| `npm test` | Jest unit and screen tests |
| `npm run e2e` | Maestro end-to-end flows (emulator with the app installed) |
| `npm run e2e:guide` | Capture the user guide screenshots (emulator in dark mode) |
| `npm run coverage:ratchet` | Raise coverage floors after adding tests |
| `npm run db:generate` | Generate a SQL migration after changing `src/db/schema.ts` |
| `npm run format` | Prettier |

## Data sources

- Generic foods: values derived from USDA FoodData Central (public domain).
- Products: [Open Food Facts](https://world.openfoodfacts.org) (ODbL), searched online and saved locally when picked.

See [`docs/user-guide.md`](docs/user-guide.md) for what the app does, `PLAN.md` for scope and roadmap, `context.md` for how the code is organised and the Definition of done, and `docs/testing.md` for how to test.

Git hooks (husky, installed by `npm install`): pre-commit formats, lints and runs the tests related to staged files; pre-push typechecks.

## CI/CD

**CI** (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`. A new push cancels the outdated run.

| Job | Checks |
|---|---|
| Lint, types & tests | `tsc`, ESLint (incl. layer and i18n guardrails), Prettier, Jest with coverage floors from `coverage-thresholds.json` |
| DB migrations in sync | `drizzle-kit check` and fails if `schema.ts` changed without a committed migration |
| Expo doctor & bundle | `expo-doctor` and a real Hermes bundle for iOS and Android |
| Dependency audit | `npm audit` on production deps (fails on high/critical) |

**E2E** (Maestro on an Android API 34 emulator, release APK, ~15-25 min) runs where it pays off, not on every push:

| When | Workflow | Flows |
|---|---|---|
| PR that touches screens, components, theme, i18n, `.maestro/`, app config or dependencies | `e2e-pr.yml` | `smoke` tag only (not a required check) |
| Every night on `main` (03:17 UTC) | `e2e-nightly.yml` | All. A failure opens an `e2e-nightly` issue. |
| Release tag `v*` | `release.yml` | All, before the EAS build |
| On demand (Actions > E2E > Run workflow) | `e2e-android.yml` | All, or the tags you pick |

**PR checks** (`.github/workflows/pr-checks.yml`) fails a PR that changes `src/` without tests, or screens without a Maestro flow. Labels `no-tests-needed` / `no-e2e-needed` skip it.

Run the same checks locally with `npm run check`.

Dependabot (`.github/dependabot.yml`) opens weekly grouped PRs for npm minor/patch bumps and GitHub Actions. Expo SDK upgrades stay manual (`npx expo install --fix`).

**Recommended:** protect `main` (Settings → Branches) and require the CI and PR checks before merging.

## Releases

`.github/workflows/release.yml` builds installable apps with EAS Build:

- push a tag `v*` → production builds for iOS and Android
- run it manually (Actions → Release) → choose `development`, `preview` (installable APK) or `production`

One-time setup:

1. `npx eas-cli login` and `npx eas-cli init` (adds the project ID to `app.json`; commit it).
2. Create an access token at expo.dev → Account settings → Access tokens.
3. Add it as the `EXPO_TOKEN` repository secret.

Until `EXPO_TOKEN` exists, the build step is skipped with a notice and the workflow still passes.

## License

All rights reserved. The source is public to read, but you may not use, copy, modify or distribute it. See [LICENSE](LICENSE).
