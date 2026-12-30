// Ovoz dvigateli. Tone.js faqat shu modulda. Rejim: 'synth' (skelet) | 'sampler' (Salamander, lokal).
// Sustain (CC64) shu yerda: pedal bosilgan bo'lsa note-off kechiktiriladi (damper ko'tarilgan).
// Barcha vaqtlar — AudioContext soati (rawContext.currentTime) bo'yicha absolyut soniya.
//
// Sessiya: har play() uchun alohida instrument + gate (Gain). Pauza/seek'da gate 15 ms da 0 ga tushadi,
// eski instrument SCHEDULE_AHEAD_MAX_S (eng keng oyna) o'tgach yo'q qilinadi — oldindan rejalangan noteOn'lar eshitilmaydi
// va note-off'i rejalanmagan nota osilib qolmaydi.
import * as Tone from 'tone';
import { USE_SAMPLES, SAMPLE_BASE_URL, SAMPLE_URLS, SCHEDULE_AHEAD_MAX_S } from '../config.js';

const noteName = (midi) => Tone.Frequency(midi, 'midi').toNote();
const FADE_S = 0.015;
const VOLUME_RAMP_S = 0.03;
/** Ovoz 0..1 → gain: kvadrat egri (quloqqa tekisroq), 0 — to'liq jim, 1 — oldingi maksimal daraja */
export const volumeGain = (v) => v * v;

export class AudioEngine {
  constructor({ mode = USE_SAMPLES ? 'sampler' : 'synth' } = {}) {
    this.mode = mode;
    this.output = null;
    this.instrument = null;
    this.gate = null;
    this.buffers = null; // sampler: bir marta yuklanadi, har sessiyada qayta ishlatiladi
    this.sounding = new Set(); // ovozi chiqib turgan notalar
    this.held = new Set(); // barmoq bosib turgan notalar
    this.pedalDown = false;
    this.volume = 1;
  }

  /** Ovoz 0..1 — chalish vaqtida darhol (30 ms silliq o'tish, chirsillamasin) */
  setVolume(v) {
    this.volume = v;
    if (!this.master) return;
    const now = this.context.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.getValueAtTime(now), now);
    g.linearRampToValueAtTime(volumeGain(v), now + VOLUME_RAMP_S);
  }

  /** Foydalanuvchi bosishidan (gesture) keyin chaqiriladi */
  async load() {
    await Tone.start();
    if (this.output) return;
    const reverb = new Tone.Reverb({ decay: 2.4, wet: 0.18 });
    await reverb.ready;
    // output → reverb → master (foydalanuvchi ovozi, reverb dumi ham) → destination; meter master'dan keyin
    this.output = new Tone.Volume(-6).connect(reverb);
    this.master = new Tone.Gain(volumeGain(this.volume)).toDestination();
    reverb.connect(this.master);
    this.meter = new Tone.Meter({ normalRange: true, smoothing: 0 });
    this.master.connect(this.meter);
    if (this.mode === 'sampler' && !(await this._loadSamples())) this.mode = 'synth';
  }

  /** Sample'lar lokal bo'lmasa (yoki yuklanmasa) — bitta warning va sintezga qaytish */
  async _loadSamples() {
    try {
      // Vite dev server yo'q faylga index.html (200) qaytaradi — content-type tekshiriladi
      const probe = await fetch(SAMPLE_BASE_URL + SAMPLE_URLS.C4, { method: 'HEAD' });
      if (!probe.ok || !/^audio\//.test(probe.headers.get('content-type') ?? '')) throw new Error('sample topilmadi');
      const buffers = new Tone.ToneAudioBuffers({ urls: SAMPLE_URLS, baseUrl: SAMPLE_BASE_URL });
      await Tone.loaded();
      this.buffers = buffers;
      return true;
    } catch (err) {
      console.warn(`[audio] Sampler yuklanmadi (${SAMPLE_BASE_URL}): ${err.message} — sintez rejimiga o'tildi`);
      return false;
    }
  }

  _createInstrument() {
    if (this.mode === 'sampler') {
      const urls = Object.fromEntries(Object.keys(SAMPLE_URLS).map((n) => [n, this.buffers.get(n)]));
      return new Tone.Sampler({ urls, release: 1 });
    }
    const synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'custom', partials: [1, 0.42, 0.24, 0.12, 0.07, 0.035, 0.02] },
      envelope: { attack: 0.003, decay: 2.6, sustain: 0, release: 0.45, decayCurve: 'exponential' },
      volume: -12,
    });
    synth.maxPolyphony = 64;
    return synth;
  }

  /** Yangi chalish sessiyasi (play'da) */
  startSession() {
    if (this.instrument) this.allOff();
    this.gate = new Tone.Gain(1).connect(this.output);
    this.instrument = this._createInstrument().connect(this.gate);
  }

  /** Hozir chalinayotgan ovozlar soni (QA uchun) */
  get activeVoices() {
    return this.instrument?.activeVoices ?? this.sounding.size;
  }

  /** Chiqish darajasi 0..1 (QA: pauzadan keyin jimlikni tekshirish) */
  get level() {
    return this.meter ? this.meter.getValue() : 0;
  }

  get context() {
    return Tone.getContext().rawContext;
  }

  /** Ovoz chiqishidagi kechikish (s) — vizual soatni moslash uchun */
  get outputLatency() {
    const c = this.context;
    return c.outputLatency || c.baseLatency || 0;
  }

  noteOn(midi, vel, time) {
    const name = noteName(midi);
    if (this.sounding.has(midi)) this.instrument.triggerRelease(name, time); // qayta urilish
    this.instrument.triggerAttack(name, time + 0.001, vel);
    this.sounding.add(midi);
    this.held.add(midi);
  }

  noteOff(midi, time) {
    this.held.delete(midi);
    if (this.pedalDown) return; // sustain: damper ko'tarilgan
    this._release(midi, time);
  }

  setPedal(cc, value, time) {
    if (cc !== 64) return; // skeletda faqat sustain
    const down = value >= 64;
    if (down === this.pedalDown) return;
    this.pedalDown = down;
    if (!down) {
      for (const midi of [...this.sounding]) if (!this.held.has(midi)) this._release(midi, time);
    }
  }

  _release(midi, time) {
    if (!this.sounding.has(midi)) return;
    this.instrument.triggerRelease(noteName(midi), time);
    this.sounding.delete(midi);
  }

  /** Pauza/seek/stop: sessiyani yopish — gate 0 ga, rejalangan hodisalar o'tgach instrument yo'q qilinadi */
  allOff() {
    const { instrument, gate } = this;
    this.instrument = null;
    this.gate = null;
    this.sounding.clear();
    this.held.clear();
    this.pedalDown = false;
    if (!instrument) return;
    const now = this.context.currentTime;
    gate.gain.cancelScheduledValues(now);
    gate.gain.setValueAtTime(gate.gain.getValueAtTime(now), now);
    gate.gain.linearRampToValueAtTime(0, now + FADE_S);
    setTimeout(() => {
      instrument.dispose();
      gate.dispose();
    }, (SCHEDULE_AHEAD_MAX_S + 0.25) * 1000);
  }
}
