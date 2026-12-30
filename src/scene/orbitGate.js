// OrbitControls.enabled — yagona manba. Bir nechta sabab (sichqoncha klavishni bosib turibdi, FPP rejimi)
// kamerani o'chirishi mumkin; enabled = hech qanday sabab qolmagan. Saqlab-tiklash yo'q: tartib muhim emas
// (masalan, bosib turganda V bosilsa ham, FPP'dan chiqilsa ham orbit to'g'ri holatda qoladi).
const gates = new WeakMap();

/** controls uchun yagona darvoza (controls null — hech narsa qilmaydigan darvoza) */
export function orbitGate(controls) {
  if (!controls) return { set() {}, blocked: () => false };
  let g = gates.get(controls);
  if (!g) {
    const reasons = new Set();
    g = {
      /** reason — 'mouse' | 'fpp' | ...; on — shu sabab kamerani o'chiradimi */
      set(reason, on) {
        if (on) reasons.add(reason);
        else reasons.delete(reason);
        controls.enabled = reasons.size === 0;
      },
      blocked: (reason) => (reason ? reasons.has(reason) : reasons.size > 0),
    };
    gates.set(controls, g);
  }
  return g;
}
