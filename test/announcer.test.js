import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Announcer } from '../src/main/announcer.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs = 2_000) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('zaman asimi');
    await sleep(10);
  }
}

function fakeAnnouncer(overrides = {}) {
  const sent = [];
  const calls = { suspend: 0, resume: 0, log: [] };
  const announcer = new Announcer({
    synthesize: async (text) => ({
      pcm: Buffer.alloc(0),
      durationSec: 0,
      sampleRate: 22_050,
      firstMs: 1,
      text
    }),
    send: (payload) => sent.push(payload),
    t: (key, vars) => (vars ? `${key}:${JSON.stringify(vars)}` : key),
    suspend: () => { calls.suspend += 1; },
    resume: () => { calls.resume += 1; },
    log: (err) => calls.log.push(err),
    gapMs: 1,
    ...overrides
  });
  return { announcer, sent, calls };
}

test('announcer: anonslari sirayla calar, pipeline tek kez askiya alinir', async () => {
  const { announcer, sent, calls } = fakeAnnouncer();

  announcer.sayText('birinci');
  announcer.sayText('ikinci');

  await waitFor(() => sent.length === 2 && calls.resume === 1);

  assert.deepEqual(sent.map((p) => p.text), ['birinci', 'ikinci']);
  assert.equal(calls.suspend, 1, 'ilk anonsta askiya alinir');
  assert.equal(calls.resume, 1, 'kuyruk bitince devam eder');
  assert.ok(sent.every((p) => p.announce === true));
  assert.notEqual(sent[0].queueId, sent[1].queueId, 'anons kimlikleri benzersiz');
  assert.equal(announcer.pending, 0);
});

test('announcer: say() i18n anahtarini metne cevirir', async () => {
  const { announcer, sent } = fakeAnnouncer();

  announcer.say('giveaway.tts.countdown', { seconds: 10 });
  await waitFor(() => sent.length === 1);

  assert.equal(sent[0].text, 'giveaway.tts.countdown:{"seconds":10}');
  assert.equal(sent[0].sampleRate, 22_050);
});

test('announcer: bos metin kuyruga girmez', async () => {
  const { announcer, sent, calls } = fakeAnnouncer();

  assert.equal(announcer.sayText('   '), false);
  assert.equal(announcer.sayText(null), false);
  await sleep(30);

  assert.equal(sent.length, 0);
  assert.equal(calls.suspend, 0);
});

test('announcer: sentez hatasi kuyrugu kilitlemez', async () => {
  let fail = true;
  const { announcer, sent, calls } = fakeAnnouncer({
    synthesize: async (text) => {
      if (fail) throw new Error('motor yok');
      return { pcm: Buffer.alloc(0), durationSec: 0, sampleRate: 22_050, firstMs: 1, text };
    }
  });

  announcer.sayText('ilk');
  await waitFor(() => calls.log.length === 1);

  fail = false;
  announcer.sayText('ikinci');
  await waitFor(() => sent.length === 1 && calls.resume === 1);

  assert.equal(calls.log[0].message, 'motor yok');
  assert.equal(sent[0].text, 'ikinci');
});

test('announcer: stop bekleyen anonslari iptal eder ve pipeline i geri birakir', async () => {
  const { announcer, sent, calls } = fakeAnnouncer({
    synthesize: async (text) => {
      await sleep(50);
      return { pcm: Buffer.alloc(0), durationSec: 0, sampleRate: 22_050, firstMs: 1, text };
    }
  });

  announcer.sayText('ilk');
  announcer.sayText('ikinci');
  announcer.stop();
  await sleep(150);

  assert.equal(sent.length, 0, 'stop sonrasi anons calinmaz');
  assert.equal(calls.resume, 1, 'askiya alinan hat geri birakilir');
  assert.equal(announcer.pending, 0);
});
