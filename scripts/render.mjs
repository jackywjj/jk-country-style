import { parseFragment, serializeOuter } from 'parse5';
import { attribute, descendants, element, elements, styleOf, textNode, textOf } from './html.mjs';
import { fillLayout, readLayout, restoreSourceOrder } from './layout.mjs';
import { readSource, standaloneImage } from './source.mjs';
import { validateArticle } from './validate.mjs';

const SOURCE = 'data-jk-source';
const ADDED_TEXT = 'data-jk-added-text';
const TABLE_ROW = 'data-jk-table-row';
const BODY_PARAGRAPH = 'data-jk-body-paragraph';
const codeStyle = 'font-family:SFMono-Regular,Menlo,Consolas,monospace;';
const cellStyle = 'padding:6px;border:1px solid #767676;overflow-wrap:anywhere;vertical-align:top;';
const normalText = (value) => value.replace(/\s+/gu, ' ').trim();

function appendStyle(node, value) {
  const style = node.attrs.find(({ name }) => name === 'style');
  if (style) style.value = style.value.trimEnd().replace(/;?$/u, ';') + value;
  else node.attrs.push({ name: 'style', value });
}

function sourceText(node) {
  if (attribute(node, ADDED_TEXT) !== undefined) return '';
  if (node.nodeName === '#text') return node.value;
  return (node.childNodes ?? []).map(sourceText).join('');
}

function compareContent(root) {
  const nodes = descendants(root);
  return [
    normalText(sourceText(root)),
    nodes.filter((node) => node.tagName === 'a').map((node) => attribute(node, 'href')),
    nodes.filter((node) => node.tagName === 'img').map((node) =>
      [attribute(node, 'src'), attribute(node, 'alt'), attribute(node, 'title')]),
    nodes.filter((node) => node.tagName === 'code').map(textOf),
    nodes.filter((node) => node.tagName === 'tr' || attribute(node, TABLE_ROW) !== undefined)
      .map((row) => elements(row).map(sourceText)),
  ];
}

function textColor(style) {
  return style?.match(/(?:^|;)\s*color:[^;]+/giu)?.at(-1)?.replace(/^;/u, '');
}

function titleParts(value) {
  const characters = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)];
  if (characters.length < 8) return [value];
  const words = new Set([...new Intl.Segmenter('zh', { granularity: 'word' }).segment(value)].map(({ index }) => index));
  const candidates = [];
  const middle = characters.length / 2;
  for (let i = Math.ceil(characters.length / 3); i <= Math.floor(characters.length * 2 / 3); i++) {
    const previous = characters[i - 1].segment;
    const { index, segment } = characters[i];
    if (/^[，。；！？、：）】》」』…”’％,.!?;:)\]%]/u.test(value.slice(index).trimStart()) ||
        /[（【《「『“‘(\[]$/u.test(value.slice(0, index).trimEnd())) continue;
    // Prefer a pause, then a Chinese word boundary, then a safe break between characters.
    if (/\s|[，。；！？：）】》」』”’)]/u.test(previous) || /^[（【《「『“‘(]/u.test(segment)) {
      if (/[，：]/u.test(previous) && /\p{N}/u.test(characters[i - 2].segment) && /\p{N}/u.test(segment)) continue;
      candidates.push({ index, rank: 0, distance: Math.abs(i - middle) });
    } else if (/\p{Script=Han}/u.test(previous + segment) &&
        /^[\p{L}\p{N}]/u.test(previous) && /^[\p{L}\p{N}]/u.test(segment)) {
      candidates.push({ index, rank: words.has(index) ? 1 : 2, distance: Math.abs(i - middle) });
    }
  }
  candidates.sort((a, b) => a.rank - b.rank || a.distance - b.distance);
  const split = candidates[0]?.index;
  return split ? [value.slice(0, split), value.slice(split)] : [value];
}

export function formatArticle(input, settings) {
  const { theme, story, platform } = settings;
  const wechat = platform === 'wechat';
  const template = readLayout(theme, story);
  const source = readSource(input, { ...settings, coverRole: template.coverRole });
  const sourceIds = new Map(source.blocks.map((block, index) => [block, String(index)]));
  const leaf = (parts, style) => element('span', { leaf: wechat ? '' : undefined, style }, parts);
  const styles = {
    p: 'margin:0 0 14px;',
    h2: 'margin:21px 0 10px;font-size:20px;font-weight:750;line-height:1.45;',
    h3: 'margin:18px 0 8px;font-size:19px;font-weight:750;line-height:1.45;',
    h4: 'margin:16px 0 8px;font-size:18px;font-weight:750;line-height:1.5;',
    h5: 'margin:14px 0 7px;font-size:17px;font-weight:750;line-height:1.5;',
    h6: 'margin:12px 0 6px;font-size:17px;font-weight:700;line-height:1.5;',
    a: 'color:inherit;text-decoration:underline;overflow-wrap:anywhere;',
    blockquote: 'margin:14px 0;padding:8px 12px;border-left:3px solid ' + theme.main + ';',
    ul: 'margin:0 0 14px;padding-left:25px;',
    ol: 'margin:0 0 14px;padding-left:25px;',
    li: 'margin-bottom:4px;',
    pre: 'margin:0 0 16px;padding:12px;background-color:#20242B;color:#FFFFFF;font-size:14px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;',
    code: codeStyle,
    table: 'width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 16px;background-color:' + theme.pale + ';color:#20242B;font-size:14px;',
    th: cellStyle + 'font-weight:750;',
    td: cellStyle,
    img: 'display:block;max-width:100%;height:auto;border:0;',
    hr: 'border:0;border-top:1px solid ' + theme.accent + ';margin:20px 0;',
  };

  function stackedTable(table) {
    const header = elements(elements(table)[0])[0];
    const labels = elements(header).map((cell) => normalText(textOf(cell)));
    const convert = (node) => {
      if (node.nodeName === '#text') return textNode(node.value);
      if (node.tagName === 'th') {
        return element('span', { style: 'display:inline-block;margin-right:10px;font-weight:750;' },
          node.childNodes.map((child) => content(child)));
      }
      if (node.tagName === 'td') {
        const column = elements(node.parentNode).indexOf(node);
        const label = labels[column] ? element('span', {
          leaf: '', [ADDED_TEXT]: '', style: 'display:block;font-weight:750;',
        }, [textNode(labels[column])]) : undefined;
        return element('p', { style: 'margin:0;padding:5px 0;overflow-wrap:anywhere;' },
          [label, ...node.childNodes.map((child) => content(child))].filter(Boolean));
      }
      const style = node === table
        ? 'margin:0 0 16px;background-color:' + theme.pale + ';color:#20242B;font-size:15px;line-height:1.65;'
        : node.tagName === 'tr' ? 'padding:8px 12px;border-bottom:1px solid #767676;' : undefined;
      return element('section', { style, [TABLE_ROW]: node.tagName === 'tr' ? '' : undefined },
        node.childNodes.map(convert));
    };
    return convert(table);
  }

  function content(node, style, tag = node.tagName, headingShift = wechat ? 1 : 0) {
    if (node.nodeName === '#text') {
      const text = textNode(node.value);
      return wechat && node.value.trim() ? leaf([text]) : text;
    }
    if (/^h[1-6]$/u.test(tag) && style === undefined) {
      tag = 'h' + Math.min(6, Math.max(wechat ? 3 : 2, Number(tag[1]) + headingShift));
    }
    const columns = tag === 'table' ? elements(elements(elements(node)[0])[0]).length : 0;
    if (wechat && columns > 3) return stackedTable(node);
    const attributes = Object.fromEntries((node.attrs ?? []).filter(({ name, value }) =>
      ['href', 'src', 'alt', 'title', 'start'].includes(name) ||
      (!wechat && tag === 'code' && name === 'class' && /^language-[\p{L}\p{N}_+.#-]+$/u.test(value)))
      .map(({ name, value }) => [name, value]));
    const alignment = ['td', 'th'].includes(tag) ? styleOf(node).match(/text-align:(left|center|right)/u)?.[0] : undefined;
    attributes.style = [style ?? styles[tag], alignment].filter(Boolean).join(';') || undefined;
    if (tag === 'th') attributes.scope = 'col';
    if (!wechat && columns > 3) attributes.style += 'min-width:' + columns * 105 + 'px;margin:0;';
    const output = element(tag, attributes,
      (node.childNodes ?? []).map((child) => content(child, undefined, child.tagName, headingShift)));
    return !wechat && columns > 3 ? element('section', {
      style: 'max-width:100%;min-width:0;overflow-x:auto;margin:0 0 16px;',
      tabindex: '0', role: 'region', 'aria-label': '横向滚动查看表格',
    }, [output]) : output;
  }

  function mark(node, block) {
    if (sourceIds.has(block)) node.attrs.push({ name: SOURCE, value: sourceIds.get(block) });
    return node;
  }

  function figure(block, sample, slot) {
    const image = standaloneImage(block);
    const imageStyle = sample ? styleOf(slot.image) : styles.img;
    const picture = content(image, imageStyle + ';max-width:100%;height:auto;');
    const captionText = attribute(image, 'title');
    const caption = captionText ? element(wechat ? 'p' : 'figcaption', {
      style: sample ? styleOf(slot.caption) : 'margin:7px 0 0;font-size:13px;',
      [ADDED_TEXT]: '',
    }, [wechat ? leaf([textNode(captionText)]) : textNode(captionText)]) : undefined;
    const before = sample && descendants(sample).indexOf(slot.caption) < descendants(sample).indexOf(slot.image);
    const children = (before ? [caption, picture] : [picture, caption]).filter(Boolean);
    return mark(element(wechat ? 'section' : 'figure', {
      style: sample ? styleOf(sample) || 'margin:0;' : 'margin:0 0 16px;',
    }, children), block);
  }

  function block(node, style, normalParagraph = false) {
    const image = standaloneImage(node);
    const color = textColor(style);
    if (image) {
      const output = figure(node);
      if (color) appendStyle(output, color);
      return output;
    }
    const output = content(node, node.tagName === 'p' ? style : undefined);
    if (color && /^(?:blockquote|ol|ul|h[1-6])$/u.test(node.tagName)) appendStyle(output, color);
    if (normalParagraph && node.tagName === 'p') output.attrs.push({ name: BODY_PARAGRAPH, value: '' });
    return mark(output, node);
  }

  function headline(sample, node, tag) {
    const spans = elements(sample).filter((child) => child.tagName === 'span');
    const split = spans.length > 1 && !elements(node).length;
    const parts = split ? titleParts(textOf(node)).map((text, index) =>
      leaf([textNode(text)], styleOf(spans[index]) || undefined)) :
      (node.childNodes ?? []).map((child) => content(child));
    const children = !split && styleOf(spans[0]) ? [leaf(parts, styleOf(spans[0]))] : parts;
    return mark(element(tag, { style: styleOf(sample) || undefined }, children), node);
  }

  function fill({ node, slot }, chapter) {
    switch (slot.kind) {
      case 'title':
        return [headline(node, source.title, wechat ? 'h2' : 'h1')];
      case 'intro':
        return source.lead.map((part) => block(part, styleOf(node), true));
      case 'ending':
        return source.ending ? [block(source.ending, styleOf(node), true)] : [];
      case 'metric':
        return source.metric.length ? [block(source.metric[slot.index],
          styleOf(node) + ';min-width:0;max-width:100%;overflow-wrap:anywhere;')] : [];
      case 'quote': {
        if (!source.quote) return [];
        const parts = elements(source.quote);
        const quote = source.quote.childNodes.map((part) => {
          const byline = part === parts.at(-1) && parts.length > 1 && /^[-—–]/u.test(textOf(part).trim());
          return content(part, part.tagName === 'p' ? styleOf(byline ? slot.byline : slot.quoteText) : undefined);
        });
        const output = element('blockquote', { style: styleOf(node) || undefined }, quote);
        const color = textColor(styleOf(slot.quoteText));
        if (color && parts.some((part) => part.tagName !== 'p')) appendStyle(output, color);
        return [mark(output, source.quote)];
      }
      case 'heading':
        return chapter.heading ? [headline(node, chapter.heading, wechat ? 'h3' : 'h2')] : [];
      case 'body':
        return chapter.body.map((part) => block(part, styleOf(node), true));
      case 'figure':
        return chapter.images.map((image) => figure(image, node, slot));
      case 'cover':
        return source.coverImages.map((image) => figure(image, node, slot));
      case 'ordinal': {
        if (!chapter.heading) return [];
        const [, prefix, original, punctuation, unit, label] = slot.ordinal;
        const number = String(chapter.number).padStart(original.length, '0');
        const value = (prefix ?? '') + number + punctuation + (unit ?? '') + (label ? textOf(chapter.heading) : '');
        return [leaf([textNode(value)], styleOf(node) || undefined)];
      }
      case 'index':
        return chapter.heading ? [leaf([textNode(textOf(chapter.heading))], styleOf(node) || undefined)] : [];
      default:
        throw new Error('未知版式位置：' + slot.kind);
    }
  }

  const sourceIndex = (node) => attribute(node, SOURCE) === undefined ? undefined : Number(attribute(node, SOURCE));
  const filled = fillLayout(template.plan, source.chapters, fill, wechat ? 'section' : 'article');
  if (source.metric.length && textOf(source.metric[0]).length > 12) {
    const nodes = descendants(filled);
    const [number, ...details] = source.metric.map((part) =>
      nodes.find((node) => sourceIndex(node) === Number(sourceIds.get(part))));
    let group = number.parentNode;
    while (group && !details.every((part) => descendants(group).includes(part))) group = group.parentNode;
    if (group && /\bdisplay:\s*flex\b/u.test(styleOf(group))) {
      appendStyle(group, 'display:block;');
    }
  }
  const assembled = restoreSourceOrder(filled, sourceIndex);
  const checked = parseFragment(serializeOuter(assembled));
  const mapped = descendants(checked).filter((node) => attribute(node, SOURCE) !== undefined);
  if (mapped.length !== source.blocks.length || mapped.some((node, index) => sourceIndex(node) !== index)) {
    throw new Error('原稿与成稿的内容块数量或顺序不一致');
  }
  for (const [index, node] of mapped.entries()) {
    if (JSON.stringify(compareContent(node)) !== JSON.stringify(compareContent(source.blocks[index]))) {
      throw new Error('成稿与原稿的文字、链接、图片、代码或表格不一致（原稿第 ' + (index + 1) + ' 块）');
    }
  }
  for (const parent of descendants(checked)) {
    const children = elements(parent);
    for (const [index, node] of children.entries()) {
      if (index && attribute(node, BODY_PARAGRAPH) !== undefined &&
          attribute(children[index - 1], BODY_PARAGRAPH) !== undefined) {
        const margins = [...styleOf(node).matchAll(/(?:^|;)\s*margin(?:-top)?:\s*(-?\d+(?:\.\d+)?)(?:px|(?=\s|;|$))/gu)];
        if (Number(margins.at(-1)?.[1] ?? 0) < 12) appendStyle(node, 'margin-top:12px;');
      }
    }
  }
  const internal = new Set([SOURCE, ADDED_TEXT, TABLE_ROW, BODY_PARAGRAPH]);
  for (const node of descendants(checked)) node.attrs = node.attrs.filter(({ name }) => !internal.has(name));
  const html = serializeOuter(elements(checked)[0]);
  const errors = validateArticle(html, platform);
  if (errors.length) throw new Error(errors.join('\n'));
  return { html, title: textOf(source.title), blocks: mapped.length };
}
