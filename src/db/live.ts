import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useLayoutEffect, useRef, useState, type DependencyList } from 'react';

/** Table names as they appear in SQL (see schema.ts). */
export type TableName =
  | 'foods'
  | 'day_templates'
  | 'meals'
  | 'meal_groups'
  | 'meal_options'
  | 'meal_option_items'
  | 'week_plan'
  | 'meal_logs'
  | 'meal_log_choices'
  | 'food_logs'
  | 'weigh_ins'
  | 'exercises'
  | 'workouts'
  | 'workout_exercises'
  | 'week_workouts'
  | 'workout_sessions'
  | 'session_exercises'
  | 'session_sets'
  | 'water_logs'
  | 'sleep_logs'
  | 'shopping_checks'
  | 'settings'
  | 'error_log';

type Listener = (changed: ReadonlySet<string>) => void;

const listeners = new Set<Listener>();
let pending = new Set<string>();
let scheduled = false;
let nativeSubscription: { remove(): void } | null = null;

/**
 * SQLite reports one event per changed row. Coalesce them so a transaction
 * touching 50 rows triggers a single re-render per subscriber.
 */
function flush() {
  scheduled = false;
  const changed = pending;
  pending = new Set();
  for (const listener of listeners) listener(changed);
}

function ensureNativeListener() {
  if (nativeSubscription) return;
  nativeSubscription = addDatabaseChangeListener(({ tableName }) => {
    pending.add(tableName);
    if (!scheduled) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  });
}

export function subscribeToTables(tables: readonly TableName[], onChange: () => void): () => void {
  ensureNativeListener();
  const listener: Listener = (changed) => {
    if (tables.some((t) => changed.has(t))) onChange();
  };
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Run a synchronous query and re-run it whenever one of `tables` changes.
 * Queries are small local reads (sub-millisecond), so the first read runs
 * during render to avoid loading flashes; change re-reads run in the
 * subscription callback.
 */
export function useLiveQuery<T>(
  read: () => T,
  tables: readonly TableName[],
  deps: DependencyList,
): T {
  // Reads mutable external state (SQLite). The React Compiler assumes calls
  // made during render are pure and would cache the first result forever.
  'use no memo';
  const readRef = useRef(read);
  useLayoutEffect(() => {
    readRef.current = read;
  });

  const [state, setState] = useState(() => ({ deps, value: read() }));
  let current = state;
  if (!shallowEqual(state.deps, deps)) {
    current = { deps, value: read() };
    setState(current);
  }

  const tablesKey = tables.join(',');
  useEffect(
    () =>
      subscribeToTables(tablesKey.split(',') as TableName[], () =>
        setState((prev) => ({ deps: prev.deps, value: readRef.current() })),
      ),
    [tablesKey],
  );

  return current.value;
}

function shallowEqual(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
}
