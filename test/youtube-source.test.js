import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { YouTubeSource } from '../src/main/youtube-source.js';
import { Pipeline } from '../src/main/pipeline.js';

const channel = { id: 'owner', contentDetails: { relatedPlaylists: { uploads: 'uploads' } } };
const live = { liveStreamingDetails: { actualStartTime: '2026-01-01', activeLiveChatId: 'chat' } };
const message = (id, text, time = Date.now()) => ({
  id, authorDetails: { channelId: 'abc', displayName: '@Ali' },
  snippet: { type: 'TEXT_MESSAGE_EVENT', displayMessage: text, publishedAt: new Date(time).toISOString() }
});
const responses = {
  channels: [channel], playlistItems: [], search: [{ id: { videoId: 'video' } }], videos: [live]
};
const request = async resource => responses[resource];
const hold = () => new Promise(() => {});

test('YouTube: OFF or no key makes no requests, stop ignores pending responses', async () => {
  const calls = [];
  const source = new YouTubeSource({ request: async (name, args, key, signal) => {
    calls.push({ name, args, signal });
    return [channel];
  } });
  source.start('@gamejam_702', '');
  assert.equal(calls.length, 0);
  source.start('@gamejam_702', 'test');
  source.stop();
  await setImmediate();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args.forHandle, '@gamejam_702');
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(source.getStatus().status, 'kapali');
});

test('YouTube: offline -> live via uploads without repeating search; end returns to waiting', async () => {
  const calls = [], delays = [], statuses = [];
  let ended = 0;
  const source = new YouTubeSource({
    request: async resource => {
      calls.push(resource);
      if (resource === 'search') return [];
      if (resource === 'playlistItems') return delays.length ? [{ contentDetails: { videoId: 'video' } }] : [];
      return responses[resource];
    },
    connect: () => async function* () { yield {}; yield { offlineAt: '2026-01-01' }; },
    wait: async delay => { delays.push(delay); if (delays.length > 1) await hold(); }
  });
  source.on('status', e => statuses.push(e.status));
  source.on('streamEnd', () => ended++);
  source.start('@gamejam_702', 'test');
  await setImmediate();
  assert.deepEqual(calls, ['channels', 'playlistItems', 'search', 'playlistItems', 'videos']);
  assert.deepEqual(statuses.slice(-4), ['bekliyor', 'baglaniyor', 'canli', 'bekliyor']);
  assert.deepEqual(delays, [60_000, 60_000]);
  assert.equal(ended, 1);
  source.stop();
});

test('YouTube: skip history across batches, resume by token and deduplicate through shared pipeline', async () => {
  const calls = [], queued = [], skipped = [];
  const pipeline = new Pipeline({ getSettings: () => ({ ignoreOwn: true, userCooldownSec: 0 }) });
  pipeline.on('comment-queued', row => queued.push(row));
  pipeline.on('comment-skipped', row => skipped.push(row));
  pipeline.ingest({ platform: 'tiktok', id: '1', userId: 'abc', text: 'merhaba' });
  const source = new YouTubeSource({
    request,
    connect: () => async function* (id, token) {
      calls.push([id, token]);
      if (!token) {
        yield { nextPageToken: 'first', items: [message('old', 'eski yorum', 100)] };
        yield { nextPageToken: 'second', items: [message('older', 'eski yorum', 200), message('1', 'merhaba')] };
        throw new Error('test disconnect');
      }
      const owner = message('2', 'kendi yorumum');
      owner.authorDetails.isChatOwner = true;
      yield { nextPageToken: 'third', items: [message('1', 'merhaba'), owner, message('3', 'Привет'), message('4', 'hello everyone')] };
    },
    wait: async () => { if (calls.length > 1) await hold(); }
  });
  source.on('comment', c => pipeline.ingest(c));
  source.start('@gamejam_702', 'test');
  await setImmediate();
  assert.deepEqual(calls, [['chat', undefined], ['chat', 'second']]);
  assert.deepEqual(queued.map(c => c.id), ['1', 'youtube:1', 'youtube:4']);
  assert.equal(queued[1].userId, 'youtube:abc');
  assert.equal(queued[1].userName, 'Ali');
  assert.equal(queued[2].lang, 'en');
  assert.deepEqual(skipped.map(c => c.id), ['youtube:2', 'youtube:3']);
  source.stop();
});

test('YouTube: API quota backs off and the key stays out of URLs and status events', async t => {
  const delays = [], statuses = [];
  let url, header;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    url = input.href;
    header = options.headers['x-goog-api-key'];
    return Response.json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, { status: 403 });
  });
  const source = new YouTubeSource({ wait: delay => { delays.push(delay); return hold(); } });
  source.on('status', e => statuses.push(e));
  source.start('@gamejam_702', 'test-secret');
  await setImmediate();
  assert.equal(header, 'test-secret');
  assert.ok(!`${url}${JSON.stringify(statuses)}`.includes('test-secret'));
  assert.equal(source.getStatus().reason, 'quota');
  assert.deepEqual(delays, [3_600_000]);
  source.stop();
});

for (const platform of ['tiktok', 'youtube']) {
  test(`Switch ${platform} off while Scroll Lock is active: keep the other queue and resume`, async () => {
    const spoken = [];
    const p = new Pipeline({
      tts: { ready: true, synthesize: async () => ({ pcm: Buffer.alloc(0), durationSec: 0 }) },
      getSettings: () => ({})
    });
    p.on('speech-audio', event => spoken.push(event.platform));
    p.start();
    p.setReadingPaused(true);
    const other = platform === 'youtube' ? 'tiktok' : 'youtube';
    for (const name of [platform, other]) p.ingest({ id: name, userId: name, platform: name, text: 'selam' });
    p.clearPlatform(platform);
    assert.equal(p.queue.length, 1);
    assert.equal(p.readingPaused, true);
    p.setReadingPaused(false);
    await setImmediate();
    assert.deepEqual(spoken, [other]);
    p.pause();
  });
}
