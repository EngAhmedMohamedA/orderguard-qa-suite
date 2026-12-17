// Starts the shop: `npm run start`. Reads PORT (default 3000), DATABASE_URL (optional) and SHOP_PROFILE.
import { openDb, seed, migrate, isEmpty } from './db.js';
import { loadProfile } from './profiles/index.js';
import { createApp } from './app.js';

const profile = await loadProfile();
const db = await openDb();
const mode = process.env.SEED_ON_START || 'if-empty';
if (db.kind === 'embedded' || mode === 'always' || (mode === 'if-empty' && (await isEmpty(db)))) {
  await seed(db, profile);
} else {
  await migrate(db, profile);
}
const app = createApp({ db, profile });
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`${profile.title} (${profile.name}, build ${profile.build}) listening on http://localhost:${port} using ${db.kind === 'embedded' ? 'the built-in database' : 'PostgreSQL'}`);
});
const stop = () => server.close(() => db.close().finally(() => process.exit(0)));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
