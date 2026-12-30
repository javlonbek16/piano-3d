// FppView: kamera holati saqlanadi/tiklanadi, OrbitControls.enabled yagona darvoza (orbitGate) orqali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { FppView } from '../src/scene/fppView.js';
import { orbitLock } from '../src/input/MouseInput.js';

function setup() {
  const camera = new PerspectiveCamera(40, 1.6, 0.02, 50);
  camera.position.set(1, 0.8, 0.8);
  const controls = { enabled: true, target: new Vector3(0, 0, 0.06), update() {} };
  const pivot = new Object3D();
  const piano = { getKey: () => ({ pivot }) };
  const fpp = new FppView({ camera, controls, piano, getPianist: () => null });
  return { camera, controls, fpp };
}

test('FPP: kirish — orbit o`chiq, FOV/near FPP; chiqish — kamera va orbit tiklanadi', () => {
  const { camera, controls, fpp } = setup();
  const pos = camera.position.clone();
  fpp.enter();
  assert.equal(controls.enabled, false);
  assert.ok(camera.near <= 0.01);
  fpp.update(1 / 60);
  assert.ok(camera.position.distanceTo(pos) > 0.1, 'kamera ko`z nuqtasiga o`tmadi (pianinochisiz zaxira)');
  fpp.exit();
  assert.equal(controls.enabled, true);
  assert.ok(camera.position.distanceTo(pos) < 1e-9);
  assert.equal(camera.fov, 40);
});

test('FPP (review): sichqoncha bosib turganda V — chiqishda orbit oddiy rejimda yoniq, FPP`da o`chiq', () => {
  const { controls, fpp } = setup();
  const lock = orbitLock(controls);
  lock(false); // sichqoncha klavishni bosdi
  fpp.enter(); // bosib turganda V
  lock(true); // qo'yib yubordi
  assert.equal(controls.enabled, false, 'FPP`da yoniq qolib ketdi');
  lock(false); // FPP'da bosdi
  fpp.exit(); // bosib turganda V
  assert.equal(controls.enabled, false, 'bosib turganda kamera aylanmasin');
  lock(true);
  assert.equal(controls.enabled, true, 'oddiy rejimda o`chiq qolib ketdi');
});

test('FPP (BUG-6): kamera qotiriladi — qo`llar/bosh qimirlasa ham ekrandagi nuqta o`sha klavish', () => {
  const camera = new PerspectiveCamera(40, 1.6, 0.02, 50);
  const controls = { enabled: true, target: new Vector3(), update() {} };
  const pianist = {
    ready: true,
    lastUpdateT: 0,
    firstPerson: false,
    setFirstPerson(on) { this.firstPerson = on; },
    layout: { y: { 60: 0.75 }, z: { 60: 0.1 } },
    live: { chestX: 0 },
    eyeWorld: new Vector3(0, 1.25, 0.55),
    eyeValid: true,
    handsX: [-0.2, 0.2],
  };
  const fpp = new FppView({ camera, controls, piano: { getKey: () => null }, getPianist: () => pianist });
  fpp.enter();
  fpp.update(1 / 60);
  const pos = camera.position.clone();
  const q = camera.quaternion.clone();
  assert.ok(pos.distanceTo(pianist.eyeWorld) < 1e-9);
  // Qo'llar o'ngga ketdi, torso egilib bosh surildi
  pianist.handsX = [0.3, 0.6];
  pianist.eyeWorld.set(0.08, 1.2, 0.5);
  for (let i = 0; i < 120; i++) fpp.update(1 / 60);
  assert.ok(camera.position.distanceTo(pos) < 1e-9, 'kamera surildi');
  assert.ok(camera.quaternion.angleTo(q) < 1e-6, 'kamera burildi'); // acos float xatosi ~1e-8
  // Qayta kirish — yangi ko'z nuqtasidan
  fpp.exit();
  fpp.enter();
  fpp.update(1 / 60);
  assert.ok(camera.position.distanceTo(pianist.eyeWorld) < 1e-9);
});

test('FPP (review): GLB V`dan keyin yuklansa — ko`z hisoblanmaguncha qotirilmaydi, keyin ko`z nuqtasida qotadi', () => {
  const camera = new PerspectiveCamera(40, 1.6, 0.02, 50);
  const controls = { enabled: true, target: new Vector3(), update() {} };
  // Pianist.update firstPerson=false bilan o'tgan kadr: ready, lastUpdateT bor, eyeWorld hali (0,0,0)
  const pianist = {
    ready: true,
    lastUpdateT: 0,
    firstPerson: false,
    eyeValid: false,
    setFirstPerson(on) {
      if (this.firstPerson !== !!on) this.eyeValid = false;
      this.firstPerson = !!on;
    },
    layout: { y: { 60: 0.75 }, z: { 60: 0.1 } },
    live: { chestX: 0 },
    eyeWorld: new Vector3(),
    handsX: [0, 0],
  };
  const fpp = new FppView({ camera, controls, piano: { getKey: () => null }, getPianist: () => pianist });
  fpp.enter();
  fpp.update(1 / 60);
  assert.equal(pianist.firstPerson, true);
  assert.ok(camera.position.length() > 0.1, 'kamera dunyo boshida qotdi');
  // Keyingi kadr: Pianist.update FPP rejimida ko'zni hisobladi
  pianist.eyeWorld.set(0, 1.25, 0.55);
  pianist.eyeValid = true;
  fpp.update(1 / 60);
  assert.ok(camera.position.distanceTo(pianist.eyeWorld) < 1e-9);
  const pos = camera.position.clone();
  pianist.eyeWorld.set(0.1, 1.2, 0.5);
  fpp.update(1 / 60);
  assert.ok(camera.position.distanceTo(pos) < 1e-9, 'qotgandan keyin surildi');
});
