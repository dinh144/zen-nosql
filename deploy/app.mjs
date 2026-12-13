import { readFileSync } from 'node:fs';

Object.assign(process.env, JSON.parse(readFileSync('/run/zen/app.json', 'utf8')));
const commands = {
  schema: '../lib/schema.ts',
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
} else if (Object.hasOwn(commands, mode)) {
  await import(commands[mode]);
} else {
  throw Error('Unknown application command');
}
