/**
 * Cekilis cekirdegi: "katil" yazan benzersiz kullanicilari toplar, geri sayim
 * tutar ve sure bitince rastgele kazanan(lar) secer.
 *
 * Saf mantik: saat ve rastgelelik disaridan verilebilir (testler beklemeden
 * calisir). Durum userData/giveaway.json dosyasinda kalicidir.
 */
import { EventEmitter } from 'node:events';
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const MIN_DURATION_MIN = 1;
export const MAX_DURATION_MIN = 600; // 10 saat
export const MIN_WINNERS = 1;
export const MAX_WINNERS = 10;
/** Kalan sure bu esikleri gectiginde sesli anons tetiklenir. */
export const COUNTDOWN_MARKS = [60, 30, 10, 5];

/** Turkce karakter ve buyuk/kucuk harf toleransli karsilastirma metni. */
export function normalizeJoinText(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i');
}

/**
 * Yorumda TEK BASINA "katil"/"katıl" geciyor mu?
 * "katılıyorum", "katılmak istiyorum" gibi kelimeler sayilmaz.
 */
export function isJoinComment(text) {
  const tokens = normalizeJoinText(text).match(/[a-zçğıöşü]+/gu) ?? [];
  return tokens.includes('katil');
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function publicPerson(person) {
  return {
    key: person.key,
    userId: person.userId,
    userName: person.userName,
    at: person.at
  };
}

export class Giveaway extends EventEmitter {
  /**
   * @param {{file?: string|null, now?: () => number, randomIntFn?: (min:number,max:number)=>number}} options
   */
  constructor({ file = null, now = () => Date.now(), randomIntFn = randomInt } = {}) {
    super();
    this.file = file;
    this.now = now;
    this.randomIntFn = randomIntFn;
    this.status = 'idle'; // idle | running | finished
    this.title = '';
    this.durationMin = 5;
    this.winnersCount = 1;
    this.startedAt = null;
    this.endsAt = null;
    this.participants = [];
    this.winners = [];
    this.drawnAt = null;
    this.announced = new Set();
    this.#load();
  }

  get isRunning() {
    return this.status === 'running';
  }

  /** Arayuz/TTS icin kalan saniye (yukari yuvarlanir). */
  remainingSec(now = this.now()) {
    if (this.status !== 'running' || !this.endsAt) return 0;
    return Math.max(0, Math.ceil((this.endsAt - now) / 1000));
  }

  /** Ayarlardan gelen yapilandirma; calisirken sure degisikligi aninda uygulanir. */
  configure(next = {}) {
    let changed = false;
    let durationChanged = false;

    if (next.title !== undefined) {
      const title = String(next.title ?? '').trim().slice(0, 80);
      if (title !== this.title) {
        this.title = title;
        changed = true;
      }
    }

    if (next.winnersCount !== undefined) {
      const winners = clampInt(next.winnersCount, MIN_WINNERS, MAX_WINNERS, this.winnersCount);
      if (winners !== this.winnersCount) {
        this.winnersCount = winners;
        changed = true;
      }
    }

    if (next.durationMin !== undefined) {
      const minutes = clampInt(next.durationMin, MIN_DURATION_MIN, MAX_DURATION_MIN, this.durationMin);
      if (minutes !== this.durationMin) {
        this.durationMin = minutes;
        changed = true;
        durationChanged = true;
      }
    }

    if (!changed) return this.snapshot();

    this.#persist();

    if (durationChanged && this.status === 'running' && this.startedAt !== null) {
      const now = this.now();
      // Sure "toplam sure" olarak yorumlanir: bitis = baslangic + yeni sure.
      this.endsAt = this.startedAt + this.durationMin * 60_000;
      this.#rearmMarks(now);
      if (this.endsAt <= now) {
        this.#finish(now);
        return this.snapshot({ full: true });
      }
      this.emit('duration-changed', {
        durationMin: this.durationMin,
        remainingSec: this.remainingSec(now)
      });
    }

    this.#emitChanged();
    return this.snapshot();
  }

  /** Yeni tur baslatir: katilimcilar ve kazananlar sifirlanir. */
  start() {
    const now = this.now();
    this.status = 'running';
    this.startedAt = now;
    this.endsAt = now + this.durationMin * 60_000;
    this.participants = [];
    this.winners = [];
    this.drawnAt = null;
    this.#rearmMarks(now);
    this.#persist();
    const state = this.snapshot({ full: true });
    this.emit('started', state);
    this.#emitChanged();
    return state;
  }

  /** Yalnizca calisirken katilim kabul eder; ayni kullanici bir kez sayilir. */
  join(comment) {
    if (this.status !== 'running') return { accepted: false, reason: 'not-running' };

    const userId = String(comment?.userId ?? '').trim();
    const userName = String(comment?.userName ?? '').trim();
    const key = this.#personKey(userId, userName);
    if (!key) return { accepted: false, reason: 'empty' };
    if (this.participants.some((p) => p.key === key)) {
      return { accepted: false, reason: 'duplicate' };
    }

    const participant = { key, userId, userName: userName || userId || 'anon', at: this.now() };
    this.participants.push(participant);
    this.#persist();
    this.emit('joined', {
      participant: publicPerson(participant),
      count: this.participants.length
    });
    this.#emitChanged();
    return { accepted: true, participant: publicPerson(participant) };
  }

  /** Katilimciyi listeden cikarir (key, userId veya userName ile). */
  removeParticipant(value) {
    const needle = String(value ?? '').trim();
    if (!needle) return false;
    const before = this.participants.length;
    this.participants = this.participants.filter((p) => (
      p.key !== needle && p.userId !== needle && p.userName !== needle
    ));
    if (this.participants.length === before) return false;
    this.#persist();
    this.#emitChanged();
    return true;
  }

  /** Saniyede bir cagrilir: esik anonslari ve sure bitisi. */
  tick(now = this.now()) {
    if (this.status !== 'running' || !this.endsAt) return this.snapshot();

    const remainingMs = this.endsAt - now;
    if (remainingMs <= 0) {
      this.#finish(now);
      return this.snapshot();
    }

    const remainingSec = Math.ceil(remainingMs / 1000);
    let due = null;
    for (const mark of COUNTDOWN_MARKS) {
      if (remainingSec <= mark && !this.announced.has(mark)) {
        this.announced.add(mark);
        // Birden fazla esik atlandiysa en yakin (en kucuk) olani anons et.
        if (due === null || mark < due) due = mark;
      }
    }
    if (due !== null) this.emit('countdown', { seconds: due, remainingSec });
    return this.snapshot();
  }

  /** Suryeyi beklemeden cekimi tamamlar. */
  drawNow() {
    if (this.status !== 'running') return { ok: false, reason: 'not-running' };
    this.#finish(this.now());
    return { ok: true, state: this.snapshot({ full: true }) };
  }

  /** Geri sayimi durdurur; katilimci listesi ekranda kalir. */
  cancel() {
    if (this.status !== 'running') return this.snapshot({ full: true });
    this.status = 'idle';
    this.startedAt = null;
    this.endsAt = null;
    this.announced.clear();
    this.#persist();
    const state = this.snapshot({ full: true });
    this.emit('cancelled', state);
    this.#emitChanged();
    return state;
  }

  /** Her seyi temizler (katilimcilar + kazananlar). */
  reset() {
    this.status = 'idle';
    this.startedAt = null;
    this.endsAt = null;
    this.drawnAt = null;
    this.participants = [];
    this.winners = [];
    this.announced.clear();
    this.#persist();
    const state = this.snapshot({ full: true });
    this.emit('reset', state);
    this.#emitChanged();
    return state;
  }

  /**
   * Uygulama acilisinda cagrilir. Sure uygulama kapaliyken bittiyse cekim
   * simdi yapilir; eski esikler tekrar anons edilmesin diye isaretlenir.
   */
  resume() {
    if (this.status !== 'running') return this.snapshot({ full: true });
    const now = this.now();
    this.#rearmMarks(now);
    if (this.endsAt <= now) this.#finish(now);
    return this.snapshot({ full: true });
  }

  snapshot({ full = false } = {}) {
    const state = {
      status: this.status,
      title: this.title,
      durationMin: this.durationMin,
      winnersCount: this.winnersCount,
      startedAt: this.startedAt,
      endsAt: this.endsAt,
      drawnAt: this.drawnAt,
      remainingSec: this.remainingSec(),
      participantCount: this.participants.length,
      winnerCount: this.winners.length
    };
    if (full) {
      state.participants = this.participants.map(publicPerson);
      state.winners = this.winners.map(publicPerson);
    }
    return state;
  }

  /* ------------------------------ ic isler ------------------------------ */

  #finish(now = this.now()) {
    if (this.status !== 'running') return;
    this.status = 'finished';
    this.drawnAt = now;
    this.winners = this.#draw(this.participants, this.winnersCount, now);
    this.#persist();
    const state = this.snapshot({ full: true });
    this.emit('finished', state);
    this.#emitChanged();
  }

  /** Fisher-Yates: her katilimcinin sansi esit, ayni kisi iki kez kazanamaz. */
  #draw(pool, count, now) {
    const list = [...pool];
    const n = Math.min(clampInt(count, MIN_WINNERS, MAX_WINNERS, 1), list.length);
    for (let i = 0; i < n; i += 1) {
      const raw = Number(this.randomIntFn(i, list.length));
      const j = Number.isFinite(raw) ? Math.min(list.length - 1, Math.max(i, Math.trunc(raw))) : i;
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list.slice(0, n).map((p) => ({
      key: p.key,
      userId: p.userId,
      userName: p.userName,
      at: now
    }));
  }

  /** Baslangicta/sure degisiminde gecmis esikleri "anons edilmis" say. */
  #rearmMarks(now = this.now()) {
    this.announced.clear();
    const remaining = this.remainingSec(now);
    for (const mark of COUNTDOWN_MARKS) {
      if (mark > remaining) this.announced.add(mark);
    }
  }

  #personKey(userId, userName) {
    const id = String(userId ?? '').trim();
    if (id) return `id:${id.toLocaleLowerCase('tr')}`;
    const name = String(userName ?? '').trim();
    return name ? `name:${name.toLocaleLowerCase('tr')}` : '';
  }

  #emitChanged() {
    this.emit('changed', this.snapshot());
  }

  /* --------------------------- kalicilik --------------------------- */

  #load() {
    if (!this.file || !existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'));
      if (!raw || typeof raw !== 'object') return;

      this.title = String(raw.title ?? '').slice(0, 80);
      this.durationMin = clampInt(raw.durationMin, MIN_DURATION_MIN, MAX_DURATION_MIN, 5);
      this.winnersCount = clampInt(raw.winnersCount, MIN_WINNERS, MAX_WINNERS, 1);
      this.participants = this.#sanitizePeople(raw.participants);
      this.winners = this.#sanitizePeople(raw.winners).slice(0, MAX_WINNERS);
      this.drawnAt = Number.isFinite(Number(raw.drawnAt)) ? Number(raw.drawnAt) : null;

      const status = ['idle', 'running', 'finished'].includes(raw.status) ? raw.status : 'idle';
      this.status = status;
      this.startedAt = Number(raw.startedAt) || null;
      this.endsAt = Number(raw.endsAt) || null;
      if (this.status === 'running' && (!this.startedAt || !this.endsAt)) {
        this.status = 'idle';
        this.startedAt = null;
        this.endsAt = null;
      }
    } catch {
      // Bozuk dosya: temiz basla (cekilis uygulamayi kilitlemesin).
    }
  }

  #sanitizePeople(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const userId = String(item.userId ?? '').trim();
      const userName = String(item.userName ?? '').trim();
      const key = String(item.key ?? '').trim() || this.#personKey(userId, userName);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        userId,
        userName: userName || userId || 'anon',
        at: Number(item.at) || 0
      });
    }
    return out;
  }

  #persist() {
    if (!this.file) return;
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      const data = {
        status: this.status,
        title: this.title,
        durationMin: this.durationMin,
        winnersCount: this.winnersCount,
        startedAt: this.startedAt,
        endsAt: this.endsAt,
        drawnAt: this.drawnAt,
        participants: this.participants,
        winners: this.winners
      };
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      renameSync(tmp, this.file); // atomik
    } catch {
      // Yazilamazsa cekilis devam eder; en kotu ihtimalle kalicilik kaybolur.
    }
  }
}

export default Giveaway;
