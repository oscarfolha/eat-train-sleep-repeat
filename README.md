# Eat Train Sleep Repeat

Mobile app (iOS + Android) for following a nutritionist's meal plan: build day templates once, assign them to weekdays, get reminded at meal times, tick meals off and see calories and macros for the day.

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
| `npm run check` | Typecheck, lint and unit tests |
| `npm run mobile` | Dev server for Expo Go on your phone (same Wi-Fi; scan the QR code) |
| `npm test` | Jest unit tests |
| `npm run db:generate` | Generate a SQL migration after changing `src/db/schema.ts` |
| `npm run format` | Prettier |

## Data sources

- Generic foods: values derived from USDA FoodData Central (public domain).
- Products: [Open Food Facts](https://world.openfoodfacts.org) (ODbL), searched online and saved locally when picked.

See `PLAN.md` for scope and roadmap, and `context.md` for how the code is organised.

## CI/CD

**CI** (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`. A new push cancels the outdated run.

| Job | Checks |
|---|---|
| Lint, types & tests | `tsc`, ESLint, Prettier, Jest with coverage gate (domain + i18n ≥ 80% lines) |
| DB migrations in sync | `drizzle-kit check` and fails if `schema.ts` changed without a committed migration |
| Expo doctor & bundle | `expo-doctor` and a real Hermes bundle for iOS and Android |
| Dependency audit | `npm audit` on production deps (fails on high/critical) |

Run the same checks locally with `npm run check`.

Dependabot (`.github/dependabot.yml`) opens weekly grouped PRs for npm minor/patch bumps and GitHub Actions. Expo SDK upgrades stay manual (`npx expo install --fix`).

**Recommended:** protect `main` (Settings → Branches) and require the 4 CI checks before merging.

## Releases

`.github/workflows/release.yml` builds installable apps with EAS Build:

- push a tag `v*` → production builds for iOS and Android
- run it manually (Actions → Release) → choose `development`, `preview` (installable APK) or `production`

One-time setup:

1. `npx eas-cli login` and `npx eas-cli init` (adds the project ID to `app.json`; commit it).
2. Create an access token at expo.dev → Account settings → Access tokens.
3. Add it as the `EXPO_TOKEN` repository secret.

Until `EXPO_TOKEN` exists, the build step is skipped with a notice and the workflow still passes.
