import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const OVERLAY_ITEMS = ['title', 'join', 'timer', 'count', 'participants', 'winners', 'gift'];
/** Native preview must have a normal frame; the browser source stays transparent. */
export function overlayWindowAppearance() {
  return { frame: true, transparent: true, backgroundColor: '#00000000' };
}
export function overlayPreviewUrl(url, editing = false) {
  const preview = new URL(url);
  if (editing) preview.searchParams.set('edit', '1');
  return preview.toString();
}
const defaults = () => ({
  orientation: 'portrait',
  visible: { title: true, join: true, timer: true, count: true, participants: false, winners: true, gift: true },
  positions: {
    portrait: { title: [8, 8], join: [8, 15], timer: [8, 23], count: [8, 30], participants: [8, 37], winners: [8, 60], gift: [10, 72] },
    landscape: { title: [5, 5], join: [5, 15], timer: [5, 25], count: [5, 35], participants: [5, 45], winners: [65, 8], gift: [65, 40] }
  },
  gifts: {},
  tickers: [],
  layouts: { portrait: {}, landscape: {} },
  locked: {}
});

export function normalizeOverlay(raw) {
  const out = defaults();
  if (!raw || typeof raw !== 'object') raw = {};
  if (['portrait', 'landscape'].includes(raw.orientation)) out.orientation = raw.orientation;
  for (const id of OVERLAY_ITEMS) {
    if (typeof raw.visible?.[id] === 'boolean') out.visible[id] = raw.visible[id];
    for (const mode of ['portrait', 'landscape']) {
      const p = raw.positions?.[mode]?.[id];
      if (Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number' && Number.isFinite(n))) {
        out.positions[mode][id] = p.map(n => Math.max(0, Math.min(100, n)));
      }
    }
  }
  if (raw.gifts && typeof raw.gifts === 'object' && !Array.isArray(raw.gifts)) {
    for (const [name, file] of Object.entries(raw.gifts).slice(0, 100)) {
      if (name.length <= 100 && typeof file === 'string' && /^[a-f0-9-]+\.(gif|png|webp)$/i.test(file)) out.gifts[name] = file;
    }
  }
  if (Array.isArray(raw.tickers)) {
    out.tickers = raw.tickers.slice(0, 30).filter(t => t && /^ticker-[a-f0-9-]{36}$/i.test(t.id)).map(t => ({
      id: t.id,
      text: String(t.text ?? '').slice(0, 300),
      giftName: String(t.giftName ?? '').trim().slice(0, 100),
      speed: Math.max(20, Math.min(300, Number(t.speed) || 80)),
      before: !!t.before,
      after: !!t.after,
      beforeAsset: String(t.beforeAsset ?? '').slice(0, 100),
      afterAsset: String(t.afterAsset ?? '').slice(0, 100)
    }));
  }
  for (const id of [...OVERLAY_ITEMS, ...out.tickers.map(t => t.id)]) {
    out.locked[id] = raw.locked?.[id] === true;
    for (const mode of ['portrait', 'landscape']) {
      const base = out.positions[mode][id] ?? [8, 80];
      const layout = raw.layouts?.[mode]?.[id] ?? {};
      const bound = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
      out.layouts[mode][id] = {
        x: bound(layout.x, base[0], -100, 100), y: bound(layout.y, base[1], -100, 100),
        w: bound(layout.w, id.startsWith('ticker-') ? 80 : 40, 2, 200),
        h: bound(layout.h, id.startsWith('ticker-') ? 10 : 10, 2, 200),
        angle: bound(layout.angle, 0, -3600, 3600),
        crop: ['top', 'right', 'bottom', 'left'].reduce((o, key) => {
          o[key] = bound(layout.crop?.[key], 0, 0, 95); return o;
        }, {})
      };
    }
  }
  return out;
}

export class OverlayService {
  constructor({ directory, rendererDir, getGiveaway, port = 18765 }) {
    this.directory = directory;
    this.rendererDir = rendererDir;
    this.getGiveaway = getGiveaway;
    this.port = port;
    this.clients = new Set();
    this.server = null;
    mkdirSync(directory, { recursive: true });
    this.file = path.join(directory, 'overlay.json');
    let saved = {};
    try { saved = JSON.parse(readFileSync(this.file, 'utf8')); } catch { /* first run */ }
    this.token = /^[a-f0-9]{48}$/.test(saved.token) ? saved.token : randomBytes(24).toString('hex');
    this.config = normalizeOverlay(saved.config);
    this.save();
  }
  save() {
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ token: this.token, config: this.config }, null, 2));
    renameSync(tmp, this.file);
  }
  update(value) {
    this.config = normalizeOverlay(value);
    this.save();
    this.broadcast('state', this.snapshot());
    return this.config;
  }
  snapshot() { return { config: this.config, giveaway: this.getGiveaway() }; }
  broadcast(type, data) {
    const message = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients) client.write(message);
  }
  importGift(name, source) {
    name = String(name ?? '').trim().slice(0, 100);
    const ext = path.extname(source).toLowerCase();
    if (!name || !['.gif', '.png', '.webp'].includes(ext)) throw new Error('GIF, PNG veya WebP seçin ve hediye adı girin.');
    if (statSync(source).size > 20 * 1024 * 1024) throw new Error('Görsel 20 MB sınırını aşıyor.');
    const filename = `${randomUUID()}${ext}`;
    copyFileSync(source, path.join(this.directory, filename));
    return this.update({ ...this.config, gifts: { ...this.config.gifts, [name]: filename } });
  }
  async start() {
    if (this.server) return this.url;
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const publicStatic = ['/overlay.js', '/overlay.css', '/overlay-sequence.js'].includes(url.pathname);
      if (req.method !== 'GET' || (!publicStatic && url.searchParams.get('token') !== this.token)) { res.writeHead(404).end(); return; }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (url.pathname === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        this.clients.add(res);
        res.write(`event: state\ndata: ${JSON.stringify(this.snapshot())}\n\n`);
        req.on('close', () => this.clients.delete(res));
        return;
      }
      const files = { '/': ['overlay.html', 'text/html; charset=utf-8'], '/overlay.js': ['overlay.js', 'text/javascript; charset=utf-8'], '/overlay-sequence.js': ['overlay-sequence.js', 'text/javascript; charset=utf-8'], '/overlay.css': ['overlay.css', 'text/css; charset=utf-8'] };
      let file;
      let contentType;
      if (files[url.pathname]) {
        [file, contentType] = files[url.pathname];
        file = path.join(this.rendererDir, file);
      } else if (url.pathname.startsWith('/asset/')) {
        const name = url.pathname.slice(7);
        if (!Object.values(this.config.gifts).includes(name)) { res.writeHead(404).end(); return; }
        file = path.join(this.directory, name);
        contentType = { '.gif': 'image/gif', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(name)];
      }
      if (!file || !existsSync(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'" });
      res.end(readFileSync(file));
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.port, '127.0.0.1', resolve);
    });
    this.server = server;
    this.url = `http://127.0.0.1:${server.address().port}/?token=${this.token}`;
    return this.url;
  }
  close() {
    for (const client of this.clients) client.end();
    this.clients.clear();
    this.server?.close();
    this.server = null;
  }
}
