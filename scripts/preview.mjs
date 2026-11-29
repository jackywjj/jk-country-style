import { readFileSync } from 'node:fs';
import { serializeOuter } from 'parse5';
import { element, textNode } from './html.mjs';

export function makePreview({ html, title }, platform) {
  const clipboard = readFileSync(new URL('../themes/clipboard.js', import.meta.url), 'utf8');
  const pageTitle = serializeOuter(element('title', {}, [textNode(title)]));
  const copyLabel = platform === 'wechat' ? '复制公众号正文' : '复制博客正文';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${pageTitle}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; color: #20242b; background: #f3f1ec; font: 15px/1.5 system-ui, sans-serif; }
  header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; max-width: 677px; margin: auto; padding: 10px 14px; }
  button { font: inherit; font-weight: 650; color: white; background: #274235; border: 0; padding: 8px 12px; cursor: pointer; }
  button:focus-visible { outline: 2px solid #974126; outline-offset: 3px; }
  main { max-width: 677px; margin: 0 auto 32px; }
</style>
</head>
<body>
<header>
  <button type="button" id="copy-article">${copyLabel}</button>
  <span id="copy-status" role="status"></span>
</header>
<main id="article-preview">${html}</main>
<script>
${clipboard}
document.getElementById('copy-article').addEventListener('click', async () => {
  const preview = document.getElementById('article-preview');
  const copied = await copyArticleHtml(preview.innerHTML, preview);
  document.getElementById('copy-status').textContent = copied ? '已复制正文。' : '已选中正文，请按 ⌘C 或 Ctrl+C。';
});
</script>
</body>
</html>
`;
}
