// Kompyuter klaviaturasi → UserPlay. Sof: hodisa obyekti ({code, repeat, target, ctrlKey…, preventDefault}) qabul qiladi.
// Bosilganda code → midi eslab qolinadi: tugma bosib turilganda oktava o'zgarsa ham aynan o'sha nota tugaydi.
// Uzoq bosish (e.repeat) notani qayta urmaydi (AC-16).
import { KEY_OFFSETS, OCTAVE_DOWN, OCTAVE_UP, SUSTAIN, DEFAULT_BASE, clampBase, noteForCode, isTypingTarget } from './keyMap.js';

const handles = (code) => code in KEY_OFFSETS || code === OCTAVE_DOWN || code === OCTAVE_UP || code === SUSTAIN;
const hasModifier = (e) => e.ctrlKey || e.metaKey || e.altKey;

export class KeyboardInput {
  constructor(play) {
    this.play = play;
    this.base = DEFAULT_BASE;
    this.down = new Map(); // code → midi (bosilgan paytdagi)
    this.sustainDown = false;
  }

  /** Joriy oktava raqami (C4 → 4) */
  get octave() {
    return this.base / 12 - 1;
  }

  keydown(e) {
    if (isTypingTarget(e.target) || hasModifier(e) || !handles(e.code)) return;
    e.preventDefault(); // Space tugmani bosib yubormasin, sahifa aylanmasin
    if (e.repeat || this.down.has(e.code)) return;
    if (e.code === OCTAVE_DOWN || e.code === OCTAVE_UP) {
      this.base = clampBase(this.base + (e.code === OCTAVE_UP ? 12 : -12));
    } else if (e.code === SUSTAIN) {
      this.sustainDown = true;
      this.play.setSustain(true);
    } else {
      const midi = noteForCode(e.code, this.base);
      if (this.play.press(midi, `key:${e.code}`)) this.down.set(e.code, midi);
    }
  }

  // Qo'yib yuborish modifikator/target'dan qat'i nazar — aks holda nota osilib qolishi mumkin
  keyup(e) {
    const typing = isTypingTarget(e.target);
    if (e.code === SUSTAIN && this.sustainDown) {
      this.sustainDown = false;
      this.play.setSustain(false);
      if (!typing) e.preventDefault();
      return;
    }
    if (!this.down.has(e.code)) return;
    this.play.release(this.down.get(e.code), `key:${e.code}`);
    this.down.delete(e.code);
    if (!typing) e.preventDefault();
  }

  /** blur/fon tab: eslab qolingan tugmalar unutiladi (notalarni UserPlay.releaseAll tugatadi) */
  reset() {
    this.down.clear();
    this.sustainDown = false;
  }
}
