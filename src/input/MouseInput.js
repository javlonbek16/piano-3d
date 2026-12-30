// Sichqoncha/sensor → UserPlay. Sof: klavish tanlash (pick) va kamera boshqaruvi (setOrbit) tashqaridan beriladi.
// Bosilgan holda boshqa klavishga sudrash — eskisi tugaydi, yangisi chalinadi (glissando);
// klavishdan chiqib ketish — nota tugaydi; qo'yib yuborish/bekor qilish/canvas'dan chiqish — bosish tugaydi.
const SOURCE = 'mouse';

/**
 * OrbitControls uchun setOrbit: bosishda controls.enabled ning oldingi qiymati saqlanadi, qo'yilganda aynan
 * o'shanisi tiklanadi (FPP rejimida false turadi va false qoladi). controls null — hech narsa qilinmaydi.
 */
export function orbitLock(controls) {
  let prev = null;
  return (on) => {
    if (!controls) return;
    if (!on) {
      prev ??= controls.enabled;
      controls.enabled = false; // OrbitControls o'chiq bo'lsa pointerdown'ni e'tiborsiz qoldiradi
    } else if (prev != null) {
      controls.enabled = prev;
      prev = null;
    }
  };
}

export class MouseInput {
  /**
   * @param play UserPlay
   * @param pick (clientX, clientY) → midi | null
   * @param setOrbit (enabled) → void — klavish bosilganda kamera aylanmasin
   */
  constructor(play, { pick, setOrbit }) {
    this.play = play;
    this.pick = pick;
    this.setOrbit = setOrbit;
    this.pointerId = null; // faol bosish (null — bosilmagan)
    this.midi = null; // hozir shu bosish chalayotgan klavish
  }

  /** → true: klavishga tegdi (kamera o'chirildi) */
  down(e) {
    if (e.button !== 0 || this.pointerId != null) return false;
    const midi = this.pick(e.clientX, e.clientY);
    if (midi == null) return false;
    this.pointerId = e.pointerId;
    this.setOrbit(false);
    this._set(midi);
    return true;
  }

  move(e) {
    if (this.pointerId == null || e.pointerId !== this.pointerId) return;
    this._set(this.pick(e.clientX, e.clientY));
  }

  /** pointerup / pointercancel */
  up(e) {
    if (this.pointerId == null || e.pointerId !== this.pointerId) return;
    this.end();
  }

  /** Bosishni tugatish (canvas'dan chiqish, blur) */
  end() {
    if (this.pointerId == null) return;
    this._set(null);
    this.pointerId = null;
    this.setOrbit(true);
  }

  _set(midi) {
    if (midi === this.midi) return;
    if (this.midi != null) this.play.release(this.midi, SOURCE);
    this.midi = midi != null && this.play.press(midi, SOURCE) ? midi : null;
  }
}
