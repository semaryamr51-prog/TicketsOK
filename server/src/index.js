import { app } from './app.js';
import { config, assertConfig } from './config/env.js';
import { connectDatabase } from './config/db.js';

async function start() {
  assertConfig();
  await connectDatabase(config.mongoUri);
  app.listen(config.port, () => console.log(`Tickets OK API at http://localhost:${config.port}`));
}
start().catch((error) => { console.error('Startup failed:', error.message); process.exit(1); });
