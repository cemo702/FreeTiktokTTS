import { tickerSequence, matchingTickers } from './overlay-sequence.js';
const token = new URLSearchParams(location.search).get('token');
const editing = new URLSearchParams(location.search).get('edit') === '1' && !!window.overlayEditor;
const canvas = document.querySelector('#canvas');
const elements = Object.fromEntries([...document.querySelectorAll('.item')].map(el => [el.dataset.id, el]));
let config;
let giveaway;
let selected = null;
let activeGift = null;
let activeTicker = null;
const giftQueue = [];
const tickerQueue = [];
document.body.classList.toggle('editing', editing);

function setupItem(el) {
  if (!editing) return;
  const lock = document.createElement('button');
  lock.className = 'item-lock'; lock.type = 'button';
  lock.addEventListener('pointerdown', e => e.stopPropagation());
  lock.addEventListener('click', e => {
    e.stopPropagation();
    window.overlayEditor.setLocked(config.orientation, el.dataset.id, !config.locked[el.dataset.id]);
  });
  el.append(lock);
  for (const corner of ['nw', 'ne', 'sw', 'se', 'n', 'e', 's', 'w']) {
    const handle = document.createElement('span');
    handle.className = `handle ${corner}`; handle.dataset.corner = corner; el.append(handle);
  }
  const rotate = document.createElement('span');
  rotate.className = 'rotate'; rotate.textContent = '↻'; el.append(rotate);
  el.addEventListener('pointerdown', startDrag);
}
for (const el of Object.values(elements)) setupItem(el);
canvas.addEventListener('pointerdown', e => { if (e.target === canvas) { selected = null; render(); } });

function syncTickers() {
  const wanted = new Set(config.tickers.map(t => t.id));
  for (const [id, el] of Object.entries(elements)) {
    if (id.startsWith('ticker-') && !wanted.has(id)) { el.remove(); delete elements[id]; }
  }
  for (const t of config.tickers) {
    if (elements[t.id]) continue;
    const el = document.createElement('div'); el.className = 'item ticker'; el.dataset.id = t.id;
    const content = document.createElement('div'); content.className = 'content'; el.append(content);
    canvas.append(el); elements[t.id] = el; setupItem(el);
  }
}
function render() {
  if (!config) return;
  syncTickers();
  for (const [id, el] of Object.entries(elements)) {
    const layout = config.layouts[config.orientation][id];
    if (!layout) continue;
    Object.assign(el.style, { left: `${layout.x}%`, top: `${layout.y}%`, width: `${layout.w}%`, height: `${layout.h}%`, transform: `rotate(${layout.angle}deg)` });
    const crop = layout.crop;
    el.querySelector('.content').style.clipPath = `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`;
    el.hidden = id.startsWith('ticker-') ? (!editing && activeTicker !== id) : (!config.visible[id] || (id === 'gift' && !activeGift && !editing));
    el.classList.toggle('selected', id === selected);
    el.classList.toggle('locked', config.locked[id]);
    const lock = el.querySelector('.item-lock');
    if (lock) { lock.textContent = config.locked[id] ? '🔒' : '🔓'; lock.title = config.locked[id] ? 'Kilidi aç' : 'Konumu kilitle'; }
  }
  const state = giveaway || {};
  const seconds = state.status === 'running' && state.endsAt ? Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000)) : Math.max(0, state.remainingSec || 0);
  elements.title.querySelector('.content').textContent = state.title || 'Çekiliş';
  elements.join.querySelector('.content').textContent = 'Katılmak için “katıl” yaz';
  elements.timer.querySelector('.content').textContent = `⏱ ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  elements.count.querySelector('.content').textContent = `👥 ${state.participantCount || 0} katılımcı`;
  elements.participants.querySelector('.content').textContent = `Katılımcılar\n${(state.participants || []).slice(-10).map(p => p.userName || p.userId || '').join('\n') || '—'}`;
  elements.winners.querySelector('.content').textContent = `🏆 Kazananlar\n${(state.winners || []).map(p => p.userName || p.userId || '').join('\n') || '—'}`;
  if (editing && !activeGift) document.querySelector('#giftText').textContent = '🎁 Hediye animasyonu';
  for (const ticker of config.tickers) {
    if (editing && activeTicker !== ticker.id) elements[ticker.id].querySelector('.content').textContent = ticker.text;
  }
}

function startDrag(e) {
  if (!config || e.button !== 0) return;
  const el = e.currentTarget, id = el.dataset.id;
  selected = id; render();
  if (config.locked[id]) return;
  e.preventDefault(); el.setPointerCapture(e.pointerId);
  const rect = canvas.getBoundingClientRect(), mode = config.orientation;
  const start = structuredClone(config.layouts[mode][id]);
  const x = e.clientX, y = e.clientY;
  const corner = e.target.dataset.corner;
  const rotating = e.target.classList.contains('rotate');
  const bounds = el.getBoundingClientRect();
  const cx = bounds.left + bounds.width / 2, cy = bounds.top + bounds.height / 2;
  const startAngle = Math.atan2(y - cy, x - cx);
  function move(ev) {
    const dx = (ev.clientX - x) / rect.width * 100, dy = (ev.clientY - y) / rect.height * 100;
    const next = structuredClone(start);
    if (rotating) next.angle = start.angle + (Math.atan2(ev.clientY - cy, ev.clientX - cx) - startAngle) * 180 / Math.PI;
    else if (corner && ev.altKey) {
      const horizontal = corner.includes('w') ? 'left' : 'right';
      const vertical = corner.includes('n') ? 'top' : 'bottom';
      if (corner.includes('w') || corner.includes('e')) next.crop[horizontal] = Math.max(0, Math.min(95 - start.crop[horizontal === 'left' ? 'right' : 'left'], start.crop[horizontal] + (corner.includes('w') ? dx : -dx) / start.w * 100));
      if (corner.includes('n') || corner.includes('s')) next.crop[vertical] = Math.max(0, Math.min(95 - start.crop[vertical === 'top' ? 'bottom' : 'top'], start.crop[vertical] + (corner.includes('n') ? dy : -dy) / start.h * 100));
    } else if (corner) {
      const horizontalDelta = corner.includes('w') ? -dx / start.w : corner.includes('e') ? dx / start.w : 0;
      const verticalDelta = corner.includes('n') ? -dy / start.h : corner.includes('s') ? dy / start.h : 0;
      const delta = Math.abs(horizontalDelta) > Math.abs(verticalDelta) ? horizontalDelta : verticalDelta;
      const scale = Math.max(.1, 1 + delta);
      next.w = Math.min(200, Math.max(2, start.w * scale)); next.h = Math.min(200, Math.max(2, start.h * scale));
      if (corner.includes('w')) next.x = start.x + start.w - next.w;
      if (corner.includes('n')) next.y = start.y + start.h - next.h;
    } else { next.x = start.x + dx; next.y = start.y + dy; }
    config.layouts[mode][id] = next; render();
  }
  function finish() {
    el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', finish); el.removeEventListener('pointercancel', finish);
    window.overlayEditor.setLayout(mode, id, config.layouts[mode][id]);
  }
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', finish); el.addEventListener('pointercancel', finish);
}

function playGift() {
  if (activeGift || !giftQueue.length) return;
  activeGift = giftQueue.shift();
  const img = document.querySelector('#giftImage');
  const name = Object.keys(config.gifts).find(k => k.toLocaleLowerCase('tr') === String(activeGift.giftName).toLocaleLowerCase('tr'));
  if (name) img.src = assetUrl(config.gifts[name]); else img.removeAttribute('src');
  document.querySelector('#giftText').textContent = `🎁 ${activeGift.userName}: ${activeGift.giftName} ×${activeGift.count}`;
  elements.gift.classList.remove('active');
  void elements.gift.offsetWidth;
  elements.gift.classList.add('active');
  render();
  setTimeout(() => { activeGift = null; elements.gift.classList.remove('active'); img.removeAttribute('src'); render(); playGift(); }, 5000);
}
function assetUrl(file) { return `/asset/${encodeURIComponent(file)}?token=${encodeURIComponent(token)}&play=${Date.now()}`; }
function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
async function playTicker() {
  if (activeTicker || !tickerQueue.length) return;
  const { rule, event } = tickerQueue.shift();
  if (!elements[rule.id]) { playTicker(); return; }
  activeTicker = rule.id; render();
  const content = elements[rule.id].querySelector('.content');
  async function animation(name) {
    content.replaceChildren();
    const file = config.gifts[name];
    if (file) { const image = document.createElement('img'); image.className = 'ticker-image'; image.src = assetUrl(file); content.append(image); }
    else content.textContent = '🎁';
    await wait(3000);
  }
  for (const step of tickerSequence(rule)) {
    if (step.type === 'animation') { await animation(step.asset); continue; }
    content.replaceChildren();
    const line = document.createElement('span'); line.className = 'ticker-text';
    line.textContent = rule.text.replaceAll('{gönderen}', event.userName || '').replaceAll('{gonderen}', event.userName || '');
    content.append(line);
    const width = content.clientWidth, distance = width + line.scrollWidth;
    const anim = line.animate([{ transform: `translateX(${width}px)` }, { transform: `translateX(-${line.scrollWidth}px)` }], { duration: Math.max(1000, distance / rule.speed * 1000), easing: 'linear' });
    try { await anim.finished; } catch { /* animation interrupted */ }
  }
  content.replaceChildren(); activeTicker = null; render(); playTicker();
}
function enqueueTicker(rule, event) {
  if (tickerQueue.length >= 30) tickerQueue.shift();
  tickerQueue.push({ rule: structuredClone(rule), event }); playTicker();
}
const events = new EventSource(`/events?token=${encodeURIComponent(token)}`);
events.addEventListener('state', e => { const data = JSON.parse(e.data); config = data.config; giveaway = data.giveaway; render(); });
events.addEventListener('gift', e => {
  const event = JSON.parse(e.data);
  const matched = config ? matchingTickers(config.tickers, event.giftName) : [];
  for (const rule of matched) enqueueTicker(rule, event);
  if (!matched.length && config?.visible.gift) { if (giftQueue.length >= 30) giftQueue.shift(); giftQueue.push(event); playGift(); }
});
events.addEventListener('ticker', e => {
  const event = JSON.parse(e.data), rule = config?.tickers.find(t => t.id === event.id);
  if (rule) enqueueTicker(rule, event);
});
setInterval(render, 1000);
