import {
  addDays,
  fromISODate,
  isValidHHMM,
  minutesOfDay,
  parseHHMM,
  toHHMM,
  toISODate,
} from './time';

describe('time helpers', () => {
  it('validates and parses HH:MM', () => {
    expect(isValidHHMM('23:59')).toBe(true);
    expect(isValidHHMM('24:00')).toBe(false);
    expect(parseHHMM('07:05')).toEqual({ hours: 7, minutes: 5 });
    expect(() => parseHHMM('7:5')).toThrow('Invalid time');
  });

  it('formats and counts minutes', () => {
    expect(toHHMM(7, 5)).toBe('07:05');
    expect(minutesOfDay('01:30')).toBe(90);
  });

  it('round-trips local ISO dates across month ends', () => {
    const d = fromISODate('2026-12-31');
    expect(toISODate(d)).toBe('2026-12-31');
    expect(toISODate(addDays(d, 1))).toBe('2027-01-01');
    expect(toISODate(addDays(d, -31))).toBe('2026-11-30');
  });
});
