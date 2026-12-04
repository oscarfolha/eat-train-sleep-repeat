/**
 * Project conventions that a linter cannot see. Failing here means a rule in
 * context.md was broken, not that the app is broken (yet).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// Jest runs from the project root (rootDir).
const APP_DIR = join(process.cwd(), 'src', 'app');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const appFiles = walk(APP_DIR).map((f) => relative(APP_DIR, f).split('\\').join('/'));

describe('src/app (Expo Router routes)', () => {
  it('holds no test files: every file there becomes a route and ships in the bundle', () => {
    expect(appFiles.filter((f) => /\.test\.[tj]sx?$/.test(f))).toEqual([]);
  });

  it('every screen exports the shared ErrorBoundary', () => {
    const screens = appFiles.filter((f) => f.endsWith('.tsx') && !f.endsWith('_layout.tsx'));
    const missing = screens.filter(
      (f) =>
        !/export \{ RouteErrorBoundary as ErrorBoundary \}/.test(
          readFileSync(join(APP_DIR, f), 'utf8'),
        ),
    );
    expect(missing).toEqual([]);
  });
});
