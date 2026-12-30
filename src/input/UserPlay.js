// Foydalanuvchi chalishi holati: qaysi klavishni kim (klaviatura tugmasi, sichqoncha, dev) bosib turibdi + sustain.
// Ovoz (voice) va vizual (visual) tashqaridan beriladi — DOM/three/Tone'ga bog'liq emas, unit test qilinadi.
// Bitta klavishni ikki manba bosib tursa — nota bitta, oxirgi manba qo'yib yuborganda tugaydi.
//
// Hodisalar (EventTarget, CustomEvent — masalan FPP rejimi obuna bo'ladi):
//   'noteon'  — detail { midi, velocity (0..1), source ('keyboard' | 'mouse' | 'dev'), time (s) }
//   'noteoff' — detail { midi, source, time }
//   'sustain' — detail { down, time }
// Sinxron, ovoz yuklanishini kutmaydi. Faqat haqiqiy noteOn/noteOff'da chiqadi (diapazondan tashqari, takror bosish,
// ikkinchi manba chiqmaydi): noteon — birinchi manba bosganda, noteoff — oxirgi manba qo'yganda (uning manbasi bilan).
// noteoff klavish qo'yilgan paytda chiqadi — sustain ovozni ushlab tursa ham kechiktirilmaydi.
import { inRange, LIVE_VEL } from './keyMap.js';

/** Ichki manba ('key:KeyA', 'mouse', 'dev') → hodisa manbasi */
const sourceKind = (source) => (source.startsWith('key:') ? 'keyboard' : source);

export class UserPlay extends EventTarget {
  /**
   * @param voice { noteOn(midi), noteOff(midi), setSustain(down), allOff() }
   * @param visual { press(midi, now), release(midi, now) }
   * @param now () → soniya (performance.now()/1000 — render loop bilan bir xil soat)
   */
  constructor({ voice, visual, now }) {
    super();
    this.voice = voice;
    this.visual = visual;
    this.now = now;
    this.holders = new Map(); // midi → Set(manba); Set tartibida birinchi manba — noteon manbasi
    this.sustain = false;
  }

  /** Bosilgan klavishlar (o'sish tartibida) */
  get held() {
    return [...this.holders.keys()].sort((a, b) => a - b);
  }

  /** → true: nota qabul qilindi (21..108 dan tashqarisi chalinmaydi) */
  press(midi, source = 'dev') {
    if (!inRange(midi)) return false;
    const set = this.holders.get(midi);
    if (set) {
      set.add(source); // boshqa manba allaqachon bosib turibdi — qayta urilmaydi
      return true;
    }
    this.holders.set(midi, new Set([source]));
    const time = this.now();
    this.voice.noteOn(midi);
    this.visual.press(midi, time);
    this._note('noteon', midi, source, time);
    return true;
  }

  release(midi, source = 'dev') {
    const set = this.holders.get(midi);
    if (!set || !set.delete(source) || set.size) return;
    this.holders.delete(midi);
    const time = this.now();
    this.voice.noteOff(midi);
    this.visual.release(midi, time);
    this._note('noteoff', midi, source, time);
  }

  setSustain(down) {
    if (down === this.sustain) return;
    this.sustain = down;
    this.voice.setSustain(down);
    this.dispatchEvent(new CustomEvent('sustain', { detail: { down, time: this.now() } }));
  }

  /** blur/fon tab: hamma nota va sustain qo'yib yuboriladi (osilib qolgan nota yo'q) */
  releaseAll() {
    const time = this.now();
    const held = [...this.holders];
    this.holders.clear();
    const sustain = this.sustain;
    this.sustain = false;
    this.voice.allOff();
    for (const [midi, set] of held) {
      this.visual.release(midi, time);
      this._note('noteoff', midi, [...set][0], time);
    }
    if (sustain) this.dispatchEvent(new CustomEvent('sustain', { detail: { down: false, time } }));
  }

  _note(type, midi, source, time) {
    const detail =
      type === 'noteon'
        ? { midi, velocity: LIVE_VEL, source: sourceKind(source), time }
        : { midi, source: sourceKind(source), time };
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
