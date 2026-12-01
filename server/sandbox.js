// "Pixel Market": the practice site and REST API that learners' tests run against.
//
// It is served on two ports:
//   SANDBOX_PORT     → the real site
//   SANDBOX_PORT + 1 → the "mutant" site: identical, but with the active lesson's bug injected.
// Runs are serialised, so only one lesson's mutation is active at a time. Because the
// mutant is chosen by port, every client (page, request, page.request, newContext…)
// is covered just by using the configured baseURL.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SANDBOX_DIR = path.join(ROOT, 'sandbox');
const INSPECTOR_AGENT = path.join(ROOT, 'server', 'inspector-agent.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const PRODUCTS = [
  { id: 1, name: 'Mechanical Keyboard', price: 89, inStock: true },
  { id: 2, name: 'Wireless Mouse', price: 29, inStock: true },
  { id: 3, name: 'USB-C Cable', price: 9, inStock: true },
  { id: 4, name: '4K Monitor', price: 329, inStock: false },
  { id: 5, name: 'Noise-cancelling Headphones', price: 199, inStock: true },
  { id: 6, name: 'Laptop Stand', price: 39, inStock: false },
];

const USERS = [
  { id: 1, name: 'Ada Lovelace', role: 'Engineer' },
  { id: 2, name: 'Alan Turing', role: 'Researcher' },
  { id: 3, name: 'Katherine Johnson', role: 'Mathematician' },
];

const SHIPPING = { standard: 0, express: 15 };
const EXPRESS_SHIP_MS = 2000;
const SESSION_COOKIE = 'pm_session';

/** token -> { email, name, orders: Map<id, order>, nextId } — each login gets its own data. */
const sessions = new Map();

// ───────────────────────────── helpers ─────────────────────────────

function send(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
const json = (res, status, data, extra) => send(res, status, JSON.stringify(data), MIME['.json'], extra);

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100_000) throw new Error('Body too large');
  }
  if (!body) return {};
  return JSON.parse(body);
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sessionFor(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : parseCookies(req.headers.cookie)[SESSION_COOKIE];
  return token ? sessions.get(token) : undefined;
}

function displayName(email) {
  const local = email.split('@')[0];
  return local.charAt(0).toUpperCase() + local.slice(1);
}

function orderView(order, mutation) {
  let status = order.status;
  if (status === 'processing' && order.shipping === 'express' && Date.now() - order.createdMs >= EXPRESS_SHIP_MS
      && mutation?.api !== 'never-ships') {
    status = order.status = 'shipped';
  }
  const { createdMs, ...rest } = order;
  return { ...rest, status };
}

// ───────────────────────────── API ─────────────────────────────

async function handleApi(req, res, url, mutation) {
  const p = url.pathname;
  const m = req.method;
  const api = mutation?.api;

  // Team (public)
  if (p === '/api/users') {
    if (m === 'GET') return json(res, 200, api === 'users' ? USERS.slice(0, 2) : USERS);
    if (m === 'POST') {
      const data = await readJson(req);
      if (!data.name) return json(res, 400, { error: 'name is required' });
      return json(res, api === 'users' ? 200 : 201, { id: USERS.length + 1, name: String(data.name), role: data.role || 'Member' });
    }
    return json(res, 405, { error: 'Method not allowed' });
  }

  // Products (public, read-only)
  if (p === '/api/products' && m === 'GET') {
    let list = PRODUCTS;
    const inStock = url.searchParams.get('inStock');
    const q = url.searchParams.get('q');
    if (inStock === 'true') list = list.filter((x) => x.inStock);
    if (inStock === 'false') list = list.filter((x) => !x.inStock);
    if (q) list = list.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()));
    if (api === 'products-string-price') list = list.map((x) => ({ ...x, price: x.price.toFixed(2) }));
    return json(res, 200, list);
  }

  // Contact form (public)
  if (p === '/api/contact' && m === 'POST') {
    const data = await readJson(req);
    for (const field of ['name', 'email', 'topic', 'message']) {
      if (!data[field]) return json(res, 400, { error: `${field} is required` });
    }
    return json(res, 201, { id: 'MSG-' + crypto.randomInt(1000, 9999), received: true });
  }

  // Auth
  if (p === '/api/login' && m === 'POST') {
    const { email, password } = await readJson(req);
    if (typeof email !== 'string' || !email.includes('@') || password !== 'pixel123') {
      return json(res, 401, { error: 'Invalid email or password' });
    }
    const token = crypto.randomUUID();
    const user = { email, name: displayName(email) };
    sessions.set(token, { ...user, orders: new Map(), nextId: 1001 });
    return json(res, 200, { token, user }, {
      'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax`,
    });
  }
  if (p === '/api/logout' && m === 'POST') {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (token) sessions.delete(token);
    res.writeHead(204, { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0` });
    return res.end();
  }

  // Everything below needs a session (cookie or Bearer token)
  let session = sessionFor(req);
  if (!session && api === 'orders-no-auth' && p.startsWith('/api/orders')) {
    session = { email: 'anonymous@pixel.dev', name: 'Anonymous', orders: new Map(), nextId: 1001 };
  }
  if (p === '/api/me' || p.startsWith('/api/orders')) {
    if (!session) return json(res, 401, { error: 'Unauthorized' });
  }

  if (p === '/api/me' && m === 'GET') return json(res, 200, { email: session.email, name: session.name });

  if (p === '/api/orders') {
    if (m === 'GET') {
      let list = [...session.orders.values()].map((o) => orderView(o, mutation));
      const status = url.searchParams.get('status');
      if (status) list = list.filter((o) => o.status === status);
      return json(res, 200, list);
    }
    if (m === 'POST') {
      const data = await readJson(req);
      if (!Array.isArray(data.items) || data.items.length === 0) {
        return json(res, 400, { error: 'items must be a non-empty array' });
      }
      const shipping = data.shipping ?? 'standard';
      if (!(shipping in SHIPPING)) return json(res, 400, { error: 'shipping must be "standard" or "express"' });
      const items = [];
      for (const item of data.items) {
        const product = PRODUCTS.find((x) => x.id === item.productId);
        if (!product) return json(res, 400, { error: `Unknown product ${item.productId}` });
        if (!product.inStock) return json(res, 400, { error: `${product.name} is out of stock` });
        const quantity = item.quantity ?? 1;
        if (!Number.isInteger(quantity) || quantity < 1) return json(res, 400, { error: 'quantity must be a positive integer' });
        items.push({ productId: product.id, name: product.name, price: product.price, quantity });
      }
      const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0) + SHIPPING[shipping];
      const order = {
        id: 'ORD-' + session.nextId++,
        items,
        shipping,
        total,
        status: 'processing',
        createdAt: new Date().toISOString(),
        createdMs: Date.now(),
      };
      session.orders.set(order.id, order);
      return json(res, 201, orderView(order, mutation));
    }
    return json(res, 405, { error: 'Method not allowed' });
  }

  const match = p.match(/^\/api\/orders\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    const order = session.orders.get(id);
    if (!order) return json(res, 404, { error: 'Order not found' });
    if (m === 'GET') return json(res, 200, orderView(order, mutation));
    if (m === 'PATCH') {
      const data = await readJson(req);
      if (data.status !== 'cancelled') return json(res, 400, { error: 'Only { "status": "cancelled" } is supported' });
      const current = orderView(order, mutation);
      if (current.status === 'shipped') return json(res, 409, { error: 'Shipped orders cannot be cancelled' });
      order.status = 'cancelled';
      return json(res, 200, orderView(order, mutation));
    }
    if (m === 'DELETE') {
      if (api !== 'delete-noop') session.orders.delete(id);
      res.writeHead(204);
      return res.end();
    }
    return json(res, 405, { error: 'Method not allowed' });
  }

  return json(res, 404, { error: 'Not found' });
}

// ───────────────────────────── pages ─────────────────────────────

const PROTECTED_PAGES = new Set(['/orders.html']);
let navHtml = null;

/**
 * @param {() => object | null | undefined} getMutation the mutation to apply to this server's responses
 * @param {{ inspectorAppPort?: number }} [options] when set, pages shown in the app's preview iframe get
 *   the Inspector agent (pick elements, try locators). Tests load pages as documents, so never see it.
 */
export function createSandboxHandler(getMutation, { inspectorAppPort } = {}) {
  return async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const p = url.pathname;
    const mutation = getMutation() || null;

    try {
      if (p === '/') return send(res, 302, '', 'text/plain', { Location: '/welcome.html' });
      if (p.startsWith('/api/')) return await handleApi(req, res, url, mutation);
      if (inspectorAppPort && p === '/__pwa/inspector.js') {
        return send(res, 200, await fs.readFile(INSPECTOR_AGENT), MIME['.js']);
      }

      if (PROTECTED_PAGES.has(p) && !sessionFor(req)) {
        return send(res, 302, '', 'text/plain', { Location: '/login.html?next=' + encodeURIComponent(p) });
      }

      if (p.endsWith('.html') && !p.includes('_')) {
        const file = path.resolve(SANDBOX_DIR, '.' + path.posix.normalize(p));
        if (!file.startsWith(SANDBOX_DIR) || !existsSync(file)) return send(res, 404, 'Not found');
        navHtml ??= await fs.readFile(path.join(SANDBOX_DIR, '_nav.html'), 'utf8');
        // Replacer functions, so "$" in injected code is never treated as a replacement pattern.
        let html = (await fs.readFile(file, 'utf8')).replace('<!--NAV-->', () => navHtml);
        const scripts = [];
        const script = mutation?.pages?.[path.basename(file)];
        if (script) scripts.push(`<script>\n${script}\n</script>`);
        if (inspectorAppPort && req.headers['sec-fetch-dest'] === 'iframe') {
          scripts.push(`<script id="__pwa-inspector" src="/__pwa/inspector.js" data-app-port="${inspectorAppPort}"></script>`);
        }
        if (scripts.length) html = html.replace(/<\/body>\s*<\/html>\s*$/, () => `${scripts.join('\n')}\n</body>\n</html>\n`);
        return send(res, 200, html, MIME['.html']);
      }

      const file = path.resolve(SANDBOX_DIR, '.' + path.posix.normalize(p));
      if (!file.startsWith(SANDBOX_DIR) || path.basename(file).startsWith('_')) return send(res, 404, 'Not found');
      try {
        return send(res, 200, await fs.readFile(file), MIME[path.extname(file)] || 'application/octet-stream');
      } catch {
        return send(res, 404, 'Not found');
      }
    } catch (err) {
      if (err instanceof SyntaxError) return json(res, 400, { error: 'Invalid JSON body' });
      console.error(err);
      return json(res, 500, { error: String(err?.message || err) });
    }
  };
}
