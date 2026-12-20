import { readFileSync } from 'node:fs';

Object.assign(process.env, JSON.parse(readFileSync('/run/zen/app.json', 'utf8')));
const commands = {
  seed: '../lib/seed.ts',
  index: '../lib/index-catalog.ts',
  search: './check-search.mjs',
};
const mode = process.argv[2];
if (mode === 'seed') {
  Object.assign(process.env, JSON.parse(readFileSync('/run/seed.json', 'utf8')));
}
if (mode === 'start' || !mode) {
  process.argv = [process.execPath, 'next', 'start', '--hostname', '0.0.0.0'];
  await import('../node_modules/next/dist/bin/next');
} else if (mode === 'cleanup-live-demo') {
  const { runCleanup } = await import('../scripts/cleanup-live-demo.ts');
  await runCleanup(process.argv.slice(3));
} else if (mode === 'schema') {
  // schema.ts applies itself only as the main module, and here it is imported.
  const [{ applyDatabaseSchema }, { client, db }] = await Promise.all([
    import('../lib/schema.ts'),
    import('../lib/db.ts'),
  ]);
  try {
    await applyDatabaseSchema(db);
    console.log('Schema and indexes applied');
  } finally {
    await client.close();
  }
} else if (Object.hasOwn(commands, mode)) {
  await import(commands[mode]);
} else {
  throw Error('Unknown application command');
}
