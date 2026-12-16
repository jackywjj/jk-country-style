import { readFileSync } from 'node:fs';

function readThemeData(filename) {
  const file = readFileSync(new URL('../themes/' + filename, import.meta.url), 'utf8');
  return JSON.parse(file.slice(file.indexOf('{'), file.lastIndexOf('}') + 1));
}

export function readCatalog() {
  return readThemeData('catalog.js');
}

export function readRecipes() {
  return readThemeData('recipes.js');
}
