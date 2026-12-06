import { extendRest, remainingSec, startRest } from './restTimer';

describe('rest timer', () => {
  it('counts down from the start', () => {
    expect(remainingSec(startRest(0, 90), 30_000)).toBe(60);
  });

  it('rounds partial seconds up and never goes below zero', () => {
    expect(remainingSec(startRest(0, 90), 30_400)).toBe(60);
    expect(remainingSec(startRest(0, 90), 200_000)).toBe(0);
    expect(remainingSec(null, 0)).toBe(0);
  });

  it('adds 15 seconds', () => {
    expect(remainingSec(extendRest(startRest(0, 90), 15), 0)).toBe(105);
    expect(extendRest(null, 15)).toBeNull();
  });
});
