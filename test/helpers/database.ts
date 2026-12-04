// A schema of its own in the Postgres named by TEST_DATABASE_URL, so that test files running side by side (and tests
// within one file) never see each other's rows. Without that variable the tests use SQLite and none of this runs.
import { randomBytes } from 'node:crypto';
import { pgDriver } from '../../src/server/store.ts';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

export interface OwnSchema {
  /** The database address with the new schema first on the search path. */
  url: string;
  drop(): Promise<void>;
}

export async function ownSchema(base: string): Promise<OwnSchema> {
  const schema = `t_${randomBytes(6).toString('hex')}`;
  const admin = await pgDriver(base);
  await admin.all(`CREATE SCHEMA ${schema}`);
  const url = new URL(base);
  url.searchParams.set('options', `-c search_path=${schema}`);
  return { url: url.toString(), drop: async () => { await admin.all(`DROP SCHEMA ${schema} CASCADE`); await admin.close(); } };
}
