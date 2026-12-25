import { Platform } from 'react-native';

import { getSleep } from '@/data/sleep';
import { getWeighIns } from '@/data/weighIns';
import { resetTestDb } from '@/test/db';

import { reportError } from './crashReporter';
import {
  connectHealth,
  healthConnectSleep,
  isHealthAvailable,
  readSleepSamples,
  readWeights,
  syncFromHealth,
  writeWeight,
  writeWorkout,
} from './health';
import { hasTurboModule } from './nativeModules';

jest.mock('./crashReporter', () => ({ reportError: jest.fn() }));
jest.mock('./nativeModules', () => ({ hasTurboModule: jest.fn(() => true) }));

const mockKit = {
  isHealthDataAvailable: jest.fn(() => true),
  requestAuthorization: jest.fn(async () => true),
  queryCategorySamples: jest.fn(async (): Promise<unknown[]> => []),
  queryQuantitySamples: jest.fn(async (): Promise<unknown[]> => []),
  saveQuantitySample: jest.fn(async () => undefined),
  saveWorkoutSample: jest.fn(async () => undefined),
};
const mockConnect = {
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  getSdkStatus: jest.fn(async () => 3),
  initialize: jest.fn(async () => true),
  requestPermission: jest.fn(async (): Promise<unknown[]> => [{}]),
  readRecords: jest.fn(async (): Promise<{ records: unknown[] }> => ({ records: [] })),
  insertRecords: jest.fn(async () => ['id']),
};
jest.mock('@kingstinct/react-native-healthkit', () => mockKit);
jest.mock('react-native-health-connect', () => mockConnect);

const setOS = (os: 'ios' | 'android' | 'web') =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

const from = new Date('2026-03-01T00:00:00');
const to = new Date('2026-03-11T00:00:00');

beforeEach(async () => {
  await resetTestDb();
  jest.clearAllMocks();
  setOS('ios');
});
afterAll(() => setOS('ios'));

describe('Apple Health (iOS)', () => {
  it('checks availability and asks for access', async () => {
    expect(await isHealthAvailable()).toBe(true);
    expect(await connectHealth()).toBe(true);
    expect(mockKit.requestAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({
        toRead: expect.arrayContaining(['HKCategoryTypeIdentifierSleepAnalysis']),
      }),
    );
  });

  it('reads asleep samples only, and weights', async () => {
    mockKit.queryCategorySamples.mockResolvedValueOnce([
      {
        startDate: new Date('2026-03-09T23:00:00'),
        endDate: new Date('2026-03-10T07:00:00'),
        value: 3,
      },
      {
        startDate: new Date('2026-03-09T22:30:00'),
        endDate: new Date('2026-03-10T07:10:00'),
        value: 0,
      },
      {
        startDate: new Date('2026-03-10T03:00:00'),
        endDate: new Date('2026-03-10T03:10:00'),
        value: 2,
      },
    ]);
    expect(await readSleepSamples(from, to)).toHaveLength(1);
    mockKit.queryQuantitySamples.mockResolvedValueOnce([
      { startDate: new Date('2026-03-10T08:00:00'), quantity: 80.2 },
    ]);
    expect(await readWeights(from, to)).toEqual([{ date: '2026-03-10', kg: 80.2 }]);
  });

  it('syncs the last two weeks into the app', async () => {
    mockKit.queryCategorySamples.mockResolvedValueOnce([
      {
        startDate: new Date('2026-03-09T23:00:00'),
        endDate: new Date('2026-03-10T07:00:00'),
        value: 1,
      },
    ]);
    mockKit.queryQuantitySamples.mockResolvedValueOnce([
      { startDate: new Date('2026-03-10T08:00:00'), quantity: 80.2 },
    ]);
    expect(await syncFromHealth(new Date('2026-03-10T12:00:00'))).toEqual({
      nights: 1,
      weighIns: 1,
    });
    expect(getSleep('2026-03-10')).toMatchObject({ minutes: 480, source: 'health' });
    expect(getWeighIns()).toHaveLength(1);
  });

  it('reports a failed sync and returns nothing', async () => {
    mockKit.queryCategorySamples.mockRejectedValueOnce(new Error('denied'));
    expect(await syncFromHealth()).toEqual({ nights: 0, weighIns: 0 });
    expect(reportError).toHaveBeenCalled();
  });

  it('writes weigh-ins and workouts', async () => {
    await writeWeight('2026-03-10', 80);
    expect(mockKit.saveQuantitySample).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierBodyMass',
      'kg',
      80,
      expect.any(Date),
      expect.any(Date),
    );
    const start = new Date('2026-03-10T18:00:00');
    const end = new Date('2026-03-10T19:00:00');
    await writeWorkout({ start, end, kcal: 300, title: 'Push', strength: true });
    expect(mockKit.saveWorkoutSample).toHaveBeenCalledWith(50, [], start, end, {
      energyBurned: 300,
    });
    await writeWorkout({ start, end, kcal: null, title: 'Run', strength: false });
    expect(mockKit.saveWorkoutSample).toHaveBeenLastCalledWith(3000, [], start, end, undefined);
    await writeWorkout({ start: end, end: start, kcal: null, title: 'x', strength: false });
    expect(mockKit.saveWorkoutSample).toHaveBeenCalledTimes(2);
  });

  it('reports write and access errors', async () => {
    mockKit.saveQuantitySample.mockRejectedValueOnce(new Error('no'));
    await writeWeight('2026-03-10', 80);
    mockKit.saveWorkoutSample.mockRejectedValueOnce(new Error('no'));
    await writeWorkout({ start: from, end: to, kcal: 1, title: 'x', strength: true });
    mockKit.requestAuthorization.mockRejectedValueOnce(new Error('no'));
    expect(await connectHealth()).toBe(false);
    expect(reportError).toHaveBeenCalledTimes(3);
    mockKit.isHealthDataAvailable.mockImplementationOnce(() => {
      throw new Error('missing');
    });
    expect(await isHealthAvailable()).toBe(false);
  });
});

describe('Health Connect (Android)', () => {
  beforeEach(() => setOS('android'));

  it('checks availability and asks for access', async () => {
    expect(await isHealthAvailable()).toBe(true);
    expect(await connectHealth()).toBe(true);
    mockConnect.requestPermission.mockResolvedValueOnce([]);
    expect(await connectHealth()).toBe(false);
    mockConnect.initialize.mockResolvedValueOnce(false);
    expect(await connectHealth()).toBe(false);
  });

  it('reads sleep sessions and weights', async () => {
    mockConnect.readRecords.mockResolvedValueOnce({
      records: [{ startTime: '2026-03-09T23:00:00', endTime: '2026-03-10T07:00:00' }],
    });
    expect(await readSleepSamples(from, to)).toHaveLength(1);
    mockConnect.readRecords.mockResolvedValueOnce({
      records: [{ time: '2026-03-10T08:00:00', weight: { inKilograms: 79.5 } }],
    });
    expect(await readWeights(from, to)).toEqual([{ date: '2026-03-10', kg: 79.5 }]);
  });

  it('uses sleep stages when there are any', () => {
    expect(
      healthConnectSleep({
        startTime: '2026-03-09T23:00:00',
        endTime: '2026-03-10T07:00:00',
        stages: [
          { stage: 4, startTime: '2026-03-09T23:10:00', endTime: '2026-03-10T03:00:00' },
          { stage: 1, startTime: '2026-03-10T03:00:00', endTime: '2026-03-10T03:20:00' },
          { stage: 5, startTime: '2026-03-10T03:20:00', endTime: '2026-03-10T06:50:00' },
        ],
      }),
    ).toHaveLength(2);
    expect(healthConnectSleep({ startTime: 'nope', endTime: 'nope' })).toEqual([]);
  });

  it('writes weigh-ins and workouts', async () => {
    await writeWeight('2026-03-10', 80);
    expect(mockConnect.insertRecords).toHaveBeenCalledWith([
      expect.objectContaining({ recordType: 'Weight', weight: { unit: 'kilograms', value: 80 } }),
    ]);
    await writeWorkout({ start: from, end: to, kcal: null, title: 'Push', strength: true });
    expect(mockConnect.insertRecords).toHaveBeenLastCalledWith([
      expect.objectContaining({ recordType: 'ExerciseSession', exerciseType: 70, title: 'Push' }),
    ]);
    await writeWorkout({ start: from, end: to, kcal: null, title: 'Walk', strength: false });
    expect(mockConnect.insertRecords).toHaveBeenLastCalledWith([
      expect.objectContaining({ exerciseType: 0 }),
    ]);
  });
});

// Regression: in Expo Go the packages were required without their native module.
// Metro reports that as a global error (the try/catch never sees it), so Settings
// showed a red screen. They must not be touched when the native module is missing.
describe('without the native module (Expo Go)', () => {
  beforeEach(() => jest.mocked(hasTurboModule).mockReturnValue(false));
  afterEach(() => jest.mocked(hasTurboModule).mockReturnValue(true));

  it.each([
    ['ios', 'NitroModules'],
    ['android', 'HealthConnect'],
  ] as const)('is off on %s', async (os, nativeModule) => {
    setOS(os);
    expect(await isHealthAvailable()).toBe(false);
    expect(await connectHealth()).toBe(false);
    expect(hasTurboModule).toHaveBeenCalledWith(nativeModule);
    expect(mockKit.isHealthDataAvailable).not.toHaveBeenCalled();
    expect(mockConnect.getSdkStatus).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('without Health', () => {
  beforeEach(() => setOS('web'));

  it('does nothing', async () => {
    expect(await isHealthAvailable()).toBe(false);
    expect(await connectHealth()).toBe(false);
    expect(await readSleepSamples(from, to)).toEqual([]);
    expect(await readWeights(from, to)).toEqual([]);
    await writeWeight('2026-03-10', 80);
    await writeWorkout({ start: from, end: to, kcal: null, title: 'x', strength: true });
    expect(mockKit.saveQuantitySample).not.toHaveBeenCalled();
    expect(mockConnect.insertRecords).not.toHaveBeenCalled();
  });
});
