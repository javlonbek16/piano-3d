// Yagona soat + Song'ni AudioEngine'ga oldindan rejalashtirish.
// getTime() = (ctx.currentTime − outputLatency − startCtxTime) — vizual shu vaqtdan hisoblanadi.
import { SCHEDULE_AHEAD_S, SCHEDULER_INTERVAL_MS, VISUAL_OFFSET_MS } from '../config.js';
import { pedalValueAt } from '../midi/loadSong.js';

// Hodisalar tartibi bir vaqtda: pedal → note-off → note-on
const ORDER = { pedal: 0, off: 1, on: 2 };

export class Player extends EventTarget {
  constructor(song) {
    super();
    this.engine = null;
    this.playing = false;
    this.offset = 0; // pauzadagi qo'shiq vaqti
    this.fromTime = 0; // oxirgi play() boshlangan qo'shiq vaqti (undan oldingi notalar chalinmaydi)
    this.setSong(song);
  }

  /** Kuyni almashtirish: chalinayotgan bo'lsa darhol to'xtaydi (osilgan nota yo'q), vaqt 0:00 ga qaytadi */
  setSong(song) {
    if (this.playing) this._stopAudio();
    this.song = song;
    const ev = [];
    for (const n of song.notes) {
      ev.push({ type: 'on', time: n.time, midi: n.midi, vel: n.vel });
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
    return ctx.currentTime - this.engine.outputLatency - this.startCtxTime + VISUAL_OFFSET_MS / 1000;
  }

  async play() {
    if (this.playing || this._starting) return;
    this._starting = true;
    try {
      await this._start();
    } finally {
      this._starting = false;
    }
  }

  async _start() {
    if (!this.engine) {
      // Tone.js faqat foydalanuvchi bosgandan keyin import qilinadi (autoplay siyosati, konsol ogohlantirishsiz)
      const { AudioEngine } = await import('../audio/AudioEngine.js');
      this.engine = new AudioEngine();
    }
    await this.engine.load();
    this.engine.startSession();
    if (this.offset >= this.duration) this.offset = 0;
    const ctx = this.engine.context;
    this.startCtxTime = ctx.currentTime + 0.12 - this.offset;
    // Davom ettirishda pedal holatini tiklash
    this.engine.setPedal(64, pedalValueAt(this.song.pedals, this.offset), ctx.currentTime);
    this.fromTime = this.offset;
    this.cursor = this.events.findIndex((e) => e.time >= this.offset);
    if (this.cursor < 0) this.cursor = this.events.length;
    this.playing = true;
    this._tick();
    this.timer = setInterval(() => this._tick(), SCHEDULER_INTERVAL_MS);
    this._emit();
  }

  pause() {
    if (!this.playing) return;
    // Audio soati bo'yicha (latency'siz): shu paytgacha eshitilgan notalar resume'da qayta chalinmaydi
    const audioTime = this.engine.context.currentTime - this.startCtxTime;
    this.offset = Math.max(0, Math.min(this.duration, audioTime));
    this._stopAudio();
    this._emit();
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  _stopAudio() {
    clearInterval(this.timer);
    this.playing = false;
    this.engine?.allOff();
  }

  _tick() {
    const ctx = this.engine.context;
    const horizon = ctx.currentTime - this.startCtxTime + SCHEDULE_AHEAD_S; // qo'shiq vaqtida
    const e = this.engine;
    while (this.cursor < this.events.length && this.events[this.cursor].time < horizon) {
      const ev = this.events[this.cursor++];
      const at = Math.max(ctx.currentTime, this.startCtxTime + ev.time);
      if (ev.type === 'on') e.noteOn(ev.midi, ev.vel, at);
      else if (ev.type === 'off') e.noteOff(ev.midi, at);
      else e.setPedal(64, ev.value, at);
    }
    if (ctx.currentTime - this.startCtxTime >= this.duration) {
      this.offset = this.duration;
      this._stopAudio();
      this._emit();
    }
  }

  /** Vizual uchun: chalinmayotganda null (klavish va pedal dam holatida) */
  getVisualTime() {
    return this.playing ? this.getTime() : null;
  }

  _emit() {
    this.dispatchEvent(new Event('statechange'));
  }
}
