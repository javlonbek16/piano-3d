// PianoModel interfeysi + Song → har kadrda klavish va pedal burchaklari. Audio'ni bilmaydi.
import { keyAngleAt, pedalAmountAt, PEDAL_MAX_ANGLE } from './keyMotion.js';

export class KeyAnimator {
  constructor(model) {
    this.model = model;
    this.byKey = new Map();
    this.pedals = [];
  }

  setSong(song) {
    this.byKey.clear();
    for (const n of song.notes) {
      if (!this.byKey.has(n.midi)) this.byKey.set(n.midi, []);
      this.byKey.get(n.midi).push(n);
    }
    this.pedals = song.pedals;
    this.update(null); // kuy almashganda hamma klavish va pedal dam holatiga
  }

  keyAngle(midi, t, fromTime) {
    return keyAngleAt(this.byKey.get(midi) ?? [], t, fromTime);
  }

  pedalAngle(t) {
    return pedalAmountAt(this.pedals, t) * PEDAL_MAX_ANGLE;
  }

  /** t = null → hammasi dam holatida */
  update(t, fromTime) {
    const { lo, hi } = this.model.keyRange;
    for (let midi = lo; midi <= hi; midi++) {
      const key = this.model.getKey(midi);
      if (key) key.pivot.rotation.x = key.restRotationX + this.keyAngle(midi, t, fromTime);
    }
    const sustain = this.model.getPedal('sustain');
    if (sustain) {
      sustain.userData.restRotationX ??= sustain.rotation.x;
      sustain.rotation.x = sustain.userData.restRotationX + this.pedalAngle(t);
    }
  }
}
