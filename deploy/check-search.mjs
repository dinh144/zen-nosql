import { client } from '../lib/db.ts';
import { checkCatalogueSearch } from '../lib/catalogue-embeddings.ts';

try {
  const args = process.argv.slice(import.meta.main ? 2 : 3);
  const dropLegacy = args.length === 1 && args[0] === '--drop-legacy';
  if (args.length && !dropLegacy) throw Error('Usage: check-search.mjs [--drop-legacy]');
  const { query, results, retired } = await checkCatalogueSearch(dropLegacy);
  console.log('MongoDB Search "' + query + '": ' + results + ' hybrid results (words, multimodal and multimodal_float READY)');
  if (retired) console.log('Retired the legacy visual index');
} finally {
  await client.close();
}
