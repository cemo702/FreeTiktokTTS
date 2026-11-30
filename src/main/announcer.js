/**
 * Cekilis anonslari: yorum kuyrugundan bagimsiz calisir.
 *
 * - Anonslar sirayla sentezlenir/oynatilir (ust uste binmez).
 * - Ilk anons baslarken pipeline askiya alinir; kuyruktaki anonslar bitince
 *   pipeline devam eder. Boylece yorum sesi anonsu kesmez.
 * - Anons suresi bilindigi icin sonraki anons/konusma ona gore zamanlanir.
 */
export class Announcer {
  constructor({
    synthesize,
    send,
    t = (key) => key,
    suspend = () => {},
    resume = () => {},
    log = () => {},
    gapMs = 200
  } = {}) {
    this.synthesize = synthesize;
    this.send = send;
    this.t = t;
    this.suspend = suspend;
    this.resume = resume;
    this.log = log;
    this.gapMs = gapMs;
    this.queue = [];
    this.busy = false;
    this.timer = null;
    this.sequence = 0;
    this.stopped = false;
    this.suspended = false;
  }

  /** i18n anahtariyla anons ekler. */
  say(key, vars = null) {
    return this.sayText(this.t(key, vars));
  }

  /** Hazir metni anons kuyruguna ekler. */
  sayText(text) {
    const value = String(text ?? '').trim();
    if (!value || this.stopped) return false;
    this.queue.push(value);
    void this.#drain();
    return true;
  }

  get pending() {
    return this.queue.length + (this.busy ? 1 : 0);
  }

  /** Bekleyen anonslari iptal eder (calisan anonsun bitmesi beklenir). */
  clear() {
    this.queue = [];
  }

  stop() {
    this.stopped = true;
    this.queue = [];
    clearTimeout(this.timer);
    this.timer = null;
    if (this.suspended) {
      this.suspended = false;
      this.resume();
    }
    this.busy = false;
  }

  async #drain() {
    if (this.busy || this.stopped || !this.queue.length) return;
    this.busy = true;

    if (!this.suspended) {
      this.suspended = true;
      this.suspend();
    }

    const text = this.queue.shift();
    try {
      const result = await this.synthesize(text);
      if (this.stopped) return;
      if (!result) throw new Error('anons sentezlenemedi');

      this.sequence += 1;
      this.send({
        queueId: -1000 - this.sequence,
        pcm: result.pcm,
        sampleRate: result.sampleRate ?? 22050,
        durationSec: result.durationSec ?? 0,
        synthFirstMs: result.firstMs,
        announce: true,
        text
      });

      const waitMs = Math.max(120, (Number(result.durationSec) || 0) * 1000) + this.gapMs;
      await this.#sleep(waitMs);
    } catch (err) {
      this.log(err);
      await this.#sleep(100);
    } finally {
      this.busy = false;
      if (this.stopped) return;
      if (this.queue.length) {
        void this.#drain();
      } else if (this.suspended) {
        this.suspended = false;
        this.resume();
      }
    }
  }

  #sleep(ms) {
    return new Promise((resolve) => {
      this.timer = setTimeout(resolve, ms);
      this.timer.unref?.();
    });
  }
}

export default Announcer;
