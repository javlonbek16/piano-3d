// Pianinochi (public/models/pianist.glb) — sahnaga ulash: mixer (pose_sit asos + additive qatlamlar),
// plan/handMotion/reactions natijalarini har kadr IK ga beradi. Audio'ni bilmaydi: faqat t (player.getTime()) va Song.
// Musiqaga bog'liq hammasi sof f(t): mixer.update(delta) bilan vaqt to'planmaydi — har klip vaqti qo'lda
// (action.time) qo'yiladi va mixer.update(0) bilan baholanadi. Istisno: nafas va ko'z qisish devor soatidan
// (pauzada ham tirik), ular musiqaga sinxron emas.
// PianoModel bilan bog'lanish faqat getKey(midi).pivot va getPedal('sustain') orqali — GltfPiano va ProceduralPiano.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { plan as makePlan, whiteIndex } from './plan.js';
import { HandMotion } from './handMotion.js';
import { LiveHands } from './liveHands.js';
import { Reactions } from './reactions.js';
import { PianistRig, worldPos, SIDES } from './ik.js';
import { PoseDriver, CONTACT_BEHIND } from './pose.js';
import { pedalAmountAt } from '../piano/keyMotion.js';

export const PIANIST_URL = '/models/pianist.glb';
// pianist.glb piano GLB bilan bir koordinatada: key_060 x, klavish old qirrasi z, ustki yuza y
const GLB_C4_X = -0.0587;
const GLB_FRONT_Z = 0.15;
const ADDITIVE = ['idle_breath', 'sway_slow', 'sway_fast', 'nod'];
const FULL = ['pose_sit', 'hands_lap', 'bow_seated'];
export const MORPHS = ['blink_L', 'blink_R', 'brow_up', 'brow_down', 'mouth_serious', 'mouth_focused', 'mouth_smile', 'jaw_open'];
const DESK = new THREE.Vector3(0, 0.22, -0.15); // nota tokchasi (taxminan, ikkala model)
const MAX_DT = 0.1; // fon tabdan qaytganda nafas fazasi sakramasin

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _box = new THREE.Box3();

/** Pivot fazosidagi bbox (pivot va uning ichidagi meshlar) */
function localBox(pivot, out) {
  out.makeEmpty();
  pivot.updateWorldMatrix(true, true);
  _m.copy(pivot.matrixWorld).invert();
  pivot.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    out.union(_box.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(_m, o.matrixWorld)));
  });
  return out;
}

/** Pivot dam holatida (restRotationX) world matritsa bilan fn bajarish */
function atRest(pivot, restX, fn) {
  const x = pivot.rotation.x;
  pivot.rotation.x = restX;
  pivot.updateWorldMatrix(true, false);
  const r = fn();
  pivot.rotation.x = x;
  pivot.updateWorldMatrix(true, false);
  return r;
}

export class Pianist {
  /**
   * @param piano PianoModel (GltfPiano | ProceduralPiano), sahnaga qo'shilgan bo'lsin
   * @param opts.seed ?seed= (reaksiya tasodifi; ijro/barmoqqa ta'sir qilmaydi)
   */
  constructor(piano, { url = PIANIST_URL, seed = 0 } = {}) {
    this.piano = piano;
    this.url = url;
    this.seed = seed;
    this.ready = false;
    this.object3D = null;
    this.song = null;
    this.plan = null;
    this.motion = null;
    this.reactions = null;
    this.updateMs = 0;
    this.lastUpdateT = null;
    this.morphW = Object.fromEntries(MORPHS.map((n) => [n, 0]));
    this._breathPhase = 0;
    this._lastWall = null;
    this._endWall = null;
    // Jonli chalish (FPP): 'live' — qo'llar foydalanuvchi notalari bo'yicha (LiveHands), 'midi' — kuy bo'yicha.
    // Jonli nota kelganda (kuy chalinmayotganda) 'live' ga o'tadi, kuy boshlansa — 'midi'.
    this.mode = 'midi';
    this.live = null;
    // FPP: bosh (soch, ko'z bilan) yashiriladi; eyeWorld — ko'zlar o'rtasi (bosh yashirilishidan oldin), handsX — [L, R]
    this.firstPerson = false;
    this.eyeWorld = new THREE.Vector3();
    this.eyeValid = false; // eyeWorld joriy FPP seansida kamida bir marta hisoblandi (GLB kech yuklansa — hali yo'q)
    this.handsX = [0, 0];
  }

  /** gltf — oldindan yuklangan natija (node testi uchun), bo'lmasa url'dan */
  async load(gltf = null) {
    gltf ??= await new GLTFLoader().loadAsync(this.url);
    const root = gltf.scene;
    root.name = 'Pianist';
    this.object3D = root;
    this._calibrate();
    root.updateMatrixWorld(true);

    this.morphMeshes = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      // Teri bind pozadagi bounding sphere bilan kesilmasin (qo'l kadrdan "yo'qolmasin")
      if (o.isSkinnedMesh) o.frustumCulled = false;
      if (o.morphTargetDictionary && o.morphTargetInfluences) this.morphMeshes.push(o);
    });

    this.rig = new PianistRig((n) => root.getObjectByName(n));
    this.driver = new PoseDriver(this.rig, (midi, finger, out) => this._contact(midi, finger, out), (midi) => !!this.keyInfo[midi]?.black);
    this._setupPedal();
    this._setupMixer(gltf.animations);
    // Har kadr mixer'dan oldin tiklanadigan suyaklar (mixer o'zgarmagan qiymatni qayta yozmaydi — pastga qarang)
    this.bones = [];
    root.traverse((o) => {
      if (o.isBone) this.bones.push(o);
    });
    this.boneQ = this.bones.map((b) => b.quaternion.clone());
    this.headScale = this.rig.head.scale.clone();
    this.live = new LiveHands(this.layout, { restCenter: [whiteIndex(48), whiteIndex(72)], chestX: this.object3D.position.x + GLB_C4_X });
    this.ready = true;
    return this;
  }

  /**
   * Klavish geometriyasi → tegish nuqtalari (pivot fazosida) va plan uchun joylashuv (world, dam).
   * Oq: old qirradan ~35 mm, qora: ~12 mm ichkarida, ustki yuzada; bosh barmoq old qirraga yaqinroq (pose.js).
   * Pianinochi C4 va old qirraga qarab suriladi (GLB'da ~0).
   */
  _calibrate() {
    const piano = this.piano;
    const { lo, hi } = piano.keyRange;
    const layout = { lo, hi, x: new Float64Array(128), y: new Float64Array(128), z: new Float64Array(128), black: new Uint8Array(128) };
    this.keyInfo = [];
    for (let midi = lo; midi <= hi; midi++) {
      const key = piano.getKey(midi);
      if (!key) continue;
      const b = localBox(key.pivot, new THREE.Box3());
      const cx = (b.min.x + b.max.x) / 2;
      const black = !!key.isBlack;
      const info = {
        pivot: key.pivot,
        black,
        contact: new THREE.Vector3(cx, b.max.y, b.max.z - (black ? CONTACT_BEHIND.black : CONTACT_BEHIND.white)),
        thumb: new THREE.Vector3(cx, b.max.y, b.max.z - (black ? CONTACT_BEHIND.thumbBlack : CONTACT_BEHIND.thumbWhite)),
        front: new THREE.Vector3(cx, b.max.y, b.max.z),
      };
      this.keyInfo[midi] = info;
      const p = atRest(key.pivot, key.restRotationX, () => key.pivot.localToWorld(_v.copy(info.contact)));
      layout.x[midi] = p.x;
      layout.y[midi] = p.y;
      layout.z[midi] = p.z;
      layout.black[midi] = black ? 1 : 0;
    }
    this.layout = layout;
    const c4 = this.keyInfo[60];
    if (c4) {
      const f = atRest(c4.pivot, piano.getKey(60).restRotationX, () => c4.pivot.localToWorld(_v.copy(c4.front)));
      this.object3D.position.set(f.x - GLB_C4_X, f.y, f.z - GLB_FRONT_Z);
    }
  }

  /** Barmoq nishoni: klavishning JORIY holatida (pivot aylangan bo'lsa ham) tegish nuqtasi, world */
  _contact(midi, finger, out) {
    const k = this.keyInfo[midi];
    if (!k) return out.set(this.layout.x[midi], this.layout.y[midi], this.layout.z[midi]);
    k.pivot.updateWorldMatrix(true, false); // KeyAnimator shu kadrda burgan
    return k.pivot.localToWorld(out.copy(finger === 1 ? k.thumb : k.contact));
  }

  /** Sustain pedal: o'ng oyoq kafti ustidagi nuqta (pedal fazosida); yetmasa — faqat to'piq aylanadi */
  _setupPedal() {
    const pedal = this.piano.getPedal('sustain');
    this.pedal = pedal;
    if (!pedal) return;
    const restX = pedal.userData.restRotationX ?? pedal.rotation.x;
    const b = localBox(pedal, new THREE.Box3());
    const p = atRest(pedal, restX, () => {
      const ball = pedal.worldToLocal(_v.copy(this.rig.footRest));
      const z = Math.min(Math.max(ball.z, b.min.z + 0.02), b.max.z - 0.02);
      this.pedalContact = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, z);
      return pedal.localToWorld(_w.copy(this.pedalContact));
    });
    this.rig.setPedal(p);
    if (!this.rig.pedalReach) console.info('[pianist] sustain pedal oyoqqa yetmaydi — faqat to\'piq aylanadi');
  }

  _setupMixer(clips) {
    const mixer = new THREE.AnimationMixer(this.object3D);
    this.mixer = mixer;
    this.actions = {};
    for (const src of clips) {
      const additive = ADDITIVE.includes(src.name);
      if (!additive && !FULL.includes(src.name)) continue;
      let clip = src;
      if (additive) {
        // 0-kadr = dam pozasi → farq; o'zgarmas (nol) treklar tashlanadi (kadrda kamroq interpolyatsiya).
        // clone() shart: GLB kliplari bir xil accessor'larni bo'lishadi (o'zgarmas kanallar), makeClipAdditive esa
        // qiymatlarni joyida o'zgartiradi — aks holda pose_sit'ning scale treki ham 0 bo'lib qoladi.
        clip = THREE.AnimationUtils.makeClipAdditive(src.clone(), 0);
        clip.tracks = clip.tracks.filter((tr) => !isZeroAdditive(tr));
      }
      const action = mixer.clipAction(clip);
      action.play();
      action.setEffectiveWeight(clip.name === 'pose_sit' ? 1 : 0);
      this.actions[clip.name] = action;
    }
    mixer.update(0);
  }

  _setClip(name, time, weight) {
    const a = this.actions[name];
    if (!a) return;
    a.time = time;
    a.setEffectiveWeight(weight);
  }

  /** Kuy almashganda: reja bir marta (100k nota ≤ 1 s, test/pianistPlan.test.js) */
  setSong(song) {
    this.song = song;
    this._endWall = null;
    if (!this.ready) return;
    this.plan = makePlan(song, this.layout);
    this.motion = new HandMotion(song, this.plan, this.layout, {
      restCenter: [whiteIndex(48), whiteIndex(72)],
      chestX: this.object3D.position.x + GLB_C4_X,
    });
    this.reactions = new Reactions(song, this.motion.jumps, this.seed);
  }

  /** Foydalanuvchi notasi (UserPlay 'noteon'): time — performance.now()/1000. Kuy chalinayotganda qo'llar kuyda */
  liveNoteOn(midi, velocity = 0.63, time = performance.now() / 1000) {
    if (!this.ready || this._playing) return null;
    if (this.mode !== 'live') {
      // Sakrashsiz: qo'llar hozirgi (MIDI pauza) joyidan boshlaydi
      const hands = this.motion?.out.hands;
      this.live.reset(hands ? [hands[0].center, hands[1].center] : [whiteIndex(48), whiteIndex(72)]);
      this.mode = 'live';
    }
    return this.live.noteOn(midi, velocity, time);
  }

  liveNoteOff(midi, time = performance.now() / 1000) {
    this.live?.noteOff(midi, time);
  }

  /** FPP: bosh yashiriladi (keyingi update'dan) */
  setFirstPerson(on) {
    if (this.firstPerson !== !!on) this.eyeValid = false; // har yangi FPP seansida ko'z qayta hisoblansin
    this.firstPerson = !!on;
    if (!on && this.rig) this.rig.head.scale.copy(this.headScale);
  }

  get dropped() {
    return this.plan?.dropped ?? 0;
  }

  /**
   * Har kadr (KeyAnimator.update'dan keyin).
   * @param t qo'shiq vaqti (player.getTime(); pauzada offset)
   * @param playing pauzada poza t da qotadi, barmoq bosmaydi
   * @param fromTime shundan oldingi notalar bosilmaydi (keyMotion qoidasi)
   * @param rate tempo (faqat barmoq tushishi ≥ 40 ms real vaqt clamp uchun)
   */
  update(t, playing, fromTime = -Infinity, rate = 1) {
    if (!this.ready) return;
    if (this.song && !this.motion) this.setSong(this.song);
    if (!this.motion) return;
    this._playing = playing;
    if (playing && this.mode === 'live') {
      this.live.allOff(performance.now() / 1000);
      this.mode = 'midi';
    }
    const live = this.mode === 'live';
    const t0 = performance.now();
    const wall = t0 / 1000;
    const dt = this._lastWall == null ? 0 : Math.min(MAX_DT, Math.max(0, wall - this._lastWall));
    this._lastWall = wall;
    this.lastUpdateT = t;

    // Kuy oxirida player to'xtaydi (t = duration da qotadi) — ta'zim devor soati bilan davom etadi
    let endT = t;
    if (!playing && this.song.notes.length && t >= this.song.duration - 1e-3) {
      this._endWall ??= wall;
      endT = t + (wall - this._endWall);
    } else this._endWall = null;

    const r = this.reactions.sample(t, wall, endT, playing);
    const m = live ? this.live.sample(wall) : this.motion.sample(t, fromTime, playing, rate);
    if (live) {
      // Jonli chalishda qo'llar klaviaturada: kuy oxiridagi tizza/ta'zim o'chadi
      r.lap.weight = r.bow.weight = 0;
      r.ik = 1;
    }
    // FPP: kuy oxiridagi ta'zim kamerani (ko'zni) pastga silkitadi — faqat qo'llar tizzaga tushadi (QA FP-20)
    if (this.firstPerson) r.bow.weight = 0;
    this.handsX[0] = m.hands[0].x;
    this.handsX[1] = m.hands[1].x;

    // 1) Klip pozasi. Mixer qiymat o'zgarmasa suyakka qayta yozmaydi (PropertyMixer.apply) — shuning uchun
    // oldingi kadrdagi IK/torso o'zgarishlari avval qo'lda tiklanadi: natija oldingi kadrga bog'liq emas.
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.copy(this.boneQ[i]);
    this.rig.head.scale.copy(this.headScale); // FPP: oldingi kadrda kichraytirilgan (ko'z nuqtasi to'g'ri chiqsin)
    this._breathPhase = (this._breathPhase + dt * r.breathRate) % 1;
    const breath = this.actions.idle_breath;
    if (breath) this._setClip('idle_breath', this._breathPhase * breath.getClip().duration, 1);
    this._setClip('sway_slow', r.swaySlow.time, r.swaySlow.weight);
    this._setClip('sway_fast', r.swayFast.time, r.swayFast.weight);
    this._setClip('nod', r.nod.time, r.nod.weight);
    this._setClip('hands_lap', r.lap.time, r.lap.weight);
    this._setClip('bow_seated', r.bow.time, r.bow.weight);
    this._setClip('pose_sit', 0, Math.max(0, 1 - r.lap.weight - r.bow.weight));
    this.mixer.update(0);
    for (let i = 0; i < this.bones.length; i++) this.boneQ[i].copy(this.bones[i].quaternion);
    this.object3D.updateMatrixWorld(true);

    // 2) Torso + qo'llar + barmoqlar (IK)
    this.driver.apply(m, r.ik);

    // 3) O'ng oyoq: sustain (CC64) — pedal pivot bilan bir vaqtda (KeyAnimator bilan bir xil egri)
    const amount = playing ? pedalAmountAt(this.song.pedals, t) : 0;
    if (amount > 0 && this.pedal) {
      this.pedal.updateWorldMatrix(true, false);
      this.rig.solveFoot(amount, this.rig.pedalReach ? this.pedal.localToWorld(_v.copy(this.pedalContact)) : null);
    }

    // 4) Qarash: sakraydigan qo'lga yoki nota tokchasiga
    const xL = m.hands[0].x;
    const xR = m.hands[1].x;
    _w.set(xL + (xR - xL) * r.lookHand, 0, 0.1).lerp(_v.copy(DESK).add(this.object3D.position), r.lookDesk);
    this.rig.look(_w);

    // 5) Yuz
    const mw = this.morphW;
    mw.blink_L = mw.blink_R = r.blink;
    for (const k in r.morph) mw[k] = r.morph[k];
    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      for (const name of MORPHS) {
        const i = dict[name];
        if (i !== undefined) mesh.morphTargetInfluences[i] = mw[name];
      }
    }
    // 6) FPP: ko'zlar o'rtasi (kamera uchun), keyin bosh nuqtaga kichraytiriladi — soch/ko'z kamerani to'smaydi
    if (this.firstPerson) {
      const [eL, eR] = this.rig.eyes;
      this.rig.head.updateMatrixWorld(true);
      worldPos(eL, this.eyeWorld).add(worldPos(eR, _v)).multiplyScalar(0.5);
      this.eyeValid = true;
      this.rig.head.scale.setScalar(1e-4);
      this.rig.head.updateMatrixWorld(true);
    }
    this.updateMs = performance.now() - t0;
  }

  /** DEV: barmoq uchi world [x, y, z]; hand 'L' | 'R', finger 1..5 */
  tipWorld(hand, finger) {
    const arm = this.rig?.arms[SIDES.indexOf(hand)];
    const F = arm?.fingers[finger - 1];
    return F ? worldPos(F.tip, new THREE.Vector3()).toArray() : null;
  }

  /** DEV: joriy t da shu klavishga boradigan/bosayotgan barmoq */
  activeFinger(midi) {
    if (!this.motion) return null;
    let best = null;
    (this.mode === 'live' ? this.live.out : this.motion.out).hands.forEach((h, hi) =>
      h.fingers.forEach((fo, fi) => {
        if (fo.midi !== midi || fo.weight <= 0) return;
        if (!best || fo.pressing) best = { hand: SIDES[hi], finger: fi + 1 };
      }),
    );
    return best;
  }

  clipWeight(name) {
    return this.actions?.[name]?.getEffectiveWeight() ?? 0;
  }
}

/** Additive trek nolmi (aylanish — birlik kvaternion, qolgani — 0) */
function isZeroAdditive(track) {
  const v = track.values;
  const quat = track.ValueTypeName === 'quaternion';
  for (let i = 0; i < v.length; i++) {
    const ref = quat && i % 4 === 3 ? 1 : 0;
    if (Math.abs(Math.abs(v[i]) - ref) > 1e-5) return false;
  }
  return true;
}
