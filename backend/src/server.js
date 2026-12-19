import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createAuthService } from './auth.js';
import { createStorageService } from './storage.js';
import { createRoutingService } from './graphhopper.js';
import { createSearchService } from './search.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
const auth = createAuthService(config, db);
const storage = createStorageService(config.s3);
const routing = createRoutingService(config.graphhopper);
const search = createSearchService(config.search, db);

const app = createApp({ config, db, auth, storage, routing, search });

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `Hosting Parties API listening on :${config.port} (env=${config.nodeEnv}, search=${search.engine})`
  );
  // Best-effort index initialization & backfill (non-blocking for fast Knative cold starts)
  if (search.engine === 'opensearch') {
    search
      .reindexAll()
      .then(() => console.log('OpenSearch indices initialized and synced.'))
      .catch((err) =>
        console.warn(`OpenSearch startup sync skipped (${err.message}); PostgreSQL fallback active.`)
      );
  }
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await db.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
