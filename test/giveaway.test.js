import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  Giveaway,
  isJoinComment,
  normalizeJoinText,
  MIN_DURATION_MIN,
  MAX_DURATION_MIN
} from '../src/main/giveaway.js';

function tempFile() {
  const dir = mkdtempSync(path.join(tmpdir(), 'giveaway-'));
  return { dir, file: path.join(dir, 'giveaway.json') };
}

test('isJoinComment: yalnizca tek basina katil/katil kabul edilir', () => {
  for (const text of ['katıl', 'katil', 'KATIL', 'Katıl!', ' katıl ', 'katıl katil', 'KATIL.']) {
    assert.equal(isJoinComment(text), true, `kabul edilmeli: ${text}`);
  }
  for (const text of ['katılıyorum', 'katilmak istiyorum', 'katılım', 'katilma', 'ben de', '', null, undefined]) {
    assert.equal(isJoinComment(text), false, `reddedilmeli: ${text}`);
  }
});

test('normalizeJoinText: Turkce karakterler ve buyuk harf esitlenir', () => {
  assert.equal(normalizeJoinText('KATIL'), 'katil');
  assert.equal(normalizeJoinText('Katıl'), 'katil');
  assert.equal(normalizeJoinText('KÂTIL'), 'kâtil');
});

test('start + join: ayni kullanici bir kez sayilir, farkli kullanici eklenir', () => {
  let now = 1_000;
  const g = new Giveaway({ now: () => now });
  g.configure({ durationMin: 5, winnersCount: 2 });
  g.start();

  assert.equal(g.join({ userId: 'u1', userName: 'Ali' }).accepted, true);
  assert.equal(g.join({ userId: 'u1', userName: 'Ali' }).accepted, false);
  assert.equal(g.join({ userId: 'U1', userName: 'Ali' }).accepted, false, 'buyuk/kucuk harf ayni kisi');
  assert.equal(g.join({ userId: 'u2', userName: 'Veli' }).accepted, true);
  assert.equal(g.participants.length, 2);
  assert.equal(g.snapshot().participantCount, 2);
  assert.equal(g.snapshot().participants, undefined, 'kisa durum listeyi tasimaz');
  assert.equal(g.snapshot({ full: true }).participants.length, 2);
});

test('join: userId yoksa kullanici adiyla tekillestirir; cekilis kapaliyken reddeder', () => {
  let now = 1_000;
  const g = new Giveaway({ now: () => now });
  assert.equal(g.join({ userName: 'Ali' }).accepted, false, 'cekilis baslamadan katilim yok');

  g.start();
  assert.equal(g.join({ userName: 'Ali' }).accepted, true);
  assert.equal(g.join({ userName: 'ali' }).accepted, false);
  assert.equal(g.join({}).accepted, false);
});

test('sure degisikligi: kalan = yeni toplam - gecen; gecen sureden kucukse hemen cekilir', () => {
  let now = 0;
  const g = new Giveaway({ now: () => now });
  g.configure({ durationMin: 10 });
  g.start();
  g.join({ userId: 'u1', userName: 'Ali' });

  now = 60_000;
  g.configure({ durationMin: 2 });
  assert.equal(g.status, 'running');
  assert.equal(g.endsAt, 120_000);
  assert.equal(g.remainingSec(), 60);

  now = 120_001;
  g.tick();
  assert.equal(g.status, 'finished');
  assert.equal(g.winners.length, 1);

  // Gecen sure 10 dk; yeni sure 5 dk -> aninda cekim.
  const g2 = new Giveaway({ now: () => now });
  g2.configure({ durationMin: 10 });
  g2.start();
  g2.join({ userId: 'u2', userName: 'Veli' });
  now += 600_000;
  const state = g2.configure({ durationMin: 5 });
  assert.equal(g2.status, 'finished');
  assert.equal(state.winners.length, 1);
});

test('geri sayim esikleri bir kez anons edilir', () => {
  let now = 0;
  const g = new Giveaway({ now: () => now });
  const marks = [];
  g.on('countdown', ({ seconds }) => marks.push(seconds));
  g.configure({ durationMin: 1 });
  g.start();

  now = 0;
  g.tick();
  now = 1_000;
  g.tick();
  assert.deepEqual(marks, [60], '60 saniye esigi bir kez');

  now = 30_500;
  g.tick();
  assert.deepEqual(marks, [60, 30]);

  now = 50_000;
  g.tick();
  now = 50_000;
  g.tick();
  assert.deepEqual(marks, [60, 30, 10], 'ayni esik tekrar edilmez');

  now = 55_000;
  g.tick();
  assert.deepEqual(marks, [60, 30, 10, 5]);
});

test('kazananlar: adet sinirli, tekrarsiz ve esit sans (Fisher-Yates)', () => {
  let now = 0;
  const g = new Giveaway({
    now: () => now,
    randomIntFn: (min) => min // kimlik takasi: sira korunur
  });
  g.configure({ winnersCount: 99 });
  assert.equal(g.winnersCount, 10, 'kazanan sayisi 10 ile sinirli');
  g.configure({ winnersCount: 2 });
  g.start();
  for (let i = 1; i <= 5; i += 1) g.join({ userId: `u${i}`, userName: `Kisi${i}` });

  g.drawNow();
  assert.equal(g.winners.length, 2);
  assert.deepEqual(g.winners.map((w) => w.userName), ['Kisi1', 'Kisi2']);
  assert.equal(new Set(g.winners.map((w) => w.key)).size, 2, 'ayni kisi iki kez kazanamaz');

  const g2 = new Giveaway({ now: () => now });
  g2.configure({ winnersCount: 10 });
  g2.start();
  g2.join({ userId: 'solo', userName: 'Tek' });
  g2.drawNow();
  assert.equal(g2.winners.length, 1, 'katilimcidan fazla kazanan secilmez');
});

test('cancel katilimcilari korur, reset her seyi temizler', () => {
  let now = 0;
  const g = new Giveaway({ now: () => now });
  g.start();
  g.join({ userId: 'u1', userName: 'Ali' });

  g.cancel();
  assert.equal(g.status, 'idle');
  assert.equal(g.participants.length, 1);

  g.reset();
  assert.equal(g.status, 'idle');
  assert.equal(g.participants.length, 0);
  assert.equal(g.winners.length, 0);
});

test('removeParticipant: key, userId veya kullanici adiyla siler', () => {
  let now = 0;
  const g = new Giveaway({ now: () => now });
  g.start();
  g.join({ userId: 'u1', userName: 'Ali' });
  g.join({ userId: 'u2', userName: 'Veli' });

  assert.equal(g.removeParticipant('yok'), false);
  assert.equal(g.removeParticipant('u1'), true);
  assert.equal(g.participants.length, 1);
  assert.equal(g.removeParticipant('Veli'), true);
  assert.equal(g.participants.length, 0);
});

test('kalicilik: durum dosyaya yazilir ve yeniden yuklenir', () => {
  const { dir, file } = tempFile();
  try {
    let now = 5_000;
    const g1 = new Giveaway({ file, now: () => now });
    g1.configure({ title: '1000. abone', durationMin: 3, winnersCount: 2 });
    g1.start();
    g1.join({ userId: 'u1', userName: 'Ali' });
    g1.join({ userId: 'u2', userName: 'Veli' });
    g1.drawNow();
    assert.equal(existsSync(file), true);

    const g2 = new Giveaway({ file, now: () => now });
    assert.equal(g2.status, 'finished');
    assert.equal(g2.title, '1000. abone');
    assert.equal(g2.durationMin, 3);
    assert.equal(g2.winnersCount, 2);
    assert.deepEqual(g2.participants.map((p) => p.userName), ['Ali', 'Veli']);
    assert.deepEqual(g2.winners.map((w) => w.userName).sort(), ['Ali', 'Veli']);
    assert.equal(g2.drawnAt, 5_000);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resume: uygulama kapaliyken sure bittiyse acilista cekim yapilir', () => {
  const { dir, file } = tempFile();
  try {
    let now = 1_000;
    const g1 = new Giveaway({ file, now: () => now });
    g1.configure({ durationMin: 1, winnersCount: 1 });
    g1.start();
    g1.join({ userId: 'u1', userName: 'Ali' });

    // Uygulama kapandi; 61 sn sonra acildi.
    now = 62_000;
    const g2 = new Giveaway({ file, now: () => now });
    assert.equal(g2.status, 'running', 'yukleme durumu korur');
    const state = g2.resume();
    assert.equal(g2.status, 'finished');
    assert.equal(state.winners.length, 1);
    assert.equal(state.winners[0].userName, 'Ali');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('configure: sure 1-600 dk araligina sikistirilir', () => {
  const g = new Giveaway();
  g.configure({ durationMin: 0 });
  assert.equal(g.durationMin, MIN_DURATION_MIN);
  g.configure({ durationMin: 9999 });
  assert.equal(g.durationMin, MAX_DURATION_MIN);
  g.configure({ durationMin: 12.4 });
  assert.equal(g.durationMin, 12);
  g.configure({ winnersCount: 0 });
  assert.equal(g.winnersCount, 1);
});
