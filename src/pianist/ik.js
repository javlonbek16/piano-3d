// Pianinochi IK — three matematikasi bilan, lekin sahna/loader'siz (node'da GLB suyaklari bilan test qilinadi).
// Har kadr klip pozasidan (mixer) boshlanadi → natija sof f(maqsadlar), oldingi kadrga bog'liq emas.
// Tartib: torso (spine yaw/roll ±10°, chetki oktavada + oldinga ≤ 8°) → qo'l: yelka (clavicle) cho'zilishi,
// 2 suyakli analitik IK (upperarm/forearm, pole = pole_elbow) → kaft yo'nalishi → bosayotgan barmoqlar:
// <finger>_01..03 bo'yicha CCD (_02/_03 bukish o'qi, _01 sharnir) → bilak qoldiq bo'yicha suriladi →
// oyoq (sustain pedal) → bosh/ko'z qarashi.
// Aylanishlar world o'qlarida beriladi (rotateWorld) — suyak mahalliy o'qlari faqat barmoq bukilishida (+X).
import { Vector3, Quaternion } from 'three';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const SIDES = ['L', 'R'];
export const TORSO_MAX = (10 * Math.PI) / 180;
export const BEND_MAX = (8 * Math.PI) / 180; // chetki oktavada oldinga egilish
export const HAND_YAW_MAX = (4 * Math.PI) / 180; // kaft burilishi (BUG-4)
export const CLAVICLE_MAX = (15 * Math.PI) / 180; // yelka (clavicle) nishonga cho'ziladi
const CCD_ITER = 16;
const CCD_TOL = 0.001; // m
// Bilak qoldiq bo'yicha ≤ 5 marta suriladi (BUG-4: 3 o'tishda keng oraliq yaqinlashmasdi); qoldiq < 1 mm — erta to'xtaydi
const IK_PASSES = 6;
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1); // torso og'ish o'qi (world)
const UP = new Vector3(0, 1, 0);

// Barmoq bo'g'imlari chegarasi (klip pozasiga nisbatan, rad): _02/_03 bukish [min, max]; _01 sharnir ≤ swing
const LIMITS = {
  finger: [null, [-0.3, 1.4], [-0.3, 1.2]],
  thumb: [null, [-0.6, 1.0], [-0.5, 1.0]],
  swing: { finger: 1.1, thumb: 1.8 },
};

// Vaqtinchalik obyektlar (kadrda allokatsiya yo'q)
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _t = new Vector3();
const _p = new Vector3();
const _e = new Vector3();
const _g = new Vector3();
const _n = new Vector3();
const _s = new Vector3();
const _sa = new Vector3();
const _sb = new Vector3();
const _sn = new Vector3();
const _pole = new Vector3();
const _w2 = new Vector3();
const _ft = new Vector3();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _pq = new Quaternion();
const _rx = new Quaternion();

const _wqs = new Vector3();
const _rwp = new Quaternion();
const _rwd = new Quaternion();
const _lq = new Quaternion();
const _lq2 = new Quaternion();

export const worldPos = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
export function worldQuat(o, out) {
  o.matrixWorld.decompose(_wqs, out, _wqs);
  return out;
}

/** Suyakni world fazoda q ga aylantirish (o'z boshi atrofida) va pastki daraxt matritsalarini yangilash */
export function rotateWorld(bone, q) {
  worldQuat(bone.parent, _rwp);
  // local' = P⁻¹ · q · P · local
  _rwd.copy(_rwp).invert().multiply(q).multiply(_rwp);
  bone.quaternion.premultiply(_rwd);
  bone.updateMatrixWorld(true);
}

/** v ni o'q atrofidagi tekislikka proyeksiyalab, a → b ishorali burchak */
export function signedAngle(a, b, axis) {
  _sa.copy(a).addScaledVector(axis, -a.dot(axis));
  _sb.copy(b).addScaledVector(axis, -b.dot(axis));
  if (_sa.lengthSq() < 1e-12 || _sb.lengthSq() < 1e-12) return 0;
  _sn.crossVectors(_sa, _sb);
  return Math.atan2(_sn.dot(axis), _sa.dot(_sb));
}

/**
 * Analitik 2 suyakli IK: a (yelka) – b (tirsak) – c (bilak), c → target, tirsak pole tomonga.
 * Matritsalar yangilangan bo'lishi kerak.
 */
export function solveTwoBone(a, b, c, target, pole) {
  worldPos(a, _a);
  worldPos(b, _b);
  worldPos(c, _c);
  const lab = _a.distanceTo(_b);
  const lcb = _b.distanceTo(_c);
  const eps = 1e-4 * (lab + lcb);
  const lat = Math.min(Math.max(_t.copy(target).sub(_a).length(), Math.abs(lab - lcb) + eps), lab + lcb - eps);
  // 1) Tirsak burchagi (kosinuslar teoremasi)
  _e.copy(_a).sub(_b);
  _g.copy(_c).sub(_b);
  const cur = _e.angleTo(_g);
  const want = Math.acos(Math.min(1, Math.max(-1, (lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb))));
  _n.crossVectors(_e, _g);
  if (_n.lengthSq() < 1e-12) _n.crossVectors(_p.copy(pole).sub(_b), _g); // to'g'ri qo'l — pole tekisligi
  if (_n.lengthSq() > 1e-12) {
    _n.normalize();
    rotateWorld(b, _q.setFromAxisAngle(_n, want - cur));
  }
  // 2) Yelka: bilak nishonga
  worldPos(c, _c);
  _e.copy(_c).sub(_a).normalize();
  _g.copy(target).sub(_a).normalize();
  rotateWorld(a, _q.setFromUnitVectors(_e, _g));
  // 3) Tirsak pole tomonga: a→target o'qi atrofida
  worldPos(b, _b);
  _t.copy(target).sub(_a).normalize();
  const ang = signedAngle(_e.copy(_b).sub(_a), _g.copy(pole).sub(_a), _t);
  rotateWorld(a, _q.setFromAxisAngle(_t, ang));
}

export class PianistRig {
  /**
   * @param get (name) → Object3D (suyak yoki empty). Ierarxiya dam (bind) pozasida, matritsalar yangilangan bo'lsin.
   */
  constructor(get) {
    const need = (n) => {
      const o = get(n);
      if (!o) throw new Error(`pianist: ${n} topilmadi`);
      return o;
    };
    this.root = need('root');
    this.spine = [need('spine_01'), need('spine_02')];
    this.neck = need('neck');
    this.head = need('head');
    this.eyes = [need('eye_L'), need('eye_R')];
    this.lookRest = need('look_target');
    this.foot = need('foot_R');
    this.toe = need('toe_R');
    this.root.updateMatrixWorld(true);
    const rootQ = worldQuat(this.root, new Quaternion());
    const rootQi = rootQ.clone().invert();

    this.arms = SIDES.map((side) => {
      const arm = {
        side,
        clav: need(`clavicle_${side}`),
        upper: need(`upperarm_${side}`),
        fore: need(`forearm_${side}`),
        hand: need(`hand_${side}`),
        pole: need(`pole_elbow_${side}`),
        handRel: null, // kaft world aylanishi root'ga nisbatan (dam pozasi)
        midRest: null, // o'rta barmoq uchi (world, dam) — bilak nishoni shu balandlik/chuqurlikdan
        foreDir: null, // bilak → kaft yo'nalishi root fazosida (dam)
        wristFromMiddle: null, // kaft boshi − o'rta barmoq uchi (world, dam) — qo'l markazidan bilak nishoni
        fingers: [],
        saved: [], // IK og'irligi < 1 bo'lganda klip pozasi
      };
      arm.handRel = rootQi.clone().multiply(worldQuat(arm.hand, new Quaternion()));
      arm.foreDir = worldPos(arm.hand, new Vector3()).sub(worldPos(arm.fore, new Vector3())).applyQuaternion(rootQi).normalize();
      arm.fingers = FINGERS.map((f) => {
        const bones = [1, 2, 3].map((i) => need(`${f}_0${i}_${side}`));
        return {
          name: f,
          bones,
          tip: need(`tip_${f}_${side}`),
          lim: f === 'thumb' ? LIMITS.thumb : LIMITS.finger,
          swing: f === 'thumb' ? LIMITS.swing.thumb : LIMITS.swing.finger,
          base: bones.map(() => new Quaternion()),
          theta: [0, 0, 0],
        };
      });
      arm.midRest = worldPos(arm.fingers[2].tip, new Vector3());
      arm.wristFromMiddle = worldPos(arm.hand, new Vector3()).sub(arm.midRest);
      arm.chain = [arm.clav, arm.upper, arm.fore, arm.hand, ...arm.fingers.flatMap((f) => f.bones)];
      arm.len = worldPos(arm.upper, new Vector3()).distanceTo(worldPos(arm.fore, new Vector3())) + worldPos(arm.fore, new Vector3()).distanceTo(worldPos(arm.hand, new Vector3()));
      arm.saved = arm.chain.map(() => new Quaternion());
      return arm;
    });

    // Oyoq: kaft (toe_R boshi) dam holatida; pedal nuqtasi setPedal() bilan
    this.footRest = worldPos(this.toe, new Vector3());
    this.pedalReach = false;
    // Dam pozasi — testlar uchun (Pianist'da mixer pose_sit bilan tiklaydi)
    this._rest = [];
    this.root.traverse((o) => this._rest.push([o, o.quaternion.clone(), o.position.clone()]));
  }

  /** Hamma suyakni dam pozasiga (faqat testlar/mixer'siz holat uchun) */
  resetToRest() {
    for (const [o, q, p] of this._rest) {
      o.quaternion.copy(q);
      o.position.copy(p);
    }
    this.root.updateMatrixWorld(true);
  }

  /**
   * Torso: turn/lean ∈ [−1, 1] → spine_01/02 world Y (burilish) va Z (og'ish) atrofida, jami ≤ ±10°;
   * chetki oktavada (|lean|) oldinga ≤ 8° egiladi (world X).
   */
  torso(turn, lean) {
    const yaw = -turn * TORSO_MAX; // +X tomonga burilish = world Y atrofida manfiy (pianinochi −Z ga qaraydi)
    const roll = -lean * TORSO_MAX; // +X tomonga og'ish = world Z atrofida manfiy
    const bend = -Math.abs(lean) * BEND_MAX; // oldinga (−Z) = world X atrofida manfiy
    for (const bone of this.spine) {
      _q.setFromAxisAngle(UP, yaw / 2);
      _q2.setFromAxisAngle(Z, roll / 2);
      _q.multiply(_q2);
      _q2.setFromAxisAngle(X, bend / 2);
      rotateWorld(bone, _q.multiply(_q2));
    }
  }

  /** Qo'l markazi (world x, m) + yoy + chuqurlik → bilak nishoni (world). out ga yoziladi */
  // Rig pianinochi joyiga qo'yilgandan keyin quriladi (dam qiymatlari world'da saqlanadi).
  // yOff/zOff — o'rta barmoq uchining dam holatiga qo'shimcha (kalibrovka, m)
  wristTarget(side, x, lift, depth, out, yOff = 0, zOff = 0) {
    const arm = this.arms[side];
    out.copy(arm.wristFromMiddle);
    out.x += x;
    out.y += arm.midRest.y + lift + yOff;
    out.z += arm.midRest.z + depth + zOff;
    return out;
  }

  /**
   * Bitta qo'l: bilak nishoni, barmoq nishonlari, IK og'irligi.
   * 1) yelka/2 suyakli IK + kaft, 2) barmoqlar CCD, 3) barmoq yetmagan qoldiq (og'irlik bo'yicha o'rtacha) —
   * bilak shuncha suriladi va 1–2 qayta yechiladi. Shunda qo'l faqat barmoq o'zi yetmaganda siljiydi
   * (masalan, qisqa bosh barmoq qora klavishga).
   * @param fingers 5 ta {weight 0..1, prio 0..1, target Vector3 (world)} — weight 0 bo'lsa barmoq klip pozasida;
   *   prio — qoldiqda ulushi (bosilgan barmoq 1, qo'yilayotgani kam)
   */
  solveArm(side, wrist, fingers, ikWeight = 1) {
    if (ikWeight <= 0) return;
    const arm = this.arms[side];
    if (ikWeight < 1) arm.chain.forEach((b, i) => arm.saved[i].copy(b.quaternion));
    // Nishon qo'l uzunligining 92 % idan uzoq — yelka (clavicle) unga qarab ≤ 15° cho'ziladi
    worldPos(arm.upper, _a);
    const reach = _a.distanceTo(wrist) / arm.len;
    if (reach > 0.92) {
      worldPos(arm.clav, _b);
      _e.copy(_a).sub(_b);
      _g.copy(wrist).sub(_b);
      _n.crossVectors(_e, _g);
      if (_n.lengthSq() > 1e-12) {
        const ang = Math.min(_e.angleTo(_g), CLAVICLE_MAX) * Math.min(1, (reach - 0.92) / 0.1);
        rotateWorld(arm.clav, _q.setFromAxisAngle(_n.normalize(), ang));
      }
    }
    const snap = this._chainSnapshot(arm);
    _w2.copy(wrist);
    for (let pass = 0; pass < IK_PASSES; pass++) {
      if (pass) this._restoreChain(arm, snap);
      solveTwoBone(arm.upper, arm.fore, arm.hand, _w2, worldPos(arm.pole, _pole));
      this._orientHand(arm);
      let wsum = 0;
      _s.set(0, 0, 0);
      for (let f = 0; f < 5; f++) {
        const w = fingers[f].weight;
        if (w <= 0) continue;
        const F = arm.fingers[f];
        worldPos(F.tip, _ft);
        _ft.lerp(fingers[f].target, w);
        this._ccd(F, _ft);
        // Qoldiq: nishon − uch (prio bilan); o'rtacha faqat yetmagan barmoqlar bo'yicha — bitta barmoq
        // yetmasa bilak to'liq suriladi, qarama-qarshi tomonga yetmaganlar (oktava) bir-birini muvozanatlaydi
        const pr = fingers[f].prio ?? w;
        worldPos(F.tip, _p);
        _ft.sub(_p);
        if (_ft.lengthSq() < 1e-6) continue;
        _s.addScaledVector(_ft, pr);
        wsum += pr;
      }
      if (wsum < 1e-3 || pass === IK_PASSES - 1) break;
      _s.multiplyScalar(1 / Math.max(1, wsum));
      if (_s.lengthSq() < 1e-6) break; // ≤ 1 mm — yetarli
      _w2.add(_s);
    }
    if (ikWeight < 1) {
      arm.chain.forEach((b, i) => b.quaternion.slerpQuaternions(arm.saved[i], _q.copy(b.quaternion), ikWeight));
      arm.clav.updateMatrixWorld(true);
    }
  }

  _chainSnapshot(arm) {
    arm._snap ??= arm.chain.map(() => new Quaternion());
    arm.chain.forEach((b, i) => arm._snap[i].copy(b.quaternion));
    return arm._snap;
  }

  /** Yelkadan pastini (clavicle'siz) snapshot'ga qaytarish */
  _restoreChain(arm, snap) {
    for (let i = 1; i < arm.chain.length; i++) arm.chain[i].quaternion.copy(snap[i]);
    arm.upper.updateMatrixWorld(true);
  }

  /**
   * Kaft: dam yo'nalishi (root bo'yicha) + bilak burilishining choragi, ≤ ±4° (world Y atrofida).
   * BUG-4: avval yarmi (20–25°) edi — kaft klaviaturaga qiya, 1–5 barmoq oralig'i x bo'yicha qisqarib oktavada
   * chetki barmoqlar qo'shni klavishga tushardi. Barmoqlar klaviaturaga deyarli tik (TA taklifi: ≤ ±10°).
   */
  _orientHand(arm) {
    worldQuat(this.root, _q);
    worldPos(arm.fore, _a);
    worldPos(arm.hand, _b);
    _e.copy(arm.foreDir).applyQuaternion(_q).setY(0);
    _g.copy(_b).sub(_a).setY(0);
    let yaw = 0;
    if (_e.lengthSq() > 1e-8 && _g.lengthSq() > 1e-8) yaw = clamp(signedAngle(_e.normalize(), _g.normalize(), UP) * 0.25, -HAND_YAW_MAX, HAND_YAW_MAX);
    // Kerakli world aylanish: Ry(yaw) · rootQ · handRel; mahalliy = P⁻¹ · kerakli
    _q2.setFromAxisAngle(UP, yaw).multiply(_q).multiply(arm.handRel);
    worldQuat(arm.fore, _pq);
    arm.hand.quaternion.copy(_pq.invert().multiply(_q2));
    arm.hand.updateMatrixWorld(true);
  }

  /**
   * CCD: uch (tip) → nishon. _02/_03 — faqat bukiladi (mahalliy +X, chegarali), _01 — sharnir (oktava cho'zilishi
   * uchun yon tomonga ham), klip pozasidan ≤ swing radian.
   */
  _ccd(F, target) {
    for (let j = 0; j < 3; j++) {
      F.base[j].copy(F.bones[j].quaternion);
      F.theta[j] = 0;
    }
    for (let it = 0; it < CCD_ITER; it++) {
      for (let j = 2; j >= 0; j--) {
        const bone = F.bones[j];
        worldPos(bone, _a);
        worldPos(F.tip, _b);
        _c.copy(_b).sub(_a);
        _t.copy(target).sub(_a);
        if (j === 0) {
          if (_c.lengthSq() < 1e-12 || _t.lengthSq() < 1e-12) continue;
          rotateWorld(bone, _q.setFromUnitVectors(_c.normalize(), _t.normalize()));
          // Chegara: base → joriy aylanish burchagi ≤ swing
          _q.copy(F.base[0]).invert().multiply(bone.quaternion);
          const ang = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
          if (ang > F.swing) {
            _q2.copy(bone.quaternion);
            bone.quaternion.slerpQuaternions(F.base[0], _q2, F.swing / ang);
            bone.updateMatrixWorld(true);
          }
          continue;
        }
        // Bukish o'qi: suyakning joriy mahalliy X (Rx uni o'zgartirmaydi)
        worldQuat(bone, _q);
        _n.copy(X).applyQuaternion(_q);
        F.theta[j] = clamp(F.theta[j] + signedAngle(_c, _t, _n), F.lim[j][0], F.lim[j][1]);
        bone.quaternion.copy(F.base[j]).multiply(_rx.setFromAxisAngle(X, F.theta[j]));
        bone.updateMatrixWorld(true);
      }
      worldPos(F.tip, _b);
      if (_b.distanceToSquared(target) < CCD_TOL * CCD_TOL) break;
    }
  }

  /**
   * Pedal tegish nuqtasini o'rnatish (dam holatidagi world). Kaft (toe_R) dan gorizontal ≤ 4 sm va
   * 0–6 sm pastda bo'lsa — yetadi (to'piq aylanishi bilan); aks holda faqat to'piq aylanadi.
   */
  setPedal(point) {
    const dx = Math.hypot(point.x - this.footRest.x, point.z - this.footRest.z);
    const dy = this.footRest.y - point.y;
    this.pedalReach = dx <= 0.04 && dy >= 0 && dy <= 0.06;
    return this.pedalReach;
  }

  /** Oyoq: amount 0..1 (CC64); target — pedal ustidagi joriy nuqta (world) yoki null */
  solveFoot(amount, target) {
    if (amount <= 0) return;
    const foot = this.foot;
    worldQuat(foot, _q);
    const axis = _n.copy(X).applyQuaternion(_q);
    let ang;
    if (this.pedalReach && target) {
      worldPos(foot, _a);
      worldPos(this.toe, _b);
      ang = signedAngle(_c.copy(_b).sub(_a), _t.copy(target).sub(_a), axis);
    } else {
      // Yetmaydi: to'piq 8° — barmoq uchi pastga (ishora: kaft y kamayadigan tomon)
      worldPos(foot, _a);
      worldPos(this.toe, _b);
      _c.copy(_b).sub(_a);
      _e.copy(_c).applyAxisAngle(axis, 0.05);
      ang = (_e.y < _c.y ? 1 : -1) * 0.14;
    }
    rotateWorld(foot, _q.setFromAxisAngle(axis, ang * amount));
  }

  /**
   * Qarash: bosh ~40 %, ko'z qolganini (≤ 25°). point — world nuqta.
   */
  look(point, headShare = 0.4) {
    worldPos(this.head, _a);
    worldPos(this.lookRest, _b);
    _e.copy(_b).sub(_a).normalize(); // dam yo'nalishi (klavishlar o'rtasi)
    _g.copy(point).sub(_a).normalize();
    _lq.setFromUnitVectors(_e, _g);
    _lq2.identity().slerp(_lq, headShare / 2);
    rotateWorld(this.neck, _lq2);
    rotateWorld(this.head, _lq2);
    _e.applyQuaternion(_lq2).applyQuaternion(_lq2);
    for (const eye of this.eyes) {
      worldPos(eye, _a);
      _g.copy(point).sub(_a).normalize();
      _lq.setFromUnitVectors(_e, _g);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(_lq.w)));
      if (ang > 0.44) _lq2.identity().slerp(_lq, 0.44 / ang);
      else _lq2.copy(_lq);
      rotateWorld(eye, _lq2);
    }
  }
}

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
