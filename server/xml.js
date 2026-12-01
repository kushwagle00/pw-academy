// A tiny XML reader for test reports (pytest's JUnit XML and .NET's TRX). It understands
// elements, attributes, text, CDATA and the standard entities, which is all those formats use.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTITIES[e] ?? m;
});

/** Parses XML into { name, attrs, children: (node | string)[] }. */
export function parseXml(xml) {
  const root = { name: '#document', attrs: {}, children: [] };
  const stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.children.push(m[1]);
    else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      const attrs = {};
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decode(a[3] ?? a[4] ?? '');
      const node = { name: m[3], attrs, children: [] };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) {
      top.children.push(decode(m[6]));
    }
  }
  return root;
}

const localName = (n) => n.split(':').pop();

/** Every descendant element with this (namespace-less) name. */
export function findAll(node, name, out = []) {
  for (const c of node?.children || []) {
    if (typeof c === 'string') continue;
    if (localName(c.name) === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}

export function findFirst(node, name) {
  for (const c of node?.children || []) {
    if (typeof c === 'string') continue;
    if (localName(c.name) === name) return c;
    const hit = findFirst(c, name);
    if (hit) return hit;
  }
  return null;
}

/** All the text inside an element. */
export function textOf(node) {
  if (!node) return '';
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}
