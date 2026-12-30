// Foydalanuvchi chalishi (F5) — sof jadval va yordamchilar (DOM/three/Tone'ga bog'liq emas, unit test qilinadi).
// Klaviatura KeyboardEvent.code bo'yicha (joylashuvga bog'liq emas): pastki qator — oq, yuqori — qora klavishlar.

export const MIDI_LO = 21; // A0
export const MIDI_HI = 108; // C8
export const BASE_MIN = 24; // C1
export const BASE_MAX = 96; // C7
export const DEFAULT_BASE = 60; // C4
export const LIVE_VEL = 80 / 127; // klaviatura va sichqonchada velocity qat'iy 80

/** code → bazaviy C dan yarim ton (A=C, W=C#, S=D …, Quote=F keyingi oktavada) */
export const KEY_OFFSETS = Object.freeze({
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
  KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
});
export const OCTAVE_DOWN = 'KeyZ';
export const OCTAVE_UP = 'KeyX';
export const SUSTAIN = 'Space';

export const inRange = (midi) => Number.isInteger(midi) && midi >= MIDI_LO && midi <= MIDI_HI;
export const clampBase = (base) => Math.min(BASE_MAX, Math.max(BASE_MIN, base));

/** code + baza → midi; jadvalda yo'q tugma — null */
export function noteForCode(code, base = DEFAULT_BASE) {
  const off = KEY_OFFSETS[code];
  return off == null ? null : base + off;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** midi → nota nomi (60 → 'C4', 61 → 'C#4') — Tone'ni statik import qilmaslik uchun */
export const noteName = (midi) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;

/** Matn yoziladigan joy (input/textarea/select/contentEditable) — klaviatura chalishi butunlay o'chadi */
export function isTypingTarget(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
