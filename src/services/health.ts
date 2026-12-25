/**
 * Apple Health (iOS) and Health Connect (Android) behind one small interface.
 * Reads sleep and body weight; writes weigh-ins and finished workouts. Only
 * runs when the user turns on "Apple Health / Health Connect" in Settings.
 * Native modules are loaded lazily, so a build or device without them just
 * reports "not available".
 */
import { Platform } from 'react-native';

import { importNights } from '@/data/sleep';
import { importWeighIns } from '@/data/weighIns';
import { nightsFromSamples, type SleepSample } from '@/domain/sleep';
import { addDays, toISODate } from '@/domain/time';

import { reportError } from './crashReporter';
import { hasTurboModule } from './nativeModules';

/** Days back each sync reads. */
export const HEALTH_SYNC_DAYS = 14;

// Values from HealthKit's CategoryValueSleepAnalysis: inBed = 0, awake = 2; the rest is asleep.
const HK_IN_BED = 0;
const HK_AWAKE = 2;
// Health Connect sleep stages that are not sleep: awake (1), out of bed (3), awake in bed (7).
const HC_NOT_ASLEEP = new Set([1, 3, 7]);
const HC_STRENGTH = 70;
const HC_OTHER = 0;
const HK_STRENGTH = 50;
const HK_OTHER = 3000;

type Kit = {
  isHealthDataAvailable: () => boolean;
  requestAuthorization: (req: { toShare?: string[]; toRead?: string[] }) => Promise<boolean>;
  queryCategorySamples: (
    id: string,
    opts: { limit: number; filter?: { date?: { startDate?: Date; endDate?: Date } } },
  ) => Promise<readonly { startDate: Date; endDate: Date; value: number }[]>;
  queryQuantitySamples: (
    id: string,
    opts: {
      limit: number;
      unit?: string;
      filter?: { date?: { startDate?: Date; endDate?: Date } };
    },
  ) => Promise<readonly { startDate: Date; quantity: number }[]>;
  saveQuantitySample: (
    id: string,
    unit: string,
    value: number,
    start: Date,
    end: Date,
  ) => Promise<unknown>;
  saveWorkoutSample: (
    type: number,
    quantities: readonly unknown[],
    start: Date,
    end: Date,
    totals?: { energyBurned?: number },
  ) => Promise<unknown>;
};

type Connect = {
  getSdkStatus: () => Promise<number>;
  initialize: () => Promise<boolean>;
  requestPermission: (
    p: { accessType: 'read' | 'write'; recordType: string }[],
  ) => Promise<unknown[]>;
  readRecords: (
    type: string,
    opts: { timeRangeFilter: { operator: 'between'; startTime: string; endTime: string } },
  ) => Promise<{ records: Record<string, unknown>[] }>;
  insertRecords: (records: Record<string, unknown>[]) => Promise<string[]>;
  SdkAvailabilityStatus: { SDK_AVAILABLE: number };
};

/* eslint-disable @typescript-eslint/no-require-imports */
function kit(): Kit | null {
  if (Platform.OS !== 'ios' || !hasTurboModule('NitroModules')) return null;
  return require('@kingstinct/react-native-healthkit') as Kit;
}

function connect(): Connect | null {
  if (Platform.OS !== 'android' || !hasTurboModule('HealthConnect')) return null;
  return require('react-native-health-connect') as Connect;
}
/* eslint-enable @typescript-eslint/no-require-imports */

export async function isHealthAvailable(): Promise<boolean> {
  try {
    const k = kit();
    if (k) return k.isHealthDataAvailable();
    const c = connect();
    if (c) return (await c.getSdkStatus()) === c.SdkAvailabilityStatus.SDK_AVAILABLE;
  } catch {
    // Not installed in this build, or the provider app is missing.
  }
  return false;
}

/** Ask for access. Returns false when the user declines or Health isn't available. */
export async function connectHealth(): Promise<boolean> {
  try {
    const k = kit();
    if (k) {
      return await k.requestAuthorization({
        toRead: ['HKCategoryTypeIdentifierSleepAnalysis', 'HKQuantityTypeIdentifierBodyMass'],
        toShare: ['HKQuantityTypeIdentifierBodyMass', 'HKWorkoutTypeIdentifier'],
      });
    }
    const c = connect();
    if (c) {
      if (!(await c.initialize())) return false;
      const granted = await c.requestPermission([
        { accessType: 'read', recordType: 'SleepSession' },
        { accessType: 'read', recordType: 'Weight' },
        { accessType: 'write', recordType: 'Weight' },
        { accessType: 'write', recordType: 'ExerciseSession' },
      ]);
      return granted.length > 0;
    }
  } catch (e) {
    reportError({ source: 'global', error: e });
  }
  return false;
}

/** Asleep intervals between two dates. */
export async function readSleepSamples(from: Date, to: Date): Promise<SleepSample[]> {
  const k = kit();
  if (k) {
    const rows = await k.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', {
      limit: 0,
      filter: { date: { startDate: from, endDate: to } },
    });
    return rows
      .filter((r) => r.value !== HK_IN_BED && r.value !== HK_AWAKE)
      .map((r) => ({ start: new Date(r.startDate), end: new Date(r.endDate) }));
  }
  const c = connect();
  if (c) {
    const { records } = await c.readRecords('SleepSession', {
      timeRangeFilter: {
        operator: 'between',
        startTime: from.toISOString(),
        endTime: to.toISOString(),
      },
    });
    return records.flatMap((r) => healthConnectSleep(r));
  }
  return [];
}

/** A Health Connect session as asleep intervals: its sleep stages, or the whole session. */
export function healthConnectSleep(record: Record<string, unknown>): SleepSample[] {
  const stages = Array.isArray(record.stages) ? (record.stages as Record<string, unknown>[]) : [];
  const toSample = (r: Record<string, unknown>) => ({
    start: new Date(String(r.startTime)),
    end: new Date(String(r.endTime)),
  });
  const samples =
    stages.length > 0
      ? stages.filter((s) => !HC_NOT_ASLEEP.has(Number(s.stage))).map(toSample)
      : [toSample(record)];
  return samples.filter((s) => !Number.isNaN(s.start.getTime()) && !Number.isNaN(s.end.getTime()));
}

export async function readWeights(from: Date, to: Date): Promise<{ date: string; kg: number }[]> {
  const k = kit();
  if (k) {
    const rows = await k.queryQuantitySamples('HKQuantityTypeIdentifierBodyMass', {
      limit: 0,
      unit: 'kg',
      filter: { date: { startDate: from, endDate: to } },
    });
    return rows.map((r) => ({ date: toISODate(new Date(r.startDate)), kg: r.quantity }));
  }
  const c = connect();
  if (c) {
    const { records } = await c.readRecords('Weight', {
      timeRangeFilter: {
        operator: 'between',
        startTime: from.toISOString(),
        endTime: to.toISOString(),
      },
    });
    return records.map((r) => ({
      date: toISODate(new Date(String(r.time))),
      kg: Number((r.weight as { inKilograms?: number } | undefined)?.inKilograms),
    }));
  }
  return [];
}

/** Read the last two weeks of sleep and weight into the app. */
export async function syncFromHealth(
  now = new Date(),
): Promise<{ nights: number; weighIns: number }> {
  const from = addDays(now, -HEALTH_SYNC_DAYS);
  try {
    const nights = importNights(nightsFromSamples(await readSleepSamples(from, now)));
    const weighIns = importWeighIns(await readWeights(from, now));
    return { nights, weighIns };
  } catch (e) {
    reportError({ source: 'global', error: e });
    return { nights: 0, weighIns: 0 };
  }
}

export async function writeWeight(date: string, kg: number): Promise<void> {
  const at = new Date(`${date}T08:00:00`);
  try {
    const k = kit();
    if (k) {
      await k.saveQuantitySample('HKQuantityTypeIdentifierBodyMass', 'kg', kg, at, at);
      return;
    }
    const c = connect();
    if (c) {
      await c.insertRecords([
        {
          recordType: 'Weight',
          time: at.toISOString(),
          weight: { unit: 'kilograms', value: kg },
        },
      ]);
    }
  } catch (e) {
    reportError({ source: 'global', error: e });
  }
}

export async function writeWorkout(w: {
  start: Date;
  end: Date;
  kcal: number | null;
  title: string;
  strength: boolean;
}): Promise<void> {
  if (w.end.getTime() <= w.start.getTime()) return;
  try {
    const k = kit();
    if (k) {
      await k.saveWorkoutSample(
        w.strength ? HK_STRENGTH : HK_OTHER,
        [],
        w.start,
        w.end,
        w.kcal ? { energyBurned: w.kcal } : undefined,
      );
      return;
    }
    const c = connect();
    if (c) {
      await c.insertRecords([
        {
          recordType: 'ExerciseSession',
          startTime: w.start.toISOString(),
          endTime: w.end.toISOString(),
          exerciseType: w.strength ? HC_STRENGTH : HC_OTHER,
          title: w.title,
        },
      ]);
    }
  } catch (e) {
    reportError({ source: 'global', error: e });
  }
}
