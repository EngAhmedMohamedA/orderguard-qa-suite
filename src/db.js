// Database access. With DATABASE_URL the shop uses PostgreSQL through node-postgres.
// Without it, the shop runs an in-process PostgreSQL (PGlite) that starts empty on every start,
// so `npm run start` works on a laptop with no database installed.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DB_DIR = path.join(here, '..', 'db');

// DATABASE_URL wins. Without it, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME are used when DB_HOST is set.
// With neither, the shop uses a built-in in-memory database that is reseeded on every start.
export function databaseUrl(env = process.env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (!env.DB_HOST) return null;
  const user = encodeURIComponent(env.DB_USER || 'postgres');
  const password = env.DB_PASSWORD ? `:${encodeURIComponent(env.DB_PASSWORD)}` : '';
  return `postgres://${user}${password}@${env.DB_HOST}:${env.DB_PORT || 5432}/${encodeURIComponent(env.DB_NAME || 'postgres')}`;
}

export async function openDb(url = databaseUrl()) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    // An idle connection that the database drops (for example when it restarts) must not stop the shop.
    pool.on('error', (err) => console.error(`Database connection lost: ${err.message}`));
    return {
      kind: 'postgres',
      query: (text, params) => pool.query(text, params),
      exec: (sql) => pool.query(sql),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn((text, params) => client.query(text, params));
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  await db.waitReady;
  return {
    kind: 'embedded',
    query: (text, params) => db.query(text, params),
    exec: (sql) => db.exec(sql),
    tx: (fn) => db.transaction((t) => fn((text, params) => t.query(text, params))),
    close: () => db.close(),
  };
}

export async function runSqlFile(db, file) {
  const sql = await readFile(path.join(DB_DIR, file), 'utf8');
  await db.exec(sql);
}

export async function migrate(db, profile) {
  for (const file of profile.schemaFiles) await runSqlFile(db, file);
}

export async function seed(db, profile) {
  await migrate(db, profile);
  for (const file of profile.seedFiles) await runSqlFile(db, file);
  if (profile.afterSeed) await profile.afterSeed(db);
}

export async function isEmpty(db) {
  const { rows } = await db.query("SELECT to_regclass('public.products') IS NULL AS empty");
  if (rows[0].empty) return true;
  const count = await db.query('SELECT COUNT(*)::int AS n FROM products');
  return count.rows[0].n === 0;
}
