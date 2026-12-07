import { resetTestDb } from '@/test/db';

import {
  deleteSleep,
  getSleep,
  getSleepRange,
  importNights,
  logSleep,
  recentSleep,
  restoreSleep,
} from './sleep';

beforeEach(resetTestDb);

const night = { bed: '23:00', wake: '07:00', quality: 4 };

describe('sleep log', () => {
  it('saves a night and replaces it on a second save', () => {
    expect(logSleep('2026-03-10', night)).toBe(true);
    expect(getSleep('2026-03-10')).toMatchObject({
      bedHHMM: '23:00',
      wakeHHMM: '07:00',
      minutes: 480,
      quality: 4,
      source: 'manual',
    });
    logSleep('2026-03-10', { bed: '00:00', wake: '06:00', quality: null });
    expect(getSleep('2026-03-10')).toMatchObject({ minutes: 360, quality: null });
    expect(recentSleep()).toHaveLength(1);
  });

  it('refuses invalid input', () => {
    expect(logSleep('2026-02-30', night)).toBe(false);
    expect(logSleep('2026-03-10', { ...night, wake: '23:10' })).toBe(false);
    expect(getSleepRange('2026-01-01', '2026-12-31')).toEqual([]);
  });

  it('lists ranges oldest first and recent nights newest first', () => {
    logSleep('2026-03-09', night);
    logSleep('2026-03-11', night);
    logSleep('2026-03-10', night);
    expect(getSleepRange('2026-03-10', '2026-03-11').map((n) => n.date)).toEqual([
      '2026-03-10',
      '2026-03-11',
    ]);
    expect(recentSleep(2).map((n) => n.date)).toEqual(['2026-03-11', '2026-03-10']);
  });

  it('deletes and restores a night', () => {
    logSleep('2026-03-10', night);
    const row = getSleep('2026-03-10')!;
    deleteSleep('2026-03-10');
    expect(getSleep('2026-03-10')).toBeUndefined();
    restoreSleep(row);
    restoreSleep(row);
    expect(getSleep('2026-03-10')).toEqual(row);
  });
});

describe('importNights', () => {
  const imported = (date: string, minutes: number) => ({
    date,
    bed: '23:30',
    wake: '07:00',
    minutes,
  });

  it('adds and updates Health nights but never a typed one', () => {
    logSleep('2026-03-09', night);
    expect(
      importNights([
        imported('2026-03-09', 300),
        imported('2026-03-10', 450),
        imported('bad', 450),
        imported('2026-03-11', 0),
      ]),
    ).toBe(1);
    expect(getSleep('2026-03-09')?.source).toBe('manual');
    expect(getSleep('2026-03-10')).toMatchObject({ source: 'health', minutes: 450, quality: null });
    // Same night again: nothing to do. A changed one is updated.
    expect(importNights([imported('2026-03-10', 450)])).toBe(0);
    expect(importNights([imported('2026-03-10', 470)])).toBe(1);
    expect(getSleep('2026-03-10')?.minutes).toBe(470);
  });
});
