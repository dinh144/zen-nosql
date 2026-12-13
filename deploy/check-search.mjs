import assert from 'node:assert/strict';
import { client, products } from '../lib/db.ts';
import { ranking } from '../lib/search.ts';

try {
  const indexes = await products.listSearchIndexes().toArray();
  for (const name of ['words', 'visual']) {
    assert(indexes.some(index => index.name === name && index.queryable && index.status === 'READY'),
      'Search index still building: ' + name);
  }
  const query = 'graphite claw grip';
  const rows = await products.aggregate(ranking({ category: 'mouse', attributes: query }),
    { maxTimeMS: 6000 }).toArray();
  assert(rows.length > 0 && rows.every(row => row.category === 'mouse'), 'Search returned no mouse results');
  console.log('MongoDB Search "' + query + '": ' + rows.length + ' results (words and visual READY)');
} finally {
  await client.close();
}
