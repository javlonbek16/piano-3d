// Yagona soat + Song'ni AudioEngine'ga oldindan rejalashtirish.
// Soat — qo'shiq vaqti ↔ AudioContext vaqti bo'lakli-chiziqli moslik (segs), har bo'lakning o'z tempi bor.
// getTime() = songAt(ctx.currentTime − outputLatency) — vizual shu vaqtdan hisoblanadi.
// Tempo o'zgarishi allaqachon rejalangan oyna (horizon) oxiridan kuchga kiradi: rejalangan notalar
// qayta rejalanmaydi, ovoz kesilmaydi, vizual va audio bir xil moslikdan foydalanadi.
import {
  SCHEDULE_AHEAD_S,
  SCHEDULE_AHEAD_MAX_S,
  SCHEDULE_AHEAD_DECAY,
  SCHEDULER_INTERVAL_MS,
  SCHEDULER_MAX_NOTE_ONS,
  VISUAL_OFFSET_MS,
  AUDIO_FX,
} from '../config.js';
import { createSchedulerTimer } from './schedulerTimer.js';
import { pedalValueAt } from '../midi/loadSong.js';
import { humanizeNotes } from './humanize.js';

// Hodisalar tartibi bir vaqtda: pedal → note-off → note-on
const ORDER = { pedal: 0, off: 1, on: 2 };
export const RATE_MIN = 0.5;
export const RATE_MAX = 2;
const LATE_EPS_S = 0.005; // shundan ko'p kechikib rejalangan hodisa "kech" sanaladi (BUG-1 o'lchovi)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class Player extends EventTarget {
  /** @param opts.humanize — AUDIO_FX.humanize ko'rinishidagi sozlama (testlarda { enabled: false }) */
  constructor(song, { humanize = AUDIO_FX.humanize } = {}) {
    super();
    this.humanize = humanize;
    this.engine = null;
    this.playing = false;
    this.rate = 1; // tempo: 1 = 100 %
    this.volume = 1; // 0..1
    this.reverb = AUDIO_FX.reverb.enabled; // zal reverbi (UI tugmasi)
    this.offset = 0; // pauzadagi qo'shiq vaqti
    this.fromTime = 0; // oxirgi play()/seek boshlangan qo'shiq vaqti (undan oldingi notalar chalinmaydi)
    this.segs = [];
    this.horizon = 0; // shu qo'shiq vaqtigacha hodisalar rejalangan
    this.timing = null;
    // BUG-1: adaptiv oyna (s) — sessiyalar orasida saqlanadi (sekin mashina seek'dan keyin ham sekin)
    this.ahead = SCHEDULE_AHEAD_S;
    this.timer = createSchedulerTimer(() => this._tick(), SCHEDULER_INTERVAL_MS);
    this.setSong(song);
  }

  /** Kuyni almashtirish: chalinayotgan bo'lsa darhol to'xtaydi (osilgan nota yo'q), vaqt 0:00 ga qaytadi */
  setSong(song) {
    if (this.playing) this._stopAudio();
    this.song = song;
    const ev = [];
    // Humanize faqat ovozga: vizual (pianinochi, klavishlar) asl Song vaqtida qoladi — farq ≤10 ms, ko'zga sezilmaydi
    for (const n of humanizeNotes(song, this.humanize)) {
      ev.push({ type: 'on', time: n.time, end: n.time + n.dur, midi: n.midi, vel: n.vel });
      ev.push({ type: 'off', time: n.time + n.dur, midi: n.midi });
    }
    for (const p of song.pedals) ev.push({ type: 'pedal', time: p.time, value: p.value });
    ev.sort((a, b) => a.time - b.time || ORDER[a.type] - ORDER[b.type]);
    this.events = ev;
    this.offset = 0;
    this.fromTime = 0;
    this.cursor = 0;
    this.dispatchEvent(new Event('songchange'));
    this._emit();
  }

  get duration() {
    return this.song.duration;
  }

  /** Qo'shiq vaqti (s), vizual uchun */
  getTime() {
    if (!this.playing) return this.offset;
    const ctx = this.engine.context;
    return this._songAt(ctx.currentTime - this.engine.outputLatency + VISUAL_OFFSET_MS / 1000);
  }

  /** Audio soati bo'yicha (latency'siz) qo'shiq vaqti */
  _audioTime() {
    return this._songAt(this.engine.context.currentTime);
  }

  _songAt(ctxTime) {
    let s = this.segs[0];
    for (const g of this.segs) if (g.ctx <= ctxTime) s = g;
    return s.song + (ctxTime - s.ctx) * s.rate;
  }

  _ctxAt(songTime) {
    let s = this.segs[0];
    for (const g of this.segs) if (g.song <= songTime) s = g;
    return s.ctx + (songTime - s.song) / s.rate;
  }

  async play() {
    if (this.playing || this._starting) return;
    this._starting = true;
    try {
      if (!this.engine) {
        // Tone.js faqat foydalanuvchi bosgandan keyin import qilinadi (autoplay siyosati, konsol ogohlantirishsiz)
        const { AudioEngine } = await import('../audio/AudioEngine.js');
        this.engine = new AudioEngine();
      }
      await this.engine.load();
      this.engine.setVolume(this.volume);
      this.engine.setReverb?.(this.reverb);
      this._begin();
    } finally {
      this._starting = false;
    }
  }

  /** Sinxron boshlash (engine yuklangan): this.offset dan, joriy tempda */
  _begin() {
    this.engine.startSession();
    if (this.offset >= this.duration) this.offset = 0;
    const ctx = this.engine.context;
    this.segs = [{ ctx: ctx.currentTime + 0.12, song: this.offset, rate: this.rate }];
    this.horizon = this.offset;
    // Davom ettirishda pedal holatini tiklash
    this.engine.setPedal(64, pedalValueAt(this.song.pedals, this.offset), ctx.currentTime);
    this.fromTime = this.offset;
    this.carryUntil = -Infinity; // zichlik chegarasi tufayli keyingi tick'ga ko'chirilgan hodisalar chegarasi
    this.cursor = this.events.findIndex((e) => e.time >= this.offset);
    if (this.cursor < 0) this.cursor = this.events.length;
    // dropped — chalinmay o'tkazilgan (tugash vaqti o'tib ketgan) noteOn'lar, capped — limitga urilgan tick'lar
    // aheadMs/aheadMaxMs — adaptiv oyna (joriy/sessiyadagi eng katta)
    this.timing = {
      events: 0, late: 0, lateMaxMs: 0, tickGapMaxMs: 0, dropped: 0, capped: 0,
      aheadMs: this.ahead * 1000, aheadMaxMs: this.ahead * 1000, lastTick: performance.now(),
    };
    this.lastTickCtx = ctx.currentTime;
    this.playing = true;
    this._tick();
    this.timer.start();
    this._emit();
  }

  pause() {
    if (!this.playing) return;
    // Audio soati bo'yicha (latency'siz): shu paytgacha eshitilgan notalar resume'da qayta chalinmaydi
    this.offset = clamp(this._audioTime(), 0, this.duration);
    this._stopAudio();
    this._emit();
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  /** Qo'shiq vaqtiga o'tish. Chalayotgan bo'lsa eski ovozlar o'chadi va shu joydan davom etadi */
  seek(t) {
    const to = clamp(Number(t) || 0, 0, this.duration);
    if (this._starting) {
      this.offset = to; // play() yuklanib bo'lgach shu joydan boshlaydi
      return;
    }
    if (this.playing) {
      this._stopAudio();
      this.offset = to;
      if (to < this.duration) this._begin();
      else this._emit(); // oxiriga sudralsa — to'xtaydi
      return;
    }
    this.offset = to;
    this.fromTime = to;
    this._emit();
  }

  /** Tempo 0.5…2 (nota balandligi o'zgarmaydi — faqat hodisalar vaqti) */
  setRate(rate) {
    const r = clamp(Number(rate) || 1, RATE_MIN, RATE_MAX);
    if (r === this.rate) return;
    this.rate = r;
    if (this.playing) {
      // Yangi bo'lak rejalangan oyna oxiridan: undan oldingi hodisalar eski tempda allaqachon rejalangan
      const h = this.horizon;
      const at = this._ctxAt(h);
      while (this.segs.length > 1 && this.segs[this.segs.length - 1].song >= h) this.segs.pop();
      this.segs.push({ ctx: at, song: h, rate: r });
      // Eski bo'laklar (vizual latency'dan ham o'tib ketgan) tashlanadi
      const old = this.engine.context.currentTime - 1;
      while (this.segs.length > 1 && this.segs[1].ctx <= old) this.segs.shift();
    }
    this._emit();
  }

  /** Ovoz 0…1, chalish vaqtida darhol */
  setVolume(v) {
    this.volume = clamp(Number(v), 0, 1);
    if (Number.isNaN(this.volume)) this.volume = 1;
    this.engine?.setVolume(this.volume);
    this._emit();
  }

  /** Zal reverbi yoqish/o'chirish (engine hali yo'q bo'lsa play'da qo'llanadi) */
  setReverb(on) {
    this.reverb = !!on;
    this.engine?.setReverb?.(this.reverb);
    this._emit();
  }

  _stopAudio() {
    this.timer.stop();
    this.playing = false;
    this.engine?.allOff();
  }

  _tick() {
    if (!this.playing) return; // pauza/seek'dan keyin navbatda qolgan tick
    const ctx = this.engine.context;
    const now = ctx.currentTime;
    const tm = this.timing;
    const wall = performance.now();
    tm.tickGapMaxMs = Math.max(tm.tickGapMaxMs, wall - tm.lastTick);
    tm.lastTick = wall;
    this.horizon = Math.max(this.horizon, this._songAt(now + this.ahead)); // qo'shiq vaqtida
    this._adaptAhead(now);
    const e = this.engine;
    // Zichlik chegarasi: SCHEDULER_MAX_NOTE_ONS dan ortig'i tashlanmaydi — kursor shu yerda qoladi va keyingi
    // tick'da (kechikib, max(now, target) da) chalinadi. Shunday ko'chirilgan noteOn'dan faqat tugash vaqti
    // allaqachon o'tgani tashlanadi (timing.dropped): eshitilmaydigan notani endi chalish ovozni chalkashtiradi,
    // uning off'i baribir o'tadi. Limitga tegmagan kech notalar (sekin kadr) avvalgidek kech chalinadi.
    let ons = 0;
    while (this.cursor < this.events.length && this.events[this.cursor].time < this.horizon) {
      const ev = this.events[this.cursor];
      if (ev.type === 'on' && ons >= SCHEDULER_MAX_NOTE_ONS) {
        tm.capped++;
        this.carryUntil = this.horizon; // shu qo'shiq vaqtigacha qolganlar — ko'chirilgan
        break;
      }
      this.cursor++;
      if (ev.type === 'on' && ev.time < this.carryUntil && this._ctxAt(ev.end) <= now) {
        tm.dropped++;
        continue;
      }
      const target = this._ctxAt(ev.time);
      // BUG-1: scheduler kechiksa (sekin kadr, band main thread) hodisa o'z vaqtidan keyin chalinadi
      tm.events++;
      if (now - target > LATE_EPS_S) {
        tm.late++;
        tm.lateMaxMs = Math.max(tm.lateMaxMs, (now - target) * 1000);
      }
      const at = Math.max(now, target);
      if (ev.type === 'on') {
        e.noteOn(ev.midi, ev.vel, at);
        ons++;
      } else if (ev.type === 'off') e.noteOff(ev.midi, at);
      else e.setPedal(64, ev.value, at);
    }
    if (this._songAt(now) >= this.duration) {
      this.offset = this.duration;
      this._stopAudio();
      this._emit();
      this.dispatchEvent(new Event('ended')); // faqat o'z-o'zidan oxiriga yetganda (pauza/seek'da emas) — avto-keyingi
    }
  }

  /**
   * BUG-1: audio soati bo'yicha tick'lar orasidagi uzilish (sekin kadr main thread'ni band qilsa audio soat
   * baribir yuradi). Keyingi tick'lar uchun oyna ≥ 1.5·uzilish + 50 ms (darhol), uzilish yo'qolsa sekin qisqaradi.
   * Joriy tick'ning horizon'i eski oyna bilan — rejalangan oyna sakramaydi (tempo o'zgarishi bashorat qilinadigan).
   */
  _adaptAhead(now) {
    const gap = Math.max(0, now - this.lastTickCtx);
    this.lastTickCtx = now;
    const need = Math.min(SCHEDULE_AHEAD_MAX_S, 1.5 * gap + 0.05);
    if (need > this.ahead) this.ahead = need;
    else this.ahead = Math.max(SCHEDULE_AHEAD_S, need, this.ahead - SCHEDULE_AHEAD_DECAY * gap);
    const tm = this.timing;
    tm.aheadMs = this.ahead * 1000;
    tm.aheadMaxMs = Math.max(tm.aheadMaxMs, tm.aheadMs);
  }

  /** Vizual uchun: chalinmayotganda null (klavish va pedal dam holatida) */
  getVisualTime() {
    return this.playing ? this.getTime() : null;
  }

  _emit() {
    this.dispatchEvent(new Event('statechange'));
  }
}
