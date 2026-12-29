// Klavish/pedal harakati — sof funksiyalar (three/audio'ga bog'liq emas, unit test qilinadi).
// Holat faqat t (qo'shiq vaqti) dan hisoblanadi: seek/pauza/fon tab bepul, drift yo'q.

export const MAX_KEY_ANGLE = (3.8 * Math.PI) / 180; // oldi ~10 mm pastga
export const RELEASE_TIME = 0.07;
export const PEDAL_TIME = 0.08;
export const PEDAL_MAX_ANGLE = 0.12;

/** Bosilish vaqti: v=1 → 15 ms, v=0 → 45 ms */
export const pressTime = (vel) => 0.045 - 0.03 * vel;
/** Chuqurlik: (0.75 + 0.25·v) × max */
export const pressDepth = (vel) => MAX_KEY_ANGLE * (0.75 + 0.25 * vel);

const easeOutQuad = (x) => 1 - (1 - x) * (1 - x);
const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** notes (time bo'yicha tartiblangan) ichida time ≤ t bo'lgan oxirgi indeks, yo'q bo'lsa -1 */
export function lastStartedIndex(notes, t) {
  let lo = 0;
  let hi = notes.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].time <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

function angleOf(notes, i, t, fromTime, depthLeft) {
  if (i < 0) return 0;
  const n = notes[i];
  if (n.time < fromTime) return 0;
  const pt = pressTime(n.vel);
  const depth = pressDepth(n.vel);
  const end = n.time + Math.max(n.dur, pt); // juda qisqa nota ham to'liq bosiladi
  if (t < end) {
    // Takroriy nota: oldingi notaning shu paytdagi burchagidan davom etadi (sakramaydi)
    const start = depthLeft > 0 ? angleOf(notes, i - 1, n.time, fromTime, depthLeft - 1) : 0;
    return start + (depth - start) * easeOutQuad(clamp01((t - n.time) / pt));
  }
  return depth * (1 - easeOutCubic(clamp01((t - end) / RELEASE_TIME)));
}

/**
 * Bitta klavish burchagi (rad, restRotationX'ga qo'shiladi; musbat = oldi pastga).
 * @param notes shu klavish notalari [{time, dur, vel}], time bo'yicha tartiblangan
 * @param t qo'shiq vaqti (s); null → dam holati
 * @param fromTime shu vaqtdan oldin boshlangan notalar hisobga olinmaydi (pauzadan davom)
 */
export function keyAngleAt(notes, t, fromTime = -Infinity) {
  if (t == null || !notes.length) return 0;
  return angleOf(notes, lastStartedIndex(notes, t), t, fromTime, 2);
}

/** Pedal bosilish ulushi 0..1 (CC64 ≥ 64 → bosiq) */
export function pedalAmountAt(pedals, t) {
  if (t == null || !pedals.length) return 0;
  const j = lastStartedIndex(pedals, t);
  if (j < 0) return 0;
  const target = pedals[j].value >= 64 ? 1 : 0;
  const prev = j > 0 && pedals[j - 1].value >= 64 ? 1 : 0;
  return prev + (target - prev) * easeOutQuad(clamp01((t - pedals[j].time) / PEDAL_TIME));
}
