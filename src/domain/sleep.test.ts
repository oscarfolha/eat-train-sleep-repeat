import {
  averageMinutes,
  BEDTIME_ID_PREFIX,
  buildBedtimeSchedule,
  DEFAULT_SLEEP,
  IMPACT_MIN_NIGHTS,
  nightsFromSamples,
  parseSleepSettings,
  sleepImpact,
  sleepMinutes,
  sleepStreak,
  validateSleep,
} from './sleep';

const at = (iso: string) => new Date(iso);

describe('parseSleepSettings', () => {
  it('keeps valid fields', () => {
    const s = { goalMin: 450, bedtime: '22:30', windDownMin: 60, reminder: true };
    expect(parseSleepSettings(s)).toEqual(s);
  });

  it('falls back field by field', () => {
    expect(
      parseSleepSettings({ goalMin: 30, bedtime: '25:00', windDownMin: 1.5, reminder: 'yes' }),
    ).toEqual(DEFAULT_SLEEP);
    expect(parseSleepSettings(undefined)).toEqual(DEFAULT_SLEEP);
  });
});

describe('sleepMinutes / validateSleep', () => {
  it('counts across midnight', () => {
    expect(sleepMinutes('23:00', '07:00')).toBe(480);
    expect(sleepMinutes('01:30', '08:00')).toBe(390);
    expect(sleepMinutes('07:00', '07:00')).toBe(0);
  });

  it('accepts a normal night with or without quality', () => {
    expect(validateSleep({ bed: '23:00', wake: '06:30', quality: 4 })).toEqual({
      ok: true,
      minutes: 450,
    });
    expect(validateSleep({ bed: '23:00', wake: '06:30', quality: null }).ok).toBe(true);
  });

  it('rejects bad times, durations and quality', () => {
    expect(validateSleep({ bed: '9pm', wake: '06:30', quality: null })).toEqual({
      ok: false,
      error: 'time',
    });
    expect(validateSleep({ bed: '23:00', wake: '23:30', quality: null })).toEqual({
      ok: false,
      error: 'duration',
    });
    expect(validateSleep({ bed: '06:00', wake: '23:00', quality: null })).toEqual({
      ok: false,
      error: 'duration',
    });
    expect(validateSleep({ bed: '23:00', wake: '07:00', quality: 6 })).toEqual({
      ok: false,
      error: 'quality',
    });
    expect(validateSleep({ bed: '23:00', wake: '07:00', quality: 2.5 }).ok).toBe(false);
  });
});

describe('sleepStreak / averageMinutes', () => {
  const today = at('2026-03-10T09:00:00');
  it('counts nights on goal ending last night', () => {
    const nights = [
      { date: '2026-03-07', minutes: 300 },
      { date: '2026-03-08', minutes: 480 },
      { date: '2026-03-09', minutes: 500 },
      { date: '2026-03-10', minutes: 490 },
    ];
    expect(sleepStreak(nights, 480, today)).toBe(3);
  });

  it('does not break when today is not logged yet', () => {
    const nights = [
      { date: '2026-03-08', minutes: 480 },
      { date: '2026-03-09', minutes: 500 },
    ];
    expect(sleepStreak(nights, 480, today)).toBe(2);
    expect(sleepStreak([{ date: '2026-03-10', minutes: 300 }], 480, today)).toBe(0);
  });

  it('averages minutes', () => {
    expect(averageMinutes([])).toBeNull();
    expect(
      averageMinutes([
        { date: 'a', minutes: 400 },
        { date: 'b', minutes: 500 },
      ]),
    ).toBe(450);
  });
});

describe('sleepImpact', () => {
  const nights = [
    ...Array.from({ length: IMPACT_MIN_NIGHTS }, (_, i) => ({ date: `s${i}`, minutes: 300 })),
    ...Array.from({ length: IMPACT_MIN_NIGHTS }, (_, i) => ({ date: `n${i}`, minutes: 480 })),
  ];

  it('compares the day after short nights with the others', () => {
    const days = new Map(
      nights.map((n) => [
        n.date,
        n.minutes < 360 ? { kcal: 2400, volume: 9000 } : { kcal: 2000, volume: 10000 },
      ]),
    );
    expect(sleepImpact(nights, days)).toEqual({
      shortNights: 3,
      otherNights: 3,
      kcalDelta: 400,
      volumeDeltaPct: -10,
    });
  });

  it('only compares what has enough data', () => {
    const days = new Map(nights.map((n) => [n.date, { kcal: 2000, volume: null }]));
    expect(sleepImpact(nights, days)).toMatchObject({ kcalDelta: 0, volumeDeltaPct: null });
    expect(sleepImpact(nights.slice(1), days)).toBeNull();
    expect(sleepImpact(nights, new Map())).toBeNull();
  });
});

describe('buildBedtimeSchedule', () => {
  const settings = { ...DEFAULT_SLEEP, reminder: true, bedtime: '23:00', windDownMin: 30 };

  it('schedules the wind-down reminder for the coming evenings', () => {
    const list = buildBedtimeSchedule({ now: at('2026-03-10T12:00:00'), settings, days: 3 });
    expect(list.map((b) => b.identifier)).toEqual([
      `${BEDTIME_ID_PREFIX}2026-03-10`,
      `${BEDTIME_ID_PREFIX}2026-03-11`,
      `${BEDTIME_ID_PREFIX}2026-03-12`,
    ]);
    expect(list[0].fireAt.getHours()).toBe(22);
    expect(list[0].fireAt.getMinutes()).toBe(30);
  });

  it('skips a time already past and wraps before midnight', () => {
    const list = buildBedtimeSchedule({ now: at('2026-03-10T23:00:00'), settings });
    expect(list).toHaveLength(6);
    const early = buildBedtimeSchedule({
      now: at('2026-03-10T12:00:00'),
      settings: { ...settings, bedtime: '00:15', windDownMin: 30 },
      days: 1,
    });
    expect(early[0].fireAt.getHours()).toBe(23);
    expect(early[0].fireAt.getMinutes()).toBe(45);
  });

  it('is empty when the reminder is off', () => {
    expect(
      buildBedtimeSchedule({ now: at('2026-03-10T12:00:00'), settings: DEFAULT_SLEEP }),
    ).toEqual([]);
  });
});

describe('nightsFromSamples', () => {
  it('joins samples of one night, counting overlaps once', () => {
    const nights = nightsFromSamples([
      { start: at('2026-03-10T03:00:00'), end: at('2026-03-10T07:00:00') },
      { start: at('2026-03-09T23:00:00'), end: at('2026-03-10T02:30:00') },
      { start: at('2026-03-10T02:00:00'), end: at('2026-03-10T02:45:00') },
    ]);
    expect(nights).toEqual([{ date: '2026-03-10', bed: '23:00', wake: '07:00', minutes: 465 }]);
  });

  it('keeps the longest cluster per wake date, drops naps and empty samples', () => {
    const nights = nightsFromSamples([
      { start: at('2026-03-10T14:00:00'), end: at('2026-03-10T14:40:00') },
      { start: at('2026-03-10T13:00:00'), end: at('2026-03-10T13:00:00') },
      { start: at('2026-03-09T23:30:00'), end: at('2026-03-10T06:30:00') },
      { start: at('2026-03-10T15:00:00'), end: at('2026-03-10T16:30:00') },
      { start: at('2026-03-08T23:00:00'), end: at('2026-03-09T07:00:00') },
    ]);
    expect(nights.map((n) => [n.date, n.minutes])).toEqual([
      ['2026-03-09', 480],
      ['2026-03-10', 420],
    ]);
  });
});
