import { createTranslator, resolveLanguage } from '../shared/i18n.js';
const api = window.api;
const $ = id => document.getElementById(id);
let language = 'tr';
const message = (key, vars) => createTranslator(resolveLanguage(language))(key, vars);
const status = text => { $('overlayStatus').textContent = text; };
async function config() { return (await api.overlayGet()).config; }
async function refresh() {
  const c = await config();
  $('overlayOrientation').value = c.orientation;
  document.querySelectorAll('[data-overlay-item]').forEach(el => { el.checked = c.visible[el.dataset.overlayItem]; });
  const list = $('overlayMappings');
  list.replaceChildren();
  for (const name of Object.keys(c.gifts)) {
    const row = document.createElement('div');
    row.className = 'overlay-row';
    const label = document.createElement('span');
    label.textContent = name;
    const remove = document.createElement('button');
    remove.className = 'ghost';
    remove.textContent = message('overlay.remove');
    remove.addEventListener('click', () => run(async () => {
      const current = await config();
      delete current.gifts[name];
      await api.overlayUpdate(current);
      await refresh();
    }));
    row.append(label, remove);
    list.append(row);
  }
  const tickerList = $('tickerList');
  tickerList.replaceChildren();
  for (const ticker of c.tickers) {
    const card = document.createElement('div');
    card.className = 'ticker-card';
    const line = document.createElement('div');
    line.className = 'overlay-row';
    const text = document.createElement('input');
    text.type = 'text'; text.maxLength = 300; text.value = ticker.text;
    const gift = document.createElement('input');
    gift.type = 'text'; gift.maxLength = 100; gift.value = ticker.giftName;
    gift.placeholder = message('overlay.tickerGift');
    const speed = document.createElement('input');
    speed.type = 'number'; speed.min = 20; speed.max = 300; speed.value = ticker.speed;
    const update = (key, value) => run(async () => {
      const current = await config();
      const target = current.tickers.find(t => t.id === ticker.id);
      if (!target) return;
      target[key] = value;
      await api.overlayUpdate(current);
    });
    text.addEventListener('change', () => update('text', text.value));
    gift.addEventListener('change', () => update('giftName', gift.value));
    speed.addEventListener('change', () => update('speed', Number(speed.value)));
    line.append(text, gift, speed);
    const actions = document.createElement('div');
    actions.className = 'overlay-row';
    const side = (key, assetKey, labelKey) => {
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox'; check.checked = ticker[key];
      check.addEventListener('change', () => update(key, check.checked));
      label.append(check, ` ${message(labelKey)}`);
      const select = document.createElement('select');
      const empty = document.createElement('option');
      empty.value = ''; empty.textContent = message('overlay.noAsset'); select.append(empty);
      for (const name of Object.keys(c.gifts)) {
        const opt = document.createElement('option'); opt.value = name; opt.textContent = name; select.append(opt);
      }
      select.value = ticker[assetKey];
      select.addEventListener('change', () => update(assetKey, select.value));
      return [label, select];
    };
    const play = document.createElement('button');
    play.className = 'ghost'; play.textContent = `▶ ${message('overlay.test')}`;
    play.addEventListener('click', () => run(() => api.overlayTestTicker(ticker.id)));
    const remove = document.createElement('button');
    remove.className = 'ghost'; remove.textContent = message('overlay.remove');
    remove.addEventListener('click', () => run(async () => {
      const current = await config(); current.tickers = current.tickers.filter(t => t.id !== ticker.id);
      await api.overlayUpdate(current); await refresh();
    }));
    actions.append(...side('before', 'beforeAsset', 'overlay.before'), play, ...side('after', 'afterAsset', 'overlay.after'), remove);
    card.append(line, actions); tickerList.append(card);
  }
}
async function run(fn) {
  try { await fn(); } catch (error) { status(`${message('overlay.error')}: ${error.message}`); }
}
$('overlayEdit').addEventListener('click', () => run(() => api.overlayOpen(true)));
$('overlayLive').addEventListener('click', () => run(() => api.overlayOpen(false)));
$('overlayCopy').addEventListener('click', () => run(async () => {
  const url = await api.overlayCopyUrl();
  status(`${message('overlay.copied')} ${url}`);
}));
$('overlayOrientation').addEventListener('change', () => run(async () => {
  const c = await config(); c.orientation = $('overlayOrientation').value; await api.overlayUpdate(c);
}));
document.querySelectorAll('[data-overlay-item]').forEach(el => el.addEventListener('change', () => run(async () => {
  const c = await config(); c.visible[el.dataset.overlayItem] = el.checked; await api.overlayUpdate(c);
})));
$('overlayImport').addEventListener('click', () => run(async () => {
  const name = $('overlayGiftName').value.trim();
  if (!name) { status(message('overlay.enterName')); return; }
  await api.overlayImport(name); await refresh();
}));
$('overlayTest').addEventListener('click', () => run(() => api.overlayTestGift($('overlayGiftName').value.trim())));
$('tickerAdd').addEventListener('click', () => run(async () => {
  const text = $('tickerText').value.trim();
  if (!text) { status(message('overlay.tickerText')); return; }
  const c = await config();
  c.tickers.push({ id: `ticker-${crypto.randomUUID()}`, text, giftName: $('tickerGift').value.trim(), speed: Number($('tickerSpeed').value), before: false, after: false, beforeAsset: '', afterAsset: '' });
  await api.overlayUpdate(c);
  $('tickerText').value = '';
  await refresh();
}));
api.onSettings(settings => { language = settings.uiLanguage || 'tr'; run(refresh); });
api.getSettings().then(settings => { language = settings.uiLanguage || 'tr'; }).then(refresh).catch(error => status(error.message));
