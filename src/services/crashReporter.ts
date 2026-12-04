import Constants from 'expo-constants';
import { Platform, Share } from 'react-native';

import { listErrors, recordError, type RecordErrorInput } from '@/data/errorLog';
import { formatErrorReport } from '@/domain/errors';
import { BRAND } from '@/i18n/brand';

const appVersion = () => Constants.expoConfig?.version ?? '0';

/** Record a caught error with the app version attached. */
export function reportError(input: Omit<RecordErrorInput, 'appVersion'>): void {
  if (__DEV__) console.warn(`[${input.source}]`, input.error);
  recordError({ ...input, appVersion: appVersion() });
}

let installed = false;

/**
 * Log uncaught JS errors, then hand them to React Native's default handler
 * (red box in dev, crash in release). Call once at startup.
 */
export function installGlobalErrorHandler(): void {
  if (installed || typeof ErrorUtils === 'undefined') return;
  installed = true;
  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    reportError({ source: 'global', error, fatal: !!isFatal });
    previous(error, isFatal);
  });
}

export function buildErrorReport(): string {
  return formatErrorReport(listErrors(), {
    appName: BRAND.name,
    appVersion: appVersion(),
    platform: Platform.OS,
    osVersion: Platform.Version,
  });
}

/** Open the system share sheet with the error log as plain text. */
export async function shareErrorReport(): Promise<void> {
  await Share.share({ message: buildErrorReport() });
}
