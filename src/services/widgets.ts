/**
 * Home screen widget ("next meal") and the rest timer Live Activity (iOS).
 * The native module is loaded lazily: builds without it (Expo Go, tests)
 * do nothing.
 */
import { Platform } from 'react-native';

import type { WidgetSnapshot } from '@/domain/widget';
import { palettes } from '@/theme';
import type { NextMealWidgetProps, RestActivityProps } from '@/widgets/types';

import { reportError } from './crashReporter';
import { hasExpoModule } from './nativeModules';

type WidgetHandle = { updateSnapshot: (props: NextMealWidgetProps) => void };
type Activity = {
  update: (props: RestActivityProps) => Promise<void>;
  end: (policy?: 'default' | 'immediate') => Promise<void>;
};
type ActivityFactory = { start: (props: RestActivityProps, url?: string) => Activity };

let widget: WidgetHandle | null | undefined;
let restFactory: ActivityFactory | null | undefined;
let restActivity: Activity | null = null;

/* eslint-disable @typescript-eslint/no-require-imports */
function load() {
  if (widget !== undefined) return;
  widget = null;
  restFactory = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  if (!hasExpoModule('ExpoWidgets')) return; // Not in this build (Expo Go).
  try {
    const mod = require('expo-widgets');
    const layouts = require('@/widgets/layouts');
    widget = mod.createWidget('NextMeal', layouts.NextMealLayout) as WidgetHandle;
    if (Platform.OS === 'ios')
      restFactory = mod.createLiveActivity('RestTimer', layouts.RestLayout) as ActivityFactory;
  } catch {
    // The widget could not be created: widgets stay off.
  }
}
/* eslint-enable @typescript-eslint/no-require-imports */

export interface WidgetText {
  title: string;
  detail: string;
  footer: string;
}

/** Text the widget shows for a snapshot; `t` and the formatters come from the caller. */
export function widgetText(
  s: WidgetSnapshot,
  f: {
    t: (key: string, params?: Record<string, string | number>) => string;
    energy: (kcal: number) => string;
    time: (hhmm: string) => string;
  },
): WidgetText {
  const footer =
    s.leftKcal === null
      ? f.t('widget.meals', { done: s.mealsDone, total: s.mealsTotal })
      : s.leftKcal >= 0
        ? f.t('widget.left', { energy: f.energy(s.leftKcal) })
        : f.t('widget.over', { energy: f.energy(-s.leftKcal) });
  if (s.mealsTotal === 0) return { title: f.t('widget.noPlan'), detail: '', footer: '' };
  if (!s.next) return { title: f.t('widget.allDone'), detail: '', footer };
  return {
    title: `${s.next.name} · ${f.time(s.next.time)}`,
    detail: f.energy(s.next.kcal),
    footer,
  };
}

/** Push the latest text to the home screen widget. */
export function updateNextMealWidget(text: WidgetText): void {
  load();
  if (!widget) return;
  const c = palettes.dark;
  try {
    widget.updateSnapshot({
      ...text,
      accent: c.accent,
      text: c.text,
      muted: c.textMuted,
      background: c.bgElevated,
    });
  } catch (e) {
    reportError({ source: 'global', error: e });
  }
}

/** Show the rest countdown on the Lock Screen and Dynamic Island (iOS 16.2+). */
export async function startRestActivity(p: Omit<RestActivityProps, 'accent'>): Promise<void> {
  load();
  if (!restFactory) return;
  try {
    await endRestActivity();
    restActivity = restFactory.start({ ...p, accent: palettes.dark.accent });
  } catch (e) {
    reportError({ source: 'global', error: e });
  }
}

export async function endRestActivity(): Promise<void> {
  const current = restActivity;
  restActivity = null;
  if (!current) return;
  try {
    await current.end('immediate');
  } catch {
    // Already ended by the system.
  }
}

/** For tests: forget the loaded module. */
export function resetWidgetsForTest(): void {
  widget = undefined;
  restFactory = undefined;
  restActivity = null;
}
