import { act, renderHook } from '@testing-library/react-native';

type Listener = (event: { tableName: string }) => void;
const listeners: Listener[] = [];

jest.mock('expo-sqlite', () => ({
  addDatabaseChangeListener: (fn: Listener) => {
    listeners.push(fn);
    return { remove: jest.fn() };
  },
}));

// eslint-disable-next-line import/first
import { useLiveQuery } from './live';

const emit = (tableName: string) => listeners.forEach((l) => l({ tableName }));

describe('useLiveQuery', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // Regression: with the React Compiler, a stable `read` used to be cached
  // after the first change, so later inserts never showed up.
  it('re-reads on every change, even with a stable read function', async () => {
    let rows = ['oats'];
    const read = () => [...rows]; // same function identity on every render
    const { result } = await renderHook(() => useLiveQuery(read, ['meal_option_items'], []));
    expect(result.current).toEqual(['oats']);

    for (const food of ['milk', 'banana', 'honey']) {
      rows = [...rows, food];
      await act(async () => {
        emit('meal_option_items');
        jest.runAllTimers();
      });
      expect(result.current).toEqual(rows);
    }
  });

  it('ignores changes to other tables and coalesces bursts', async () => {
    const read = jest.fn(() => 1);
    await renderHook(() => useLiveQuery(read, ['foods'], []));
    const initialCalls = read.mock.calls.length;

    await act(async () => {
      emit('settings');
      jest.runAllTimers();
    });
    expect(read.mock.calls.length).toBe(initialCalls);

    await act(async () => {
      for (let i = 0; i < 20; i++) emit('foods');
      jest.runAllTimers();
    });
    expect(read.mock.calls.length).toBe(initialCalls + 1);
  });

  it('re-reads when deps change', async () => {
    const { result, rerender } = await renderHook(
      ({ id }: { id: number }) => useLiveQuery(() => id * 2, ['meals'], [id]),
      {
        initialProps: { id: 1 },
      },
    );
    expect(result.current).toBe(2);
    await rerender({ id: 5 });
    expect(result.current).toBe(10);
  });
});
