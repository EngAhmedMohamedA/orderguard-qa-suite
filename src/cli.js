// npm run migrate | npm run seed  (needs DATABASE_URL, or DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME)
import { openDb, seed, migrate, databaseUrl } from './db.js';
import { loadProfile } from './profiles/index.js';

const command = process.argv[2];
if (!databaseUrl()) {
  console.error('Set DATABASE_URL first (for example postgres://qa_user:qa_pass@localhost:5432/shop) or DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME.');
  process.exit(1);
}
const profile = await loadProfile();
const db = await openDb();
try {
  if (command === 'migrate') await migrate(db, profile);
  else if (command === 'seed') await seed(db, profile);
  else throw new Error('Use: node src/cli.js migrate|seed');
  console.log(`${command}: done (${profile.name})`);
} finally {
  await db.close();
}
