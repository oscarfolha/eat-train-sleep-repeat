import {
  bestE1rmByMonth,
  compareStrength,
  monthKey,
  monthlyWeightAvg,
  streaks,
  type DayRecord,
} from './history';

const day = (date: string, assigned: number[], done: number[] = [], skipped: number[] = []) =>
  ({ date, assigned, done, skipped }) satisfies DayRecord;

describe('streaks', () => {
  it('counts consecutive complete days and ignores rest days', () => {
    const days = [
      day('2026-12-01', [1], [1]),
      day('2026-12-02', []),
      day('2026-12-03', [1], [1]),
      day('2026-12-04', [2], [2]),
    ];
    expect(streaks(days, '2026-12-04')).toEqual({ current: 3, best: 3 });
  });

  it('resets on a missed past day but keeps the best', () => {
    const days = [
      day('2026-12-01', [1], [1]),
      day('2026-12-02', [1], [1]),
      day('2026-12-03', [1]),
      day('2026-12-04', [1], [1]),
    ];
    expect(streaks(days, '2026-12-05')).toEqual({ current: 1, best: 2 });
  });

  it('needs every assigned workout done', () => {
    const days = [day('2026-12-01', [1], [1]), day('2026-12-02', [1, 2], [1])];
    expect(streaks(days, '2026-12-03').current).toBe(0);
  });

  it('breaks on a skipped workout, also today', () => {
    expect(
      streaks([day('2026-12-01', [1], [1]), day('2026-12-02', [1], [], [1])], '2026-12-03'),
    ).toEqual({ current: 0, best: 1 });
    expect(
      streaks([day('2026-12-01', [1], [1]), day('2026-12-02', [1], [], [1])], '2026-12-02'),
    ).toEqual({ current: 0, best: 1 });
  });

  it('does not break while today is still open', () => {
    const days = [day('2026-12-01', [1], [1]), day('2026-12-02', [1])];
    expect(streaks(days, '2026-12-02')).toEqual({ current: 1, best: 1 });
  });

  it('is zero with no history', () => {
    expect(streaks([], '2026-12-02')).toEqual({ current: 0, best: 0 });
  });
});

describe('month helpers', () => {
  it('keys a date by month', () => {
    expect(monthKey('2026-12-05')).toBe('2026-12');
  });

  it('keeps the best estimated 1RM per exercise per month', () => {
    const months = bestE1rmByMonth([
      { date: '2026-11-03', exerciseId: 1, name: 'Bench', weightKg: 100, reps: 1 },
      { date: '2026-11-10', exerciseId: 1, name: 'Bench', weightKg: 90, reps: 5 },
      { date: '2026-11-10', exerciseId: 2, name: 'Plank', weightKg: null, reps: 1 },
      { date: '2026-12-01', exerciseId: 1, name: 'Bench', weightKg: 110, reps: 1 },
      { date: '2026-12-02', exerciseId: 1, name: 'Bench', weightKg: 100, reps: 1 },
      { date: '2026-12-01', exerciseId: 1, name: 'Bench', weightKg: 60, reps: 20 },
    ]);
    expect(months.get('2026-11')!.get(1)).toEqual({ name: 'Bench', best: 105 });
    expect(months.get('2026-11')!.has(2)).toBe(false);
    expect(months.get('2026-12')!.get(1)!.best).toBe(110);
  });

  it('compares exercises found in both months, biggest change first', () => {
    const a = new Map([
      [1, { name: 'Bench', best: 100 }],
      [2, { name: 'Squat', best: 100 }],
      [3, { name: 'Row', best: 80 }],
    ]);
    const b = new Map([
      [1, { name: 'Bench', best: 110 }],
      [2, { name: 'Squat', best: 75 }],
      [4, { name: 'Curl', best: 30 }],
    ]);
    expect(compareStrength(a, b)).toEqual([
      { exerciseId: 2, name: 'Squat', from: 100, to: 75, pct: -25 },
      { exerciseId: 1, name: 'Bench', from: 100, to: 110, pct: 10 },
    ]);
  });

  it('averages weigh-ins per month', () => {
    const avg = monthlyWeightAvg([
      { date: '2026-11-01', weightKg: 80 },
      { date: '2026-11-20', weightKg: 81 },
      { date: '2026-12-02', weightKg: 79 },
    ]);
    expect(avg.get('2026-11')).toBe(80.5);
    expect(avg.get('2026-12')).toBe(79);
  });
});
