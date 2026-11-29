import { readFileSync } from 'node:fs';

const usage = '用法：node scripts/theme.mjs list [关键词] 或 show <主题代码> [--html]';
const [command, value, option, ...extra] = process.argv.slice(2);

function readThemes() {
  const file = readFileSync(new URL('../themes/catalog.js', import.meta.url), 'utf8');
  const json = file.slice(file.indexOf('{'), file.lastIndexOf('}') + 1);
  return JSON.parse(json).themes;
}

if (command === '--help' && !value) {
  console.log(usage);
} else if (command === 'list' && !option) {
  const query = value?.trim().toLowerCase() ?? '';
  const matches = readThemes().filter(({ code, country, name, note, use, summary }) =>
    [code, country, name, note, use, summary].some((field) => field.toLowerCase().includes(query)));
  for (const { code, name, main, pale, accent, use, summary } of matches) {
    console.log(`${code}\t${name}\t${[main, pale, accent].join(' / ')}\t${use}\t${summary}`);
  }
  if (!matches.length) console.error(`没有匹配「${value}」的主题，可运行 list 浏览全部主题。`);
} else if (command === 'show' && value && (!option || option === '--html') && !extra.length) {
  const theme = readThemes().find(({ code }) => code === value.trim().toUpperCase());
  if (!theme) {
    console.error(`未知主题代码 ${value}，可运行 list 浏览全部主题。`);
    process.exitCode = 1;
  } else {
    const { article, ...details } = theme;
    console.log(option === '--html' ? article : JSON.stringify(details, null, 2));
  }
} else {
  console.error(usage);
  process.exitCode = 1;
}
