import { parseFragment } from 'parse5';
import { attribute, descendants, elements } from './html.mjs';
import { safeUrl } from './source.mjs';

const commonTags = new Set('section p span h2 h3 h4 h5 h6 br hr img blockquote a strong em s del ul ol li pre code table thead tbody tr th td'.split(' '));
const blogTags = new Set(['article', 'h1', 'figure', 'figcaption', ...commonTags]);
const cssProperties = new Set((
  'align-items background-color border border-block border-bottom border-collapse border-left border-radius border-right ' +
  'border-top border-top-width box-sizing color display flex font-family font-size font-weight gap height justify-content ' +
  'letter-spacing line-height margin margin-bottom margin-left margin-right margin-top max-width min-width overflow ' +
  'overflow-wrap overflow-x padding padding-bottom padding-left padding-right padding-top table-layout text-align text-decoration vertical-align ' +
  'white-space width word-break'
).split(' '));
const exportedPlaceholder = /\{\{(?:PHOTO_[A-Z]+|栏目文案｜[^}]+|第\d+章[^}]+|题名(?:第[12]行)?|眉题|导语|引语|引语出处|数字|数字说明|单位或标签|收尾正文)\}\}/u;
const pixels = (value) => /^\d+(?:\.\d+)?px$/iu.test(value ?? '') ? Number.parseFloat(value) : undefined;

function luminance(value) {
  const color = value?.toLowerCase();
  if (color === 'white') return 1;
  if (color === 'black') return 0;
  if (!/^#(?:[\da-f]{3}|[\da-f]{6})$/iu.test(color ?? '')) return undefined;
  const hex = color.length === 4 ? [...color.slice(1)].map((digit) => digit.repeat(2)).join('') : color.slice(1);
  const linear = hex.match(/../gu).map((pair) => {
    const channel = Number.parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function validateArticle(html, platform) {
  const wechat = platform === 'wechat';
  const rootTag = wechat ? 'section' : 'article';
  const errors = [];
  const add = (message, node) => {
    const loc = node?.sourceCodeLocation;
    errors.push(loc ? '第 ' + loc.startLine + ' 行，第 ' + loc.startCol + ' 列：' + message : message);
  };
  const fragment = parseFragment(html, {
    sourceCodeLocationInfo: true,
    onParseError: ({ code, startLine, startCol }) => {
      errors.push('第 ' + startLine + ' 行，第 ' + startCol + ' 列：HTML 解析失败（' + code + '）');
    },
  });
  const roots = elements(fragment);
  if (roots.length !== 1 || roots[0].tagName !== rootTag ||
      fragment.childNodes.some((node) => node.nodeName === '#text' && node.value.trim()) ||
      /<(?:!doctype|html[\s>]|head[\s>]|body[\s>])/iu.test(html)) {
    add('成稿须以单一 <' + rootTag + '> 正文容器交付');
  }
  const tags = wechat ? commonTags : blogTags;
  const titleTag = wechat ? 'h2' : 'h1';
  const nodes = descendants(fragment);
  if (nodes.filter((node) => node.tagName === titleTag).length !== 1) {
    add('成稿须包含一个 <' + titleTag + '> 题名');
  }
  const computed = new Map();
  for (const node of nodes) {
    const declarations = new Map();
    if (!tags.has(node.tagName)) add('此平台的正文不支持 <' + node.tagName + '>', node);
    for (const { name, value } of node.attrs) {
      const allowed = name === 'style' || name === 'title' ||
        (node.tagName === 'span' && name === 'leaf' && wechat) ||
        (node.tagName === 'img' && ['src', 'alt'].includes(name)) ||
        (node.tagName === 'a' && name === 'href') ||
        (node.tagName === 'ol' && name === 'start') ||
        (node.tagName === 'th' && name === 'scope') ||
        (!wechat && node.tagName === 'section' && ((name === 'tabindex' && value === '0') ||
          (name === 'role' && value === 'region') || name === 'aria-label')) ||
        (!wechat && node.tagName === 'code' && name === 'class' && /^language-[\p{L}\p{N}_+.#-]+$/u.test(value));
      if (!allowed) add('不支持正文属性 ' + name, node);
      if (name === 'style') {
        for (const item of value.split(';').filter((declaration) => declaration.trim())) {
          const [property, ...parts] = item.trim().split(':');
          const setting = parts.join(':').trim();
          declarations.set(property.trim().toLowerCase(), setting.replace(/\s*!important$/iu, ''));
          if (!cssProperties.has(property.trim().toLowerCase()) || !setting ||
              /(?:url\s*\(|expression\s*\(|var\s*\(|[@{}\\])/iu.test(setting) ||
              (wechat && property.trim().toLowerCase() === 'display' && /grid/iu.test(setting))) {
            add('不支持的内联样式 ' + property.trim(), node);
          }
        }
      }
      if (name === 'href' && !safeUrl(value)) add('链接地址格式不受支持或含凭证', node);
      if (name === 'src' && (!safeUrl(value, true) || (wechat && value.startsWith('/')))) add('图片地址格式不受支持', node);
    }
    const parentStyle = computed.get(node.parentNode) ?? { color: 0, background: 1, bold: false };
    const colorValue = declarations.get('color')?.toLowerCase();
    const backgroundValue = declarations.get('background-color')?.toLowerCase();
    const weight = declarations.get('font-weight')?.toLowerCase();
    const style = {
      color: !colorValue || colorValue === 'inherit' ? parentStyle.color : luminance(colorValue),
      background: !backgroundValue || ['transparent', 'inherit'].includes(backgroundValue)
        ? parentStyle.background : luminance(backgroundValue),
      size: declarations.has('font-size') ? pixels(declarations.get('font-size'))
        : /^h[1-6]$/u.test(node.tagName) ? undefined : parentStyle.size,
      bold: weight && weight !== 'inherit' ? weight === 'bold' || weight === 'bolder' || Number(weight) >= 700
        : parentStyle.bold || /^(?:h[1-6]|strong|th)$/u.test(node.tagName),
      scroll: parentStyle.scroll || ['auto', 'scroll'].includes(declarations.get('overflow-x')),
    };
    computed.set(node, style);
    const width = pixels(declarations.get('width'));
    const minWidth = pixels(declarations.get('min-width'));
    if (!parentStyle.scroll && (minWidth > 320 ||
        (width > 320 && !/^(?:100%|\d+(?:\.\d+)?px)$/u.test(declarations.get('max-width') ?? '')) ||
        (width > 320 && pixels(declarations.get('max-width')) > 320))) {
      add('固定宽度超过 320px，请使用流式宽度或表格滚动容器', node);
    }
    if (node.tagName === 'img' && (!attribute(node, 'src') || attribute(node, 'alt') === undefined)) {
      add('图片缺少地址或替代文字属性', node);
    }
    if ((node.childNodes ?? []).some((child) => child.nodeName === '#text' && child.value.trim())) {
      if (style.size < 12 || (wechat && style.size > 24)) add('文字字号超出成稿范围', node);
      if (style.color !== undefined && style.background !== undefined) {
        const ratio = (Math.max(style.color, style.background) + 0.05) / (Math.min(style.color, style.background) + 0.05);
        const minimum = style.size >= 24 || (style.size >= 56 / 3 && style.bold) ? 3 : 4.5;
        if (ratio < minimum) add('文字与背景对比度仅 ' + ratio.toFixed(2) + '∶1', node);
      }
    }
    for (const child of node.childNodes ?? []) {
      if (child.nodeName !== '#text' || !child.value.trim()) continue;
      let leaf = false;
      let code = false;
      for (let parent = node; parent.tagName; parent = parent.parentNode) {
        leaf ||= parent.tagName === 'span' && attribute(parent, 'leaf') !== undefined;
        code ||= parent.tagName === 'pre' || parent.tagName === 'code';
      }
      if (wechat && !leaf) add('正文文字缺少 span leaf 包裹', node);
      if (!code && exportedPlaceholder.test(child.value)) add('正文残留样张占位符', node);
    }
  }
  return [...new Set(errors)];
}
