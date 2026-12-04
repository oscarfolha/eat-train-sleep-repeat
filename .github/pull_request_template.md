## What and why

<!-- One or two sentences. Link the issue for bug fixes. -->

## Type

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor / chore (no behavior change)

## Definition of done (see `context.md` and `docs/testing.md`)

- [ ] Unit tests added or updated next to the changed code
- [ ] Bug fix: a test that failed before the fix (with a `// Regression:` comment)
- [ ] Screens changed: screen test and Maestro flow in `.maestro/` added or updated, new controls have a `testID`
- [ ] New user-visible text in `en.ts` and every other locale
- [ ] Schema changed: migration generated and committed (`npm run db:generate`)
- [ ] `npm run check` passes; coverage floors raised if coverage went up (`npm run coverage:ratchet`)

## How it was tested

<!-- Devices / simulators, flows run, screenshots for UI changes. -->
