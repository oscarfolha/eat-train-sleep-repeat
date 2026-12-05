import { addDays, fromISODate, toISODate } from './time';
import {
  adaptiveMaintenance,
  isValidWeightKg,
  parseWeightInput,
  trendChange,
  weightTrend,
  type WeighIn,
} from './weight';

const day = (n: number) => toISODate(addDays(fromISODate('2026-11-01'), n));

describe('weightTrend', () => {
  it('starts at the first weigh-in and smooths later ones', () => {
    const points = weightTrend(
      [
        { date: day(0), kg: 80 },
        { date: day(1), kg: 81 },
      ],
      day(3),
    );
    expect(points.map((p) => p.date)).toEqual([day(0), day(1), day(2), day(3)]);
    expect(points[0].trend).toBe(80);
    expect(points[1].trend).toBeCloseTo(80.1, 6);
    // Days without a weigh-in keep the trend.
    expect(points[3]).toMatchObject({ weighIn: null, trend: points[1].trend });
  });

  it('ignores weigh-ins after the end date and keeps the last one of a date', () => {
    const points = weightTrend(
      [
        { date: day(0), kg: 80 },
        { date: day(0), kg: 79 },
        { date: day(5), kg: 70 },
      ],
      day(1),
    );
    expect(points).toHaveLength(2);
    expect(points[0].trend).toBe(79);
    expect(weightTrend([], day(1))).toEqual([]);
  });

  it('measures the change over a number of days', () => {
    const points = weightTrend(
      [
        { date: day(0), kg: 80 },
        { date: day(7), kg: 79 },
      ],
      day(7),
    );
    expect(trendChange(points, 7)).toBeCloseTo(-0.1, 6);
    expect(trendChange(points, 30)).toBeNull();
  });
});

describe('adaptiveMaintenance', () => {
  // Someone eating 2000 kcal/day while losing 0.5 kg/week burns
  // 2000 + 0.5 × 7700 / 7 = 2550 kcal/day.
  const steadyLoss = (days: number, every = 1): WeighIn[] =>
    Array.from({ length: Math.floor(days / every) + 1 }, (_, i) => ({
      date: day(i * every),
      kg: 80 - (0.5 / 7) * i * every,
    }));
  const intakeFor = (days: number, kcal = 2000, skip: (i: number) => boolean = () => false) =>
    new Map(
      Array.from({ length: days }, (_, i) => i + 1)
        .filter((i) => !skip(i))
        .map((i) => [day(i), kcal]),
    );

  it('recovers maintenance from a steady loss (trend lag aside)', () => {
    const points = weightTrend(steadyLoss(28), day(28));
    const r = adaptiveMaintenance(points, intakeFor(28));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.days).toBe(28);
    expect(r.loggedDays).toBe(28);
    expect(r.averageIntake).toBe(2000);
    // The EWMA lags a falling weight, so it reads a bit below the true 2550.
    expect(r.kcal).toBeGreaterThan(2350);
    expect(r.kcal).toBeLessThan(2560);
  });

  it('uses at most the last 28 days and only logged days', () => {
    const points = weightTrend(steadyLoss(60), day(60));
    const intake = new Map([...intakeFor(60, 1500), ...intakeFor(60, 2000, (i) => i <= 32)]);
    const r = adaptiveMaintenance(points, intake);
    expect(r).toMatchObject({ ok: true, days: 28, averageIntake: 2000 });
  });

  it('asks for more weigh-ins first', () => {
    expect(adaptiveMaintenance([], new Map())).toEqual({
      ok: false,
      reason: 'weighIns',
      daysNeeded: 14,
    });
    const short = weightTrend(steadyLoss(10), day(10));
    expect(adaptiveMaintenance(short, intakeFor(10))).toMatchObject({ daysNeeded: 4 });
    // Long enough, but only two weigh-ins.
    const sparse = weightTrend(steadyLoss(20, 20), day(20));
    expect(adaptiveMaintenance(sparse, intakeFor(20))).toMatchObject({ reason: 'weighIns' });
  });

  it('then asks for more logged days', () => {
    const points = weightTrend(steadyLoss(20), day(20));
    // Every other day logged (10 of 20) is enough.
    expect(
      adaptiveMaintenance(
        points,
        intakeFor(20, 2000, (i) => i % 2 === 0),
      ),
    ).toMatchObject({
      ok: true,
      loggedDays: 10,
    });
    expect(adaptiveMaintenance(points, intakeFor(6))).toEqual({
      ok: false,
      reason: 'logs',
      daysNeeded: 4,
    });
  });

  it('refuses implausible results (half-logged days)', () => {
    const points = weightTrend(steadyLoss(20), day(20));
    expect(adaptiveMaintenance(points, intakeFor(20, 300))).toEqual({
      ok: false,
      reason: 'implausible',
      daysNeeded: 0,
    });
  });
});

it('validates a body weight', () => {
  expect(isValidWeightKg(80)).toBe(true);
  expect(isValidWeightKg(20)).toBe(false);
  expect(isValidWeightKg(Number.NaN)).toBe(false);
});

it('parses typed weight in either unit system', () => {
  expect(parseWeightInput('80,5', 'metric')).toBe(80.5);
  expect(parseWeightInput('176.37', 'imperial')).toBeCloseTo(80, 2);
  expect(parseWeightInput('abc', 'metric')).toBeNull();
  expect(parseWeightInput('500', 'metric')).toBeNull();
});
