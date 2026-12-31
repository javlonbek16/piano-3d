// Ovoz dvigateli. Tone.js faqat shu modulda (kontekst, gesture'da start, sintez rejimi). Rejim: 'synth' (zaxira) | 'sampler' (Salamander, lokal).
// Sustain (CC64) shu yerda: pedal bosilgan bo'lsa note-off kechiktiriladi (damper ko'tarilgan) + simpatik rezonans.
// Barcha vaqtlar — AudioContext soati (rawContext.currentTime) bo'yicha absolyut soniya.
//
// Graf (native Web Audio, config AUDIO_FX):
//   instrumentlar → output (preGain) → bus ─┬─ dry ───────────────────────┬─ post → kompressor → limiter → master (ovoz) → destination
//                         └ rezonans send ─┘└─ reverb send → Convolver ──┘                                        └ analyser (level)
//   (rezonans: output → symSend (pedal bosilganda ochiladi) → Convolver(torlar IR) → bus)
//
// Sessiya: har play() uchun alohida instrument + gate (Gain). Pauza/seek'da gate 15 ms da 0 ga tushadi,
// eski instrument SCHEDULE_AHEAD_MAX_S (eng keng oyna) o'tgach yo'q qilinadi — oldindan rejalangan noteOn'lar eshitilmaydi
// va note-off'i rejalanmagan nota osilib qolmaydi.
import * as Tone from 'tone';
import { USE_SAMPLES, SAMPLE_URLS, SAMPLE_LAYERS, SAMPLE_PRIMARY_LAYER, SCHEDULE_AHEAD_MAX_S, AUDIO_FX } from '../config.js';
import { PianoVoices, toMidi } from './PianoVoices.js';
import { reverbIR, resonanceIR, reverbMix } from './pianoModel.js';

const noteName = (midi) => Tone.Frequency(midi, 'midi').toNote();
const FADE_S = 0.015;
const VOLUME_RAMP_S = 0.03;
const FX_RAMP_S = 0.08;
const dbToGain = (db) => 10 ** (db / 20);
/** Ovoz 0..1 → gain: kvadrat egri (quloqqa tekisroq), 0 — to'liq jim, 1 — oldingi maksimal daraja */
export const volumeGain = (v) => v * v;


export class AudioEngine {
  constructor({ mode = USE_SAMPLES ? 'sampler' : 'synth', fx = AUDIO_FX, layers = SAMPLE_LAYERS } = {}) {
    this.mode = mode;
    this.fx = fx;
    this.layerConfig = layers;
    this.output = null;
    this.instrument = null;
    this.gate = null;
    this.buffers = null; // sampler: bank (birlamchi qatlam yuklangach), har sessiyada qayta ishlatiladi
    this.sounding = new Set(); // ovozi chiqib turgan notalar
    this.held = new Set(); // barmoq bosib turgan notalar
    this.pedalDown = false;
    this.liveSustain = false; // foydalanuvchi chalishi (LiveVoice) pedali — rezonans uchun
    this.volume = 1;
    this.reverbOn = fx.reverb.enabled;
  }

  get context() {
    return Tone.getContext().rawContext;
  }

  _ramp(param, value, time = this.context.currentTime, dur = FX_RAMP_S) {
    param.cancelScheduledValues(time);
    param.setValueAtTime(param.getValueAtTime ? param.getValueAtTime(time) : param.value, time);
    param.linearRampToValueAtTime(value, time + dur);
  }

  /** Ovoz 0..1 — chalish vaqtida darhol (30 ms silliq o'tish, chirsillamasin) */
  setVolume(v) {
    this.volume = v;
    if (!this.master) return;
    this._ramp(this.master.gain, volumeGain(v), this.context.currentTime, VOLUME_RAMP_S);
  }

  /** Zal reverbi yoqish/o'chirish (config'da o'chirilgan bo'lsa — doim o'chiq) */
  setReverb(on) {
    this.reverbOn = !!on && this.fx.reverb.enabled;
    if (!this.dry) return;
    const [d, w] = reverbMix(this.reverbOn, this.fx.reverb.wet);
    this._ramp(this.dry.gain, d);
    this._ramp(this.revSend.gain, w);
  }

  /** Foydalanuvchi bosishidan (gesture) keyin chaqiriladi */
  async load() {
    await Tone.start();
    if (this.output) return;
    this._buildGraph();
    if (this.mode === 'sampler' && !(await this._loadSamples())) this.mode = 'synth';
  }

  _buildGraph() {
    const ctx = this.context;
    const { fx } = this;
    const sr = ctx.sampleRate;
    this.output = ctx.createGain();
    this.output.gain.value = dbToGain(fx.master.preGainDb);
    const bus = ctx.createGain();
    this.output.connect(bus);
    // Simpatik rezonans (pedal bosilganda ochiladi)
    if (fx.sympathetic.enabled) {
      this.symSend = ctx.createGain();
      this.symSend.gain.value = 0;
      const conv = ctx.createConvolver();
      const ir = resonanceIR(sr, fx.sympathetic);
      const buf = ctx.createBuffer(1, ir.length, sr);
      buf.getChannelData(0).set(ir);
      conv.buffer = buf;
      this.output.connect(this.symSend).connect(conv).connect(bus);
    }
    const post = ctx.createGain();
    this.dry = ctx.createGain();
    this.revSend = ctx.createGain();
    bus.connect(this.dry).connect(post);
    if (fx.reverb.enabled) {
      const conv = ctx.createConvolver();
      const [l, r] = reverbIR(sr, fx.reverb);
      const buf = ctx.createBuffer(2, l.length, sr);
      buf.getChannelData(0).set(l);
      buf.getChannelData(1).set(r);
      conv.buffer = buf;
      bus.connect(this.revSend).connect(conv).connect(post);
    }
    const [d, w] = reverbMix(this.reverbOn && fx.reverb.enabled, fx.reverb.wet);
    this.dry.gain.value = d;
    this.revSend.gain.value = w;
    let node = post;
    if (fx.master.enabled) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = fx.master.compThreshold;
      comp.ratio.value = fx.master.compRatio;
      comp.knee.value = 12;
      comp.attack.value = 0.006;
      comp.release.value = 0.2;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = fx.master.limitThreshold;
      lim.ratio.value = 20;
      lim.knee.value = 0;
      lim.attack.value = 0.001;
      lim.release.value = 0.08;
      node = node.connect(comp).connect(lim);
    }
    this.master = ctx.createGain();
    this.master.gain.value = volumeGain(this.volume);
    node.connect(this.master).connect(ctx.destination);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this._levelBuf = new Float32Array(this.analyser.fftSize);
    this.master.connect(this.analyser);
  }

  /**
   * Sample qatlamlari: avval birlamchi (o'rta) qatlam — kutiladi, qolganlari fonda ketma-ket (lazy).
   * Fayllari yo'q qatlam e'tiborsiz (bitta warning). Birlamchi qatlam yuklanmasa — sintezga qaytish.
   */
  async _loadSamples() {
    const layers = this.layerConfig.map((l) => ({ ...l, urls: l.urls ?? SAMPLE_URLS, buffers: null }));
    const sampleMidis = Object.keys(layers[0].urls).map(toMidi).sort((a, b) => a - b);
    const bank = { layers, sampleMidis };
    const primary = Math.min(SAMPLE_PRIMARY_LAYER, layers.length - 1);
    try {
      layers[primary].buffers = await this._loadLayer(layers[primary]);
    } catch (err) {
      console.warn(`[audio] Sampler yuklanmadi (${layers[primary].baseUrl}): ${err.message} — sintez rejimiga o'tildi`);
      return false;
    }
    this.buffers = bank;
    // Qolgan qatlamlar fonda: birlamchiga yaqinlari birinchi
    const rest = layers.map((_, i) => i).filter((i) => i !== primary).sort((a, b) => Math.abs(a - primary) - Math.abs(b - primary));
    this.layersLoading = (async () => {
      for (const i of rest) {
        try {
          layers[i].buffers = await this._loadLayer(layers[i]);
        } catch (err) {
          console.warn(`[audio] velocity qatlami o'tkazib yuborildi (${layers[i].baseUrl}): ${err.message}`);
        }
      }
    })();
    return true;
  }

  async _loadLayer(layer) {
    const entries = Object.entries(layer.urls);
    // Vite dev server yo'q faylga index.html (200) qaytaradi — content-type tekshiriladi
    const probe = await fetch(layer.baseUrl + entries[0][1], { method: 'HEAD' });
    if (!probe.ok || !/^audio\//.test(probe.headers.get('content-type') ?? '')) throw new Error('sample topilmadi');
    const ctx = this.context;
    const decoded = await Promise.all(
      entries.map(async ([name, file]) => {
        const res = await fetch(layer.baseUrl + file);
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        return [toMidi(name), await ctx.decodeAudioData(await res.arrayBuffer())];
      }),
    );
    return new Map(decoded);
  }

  _createInstrument() {
    if (this.mode === 'sampler') return new PianoVoices(this.context, this.buffers, this.fx);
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
    this.gate = this.context.createGain();
    this.gate.connect(this.output);
    this.instrument = this._createInstrument().connect(this.gate);
  }

  /** Hozir chalinayotgan ovozlar soni (QA uchun) */
  get activeVoices() {
    return this.instrument?.activeVoices ?? this.sounding.size;
  }

  /** Chiqish darajasi 0..1 (RMS, QA: pauzadan keyin jimlikni tekshirish) */
  get level() {
    if (!this.analyser) return 0;
    const b = this._levelBuf;
    this.analyser.getFloatTimeDomainData(b);
    let s = 0;
    for (let i = 0; i < b.length; i++) s += b[i] * b[i];
    return Math.sqrt(s / b.length);
  }

  /** Ovoz chiqishidagi kechikish (s) — vizual soatni moslash uchun */
  get outputLatency() {
    const c = this.context;
    return c.outputLatency || c.baseLatency || 0;
  }

  noteOn(midi, vel, time) {
    const sampler = this.mode === 'sampler';
    const note = sampler ? midi : noteName(midi);
    // Sampler qayta urilishni o'zi boshqaradi (eski ovoz tez so'nadi); sintezda — avval release
    if (!sampler && this.sounding.has(midi)) this.instrument.triggerRelease(note, time);
    this.instrument.triggerAttack(note, time + 0.001, vel);
    this.sounding.add(midi);
    this.held.add(midi);
  }

  noteOff(midi, time) {
    this.held.delete(midi);
    if (this.pedalDown) return; // sustain: damper ko'tarilgan
    this._release(midi, time);
  }

  setPedal(cc, value, time) {
    if (cc !== 64) return; // faqat sustain
    const down = value >= 64;
    if (down === this.pedalDown) return;
    this.pedalDown = down;
    this._resonance(time);
    if (!down) {
      for (const midi of [...this.sounding]) if (!this.held.has(midi)) this._release(midi, time);
    }
  }

  /** LiveVoice (foydalanuvchi chalishi) sustain'i — faqat rezonans uchun; damper mantiqi LiveVoice'da */
  setLiveSustain(down) {
    this.liveSustain = !!down;
    this._resonance(this.context.currentTime);
  }

  /** Simpatik rezonans: pedal bosilganda torlar ochiq — send yumshoq ochiladi/yopiladi */
  _resonance(time) {
    if (!this.symSend) return;
    const open = this.pedalDown || this.liveSustain;
    const t = Math.max(time ?? 0, this.context.currentTime);
    this._ramp(this.symSend.gain, open ? this.fx.sympathetic.gain : 0, t, open ? 0.05 : 0.25);
  }

  _release(midi, time) {
    if (!this.sounding.has(midi)) return;
    this.instrument.triggerRelease(this.mode === 'sampler' ? midi : noteName(midi), time);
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
    this._resonance(this.context.currentTime);
    if (!instrument) return;
    const now = this.context.currentTime;
    gate.gain.cancelScheduledValues(now);
    gate.gain.setValueAtTime(gate.gain.value, now);
    gate.gain.linearRampToValueAtTime(0, now + FADE_S);
    setTimeout(() => {
      instrument.dispose();
      gate.disconnect();
    }, (SCHEDULE_AHEAD_MAX_S + 0.25) * 1000);
  }
}
