import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import migrations from '../../drizzle/migrations';
import { db, sqlite } from '@/db/client';

import type { SQLiteDatabase } from './fakeExpoSqlite';

const native = () => (sqlite as unknown as SQLiteDatabase).native;

/**
 * Give the test a fresh database with every migration applied.
 * Call in `beforeEach`: tests never share rows.
 */
export async function resetTestDb(): Promise<void> {
  const conn = native();
  conn.exec('PRAGMA foreign_keys = OFF');
  const tables = conn
    .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'")
    .all() as { name: string }[];
  for (const { name } of tables) conn.exec(`drop table if exists "${name}"`);
  conn.exec('PRAGMA foreign_keys = ON');
  await migrate(db, migrations);
}

/** Row count of a table, for asserting cascades and cleanups. */
export function countRows(table: string): number {
  if (!/^\w+$/.test(table)) throw new Error(`Bad table name: ${table}`);
  const row = native().prepare(`select count(*) as n from "${table}"`).get() as { n: number };
  return row.n;
}
