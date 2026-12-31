// Sample'li pianino instrumenti (Tone.Sampler o'rniga): har nota uchun o'z zanjiri
//   AudioBufferSource (eng yaqin sample, playbackRate bilan balandlik) → lowpass (velocity/registr) → gain → StereoPanner → out
// Interfeys Tone instrumentiga mos (AudioEngine va LiveVoice uchun): triggerAttack, triggerRelease, connect, dispose, activeVoices.
// Demper: qo'yib yuborilganda registrga bog'liq so'nish, E6+ da demper yo'q; qayta urilishda eski ovoz tez so'nadi.
import { AUDIO_FX } from '../config.js';
import { cutoffHz, velocityGain, damperReleaseS, panFor, layerIndex, nearestSample } from './pianoModel.js';

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'C#4' | 'Db4' | 'Ds4' | 60 → midi */
export function toMidi(note) {
  if (typeof note === 'number') return note;
  const m = /^([A-G])(#|s|b)?(-?\d+)$/.exec(note);
  if (!m) throw new Error(`nota nomi noto'g'ri: ${note}`);
  const acc = m[2] === 'b' ? -1 : m[2] ? 1 : 0;
  return NOTE[m[1]] + acc + (Number(m[3]) + 1) * 12;
}

/** Qatlamning o'rta velocity'si (pastki chegara — oldingi qatlamning maxVel'i) */
const layerCenter = (layers, i) => ((i ? layers[i - 1].maxVel : 0) + layers[i].maxVel) / 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export class PianoVoices {
  /**
   * @param ctx AudioContext
   * @param bank { layers: [{ maxVel, buffers: Map<midi, AudioBuffer> | null }], sampleMidis: number[] }
   */
  constructor(ctx, bank, fx = AUDIO_FX) {
    this.ctx = ctx;
    this.bank = bank;
    this.fx = fx;
    this.out = ctx.createGain();
    this.byMidi = new Map(); // midi → oxirgi ovoz (qayta urilishda so'ndiriladi)
    this.all = new Set();
  }

  get activeVoices() {
    return this.all.size;
  }

  connect(dest) {
    this.out.connect(dest);
    return this;
  }

  triggerAttack(note, time, vel = 0.7) {
    const midi = toMidi(note);
    const { ctx, fx, bank } = this;
    const t = Math.max(time, ctx.currentTime);
    const old = this.byMidi.get(midi);
    if (old) this._fade(old, t, fx.damper.retriggerS);
    if (this.all.size >= fx.maxVoices) this._steal(t);

    const li = layerIndex(vel, bank.layers, (i) => !!bank.layers[i].buffers);
    if (li < 0) return;
    const sm = nearestSample(midi, bank.sampleMidis);
    const buffer = bank.layers[li].buffers.get(sm);
    if (!buffer) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rate = 2 ** ((midi - sm) / 12);
    src.playbackRate.value = rate;
    let node = src;
    const nodes = [src];
    const vt = fx.velocityTimbre;
    let gain = vel;
    if (vt.enabled) {
      // Ko'p qatlamda tembr/balandlikni sample'ning o'zi beradi — filtr va gain faqat qatlam ichida silliqlaydi
      const multi = bank.layers.length > 1;
      const c = multi ? layerCenter(bank.layers, li) : 0;
      const tv = multi ? clamp(0.75 + (vel - c) * 1.5, 0, 1) : vel;
      gain = multi ? clamp(velocityGain(vel, vt) / velocityGain(c, vt), 0.4, 1.6) : velocityGain(vel, vt);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoffHz(midi, tv, vt);
      f.Q.value = vt.q;
      node.connect(f);
      node = f;
      nodes.push(f);
    }
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    node.connect(amp);
    node = amp;
    nodes.push(amp);
    if (fx.stereo.enabled && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = panFor(midi, fx.stereo);
      node.connect(p);
      node = p;
      nodes.push(p);
    }
    node.connect(this.out);

    const v = { midi, src, amp, nodes, start: t, released: false, stopAt: t + buffer.duration / rate };
    src.onended = () => this._cleanup(v);
    src.start(t);
    this.byMidi.set(midi, v);
    this.all.add(v);
  }

  /** Klavish qo'yildi (pedal yo'q): demper so'ndiradi; demper yo'q registrda tabiiy so'nish davom etadi */
  triggerRelease(note, time) {
    const v = this.byMidi.get(toMidi(note));
    if (!v || v.released) return;
    const rt = damperReleaseS(v.midi, this.fx.damper);
    if (!Number.isFinite(rt)) return;
    this._fade(v, Math.max(time, v.start), rt);
  }

  /** Ovozni rt soniyada (−60 dB) so'ndirish va to'xtatish */
  _fade(v, time, rt) {
    if (v.released && v.fadeEnd <= time + rt) return;
    v.released = true;
    v.fadeEnd = time + rt;
    const g = v.amp.gain;
    g.cancelScheduledValues(time);
    g.setTargetAtTime(0, time, rt / 6.9);
    const stop = Math.min(v.stopAt, time + rt * 1.1);
    try {
      v.src.stop(stop);
    } catch {
      // allaqachon to'xtagan
    }
    v.stopAt = stop;
  }

  /** Ovozlar chegarasi: eng eski qo'yib yuborilgani (yo'q bo'lsa eng eskisi) tez so'ndiriladi */
  _steal(t) {
    let victim = null;
    for (const v of this.all) {
      if (v.stealing) continue;
      if (!victim || (v.released && !victim.released) || (v.released === victim.released && v.start < victim.start)) victim = v;
    }
    if (!victim) return;
    victim.stealing = true;
    this.all.delete(victim);
    victim.released = false;
    this._fade(victim, t, 0.05);
  }

  _cleanup(v) {
    this.all.delete(v);
    if (this.byMidi.get(v.midi) === v) this.byMidi.delete(v.midi);
    for (const n of v.nodes) n.disconnect();
  }

  dispose() {
    for (const v of [...this.all]) {
      try {
        v.src.stop();
      } catch {
        // boshlanmagan/to'xtagan
      }
      this._cleanup(v);
    }
    this.out.disconnect();
  }
}
