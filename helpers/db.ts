import 'dotenv/config';

export type DbConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function assertLocalHost(host: string, source: string): void {
  const normalized = host.trim().toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  if (!LOCAL_HOSTS.has(normalized)) {
    throw new Error(`${source} host "${host}" is not local; this suite only writes to a local database.`);
  }
}

export function dbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  if (env.DATABASE_URL) {
    const url = new URL(env.DATABASE_URL);
    assertLocalHost(url.hostname, 'DATABASE_URL');
    return {
      host: url.hostname,
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
    };
  }
  const host = env.DB_HOST || 'localhost';
  assertLocalHost(host, 'DB_HOST');
  return {
    host,
    port: Number(env.DB_PORT || 5432),
    user: env.DB_USER || 'qa_user',
    password: env.DB_PASSWORD || 'qa_pass',
    database: env.DB_NAME || 'shop',
  };
}

export const baseUrl = process.env.BASE_URL || 'http://localhost:3001';
