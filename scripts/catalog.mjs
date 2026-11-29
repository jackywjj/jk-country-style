import { readFileSync } from 'node:fs';

export function readCatalog() {
  const file = readFileSync(new URL('../themes/catalog.js', import.meta.url), 'utf8');
  return JSON.parse(file.slice(file.indexOf('{'), file.lastIndexOf('}') + 1));
}
