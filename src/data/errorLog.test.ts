import { clearErrors, countErrors, listErrors, recordError } from '@/data/errorLog';
import { db } from '@/db/client';
import { ERROR_LOG_MAX_ENTRIES } from '@/domain/errors';
import { resetTestDb } from '@/test/db';

beforeEach(resetTestDb);

describe('error log', () => {
  it('records errors newest first', () => {
    recordError({ source: 'route', error: new Error('first'), route: '/plans' });
    recordError({ source: 'global', error: 'second', fatal: true, appVersion: '1.0.0' });
    const [latest, older] = listErrors();
    expect(latest).toMatchObject({ source: 'global', fatal: true, message: 'second' });
    expect(older).toMatchObject({ source: 'route', route: '/plans', message: 'Error: first' });
    expect(countErrors()).toBe(2);
  });

  it(`keeps only the newest ${ERROR_LOG_MAX_ENTRIES} entries`, () => {
    for (let i = 0; i < ERROR_LOG_MAX_ENTRIES + 5; i++) {
      recordError({ source: 'route', error: `e${i}` });
    }
    expect(countErrors()).toBe(ERROR_LOG_MAX_ENTRIES);
    expect(listErrors()[0].message).toBe(`e${ERROR_LOG_MAX_ENTRIES + 4}`);
  });

  it('clears the log', () => {
    recordError({ source: 'route', error: 'x' });
    clearErrors();
    expect(countErrors()).toBe(0);
  });

  it('never throws, even when the database fails', () => {
    const spy = jest.spyOn(db, 'transaction').mockImplementation(() => {
      throw new Error('database is locked');
    });
    expect(() => recordError({ source: 'global', error: 'x' })).not.toThrow();
    spy.mockRestore();
  });
});
