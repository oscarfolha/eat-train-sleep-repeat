/** Pure helpers for the local error log (no React, no DB). */

export const ERROR_LOG_MAX_ENTRIES = 50;
export const ERROR_MESSAGE_MAX = 500;
export const ERROR_STACK_MAX = 4000;

export interface ErrorEntry {
  createdAt: Date;
  source: 'route' | 'global';
  fatal: boolean;
  route: string | null;
  message: string;
  stack: string | null;
  appVersion: string | null;
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Turn anything thrown into a bounded message and stack. */
export function describeError(thrown: unknown): { message: string; stack: string | null } {
  if (thrown instanceof Error) {
    const message = `${thrown.name}: ${thrown.message}`;
    return {
      message: clip(message, ERROR_MESSAGE_MAX),
      stack: thrown.stack ? clip(thrown.stack, ERROR_STACK_MAX) : null,
    };
  }
  let message: string;
  try {
    message = typeof thrown === 'string' ? thrown : (JSON.stringify(thrown) ?? String(thrown));
  } catch {
    message = String(thrown);
  }
  return { message: clip(message || 'Unknown error', ERROR_MESSAGE_MAX), stack: null };
}

/** Plain-text report the user can share with support. Newest first. */
export function formatErrorReport(
  entries: readonly ErrorEntry[],
  env: { appName: string; appVersion: string; platform: string; osVersion: string | number },
): string {
  const header = [
    `${env.appName} error log`,
    `App ${env.appVersion} · ${env.platform} ${env.osVersion}`,
    `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`,
  ].join('\n');
  if (entries.length === 0) return `${header}\n\nNo errors recorded.`;
  const body = entries
    .map((e) =>
      [
        `[${e.createdAt.toISOString()}] ${e.fatal ? 'FATAL ' : ''}${e.source}${e.route ? ` ${e.route}` : ''}${e.appVersion ? ` (v${e.appVersion})` : ''}`,
        e.message,
        e.stack ?? '',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n---\n\n');
  return `${header}\n\n${body}`;
}
