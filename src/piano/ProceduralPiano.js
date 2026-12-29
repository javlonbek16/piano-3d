// Protsedurali royal (PianoModel interfeysi). Birlik — metr, Y yuqoriga, +Z pianinochiga qarab.
// Klavish: alohida Group (pivot) orqa-yuqori qirrada, mahalliy X o'qi atrofida aylanadi.
// Interfeys: load(), object3D, keyRange, getKey(midi) → {pivot, restRotationX, isBlack}, getPedal(name), dispose()
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const LO = 21; // A0
const HI = 108; // C8
const BLACK_PC = new Set([1, 3, 6, 8, 10]);
// Qora klavishning oq klavishlar chegarasidan siljishi (m) — haqiqiy klaviaturaga yaqin
const BLACK_SHIFT = { 1: -0.0025, 3: 0.0025, 6: -0.003, 8: 0, 10: 0.003 };

export const KEY_DIMS = {
  whitePitch: 0.0235,
  whiteWidth: 0.0225,
  whiteLength: 0.15,
  whiteHeight: 0.022,
  blackWidth: 0.0125,
  blackLength: 0.095,
  blackHeight: 0.02, // -0.008 … +0.012 (oq klavish ustidan 12 mm)
  blackTop: 0.012,
};

export const isBlackKey = (midi) => BLACK_PC.has(midi % 12);

export class ProceduralPiano {
  constructor() {
    this.object3D = new THREE.Group();
    this.object3D.name = 'ProceduralPiano';
    this.keyRange = { lo: LO, hi: HI };
    this.keys = new Map();
    this.pedals = {};
    this._disposables = [];
  }

  async load() {
    const D = KEY_DIMS;
    const whiteCount = [...Array(HI - LO + 1)].filter((_, i) => !isBlackKey(LO + i)).length; // 52
    this.width = whiteCount * D.whitePitch;
    const x0 = -this.width / 2 + D.whitePitch / 2;

    const mats = {
      white: new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.25 }),
      black: new THREE.MeshPhysicalMaterial({ color: 0x0d0d0f, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      case: new THREE.MeshPhysicalMaterial({ color: 0x08080a, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 0.65 }),
      felt: new THREE.MeshStandardMaterial({ color: 0x6b0f16, roughness: 0.95 }),
      satin: new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.55, envMapIntensity: 0.3 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd2ab52, metalness: 1, roughness: 0.28 }),
    };
    mats.case.envMapIntensity = 0.45; // qora lak: muhit aksi yumshoqroq
    this._disposables.push(...Object.values(mats));

    // Klavish geometriyasi: pivot (0,0,0) orqa-yuqori qirrada, klavish +Z ga cho'ziladi
    const whiteGeo = new RoundedBoxGeometry(D.whiteWidth, D.whiteHeight, D.whiteLength, 2, 0.0012);
    whiteGeo.translate(0, -D.whiteHeight / 2, D.whiteLength / 2);
    const blackGeo = new RoundedBoxGeometry(D.blackWidth, D.blackHeight, D.blackLength, 2, 0.0018);
    blackGeo.translate(0, D.blackTop - D.blackHeight / 2, D.blackLength / 2);
    this._disposables.push(whiteGeo, blackGeo);

    const keysGroup = new THREE.Group();
    keysGroup.name = 'keys';
    let wi = 0;
    for (let midi = LO; midi <= HI; midi++) {
      const black = isBlackKey(midi);
      const pivot = new THREE.Group();
      pivot.name = `key_${String(midi).padStart(3, '0')}`;
      let x;
      if (black) {
        x = x0 + (wi - 0.5) * D.whitePitch + BLACK_SHIFT[midi % 12];
      } else {
        x = x0 + wi * D.whitePitch;
        wi++;
      }
      pivot.position.set(x, 0, 0);
      const mesh = new THREE.Mesh(black ? blackGeo : whiteGeo, black ? mats.black : mats.white);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      keysGroup.add(pivot);
      this.keys.set(midi, { pivot, restRotationX: 0, isBlack: black });
    }
    this.object3D.add(keysGroup);
    this._buildCase(mats);
    return this;
  }

  getKey(midi) {
    return this.keys.get(midi) ?? null;
  }

  getPedal(name) {
    return this.pedals[name] ?? null;
  }

  _box(w, h, d, mat, x, y, z, parent = this.object3D) {
    const geo = new THREE.BoxGeometry(w, h, d);
    this._disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  _buildCase(mats) {
    const W = this.width;
    const L = KEY_DIMS.whiteLength;
    const cheek = 0.06;
    const half = W / 2 + cheek; // korpus yarim eni
    const top = 0.11; // korpus ustki qirrasi (klavish ustidan)
    const bottom = -0.12;
    const floor = -0.72;
    this.floorY = floor;

    // Klavish osti (keybed), old planka (key slip), yon bloklar (cheek)
    this._box(W + 0.004, 0.012, L + 0.1, mats.wood, 0, -KEY_DIMS.whiteHeight - 0.01, L / 2 - 0.05);
    this._box(2 * half, 0.05, 0.02, mats.case, 0, -0.04, L + 0.012);
    for (const s of [-1, 1]) this._box(cheek, 0.065, L + 0.11, mats.case, s * (W / 2 + cheek / 2), -0.0, L / 2 - 0.045);
    // Qopqoq (fallboard) va qizil namat chizig'i
    this._box(W, 0.05, 0.07, mats.case, 0, 0.035, -0.035);
    this._box(W, 0.004, 0.006, mats.felt, 0, 0.002, 0.003);

    // Royal korpusi: tekis bas tomoni, egri tenor/diskant tomoni
    const shape = new THREE.Shape();
    shape.moveTo(-half, 0);
    shape.lineTo(-half, 1.62);
    shape.bezierCurveTo(-half, 1.86, -0.42, 1.95, -0.2, 1.93);
    shape.bezierCurveTo(0.1, 1.9, 0.22, 1.45, 0.34, 1.12);
    shape.bezierCurveTo(0.44, 0.85, half, 0.7, half, 0.42);
    shape.lineTo(half, 0);
    shape.closePath();
    const bodyH = top - bottom;
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: bodyH, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 48 });
    bodyGeo.rotateX(-Math.PI / 2); // shakl Y → -Z (orqaga), ekstruziya → +Y (yuqoriga)
    this._disposables.push(bodyGeo);
    const body = new THREE.Mesh(bodyGeo, mats.case);
    body.position.set(0, bottom, -0.07);
    body.castShadow = body.receiveShadow = true;
    this.object3D.add(body);

    // Ichki deka (soundboard) va oltin rama
    const inner = new THREE.ShapeGeometry(shape, 48);
    inner.rotateX(-Math.PI / 2);
    inner.scale(0.93, 1, 0.93);
    this._disposables.push(inner);
    const board = new THREE.Mesh(inner, mats.wood);
    board.position.set(0, top + 0.007, -0.12);
    board.receiveShadow = true;
    this.object3D.add(board);
    const plate = new THREE.Mesh(inner, mats.gold);
    plate.scale.set(0.8, 1, 0.75);
    plate.position.set(-0.05, top + 0.009, -0.2);
    this.object3D.add(plate);

    // Ochiq qopqoq (lid): bas tomonidagi ilgak atrofida ko'tarilgan + tayoq
    const lidGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false, curveSegments: 48 });
    lidGeo.rotateX(-Math.PI / 2);
    lidGeo.translate(half, 0, 0);
    this._disposables.push(lidGeo);
    const lidHinge = new THREE.Group();
    lidHinge.position.set(-half, top + 0.012, -0.07);
    lidHinge.rotation.z = 0.42;
    const lid = new THREE.Mesh(lidGeo, mats.case);
    lid.castShadow = true;
    lidHinge.add(lid);
    this.object3D.add(lidHinge);
    const stickH = 2 * half * 0.78 * Math.sin(0.42);
    const stickGeo = new THREE.CylinderGeometry(0.008, 0.008, stickH, 12);
    this._disposables.push(stickGeo);
    const stick = new THREE.Mesh(stickGeo, mats.case);
    stick.position.set(-half + 2 * half * 0.78, top + stickH / 2, -0.9);
    stick.castShadow = true;
    this.object3D.add(stick);

    // Nota tokchasi (music desk)
    const desk = this._box(0.58, 0.16, 0.01, mats.satin, 0, top + 0.085, -0.4);
    desk.rotation.x = -0.3;

    // Oyoqlar
    const legH = bottom - floor;
    const legGeo = new THREE.CylinderGeometry(0.045, 0.035, legH, 20);
    this._disposables.push(legGeo);
    for (const [x, z] of [[-half + 0.07, -0.05], [half - 0.07, -0.05], [-0.28, -1.75]]) {
      const leg = new THREE.Mesh(legGeo, mats.case);
      leg.position.set(x, floor + legH / 2, z);
      leg.castShadow = true;
      this.object3D.add(leg);
    }

    // Pedal lirasi: ikki ustun + quti + 3 pedal (soft, sostenuto, sustain)
    const lyreZ = -0.35;
    for (const x of [-0.06, 0.06]) this._box(0.025, bottom - floor - 0.1, 0.03, mats.case, x, (bottom + floor + 0.1) / 2, lyreZ);
    this._box(0.24, 0.05, 0.09, mats.case, 0, floor + 0.075, lyreZ);
    const pedalGeo = new THREE.BoxGeometry(0.028, 0.01, 0.13);
    pedalGeo.translate(0, 0, 0.065); // pivot orqa uchida
    this._disposables.push(pedalGeo);
    [['soft', -0.07], ['sostenuto', 0], ['sustain', 0.07]].forEach(([name, x]) => {
      const pivot = new THREE.Group();
      pivot.name = `pedal_${name}`;
      pivot.position.set(x, floor + 0.07, lyreZ + 0.04);
      pivot.rotation.x = -0.06; // tinch holatda biroz ko'tarilgan
      const mesh = new THREE.Mesh(pedalGeo, mats.gold);
      mesh.castShadow = true;
      pivot.add(mesh);
      this.object3D.add(pivot);
      this.pedals[name] = pivot;
    });
  }

  dispose() {
    for (const d of this._disposables) d.dispose();
    this.object3D.removeFromParent();
  }
}
