// Foydalanuvchi bosgan klavishlar vizuali. Bosish/qo'yish vaqti (render soati, s) eslab qolinadi,
// burchak keyMotion.keyAngleAt bilan hisoblanadi — kuy klavishlari bilan bir xil tushish/ko'tarilish (vel 80).
// apply() har kadrda KeyAnimator.update'dan KEYIN: kuy burchagi va foydalanuvchi burchagidan kattasi olinadi.
import { keyAngleAt, pressTime, RELEASE_TIME } from '../piano/keyMotion.js';
import { LIVE_VEL } from './keyMap.js';

export class LiveKeys {
  constructor() {
    this.keys = new Map(); // midi → [{time, dur, vel}] — oxirgi 2 ta bosish (qayta bosish joriy burchakdan davom etadi)
  }

  press(midi, now) {
    const notes = this.keys.get(midi) ?? [];
    notes.push({ time: now, dur: Infinity, vel: LIVE_VEL });
    if (notes.length > 2) notes.shift();
    this.keys.set(midi, notes);
  }

  release(midi, now) {
    const n = this.keys.get(midi)?.at(-1);
    if (n && n.dur === Infinity) n.dur = Math.max(0, now - n.time);
  }

  /** Foydalanuvchi burchagi (rad, restRotationX'ga nisbatan); kuzatilmayotgan klavish — 0 */
  angle(midi, now) {
    const notes = this.keys.get(midi);
    return notes ? keyAngleAt(notes, now) : 0;
  }

  /** Ko'tarilish animatsiyasi tugagan klavishlar kuzatuvdan chiqariladi */
  _done(notes, now) {
    const n = notes.at(-1);
    return n.time + Math.max(n.dur, pressTime(n.vel)) + RELEASE_TIME <= now;
  }

  apply(piano, now) {
    for (const [midi, notes] of this.keys) {
      if (this._done(notes, now)) {
        this.keys.delete(midi);
        continue;
      }
      const key = piano.getKey(midi);
      if (!key) continue;
      const song = key.pivot.rotation.x - key.restRotationX;
      key.pivot.rotation.x = key.restRotationX + Math.max(song, keyAngleAt(notes, now));
    }
  }
}
