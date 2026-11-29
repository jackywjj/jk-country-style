import { readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import MarkdownIt from 'markdown-it';
import { parseFragment } from 'parse5';
import { attribute, descendants, element, elements, textNode, textOf } from './html.mjs';
import { chapterBindings } from './layout.mjs';

const markdown = new MarkdownIt({ html: false, typographer: false });
const rasterImage = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/i;

export function safeUrl(value, image = false) {
  if (!value || /[\u0000-\u0020\u007f]/u.test(value) || value.includes('\\')) return false;
  if (image && rasterImage.test(value)) return true;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return !url.username && !url.password;
    } catch {
      return false;
    }
  }
  if (image) return value.startsWith('/') && !value.startsWith('//');
  if (value.startsWith('//')) return safeUrl('https:' + value);
  if (/^(?:mailto|tel):/i.test(value)) return true;
  return !/^[^/?#]*:/u.test(value);
}

function rasterType(bytes) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpeg';
  if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return 'gif';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
}

function prepareImages(root, inputPath, platform) {
  const inputDirectory = realpathSync(dirname(inputPath));
  for (const image of descendants(root).filter((node) => node.tagName === 'img')) {
    const source = image.attrs.find(({ name }) => name === 'src');
    const url = source.value.startsWith('//') ? 'https:' + source.value : source.value;
    if (/^(?:https?:|data:)/i.test(url)) {
      if (!safeUrl(url, true)) throw new Error('图片地址无效或包含凭证：' + attribute(image, 'alt'));
      source.value = url;
      continue;
    }
    if (url.startsWith('/')) {
      if (platform === 'blog' && safeUrl(url, true)) continue;
      throw new Error('公众号图片请使用 HTTPS 地址或相对原稿的图片路径：' + attribute(image, 'alt'));
    }
    if (!safeUrl(url) || !/\.(?:png|jpe?g|gif|webp)$/i.test(extname(decodeURIComponent(url.split(/[?#]/u)[0])))) {
      throw new Error('本地图片须为 PNG、JPEG、GIF 或 WebP：' + attribute(image, 'alt'));
    }
    const path = resolve(inputDirectory, decodeURIComponent(url.split(/[?#]/u)[0]));
    try {
      const realPath = realpathSync(path);
      const child = relative(inputDirectory, realPath);
      if (!child || child === '..' || child.startsWith('../') || child.startsWith('..\\') || isAbsolute(child)) {
        throw new Error('图片路径须在原稿目录内');
      }
      const bytes = readFileSync(realPath);
      const type = rasterType(bytes);
      if (!type) throw new Error('图片内容不属于受支持的格式');
      source.value = 'data:image/' + type + ';base64,' + bytes.toString('base64');
    } catch (error) {
      throw new Error('无法使用本地图片「' + attribute(image, 'alt') + '」：' + (error.code ?? error.message));
    }
  }
}

export function standaloneImage(node) {
  const children = elements(node);
  if (node.tagName === 'p' && children.length === 1 && children[0].tagName === 'img' &&
      node.childNodes.every((child) => child.tagName === 'img' || !child.value?.trim())) {
    return children[0];
  }
}

function metricBlock(node) {
  if (node.tagName !== 'blockquote') return false;
  const parts = elements(node);
  if (parts.length !== 3 || !parts.every((part) => part.tagName === 'p' && textOf(part).trim())) return false;
  return elements(parts[0]).length === 1 && elements(parts[0])[0].tagName === 'strong' &&
    /^[-+−]?\d[\d,，]*(?:\.\d+)?(?:[%％‰])?$/u.test(textOf(parts[0]).trim());
}

export function readSource(input, { inputPath, platform, fallbackTitle, coverRole }) {
  const root = parseFragment(markdown.render(input));
  prepareImages(root, inputPath, platform);
  const blocks = elements(root);
  if (!blocks.length) throw new Error('Markdown 原稿为空');
  const firstHeading = blocks.find((node) => /^h[12]$/u.test(node.tagName));
  const title = firstHeading?.tagName === 'h1' ? firstHeading : element('h1', {}, [textNode(fallbackTitle)]);
  const rest = blocks.filter((node) => node !== title);
  const metricGroup = rest.find(metricBlock);
  const metric = metricGroup ? elements(metricGroup) : [];
  const quote = rest.find((node) => node.tagName === 'blockquote' && node !== metricGroup);
  const lead = [];
  const chapters = [];
  for (const node of rest) {
    if (node === quote || node === metricGroup) continue;
    if (/^h[12]$/u.test(node.tagName)) {
      chapters.push({ heading: node, body: [] });
    } else {
      (chapters.at(-1)?.body ?? lead).push(node);
    }
  }

  if (!chapters.length && lead.length) {
    const introCount = lead[0].tagName === 'p' && !standaloneImage(lead[0]) ? 1 : 0;
    const body = lead.splice(introCount);
    if (body.length) chapters.push({ body });
  }

  const last = chapters.at(-1);
  let ending;
  if (last?.body.at(-1)?.tagName === 'p' && !standaloneImage(last.body.at(-1)) && (last.body.length > 1 || !last.heading)) {
    ending = last.body.pop();
    if (!last.body.length && !last.heading) chapters.pop();
  }

  for (const [index, chapter] of chapters.entries()) {
    chapter.number = index + 1;
    chapter.imageIndex = chapter.body.findIndex(standaloneImage);
    if (chapter.imageIndex >= 0) [chapter.image] = chapter.body.splice(chapter.imageIndex, 1);
  }

  let cover;
  if (coverRole !== undefined) {
    const coverChapters = chapterBindings(chapters)[coverRole];
    const preferred = coverChapters.find((chapter) => chapter.image);
    const leadImage = lead.findIndex(standaloneImage);
    if (preferred) {
      cover = preferred.image;
      preferred.image = undefined;
    } else if (leadImage >= 0) {
      [cover] = lead.splice(leadImage, 1);
    } else {
      const alternative = chapters.find((chapter) => chapter.image);
      if (alternative) {
        cover = alternative.image;
        alternative.image = undefined;
      }
    }
    for (const chapter of coverChapters) {
      if (chapter.image) chapter.body.splice(chapter.imageIndex, 0, chapter.image);
      chapter.image = undefined;
    }
  }

  const inputBlocks = (blocks.includes(title) ? blocks : [title, ...blocks])
    .flatMap((node) => node === metricGroup ? metric : [node]);
  return { title, lead, chapters, quote, metric, ending, cover, blocks: inputBlocks };
}
