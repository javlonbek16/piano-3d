// Ovoz dvigateli. Tone.js faqat shu modulda. Rejim: 'synth' (skelet) | 'sampler' (Salamander, lokal).
// Sustain (CC64) shu yerda: pedal bosilgan bo'lsa note-off kechiktiriladi (damper ko'tarilgan).
// Barcha vaqtlar — AudioContext soati (rawContext.currentTime) bo'yicha absolyut soniya.
import * as Tone from 'tone';
import { USE_SAMPLES, SAMPLE_BASE_URL, SAMPLE_URLS } from '../config.js';

const noteName = (midi) => Tone.Frequency(midi, 'midi').toNote();

export class AudioEngine {
  constructor({ mode = USE_SAMPLES ? 'sampler' : 'synth' } = {}) {
    this.mode = mode;
    this.instrument = null;
    this.sounding = new Set(); // ovozi chiqib turgan notalar
    this.held = new Set(); // barmoq bosib turgan notalar
    this.pedalDown = false;
  }

  /** Foydalanuvchi bosishidan (gesture) keyin chaqiriladi */
  async load() {
    await Tone.start();
    if (this.instrument) return;
    const reverb = new Tone.Reverb({ decay: 2.4, wet: 0.18 });
    await reverb.ready;
    this.output = new Tone.Volume(-6).connect(reverb);
    reverb.toDestination();
    if (this.mode === 'sampler' && !(await this._loadSampler())) this.mode = 'synth';
    if (this.mode === 'synth') {
      const synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'custom', partials: [1, 0.42, 0.24, 0.12, 0.07, 0.035, 0.02] },
        envelope: { attack: 0.003, decay: 2.6, sustain: 0, release: 0.45, decayCurve: 'exponential' },
        volume: -12,
      });
      synth.maxPolyphony = 64;
      this.instrument = synth.connect(this.output);
    }
  }

  /** Sample'lar lokal bo'lmasa (yoki yuklanmasa) — bitta warning va sintezga qaytish */
  async _loadSampler() {
    try {
      // Vite dev server yo'q faylga index.html (200) qaytaradi — content-type tekshiriladi
      const probe = await fetch(SAMPLE_BASE_URL + SAMPLE_URLS.C4, { method: 'HEAD' });
      if (!probe.ok || !/^audio\//.test(probe.headers.get('content-type') ?? '')) throw new Error('sample topilmadi');
      const sampler = new Tone.Sampler({ urls: SAMPLE_URLS, baseUrl: SAMPLE_BASE_URL, release: 1 });
      await Tone.loaded();
      this.instrument = sampler.connect(this.output);
      return true;
    } catch (err) {
      console.warn(`[audio] Sampler yuklanmadi (${SAMPLE_BASE_URL}): ${err.message} — sintez rejimiga o'tildi`);
      return false;
    }
  }

  /** Hozir chalinayotgan ovozlar soni (QA uchun) */
  get activeVoices() {
    return this.instrument?.activeVoices ?? this.sounding.size;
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

  /** Pauza/stop: hamma ovozni o'chirish va holatni tozalash */
  allOff() {
    this.instrument?.releaseAll(this.context.currentTime);
    this.sounding.clear();
    this.held.clear();
    this.pedalDown = false;
  }
}
