// FPP (birinchi shaxs) ko'rinishi: kamera pianinochining ko'zlari o'rnida, klavishlarga (qo'llar tomonga) qaraydi.
// V tugmasi yoki paneldagi "Ko'z bilan" tugmasi bilan yoqiladi/o'chiriladi. OrbitControls FPP'da o'chiq,
// chiqishda kamera va boshqaruv avvalgi holatiga qaytadi. Pianinochi bo'lmasa (?pianist=0 yoki hali yuklanmagan) —
// C4 ustidagi taxminiy ko'z nuqtasi.
import * as THREE from 'three';
import { orbitGate } from './orbitGate.js';

export const FPP_KEY = 'KeyV';
const FPP_FOV = 62; // ko'z yonidan klaviaturaning katta qismi ko'rinsin
const FPP_NEAR = 0.01;
const POS_TAU = 0.25; // s — nafas/bosh irg'ash/tebranish silliqlanadi (ko'ngil aynimasin), kamera boshga sekin ergashadi
const LOOK_TAU = 0.25; // s — qarash nuqtasi qo'llar o'rtasiga sekin suriladi
const HANDS_SHARE = 0.6; // qarash x: torso markazi ↔ qo'llar o'rtasi
// Taxminiy ko'z (pianinochisiz): C4 tegish nuqtasidan yuqori-orqada (m)
const FALLBACK_EYE = new THREE.Vector3(0, 0.45, 0.5);

const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();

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
    this._snap = true;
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
    this._snap = true; // birinchi kadrda silliqlashsiz joyiga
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

  /** Har kadr (pianist.update'dan keyin, controls.update o'rniga). dt — s */
  update(dt) {
    if (!this.active) return;
    const pianist = this.getPianist();
    // Pianinochi keyin yuklangan bo'lsa — boshi ham yashirilsin
    if (pianist && !pianist.firstPerson) pianist.setFirstPerson(true);
    if (pianist?.ready && pianist.lastUpdateT !== null) {
      // Klavish tegish chizig'i (C4, dam holatida, world) va torso markazi — Pianist kalibrovkasidan
      const L = pianist.layout;
      const chest = pianist.live.chestX;
      const hands = (pianist.handsX[0] + pianist.handsX[1]) / 2;
      _eye.copy(pianist.eyeWorld);
      _look.set(chest + (hands - chest) * HANDS_SHARE, L.y[60], L.z[60]);
    } else {
      const c4 = this._c4(_look);
      _eye.copy(c4).add(FALLBACK_EYE);
    }
    if (this._snap) {
      this.pos.copy(_eye);
      this.look.copy(_look);
      this._snap = false;
    } else {
      this.pos.lerp(_eye, 1 - Math.exp(-dt / POS_TAU));
      this.look.lerp(_look, 1 - Math.exp(-dt / LOOK_TAU));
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
