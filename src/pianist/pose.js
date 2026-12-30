// HandMotion natijasi (sof raqamlar) → PianistRig nishonlari (world). Sahna/loader'siz: node testida ham ishlaydi.
// Klavish tegish nuqtasi contact(midi, finger, out) orqali — Pianist uni klavish pivot'idan har kadr oladi,
// shuning uchun bosilgan barmoq uchi klavish bilan birga tushadi.
import { Vector3 } from 'three';

export const WRIST_Z = -0.03; // bilak dam pozasidan 3 sm oldinga: bosh barmoq klavishga yetsin, uzunlari bukiladi
export const WRIST_Y = 0.01; // erkin barmoqlar klavishdan ~1–2.5 sm yuqorida
// Tegish nuqtasi klavish old qirrasidan (m). Bosh barmoq qisqa (rig: dam holatida uchi qolganlardan ~7 sm orqada) —
// u old qirraga yaqinroq bosadi, aks holda har bosh barmoq notasida qo'l 5–6 sm oldinga "sakraydi".
export const CONTACT_BEHIND = { white: 0.035, black: 0.012, thumbWhite: 0.015, thumbBlack: 0.006 };
// Keng oraliqda (oktava) chetki barmoq oq klavish ichida qo'l markaziga qarab ≤ 6 mm suriladi —
// uch baribir klavish yuzasida, lekin qo'l cho'zilishi kamayadi. Qora klavish tor (±5 mm) — surilmaydi (BUG-4). Piano obyekti aylantirilmagan deb olinadi (x = pivot x).
export const STRETCH_FREE = 0.035; // qo'l markazidan shu masofagacha surilmaydi (m)
export const STRETCH_SHIFT = { white: 0.006, black: 0 };

const _cur = new Vector3();
const _prev = new Vector3();

export class PoseDriver {
  /**
   * @param rig PianistRig
   * @param contact (midi, finger 1..5, out Vector3) → out (world, joriy klavish holatida)
   */
  constructor(rig, contact, isBlack = () => false) {
    this.rig = rig;
    this.contact = contact;
    this.isBlack = isBlack;
    this.wrist = [new Vector3(), new Vector3()];
    this.targets = [0, 1].map(() => [0, 1, 2, 3, 4].map(() => ({ weight: 0, prio: 0, target: new Vector3() })));
  }

  /** m — HandMotion.sample() natijasi; ikWeight — oxirida hands_lap ga o'tish (1 → 0) */
  apply(m, ikWeight = 1) {
    const rig = this.rig;
    rig.torso(m.torsoTurn * ikWeight, m.torsoLean * ikWeight);
    if (ikWeight <= 0) return;
    for (let h = 0; h < 2; h++) {
      const hand = m.hands[h];
      rig.wristTarget(h, hand.x, hand.lift, hand.depth, this.wrist[h], WRIST_Y, WRIST_Z);
      const T = this.targets[h];
      for (let f = 0; f < 5; f++) {
        const fo = hand.fingers[f];
        const t = T[f];
        t.weight = fo.midi >= 0 ? fo.weight : 0;
        t.prio = fo.prio;
        if (!t.weight) continue;
        this.contact(fo.midi, f + 1, _cur);
        _cur.y += fo.height;
        _cur.x += this._stretch(hand.x, _cur.x, fo.midi);
        if (fo.prevMidi >= 0 && fo.mix < 1) {
          this.contact(fo.prevMidi, f + 1, _prev);
          _prev.y += fo.prevHeight;
          _prev.x += this._stretch(hand.x, _prev.x, fo.prevMidi);
          _cur.lerp(_prev, 1 - fo.mix);
        }
        t.target.copy(_cur);
      }
      rig.solveArm(h, this.wrist[h], T, ikWeight);
    }
  }

  _stretch(handX, keyX, midi) {
    const d = handX - keyX;
    const ex = Math.abs(d) - STRETCH_FREE;
    if (ex <= 0) return 0;
    return Math.sign(d) * Math.min(ex * 0.5, this.isBlack(midi) ? STRETCH_SHIFT.black : STRETCH_SHIFT.white);
  }
}
