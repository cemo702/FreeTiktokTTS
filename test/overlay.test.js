import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeOverlay, OverlayService, overlayPreviewUrl, overlayWindowAppearance } from '../src/main/overlay.js';
import { matchingTickers, tickerSequence } from '../src/renderer/overlay-sequence.js';

test('overlay: kayar yazi animasyon kutulari sira ve secimi belirler', () => {
  for (const [before, after, expected] of [
    [false, false, ['text']], [true, false, ['animation', 'text']],
    [false, true, ['text', 'animation']], [true, true, ['animation', 'text', 'animation']]
  ]) {
    const steps = tickerSequence({ before, after, beforeAsset: 'A', afterAsset: 'B' });
    assert.deepEqual(steps.map(s => s.type), expected);
    if (before) assert.equal(steps[0].asset, 'A');
    if (after) assert.equal(steps.at(-1).asset, 'B');
  }
  const rules = [{ giftName: 'GG' }, { giftName: '' }, { giftName: 'Rose' }];
  assert.deepEqual(matchingTickers(rules, ' gg '), [rules[0]]);
  assert.deepEqual(matchingTickers(rules, ''), []);
});

test('overlay: duzenleme penceresi saydam, yayin baglantisi kontrollerden ayridir', () => {
  const options = overlayWindowAppearance();
  assert.equal(options.frame, true);
  assert.equal(options.transparent, true);
  const source = 'http://127.0.0.1:18765/?token=secret';
  const preview = new URL(overlayPreviewUrl(source, true));
  assert.equal(preview.searchParams.has('preview'), false);
  assert.equal(preview.searchParams.get('edit'), '1');
  assert.equal(new URL(source).searchParams.has('preview'), false);
  assert.equal(new URL(overlayPreviewUrl(source, false)).searchParams.has('edit'), false);
});

test('overlay: yerlesimler sinirlanir, bozuk ogeler varsayilana doner', () => {
  const c = normalizeOverlay({ orientation: 'landscape', positions: { landscape: { title: [-4, 140], timer: ['bad', 1] } }, visible: { gift: false } });
  assert.deepEqual(c.positions.landscape.title, [0, 100]);
  assert.deepEqual(c.positions.landscape.timer, [5, 25]);
  assert.equal(c.visible.gift, false);
  assert.equal(c.orientation, 'landscape');
});

test('overlay: kayar yazi ve kilitli geometri saklanir, hatali degerler sinirlanir', () => {
  const id = 'ticker-12345678-1234-1234-1234-123456789abc';
  const c = normalizeOverlay({
    tickers: [{ id, text: 'Merhaba {gönderen}', giftName: 'GG', speed: 500, before: true, after: true, beforeAsset: 'A', afterAsset: 'B' }],
    locked: { [id]: true },
    layouts: { portrait: { [id]: { x: 99, y: 100, w: 40, h: 12, angle: 45, crop: { left: 10, right: 7 } } } }
  });
  assert.equal(c.tickers[0].speed, 300);
  assert.equal(c.tickers[0].giftName, 'GG');
  assert.equal(c.tickers[0].afterAsset, 'B');
  assert.equal(c.locked[id], true);
  assert.equal(c.layouts.portrait[id].angle, 45);
  assert.equal(c.layouts.portrait[id].crop.left, 10);
  assert.equal(c.layouts.portrait[id].x, 99);
});

test('overlay: ayarlar, token ve gorsel eslestirmesi yeniden yuklenir', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'overlay-test-'));
  try {
    const options = { directory: dir, rendererDir: dir, getGiveaway: () => ({ status: 'running' }) };
    const first = new OverlayService(options);
    const image = path.join(dir, 'input.gif');
    writeFileSync(image, 'GIF89a');
    first.importGift('Rose', image);
    const next = new OverlayService(options);
    assert.equal(next.token, first.token);
    assert.equal(next.config.gifts.Rose, first.config.gifts.Rose);
    assert.equal(next.snapshot().giveaway.status, 'running');
    assert.throws(() => first.importGift('Rose', 'bad.html'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('overlay: dosya yolu gibi guvenilmeyen eslestirmeler reddedilir', () => {
  const c = normalizeOverlay({ gifts: { bad: '../../secret.gif', good: 'a0b1.gif' } });
  assert.deepEqual(c.gifts, { good: 'a0b1.gif' });
});

test('overlay: yerel sunucu token ister ve sadece izinli dosyalari sunar', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'overlay-http-'));
  writeFileSync(path.join(dir, 'overlay.html'), '<p>overlay</p>');
  const service = new OverlayService({ directory: dir, rendererDir: dir, getGiveaway: () => ({}), port: 0 });
  try {
    const url = await service.start();
    assert.equal((await fetch(url)).status, 200);
    assert.equal((await fetch(url.replace(service.token, 'invalid'))).status, 404);
    assert.equal((await fetch(new URL(`/asset/secret.gif?token=${service.token}`, url))).status, 404);
  } finally { service.close(); rmSync(dir, { recursive: true, force: true }); }
});
