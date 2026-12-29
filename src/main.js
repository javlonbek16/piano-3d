import './style.css';
import { createScene } from './scene/createScene.js';
import { ProceduralPiano } from './piano/ProceduralPiano.js';
import { KeyAnimator } from './piano/KeyAnimator.js';
import { loadSong } from './midi/loadSong.js';
import { Player } from './player/Player.js';
import { createControls } from './ui/controls.js';
import bachPrelude from './songs/bach-prelude-c.json';
import testEdges from './songs/test-edges.json';

const SONGS = { bach: bachPrelude, test: testEdges }; // ?song=test — chekka klavishlar sinovi

async function main() {
  const songKey = new URLSearchParams(location.search).get('song') ?? 'bach';
  const song = await loadSong(SONGS[songKey] ?? bachPrelude);

  const piano = await new ProceduralPiano().load();
  const { renderer, scene, camera, controls } = createScene(document.getElementById('app'), { floorY: piano.floorY });
  scene.add(piano.object3D);

  const animator = new KeyAnimator(piano);
  animator.setSong(song);
  const player = new Player(song);
  const ui = createControls(document.getElementById('controls'), player);

  renderer.setAnimationLoop(() => {
    animator.update(player.getVisualTime(), player.fromTime);
    controls.update();
    ui.update();
    renderer.render(scene, camera);
  });

  if (import.meta.env.DEV) {
    // QA avtomatik tekshiruvi uchun (faqat dev rejim)
    window.__piano = {
      song,
      player,
      piano,
      getTime: () => player.getTime(),
      keyAngle: (midi) => piano.getKey(midi)?.pivot.rotation.x ?? null,
      pedalAngle: () => piano.getPedal('sustain').rotation.x - piano.getPedal('sustain').userData.restRotationX,
      get level() {
        return player.engine?.level ?? 0;
      },
      get activeVoices() {
        return player.engine?.activeVoices ?? 0;
      },
    };
  }
}

main().catch((err) => {
  console.error(err);
  document.getElementById('controls').textContent = `Xato: ${err.message}`;
});
