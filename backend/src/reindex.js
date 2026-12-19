import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createSearchService } from './search.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
const search = createSearchService(config.search, db);

try {
  console.log(`Reindexing using engine="${search.engine}"...`);
  await search.reindexAll();
  console.log('Reindex complete.');
} finally {
  await db.end();
}
