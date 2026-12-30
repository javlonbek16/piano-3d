// FPP (birinchi shaxs) ko'rinishi: kamera pianinochining ko'zlari o'rnida, klavishlarga qaraydi.
// Kamera FPP'ga kirgach QOTIRILADI (qo'llarga burilmaydi, boshga ergashmaydi): ekrandagi bir nuqta doim bitta
// klavish bo'lib qolsin — sichqoncha bilan chalish va glissando (QA FP-14, FP-15; BUG-6).
// V tugmasi yoki paneldagi "Ko'z bilan" tugmasi bilan yoqiladi/o'chiriladi. OrbitControls FPP'da o'chiq,
// chiqishda kamera va boshqaruv avvalgi holatiga qaytadi. Pianinochi bo'lmasa (?pianist=0 yoki hali yuklanmagan) —
// C4 ustidagi taxminiy ko'z nuqtasi.
import * as THREE from 'three';
import { orbitGate } from './orbitGate.js';

export const FPP_KEY = 'KeyV';
const FPP_FOV = 62; // ko'z yonidan klaviaturaning katta qismi ko'rinsin
const FPP_NEAR = 0.01;
// Taxminiy ko'z (pianinochisiz): C4 tegish nuqtasidan yuqori-orqada (m)
const FALLBACK_EYE = new THREE.Vector3(0, 0.45, 0.5);

export class FppView extends EventTarget {
  /**
   * @param camera PerspectiveCamera
   * @param controls OrbitControls (enabled o'zgartiriladi)
   * @param piano PianoModel (getKey(60).pivot — zaxira ko'z nuqtasi uchun)
   * @param getPianist () → Pianist | null
   */
  constructor({ camera, controls, piano, getPianist }) {
    super();
    this.camera = camera;
    this.controls = controls;
    this.piano = piano;
    this.getPianist = getPianist;
    this.active = false;
    this.saved = null;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this._locked = false; // pianinochi ko'zidan joy olindi — kamera endi qimirlamaydi
  }

  toggle() {
    return this.active ? this.exit() : this.enter();
  }

  enter() {
    if (this.active) return;
    const { camera, controls } = this;
    this.saved = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      fov: camera.fov,
      near: camera.near,
      target: controls?.target.clone(),
    };
    orbitGate(controls).set('fpp', true);
    camera.fov = FPP_FOV;
    camera.near = FPP_NEAR;
    camera.updateProjectionMatrix();
    this.getPianist()?.setFirstPerson(true);
    this.active = true;
    this._locked = false; // birinchi tayyor kadrda joy olinadi
    this.dispatchEvent(new Event('change'));
  }

  exit() {
    if (!this.active) return;
    const { camera, controls, saved } = this;
    this.getPianist()?.setFirstPerson(false);
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.updateProjectionMatrix();
    this.active = false;
    orbitGate(controls).set('fpp', false); // sichqoncha hali bosib turgan bo'lsa — o'chiq qoladi
    if (controls) {
      controls.target.copy(saved.target);
      controls.update();
    }
    this.dispatchEvent(new Event('change'));
  }

  /** Har kadr (pianist.update'dan keyin, controls.update o'rniga). dt — s (kamera qotirilgan, ishlatilmaydi) */
  update(dt) {
    if (!this.active) return;
    const pianist = this.getPianist();
    // Pianinochi keyin yuklangan bo'lsa — boshi ham yashirilsin
    if (pianist && !pianist.firstPerson) pianist.setFirstPerson(true);
    if (!this._locked) {
      // eyeValid: ko'z shu FPP seansida pianist.update'da hisoblangan (GLB V'dan keyin yuklansa, birinchi kadrda
      // eyeWorld hali (0,0,0) — u bilan qotirilmaydi; review HIGH)
      if (pianist?.ready && pianist.eyeValid) {
        // Ko'z — FPP'ga kirgan paytdagi ko'zlar o'rtasi; qarash — torso markazi ro'parasidagi C4 tegish chizig'i
        const L = pianist.layout;
        this.pos.copy(pianist.eyeWorld);
        this.look.set(pianist.live.chestX, L.y[60], L.z[60]);
        this._locked = true;
      } else {
        // Pianinochi hali yo'q: taxminiy ko'z (u yuklangach bir marta to'g'ri joyga o'tadi va qotadi)
        this._c4(this.look);
        this.pos.copy(this.look).add(FALLBACK_EYE);
      }
    }
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  /** C4 klavishining ustki-old nuqtasi (world) */
  _c4(out) {
    const pivot = this.piano.getKey(60)?.pivot;
    if (!pivot) return out.set(0, 0, 0.1);
    pivot.updateWorldMatrix(true, false);
    return pivot.getWorldPosition(out);
  }

  /** V tugmasi: ctrl/alt/meta, takror bosish va matn maydonlari e'tiborsiz (UserPlay bilan bir xil qoida) */
  attachKey(target = window) {
    const onKey = (e) => {
      if (e.code !== FPP_KEY || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const el = e.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      this.toggle();
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }

  /** Boshqaruv paneli uchun tugma (aria-pressed holat bilan) */
  createButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fpp-btn';
    btn.textContent = "Ko'z bilan (V)";
    btn.title = "Birinchi shaxs: pianinochining ko'zidan (V)";
    const sync = () => btn.setAttribute('aria-pressed', String(this.active));
    sync();
    this.addEventListener('change', sync);
    btn.addEventListener('click', () => {
      this.toggle();
      btn.blur(); // keyingi Space/Enter tugmani qayta bosmasin (klaviaturada chalish)
    });
    return btn;
  }
}
