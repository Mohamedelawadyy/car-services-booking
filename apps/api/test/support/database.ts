import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

/**
 * The tests run on a real PostgreSQL server. They make their own databases on
 * it and drop them afterwards. The one in TEST_DATABASE_URL is not touched.
 */
const SERVER_URL =
  process.env['TEST_DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/postgres';
const TEMPLATE = 'car_service_test_template';

const urlOf = (database: string) => {
  const url = new URL(SERVER_URL);
  url.pathname = `/${database}`;
  return url.toString();
};

async function onServer(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: SERVER_URL });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** Runs once, before every file: a database with all the migrations. */
export async function setup() {
  await onServer(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`);
  await onServer(`CREATE DATABASE ${TEMPLATE}`);
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: urlOf(TEMPLATE) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

export const teardown = () => onServer(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`);

/** An empty copy for one test file. */
export async function createDatabase() {
  const name = `car_service_test_${randomBytes(6).toString('hex')}`;
  // Files start in parallel, and a template can be copied by one at a time.
  for (let attempt = 1; ; attempt++) {
    try {
      await onServer(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE}`);
      break;
    } catch (error) {
      if ((error as { code?: string }).code !== '55006' || attempt === 50) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  return { url: urlOf(name), drop: () => onServer(`DROP DATABASE ${name} WITH (FORCE)`) };
}
