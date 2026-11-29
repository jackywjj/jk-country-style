import { defaultTreeAdapter as tree, html } from 'parse5';

export const attribute = (node, name) => node.attrs?.find((item) => item.name === name)?.value;
export const textOf = (node) => node.nodeName === '#text'
  ? node.value
  : (node.childNodes ?? []).map(textOf).join('');
export const elements = (node) => (node.childNodes ?? []).filter((child) => child.tagName);
export const descendants = (node) => elements(node).flatMap((child) => [child, ...descendants(child)]);
export const textNode = (value) => tree.createTextNode(value);

export function element(tag, attributes = {}, children = []) {
  const attrs = Object.entries(attributes).filter(([, value]) => value !== undefined)
    .map(([name, value]) => ({ name, value }));
  const node = tree.createElement(tag, html.NS.HTML, attrs);
  for (const child of children) tree.appendChild(node, child);
  return node;
}

export function styleOf(node) {
  return attribute(node, 'style') ?? '';
}
