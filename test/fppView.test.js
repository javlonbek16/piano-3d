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
