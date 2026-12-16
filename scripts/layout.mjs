import { parseFragment } from 'parse5';
import { attribute, descendants, element, elements, styleOf, textOf } from './html.mjs';

function commonAncestor(first, second) {
  const ancestors = new Set();
  for (let node = first; node; node = node.parentNode) ancestors.add(node);
  for (let node = second; node; node = node.parentNode) {
    if (ancestors.has(node)) return node;
  }
}

export function readLayout(theme, story) {
  const root = elements(parseFragment(theme.article))[0];
  const nodes = descendants(root);
  const find = (tag, value) => {
    const node = nodes.find((child) => child.tagName === tag && textOf(child).trim() === value);
    if (!node) throw new Error(theme.code + ' 的样张缺少排版位置：' + value);
    return node;
  };

  const quoteText = find('p', story.quote);
  let quote = quoteText.parentNode;
  while (quote && quote.tagName !== 'blockquote') quote = quote.parentNode;
  if (!quote) throw new Error(theme.code + ' 的引语缺少 blockquote');
  const title = find('h2', story.title);
  const slots = new Map([
    [title, { kind: 'title' }],
    [find('p', story.intro), { kind: 'intro' }],
    [find('p', story.closing), { kind: 'ending' }],
    [quote, { kind: 'quote', quoteText, byline: find('p', story.source) }],
    ...Object.values(story.metric).map((value, index) => [find('p', value), { kind: 'metric', index }]),
  ]);

  let coverRole;
  story.chapters.forEach((chapter, role) => {
    const heading = find('h3', chapter.title);
    const body = find('p', chapter.text.join(''));
    const caption = find('p', chapter.caption);
    const image = nodes.find((node) => attribute(node, 'alt') === chapter.alt);
    const figure = commonAncestor(caption, image);
    if (!figure || figure === root || descendants(figure).some((child) => child === heading || child === body)) {
      throw new Error(theme.code + ' 的图片和图注结构无法识别');
    }
    slots.set(heading, { kind: 'heading', role });
    slots.set(body, { kind: 'body', role });
    if (nodes.indexOf(figure) < nodes.indexOf(title)) {
      coverRole = role;
      slots.set(figure, { kind: 'cover', image, caption });
    } else {
      slots.set(figure, { kind: 'figure', role, image, caption });
    }
  });

  function annotate(node) {
    const slot = slots.get(node);
    if (slot) {
      return { node, slot, roles: slot.role === undefined ? [] : [slot.role], global: slot.role === undefined };
    }
    if (attribute(node, 'leaf') !== undefined) {
      const label = textOf(node).trim();
      const ordinal = label.match(/^(第\s*)?(0?[1-3])([.．、／\/：:\s]*)([章场站]$)?(.*)$/u);
      const labelRole = story.chapters.findIndex(({ index, context }) => index === label || context === label);
      if (ordinal && (!ordinal[5] || /^[\s\u3000]+$/u.test(ordinal[3]))) {
        const role = Number(ordinal[2]) - 1;
        return { node, slot: { kind: 'ordinal', role, ordinal }, roles: [role], global: false };
      }
      if (labelRole >= 0) {
        return { node, slot: { kind: 'index', role: labelRole }, roles: [labelRole], global: false };
      }
    }
    const children = elements(node).map(annotate).filter(Boolean);
    const substantive = children.filter((plan) => !plan.decoration);
    if (!substantive.length) {
      return node.tagName === 'br' || (children.length && !textOf(node).trim())
        ? { node, decoration: true, roles: [], global: false, children }
        : null;
    }
    // A figure number inside a picture frame should disappear with its picture.
    const frame = substantive.find(({ slot }) => slot?.kind === 'cover' || slot?.kind === 'figure');
    if (frame && substantive.every((part) => part === frame || part.node.tagName === 'p' && !part.slot)) {
      frame.required = true;
    }
    return {
      node, children,
      roles: [...new Set(substantive.flatMap((plan) => plan.roles))],
      global: substantive.some((plan) => plan.global),
    };
  }

  return { plan: annotate(root), coverRole };
}

function singleRole(plan) {
  return !plan.global && plan.roles.length === 1 ? plan.roles[0] : undefined;
}

export function chapterBindings(chapters) {
  return [chapters.slice(0, 1), chapters.slice(1, -1), chapters.length > 1 ? chapters.slice(-1) : []];
}

export function fillLayout(plan, chapters, fill, rootTag) {
  const bindings = chapterBindings(chapters);

  function render(current, chapter, top = false) {
    if (current.slot) return fill(current, chapter);
    const children = [];
    let active = false;
    for (let index = 0; index < current.children.length;) {
      const child = current.children[index];
      if (child.decoration) {
        children.push(...render(child, chapter));
        index++;
        continue;
      }
      const role = chapter ? undefined : singleRole(child);
      let expanded;
      if (role === undefined) {
        expanded = render(child, chapter);
        index++;
      } else {
        let end = index + 1;
        while (end < current.children.length && singleRole(current.children[end]) === role) end++;
        const group = current.children.slice(index, end);
        expanded = bindings[role].flatMap((item) => group.flatMap((part) => render(part, item)));
        index = end;
      }
      if (child.required && !expanded.length) return [];
      active ||= expanded.length > 0;
      children.push(...expanded);
    }
    if (!current.decoration && !active) return [];
    return [element(top ? rootTag : current.node.tagName, {
      style: styleOf(current.node) || undefined,
      leaf: rootTag === 'section' ? attribute(current.node, 'leaf') : undefined,
    }, children)];
  }

  return render(plan, undefined, true)[0];
}

export function restoreSourceOrder(root, sourceIndex) {
  const headingTag = root.tagName === 'article' ? 'h2' : 'h3';
  // Split only where a styled group would otherwise separate neighboring source blocks.
  function fragments(node) {
    const index = sourceIndex(node);
    if (index !== undefined) return [{ first: index, last: index, nodes: [node] }];

    const parts = elements(node).flatMap(fragments);
    // Chapter labels follow the heading, even if a photo was between them in the
    // sample. Keep independent indexes and figure numbers in their own groups.
    const heading = node !== root && parts.find((part) => part.nodes[0].tagName === headingTag);
    const groups = [];
    const leading = [];
    let anchor;
    for (const child of parts) {
      if (child.first === undefined) {
        (anchor?.nodes ?? leading).push(...child.nodes);
      } else {
        if (!heading || child === heading) anchor = child;
        groups.push(child);
      }
    }
    if (!groups.length) return [{ nodes: [node] }];
    (heading || groups[0]).nodes.unshift(...leading);

    groups.sort((a, b) => a.first - b.first);
    const contiguous = [];
    for (const group of groups) {
      const previous = contiguous.at(-1);
      if (previous?.last + 1 === group.first) {
        previous.last = group.last;
        previous.nodes.push(...group.nodes);
      } else {
        contiguous.push(group);
      }
    }
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    return contiguous.map(({ first, last, nodes }) => ({
      first, last, nodes: [element(node.tagName, attrs, nodes)],
    }));
  }

  const [ordered] = fragments(root);
  return ordered.nodes[0];
}
