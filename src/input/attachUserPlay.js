// F5 — foydalanuvchi chalishi: DOM hodisalari va three Raycaster'ni sof modullarga ulash (yupqa qatlam).
// Avtomatik chalish bilan bir vaqtda ishlaydi: ovoz — LiveVoice (o'z instrumenti), vizual — LiveKeys (kuy burchagi bilan max).
import * as THREE from 'three';
import { UserPlay } from './UserPlay.js';
import { KeyboardInput } from './KeyboardInput.js';
import { MouseInput, orbitLock } from './MouseInput.js';
import { LiveVoice } from './LiveVoice.js';
import { LiveKeys } from './LiveKeys.js';

/**
 * (clientX, clientY) → midi | null. Qora klavish kameraga yaqinroq — birinchi kesishma yutadi.
 * Kamera har chaqiruvda getCamera() dan olinadi (FPP rejimida kamera almashadi).
 */
function createKeyPicker(piano, getCamera, dom) {
  const midiOf = new Map();
  const { lo, hi } = piano.keyRange;
  for (let midi = lo; midi <= hi; midi++) {
    piano.getKey(midi)?.pivot.traverse((o) => {
      if (o.isMesh) midiOf.set(o, midi);
    });
  }
  const meshes = [...midiOf.keys()];
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  return (x, y) => {
    const r = dom.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, getCamera());
    const hit = ray.intersectObjects(meshes, false)[0];
    return hit ? midiOf.get(hit.object) : null;
  };
}

/**
 * @param getCamera () → joriy kamera (raycast uchun)
 * @param controls OrbitControls | null — klavish bosilganda o'chiriladi; null — tegilmaydi
 * @returns UserPlay (EventTarget: 'noteon' | 'noteoff' | 'sustain') + octave, keyboard, update()
 */
export function attachUserPlay({ piano, getCamera, renderer, controls = null, player }) {
  const now = () => performance.now() / 1000;
  const keys = new LiveKeys();
  const play = new UserPlay({ voice: new LiveVoice(player), visual: keys, now });
  const keyboard = new KeyboardInput(play);
  const dom = renderer.domElement;
  const mouse = new MouseInput(play, { pick: createKeyPicker(piano, getCamera, dom), setOrbit: orbitLock(controls) });

  // capture: OrbitControls'dan oldin — klavishga tegsa kamera aylanmaydi
  dom.addEventListener('pointerdown', (e) => mouse.down(e), { capture: true });
  // window'da: canvas'dan tashqarida qo'yib yuborilsa ham nota tugaydi
  window.addEventListener('pointermove', (e) => mouse.move(e));
  window.addEventListener('pointerup', (e) => mouse.up(e));
  window.addEventListener('pointercancel', (e) => mouse.up(e));
  dom.addEventListener('pointerleave', () => mouse.end());

  window.addEventListener('keydown', (e) => keyboard.keydown(e));
  window.addEventListener('keyup', (e) => keyboard.keyup(e));
  // Fokus yo'qolsa / tab fonga o'tsa — keyup kelmaydi: hamma nota va sustain qo'yib yuboriladi
  const releaseAll = () => {
    mouse.end();
    keyboard.reset();
    play.releaseAll();
  };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });

  return Object.defineProperties(play, {
    keyboard: { value: keyboard },
    /** Klaviatura oktavasi (C4 → 4) */
    octave: { get: () => keyboard.octave, enumerable: true },
    /** Har kadrda KeyAnimator.update'dan keyin */
    update: { value: () => keys.apply(piano, now()) },
  });
}
