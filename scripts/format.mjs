import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readCatalog } from './catalog.mjs';
import { formatArticle } from './render.mjs';
import { makePreview } from './preview.mjs';
import { validateArticle } from './validate.mjs';

const usage = [
  'node scripts/format.mjs render article.md --theme DK --platform wechat [--out 输出目录]',
  'node scripts/format.mjs render article.md --theme DK --platform blog [--out 输出目录]',
  'node scripts/format.mjs check article.html --platform wechat|blog',
].join('\n');

function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      theme: { type: 'string' },
      platform: { type: 'string' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const [command, filename] = positionals;
  const { platform } = values;
  if (positionals.length !== 2 || !['render', 'check'].includes(command) || !['wechat', 'blog'].includes(platform)) {
    throw new Error(usage);
  }

  const inputPath = resolve(filename);
  if (command === 'check') {
    if (values.theme || values.out) throw new Error(usage);
    const errors = validateArticle(readFileSync(inputPath, 'utf8'), platform);
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('成稿校验通过');
    return;
  }

  const { themes, story } = readCatalog();
  const theme = themes.find(({ code }) => code === values.theme?.trim().toUpperCase());
  if (!theme) throw new Error('请指定有效主题代码。运行 node scripts/theme.mjs list 查看 72 套主题。');
  const name = basename(inputPath, extname(inputPath));
  const result = formatArticle(readFileSync(inputPath, 'utf8'), {
    theme, story, platform, inputPath, fallbackTitle: name,
  });
  const output = resolve(values.out ?? dirname(inputPath));
  const stem = name + '-' + theme.code + '-' + platform;
  const body = join(output, stem + '.html');
  const preview = join(output, stem + '-preview.html');
  const page = makePreview(result, platform);
  if (inputPath === body || inputPath === preview) throw new Error('输出文件不能与原稿重名');
  mkdirSync(output, { recursive: true });
  writeFileSync(body, result.html + '\n', 'utf8');
  writeFileSync(preview, page, 'utf8');
  console.log('成稿及原稿完整性校验通过（' + result.blocks + ' 个内容块）');
  console.log(body);
  console.log(preview);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
