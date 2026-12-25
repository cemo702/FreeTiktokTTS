import { EventEmitter } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';

const proto = loader.loadSync(fileURLToPath(new URL('./youtube-chat.proto', import.meta.url)), { enums: String });
const ChatClient = grpc.loadPackageDefinition(proto).youtube.api.v3.V3DataLiveChatMessageService;
const MINUTE = 60_000;

async function list(resource, params, key, signal) {
  const url = new URL(`https://youtube.googleapis.com/youtube/v3/${resource}`);
  url.search = new URLSearchParams(params);
  const res = await fetch(url, {
    headers: { 'x-goog-api-key': key }, redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)])
  });
  const body = await res.json();
  if (res.ok) return body.items ?? [];
  const reason = body.error?.errors?.[0]?.reason;
  if (/quotaExceeded|dailyLimitExceeded/i.test(reason)) throw new Error('quota');
  if (res.status === 429 || /rateLimitExceeded/i.test(reason)) throw new Error('rate');
  if ([400, 401, 403].includes(res.status)) throw new Error('key');
  throw new Error('network');
}

function openChat(key, signal) {
  const client = new ChatClient('youtube.googleapis.com:443', grpc.credentials.createSsl());
  const metadata = new grpc.Metadata();
  metadata.set('x-goog-api-key', key);
  let call;
  signal.addEventListener('abort', () => {
    call?.cancel();
    client.close();
  }, { once: true });
  return async function* (liveChatId, pageToken) {
    call = client.streamList({
      liveChatId, pageToken, part: ['id', 'snippet', 'authorDetails']
    }, metadata, { deadline: Date.now() + 90_000 });
    try { yield* call; }
    finally { call.cancel(); call = null; }
  };
}

// Keep the initial time boundary across history batches and reconnects.
function toComment(item, since, channelId) {
  const { snippet: s, authorDetails: author } = item;
  const user = author?.channelId || s?.authorChannelId;
  if (!item.id || !user || !(Date.parse(s?.publishedAt) >= since)) return;
  let text;
  switch (s.type) {
    case 'TEXT_MESSAGE_EVENT': text = s.displayMessage; break;
    case 'SUPER_CHAT_EVENT': text = s.superChatDetails?.userComment; break;
    case 'MEMBER_MILESTONE_CHAT_EVENT': text = s.memberMilestoneChatDetails?.userComment; break;
  }
  if (!text?.trim()) return;
  return {
    platform: 'youtube', id: `youtube:${item.id}`, userId: `youtube:${user}`,
    userName: (author?.displayName || user).replace(/^@/, ''), text, at: Date.now(),
    isOwner: author?.isChatOwner || user === channelId
  };
}

export class YouTubeSource extends EventEmitter {
  constructor({ request = list, connect = openChat, wait = sleep } = {}) {
    super();
    this.request = request;
    this.connect = connect;
    this.wait = wait;
    this.status = { platform: 'youtube', status: 'kapali' };
  }

  getStatus() { return this.status; }

  #status(status, reason = '') {
    if (this.status.status === status && this.status.reason === reason) return;
    this.status = { platform: 'youtube', status, reason };
    this.emit('status', this.status);
  }

  stop() {
    this.controller?.abort();
    this.controller = null;
    this.#status('kapali');
  }

  start(handle, key) {
    this.stop();
    if (!handle || !key) return;
    this.controller = new AbortController();
    const controller = this.controller;
    const { signal } = controller;
    this.#status('baglaniyor');
    this.#watch(handle, key, signal).catch(() => {
      if (!signal.aborted) this.#status('hata', 'network');
    }).finally(() => controller.abort());
  }

  async #watch(handle, key, signal) {
    const get = async (resource, params) => {
      const items = await this.request(resource, params, key, signal);
      signal.throwIfAborted();
      return items;
    };
    let channel, chatId, token, stream, since;
    let nextSearch = 0;
    let retry = 5_000;
    while (!signal.aborted) {
      let delay = MINUTE;
      try {
        if (!channel) {
          [channel] = await get('channels', { forHandle: handle, part: 'contentDetails' });
          if (!channel?.id) return this.#status('hata', 'channel');
        }
        if (!chatId) {
          // search.list has a separate default limit of 100 calls per day.
          const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
          const entries = uploads ? await get('playlistItems', {
            playlistId: uploads, part: 'contentDetails', maxResults: 15
          }) : [];
          const ids = entries.map(e => e.contentDetails?.videoId).filter(Boolean);
          if (Date.now() >= nextSearch) {
            nextSearch = Date.now() + 20 * MINUTE;
            try {
              const matches = await get('search', {
                channelId: channel.id, type: 'video', eventType: 'live', part: 'snippet'
              });
              for (const match of matches) if (match.id?.videoId) ids.push(match.id.videoId);
            } catch (err) {
              if (err.message !== 'quota' || !uploads) throw err;
              nextSearch = Date.now() + 60 * MINUTE;
            }
          }
          const videos = ids.length ? await get('videos', {
            id: [...new Set(ids)].join(','), part: 'liveStreamingDetails'
          }) : [];
          const live = videos.map(v => v.liveStreamingDetails).filter(v => v?.actualStartTime && !v.actualEndTime);
          chatId = live.find(v => v.activeLiveChatId)?.activeLiveChatId;
          if (!chatId) {
            this.#status('bekliyor', live.length ? 'chat' : '');
            await this.wait(MINUTE, null, { signal });
            continue;
          }
          since = Date.now();
          token = undefined;
          this.#status('baglaniyor');
        }
        stream ??= this.connect(key, signal);
        const started = Date.now();
        let received = false;
        for await (const page of stream(chatId, token)) {
          signal.throwIfAborted();
          const items = page.items ?? [];
          if (page.offlineAt || items.some(i => i.snippet?.type === 'CHAT_ENDED_EVENT')) {
            throw new Error('ended');
          }
          received = true;
          retry = 5_000;
          this.#status('canli');
          token = page.nextPageToken || token;
          for (const item of items) {
            const comment = toComment(item, since, channel.id);
            if (comment && !signal.aborted) this.emit('comment', comment);
          }
        }
        if (!received) throw new Error('network');
        // Resume normal short server streams without a busy loop.
        delay = Math.max(0, 10_000 - (Date.now() - started));
      } catch (err) {
        if (signal.aborted) return;
        const code = err.code;
        if (err.message === 'ended' || code === grpc.status.NOT_FOUND || code === grpc.status.FAILED_PRECONDITION) {
          chatId = null;
          this.#status('bekliyor');
          this.emit('streamEnd');
        } else if (err.message === 'key' || [grpc.status.PERMISSION_DENIED, grpc.status.UNAUTHENTICATED].includes(code)) {
          return this.#status('hata', 'key');
        } else if (err.message === 'quota' || code === grpc.status.RESOURCE_EXHAUSTED || err.message === 'rate') {
          this.#status('hata', 'quota');
          delay = err.message === 'quota' ? 60 * MINUTE : 5 * MINUTE;
        } else {
          if (code === grpc.status.INVALID_ARGUMENT && token) token = undefined;
          this.#status('hata', 'network');
          delay = retry;
          retry = Math.min(retry * 2, MINUTE);
        }
      }
      await this.wait(delay, null, { signal });
    }
  }
}
