import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WebcastEvent } from 'tiktok-live-connector';
import { normalizeViewerCount, TikTokSource } from '../src/main/tiktok-source.js';

test('normalizeViewerCount: sayi ve sayisal metin kabul edilir', () => {
  assert.equal(normalizeViewerCount(129), 129);
  assert.equal(normalizeViewerCount('129'), 129);
  assert.equal(normalizeViewerCount(' 129 '), 129);
  assert.equal(normalizeViewerCount(129.7), 129);
  assert.equal(normalizeViewerCount({ high: 0, low: 5 }), 5);
});

test('normalizeViewerCount: gecersiz degerler bilinmiyor sayilir', () => {
  for (const value of [null, undefined, '', 'abc', Number.NaN, Number.POSITIVE_INFINITY, -1, '-5', {}, { popularity: '999' }]) {
    assert.equal(normalizeViewerCount(value), null);
  }
});

class FakeTikTokConnection extends EventEmitter {
  constructor(roomInfo) {
    super();
    this.roomInfo = roomInfo;
  }

  async connect() {}

  async disconnect() {}

  async fetchRoomInfo() {
    return this.roomInfo;
  }
}

test('TikTokSource: ROOM_USER olayindaki total sayaci durumu gunceller', async () => {
  const connection = new FakeTikTokConnection({ data: { user_count: '12' } });
  const source = new TikTokSource({ createConnection: () => connection });
  const statuses = [];
  source.on('status', (status) => statuses.push(status));

  await source.start('kanal');
  assert.equal(source.getStatus().viewerCount, 12);

  connection.emit(WebcastEvent.ROOM_USER, { total: '15', totalUser: '330' });
  assert.equal(source.getStatus().viewerCount, 15);

  const emitted = statuses.length;
  connection.emit(WebcastEvent.ROOM_USER, { total: '15', totalUser: '331' });
  assert.equal(statuses.length, emitted);

  await source.stop();
  assert.equal(source.getStatus().status, 'kapali');
  assert.equal(source.getStatus().viewerCount, null);
});

test('TikTokSource: CHAT mesajindaki etiketlenen tam adlar tasinir', async () => {
  const connection = new FakeTikTokConnection(null);
  const source = new TikTokSource({ createConnection: () => connection });
  const comments = [];
  source.on('comment', (comment) => comments.push(comment));

  await source.start('kanal');
  connection.emit(WebcastEvent.CHAT, {
    common: { msgId: '1' },
    user: { uniqueId: 'gonderen', nickname: 'Gönderen' },
    content: '@Ahmet Durak onda çıkmaz',
    atUser: { nickname: 'Ahmet Durak', displayId: 'ahmet_durak' },
    mentionUsers: [{ nickname: 'Zeynep😍Yıldız', displayId: 'zeynep' }],
    mentionUserList: ['ahmet_durak']
  });

  assert.equal(comments.length, 1);
  assert.deepEqual(
    new Set(comments[0].mentions),
    new Set(['Ahmet Durak', 'ahmet_durak', 'Zeynep😍Yıldız', 'zeynep'])
  );

  await source.stop();
});

test('TikTokSource: hediye seslendirme kapaliyken overlay icin hediye gelir', async () => {
  const connection = new FakeTikTokConnection(null);
  const source = new TikTokSource({ createConnection: () => connection });
  const gifts = [];
  const speech = [];
  source.on('gift', event => gifts.push(event));
  source.on('event', event => speech.push(event));
  await source.start('kanal');
  connection.emit(WebcastEvent.GIFT, {
    common: { msgId: 'gift-1' },
    user: { uniqueId: 'u1', nickname: 'İzleyici' },
    giftDetails: { giftType: 1, giftName: 'Rose' }, giftId: 1, repeatCount: 3, repeatEnd: true
  });
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].giftName, 'Rose');
  assert.equal(gifts[0].count, 3);
  assert.equal(gifts[0].giftType, 1);
  assert.equal(speech.length, 0);
  await source.stop();
});

test('TikTokSource: kumule totalUser alani anlik izleyici olarak kullanilmaz', async () => {
  const connection = new FakeTikTokConnection({ data: { user_count: '6' } });
  const source = new TikTokSource({ createConnection: () => connection });

  await source.start('kanal');
  connection.emit(WebcastEvent.ROOM_USER, { total: '6', totalUser: '330' });
  assert.equal(source.getStatus().viewerCount, 6);

  await source.stop();
});

test('TikTokSource: STREAM_END streamEnd olayi yayar ve bekliyor durumuna gecer', async () => {
  const connection = new FakeTikTokConnection(null);
  const source = new TikTokSource({ createConnection: () => connection });
  let streamEnded = false;
  source.on('streamEnd', () => { streamEnded = true; });

  await source.start('kanal');
  assert.equal(source.getStatus().status, 'canli');

  connection.emit(WebcastEvent.STREAM_END);
  assert.equal(streamEnded, true, 'streamEnd olayi yayinmali');
  assert.equal(source.getStatus().status, 'bekliyor');

  await source.stop();
  assert.equal(source.getStatus().status, 'kapali');
});

test('TikTokSource: yeniden denemede eski baglanti kapatilir, hayalet yorum gelmez', async () => {
  const conns = [];
  const source = new TikTokSource({
    createConnection: () => {
      const c = new FakeTikTokConnection(null);
      c.disconnected = false;
      c.disconnect = async () => { c.disconnected = true; };
      conns.push(c);
      return c;
    }
  });
  const comments = [];
  source.on('comment', (c) => comments.push(c));

  await source.start('kanal');
  assert.equal(conns.length, 1);

  // Yayin biter -> kisa bir sure sonra yeniden deneme gelir.
  conns[0].emit(WebcastEvent.STREAM_END);
  await new Promise((resolve) => setTimeout(resolve, 2400));

  assert.equal(conns.length, 2, 'yeniden deneme yeni baglanti kurmali');
  assert.equal(conns[0].disconnected, true, 'eski baglanti kapatilmali');
  assert.equal(conns[0].listenerCount(WebcastEvent.CHAT), 0, 'eski baglantinin dinleyicileri kaldirilmali');

  // Eski (hayalet) socket'ten gelen yorum yutulur.
  conns[0].emit(WebcastEvent.CHAT, { common: { msgId: '999' }, user: { uniqueId: 'u' }, content: 'hayalet yorum' });
  assert.equal(comments.length, 0);

  await source.stop();
  assert.equal(conns[1].disconnected, true);
});

test('TikTokSource: disconnect cozulmezse bile STREAM_END sonrasi yeniden baglanti denenir', async () => {
  const conns = [];
  const source = new TikTokSource({
    createConnection: () => {
      const c = new FakeTikTokConnection(null);
      // Olu/yarim-acik socket: kapanma hic tamamlanmaz.
      c.disconnect = () => new Promise(() => {});
      conns.push(c);
      return c;
    }
  });

  await source.start('kanal');
  assert.equal(conns.length, 1);

  conns[0].emit(WebcastEvent.STREAM_END);
  await new Promise((resolve) => setTimeout(resolve, 2400));

  assert.equal(conns.length, 2, 'asili disconnect yeniden denemeyi kilitlememeli');
  assert.equal(source.getStatus().status, 'canli');

  await source.stop();
});

test('TikTokSource: basarisiz connect sonrasi asili disconnect donguyu durdurmaz', async () => {
  let attempts = 0;
  const source = new TikTokSource({
    createConnection: () => {
      attempts += 1;
      const c = new FakeTikTokConnection(null);
      c.disconnect = () => new Promise(() => {});
      c.connect = async () => { throw new Error('baglanti reddedildi'); };
      return c;
    }
  });

  // Ilk deneme basarisiz olur; hata yakalanip yeniden deneme planlanmali.
  await source.start('kanal');
  assert.equal(attempts, 1);

  await new Promise((resolve) => setTimeout(resolve, 2400));
  assert.ok(attempts >= 2, 'asili disconnect sonraki denemeyi engellememeli');

  await source.stop();
});

test('TikTokSource: sessiz baglanti bekcisi yeniden baglanmayi tetikler', async () => {
  const source = new TikTokSource({
    silenceTimeoutMs: 50,
    viewerFallbackMs: 20,
    createConnection: () => new FakeTikTokConnection(null)
  });
  const logs = [];
  source.on('log', (message) => logs.push(message));

  await source.start('kanal');
  assert.equal(source.getStatus().status, 'canli');
  await new Promise((resolve) => setTimeout(resolve, 120));

  assert.ok(logs.includes('log.connectionSilent'), 'sessiz baglanti logu yayilmali');

  await source.stop();
});

test('TikTokSource: connect asili kalirsa zaman asimi yeniden denemeyi baslatir', async () => {
  let attempts = 0;
  const source = new TikTokSource({
    connectTimeoutMs: 40,
    createConnection: () => {
      attempts += 1;
      const c = new FakeTikTokConnection(null);
      c.connect = () => new Promise(() => {});
      return c;
    }
  });

  await source.start('kanal');
  assert.equal(attempts, 1);
  assert.equal(source.getStatus().status, 'hata', 'zaman asimi hata durumuna gecirmeli');

  await new Promise((resolve) => setTimeout(resolve, 2200));
  assert.ok(attempts >= 2, 'zaman asimi sonrasi yeniden denenmeli');

  await source.stop();
});
