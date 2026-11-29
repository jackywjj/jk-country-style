import { parseFragment, serializeOuter } from 'parse5';
import { attribute, descendants, element, elements, styleOf, textNode, textOf } from './html.mjs';
import { fillLayout, readLayout } from './layout.mjs';
import { readSource, standaloneImage } from './source.mjs';
import { validateArticle } from './validate.mjs';

const SOURCE = 'data-jk-source';
const CAPTION = 'data-jk-caption';
const codeStyle = 'font-family:SFMono-Regular,Menlo,Consolas,monospace;';
const cellStyle = 'padding:6px;border:1px solid #767676;overflow-wrap:anywhere;vertical-align:top;';

function compareContent(root) {
  const nodes = descendants(root);
  const captions = nodes.filter((node) => attribute(node, CAPTION) !== undefined).map(textOf).join('');
  const visible = textOf(root);
  const text = captions && visible.startsWith(captions) ? visible.slice(captions.length) :
    captions && visible.endsWith(captions) ? visible.slice(0, -captions.length) : visible;
  return [
    text.replace(/\s+/gu, ' ').trim(),
    nodes.filter((node) => node.tagName === 'a').map((node) => attribute(node, 'href')),
    nodes.filter((node) => node.tagName === 'img').map((node) =>
      [attribute(node, 'src'), attribute(node, 'alt'), attribute(node, 'title')]),
    nodes.filter((node) => node.tagName === 'code').map(textOf),
    nodes.filter((node) => node.tagName === 'tr').map((row) => elements(row).map(textOf)),
  ];
}

function titleParts(value) {
  const characters = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)];
  if (characters.length < 8) return [value];
  const middle = Math.floor(characters.length / 2);
  const spaces = characters.filter(({ segment }) => /^\s$/u.test(segment));
  spaces.sort((a, b) => Math.abs(a.index - characters[middle].index) - Math.abs(b.index - characters[middle].index));
  const split = spaces[0]?.index ?? (/\p{Script=Han}/u.test(value) ? characters[middle].index : 0);
  return split > 0 && split < value.length - 1 ? [value.slice(0, split), value.slice(split)] : [value];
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
    h2: 'margin:21px 0 10px;font-size:20px;',
    h3: 'margin:18px 0 8px;font-size:18px;',
    h4: 'margin:16px 0 8px;font-size:17px;',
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

  function content(node, style, tag = node.tagName, headingShift = wechat ? 1 : 0) {
    if (node.nodeName === '#text') {
      const text = textNode(node.value);
      return wechat && node.value.trim() ? leaf([text]) : text;
    }
    if (/^h[1-6]$/u.test(tag) && style === undefined) {
      tag = 'h' + Math.min(6, Math.max(wechat ? 3 : 2, Number(tag[1]) + headingShift));
    }
    const attributes = Object.fromEntries((node.attrs ?? []).filter(({ name, value }) =>
      ['href', 'src', 'alt', 'title', 'start'].includes(name) ||
      (!wechat && tag === 'code' && name === 'class' && /^language-[\p{L}\p{N}_+.#-]+$/u.test(value)))
      .map(({ name, value }) => [name, value]));
    const alignment = ['td', 'th'].includes(tag) ? styleOf(node).match(/text-align:(left|center|right)/u)?.[0] : undefined;
    attributes.style = [style ?? styles[tag], alignment].filter(Boolean).join(';') || undefined;
    if (tag === 'th') attributes.scope = 'col';
    return element(tag, attributes, (node.childNodes ?? []).map((child) => content(child, undefined, child.tagName, headingShift)));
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
      [CAPTION]: '',
    }, [wechat ? leaf([textNode(captionText)]) : textNode(captionText)]) : undefined;
    const before = sample && descendants(sample).indexOf(slot.caption) < descendants(sample).indexOf(slot.image);
    const children = (before ? [caption, picture] : [picture, caption]).filter(Boolean);
    return mark(element(wechat ? 'section' : 'figure', {
      style: sample ? styleOf(sample) || 'margin:0;' : 'margin:0 0 16px;',
    }, children), block);
  }

  function block(node, style, tag) {
    if (standaloneImage(node)) return figure(node);
    return mark(content(node, node.tagName === 'p' || tag ? style : undefined, tag), node);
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
        return source.lead.map((part) => block(part, styleOf(node)));
      case 'ending':
        return source.ending ? [block(source.ending, styleOf(node))] : [];
      case 'metric':
        return source.metric.length ? [block(source.metric[slot.index], styleOf(node))] : [];
      case 'quote': {
        if (!source.quote) return [];
        const parts = elements(source.quote);
        const quote = parts.map((part, index) => {
          const byline = index === parts.length - 1 && index > 0 && /^[-—–]/u.test(textOf(part).trim());
          return content(part, part.tagName === 'p' ? styleOf(byline ? slot.byline : slot.quoteText) : undefined);
        });
        return [mark(element('blockquote', { style: styleOf(node) || undefined }, quote), source.quote)];
      }
      case 'heading':
        return chapter.heading ? [headline(node, chapter.heading, wechat ? 'h3' : 'h2')] : [];
      case 'body':
        return chapter.body.map((part) => block(part, styleOf(node)));
      case 'figure':
        return chapter.image ? [figure(chapter.image, node, slot)] : [];
      case 'cover':
        return source.cover ? [figure(source.cover, node, slot)] : [];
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

  const assembled = fillLayout(template.plan, source.chapters, fill, wechat ? 'section' : 'article');
  const checked = parseFragment(serializeOuter(assembled));
  const mapped = descendants(checked).filter((node) => attribute(node, SOURCE) !== undefined);
  if (mapped.length !== source.blocks.length || new Set(mapped.map((node) => attribute(node, SOURCE))).size !== mapped.length) {
    throw new Error('原稿与成稿的内容块数量不一致');
  }
  for (const node of mapped) {
    const index = Number(attribute(node, SOURCE));
    if (JSON.stringify(compareContent(node)) !== JSON.stringify(compareContent(source.blocks[index]))) {
      throw new Error('成稿与原稿的文字、链接、图片、代码或表格不一致（原稿第 ' + (index + 1) + ' 块）');
    }
  }
  for (const node of descendants(checked)) node.attrs = node.attrs.filter(({ name }) => name !== SOURCE && name !== CAPTION);
  const html = serializeOuter(elements(checked)[0]);
  const errors = validateArticle(html, platform);
  if (errors.length) throw new Error(errors.join('\n'));
  return { html, title: textOf(source.title), blocks: mapped.length };
}
