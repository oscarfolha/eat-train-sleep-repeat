/**
 * Jest stand-in for `expo-sqlite`, backed by Node's built-in `node:sqlite`.
 *
 * It implements only the sync API that Drizzle's expo-sqlite driver and
 * `db/live.ts` use, so repositories and screens run against a real SQLite
 * engine in tests (same SQL, constraints, FKs and transactions as the app).
 * Mapped in `jest.config.js` via `moduleNameMapper`.
 */
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';

type ChangeEvent = {
  databaseName: string;
  databaseFilePath: string;
  tableName: string;
  rowId: number;
};
type ChangeListener = (event: ChangeEvent) => void;

const changeListeners = new Set<ChangeListener>();

/** Table written by a statement, for change events. Good enough for Drizzle's SQL. */
const WRITE =
  /^\s*(?:insert(?:\s+or\s+\w+)?\s+into|update(?:\s+or\s+\w+)?|delete\s+from)\s+["`[]?(\w+)/i;

/** `DELETE FROM t` with no WHERE: SQLite truncates and fires no change events. */
const TRUNCATE = /^\s*delete\s+from\s+["`[]?\w+["`\]]?\s*;?\s*$/i;

function emitChange(dbName: string, sql: string, rowId: number) {
  const match = WRITE.exec(sql);
  if (!match || TRUNCATE.test(sql)) return;
  const event = { databaseName: dbName, databaseFilePath: ':memory:', tableName: match[1], rowId };
  for (const listener of changeListeners) listener(event);
}

const toParams = (params: unknown): SQLInputValue[] =>
  (Array.isArray(params) ? params : params === undefined ? [] : [params]).map((p) =>
    typeof p === 'boolean' ? (p ? 1 : 0) : p === undefined ? null : (p as SQLInputValue),
  );

class FakeStatement {
  constructor(
    private readonly dbName: string,
    private readonly sql: string,
    private readonly stmt: StatementSync,
  ) {}

  executeSync(params?: unknown) {
    const values = toParams(params);
    const { stmt, sql, dbName } = this;
    if (stmt.columns().length === 0) {
      const { changes, lastInsertRowid } = stmt.run(...values);
      emitChange(dbName, sql, Number(lastInsertRowid));
      return {
        changes: Number(changes),
        lastInsertRowId: Number(lastInsertRowid),
        getAllSync: () => [],
        getFirstSync: () => null,
      };
    }
    // Statements that return rows (select, or write ... returning).
    stmt.setReturnArrays(false);
    const rows = stmt.all(...values);
    emitChange(dbName, sql, 0);
    return {
      changes: 0,
      lastInsertRowId: 0,
      getAllSync: () => rows,
      getFirstSync: () => rows[0] ?? null,
    };
  }

  executeForRawResultSync(params?: unknown) {
    this.stmt.setReturnArrays(true);
    const rows = this.stmt.all(...toParams(params));
    this.stmt.setReturnArrays(false);
    emitChange(this.dbName, this.sql, 0);
    return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
  }

  finalizeSync() {}
}

class FakeDatabase {
  readonly native: DatabaseSync;

  constructor(readonly databaseName: string) {
    this.native = new DatabaseSync(':memory:');
  }

  execSync(sql: string) {
    this.native.exec(sql);
  }

  runSync(sql: string, ...params: unknown[]) {
    return new FakeStatement(this.databaseName, sql, this.native.prepare(sql)).executeSync(
      params.length === 1 ? params[0] : params,
    );
  }

  getAllSync(sql: string, ...params: unknown[]) {
    return this.runSync(sql, ...params).getAllSync();
  }

  prepareSync(sql: string) {
    return new FakeStatement(this.databaseName, sql, this.native.prepare(sql));
  }

  closeSync() {
    this.native.close();
  }
}

export function openDatabaseSync(name: string) {
  return new FakeDatabase(name);
}

export function addDatabaseChangeListener(listener: ChangeListener) {
  changeListeners.add(listener);
  return { remove: () => changeListeners.delete(listener) };
}

export type SQLiteDatabase = FakeDatabase;
