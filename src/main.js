import './style.css';
import { createScene } from './scene/createScene.js';
import { ProceduralPiano } from './piano/ProceduralPiano.js';
import { GltfPiano } from './piano/GltfPiano.js';
import { KeyAnimator } from './piano/KeyAnimator.js';
import { songFromMidi } from './midi/loadSong.js';
import { SongError, checkMidiFile, titleFromFileName, sizeDetail, MAX_MIDI_NOTES } from './midi/midiFile.js';
import { Player } from './player/Player.js';
import { createControls, DROPPED_ID } from './ui/controls.js';
import { attachDropZone } from './ui/dropZone.js';
import { DEFAULT_SONG_ID, findSong, visibleSongs, loadEntry } from './songs/library.js';

/** Kutilgan xato (SongError) — warning, boshqasi — error; UI uchun matn qaytaradi */
/** ?model=procedural — protsedurali royal; aks holda GLB, yuklanmasa protsedurali fallback */
async function loadPiano() {
  if (new URLSearchParams(location.search).get('model') !== 'procedural') {
    try {
      return await new GltfPiano().load();
    } catch (err) {
      console.warn(`[model] GLB yuklanmadi, protsedurali royal ishlatiladi: ${err.message}`);
    }
  }
  return new ProceduralPiano().load();
}

const report = (err) => {
  if (err instanceof SongError) console.warn(`[song] ${err.message}`);
  else console.error(err);
  return err instanceof SongError ? err.message : `Xato: ${err.message}`;
};

async function main() {
  // ?song=<id> — boshlang'ich kuy (masalan ?song=test — chekka klavishlar sinovi)
  let currentId = new URLSearchParams(location.search).get('song') ?? DEFAULT_SONG_ID;
  if (!findSong(currentId)) currentId = DEFAULT_SONG_ID;
  let initError = null;
  let song;
  try {
    song = await loadEntry(currentId);
  } catch (err) {
    initError = report(err);
    currentId = DEFAULT_SONG_ID;
    song = await loadEntry(currentId);
  }

  const piano = await loadPiano();
  const { renderer, scene, camera, controls } = createScene(document.getElementById('app'), {
    floorY: piano.floorY,
    cameraLimits: piano.cameraLimits,
  });
  scene.add(piano.object3D);

  const animator = new KeyAnimator(piano);
  animator.setSong(song);
  const player = new Player(song);

  let droppedSong = null;
  let seq = 0; // eng oxirgi tanlov yutadi: kech kelgan eski yuklash e'tiborsiz qoladi

  // Eski kuy darhol to'xtaydi, klavish/pedal dam holatiga; chalayotgan bo'lsa yangisi boshidan boshlanadi (AC-12)
  const switchTo = async (next, id) => {
    const resume = player.playing;
    player.setSong(next);
    animator.setSong(next);
    currentId = id;
    ui.setSelected(id);
    if (resume) await player.play();
  };

  /** Kutubxonadan (yoki tashlangan fayl yozuvidan) tanlash. Xatoda joriy kuy o'zgarmaydi. */
  async function selectSong(id) {
    const token = ++seq;
    ui.setStatus('Yuklanmoqda…');
    try {
      const next = id === DROPPED_ID && droppedSong ? droppedSong : await loadEntry(id);
      if (token !== seq) return { ok: false, reason: 'stale' };
      await switchTo(next, id);
      ui.setStatus('');
      return { ok: true };
    } catch (err) {
      if (token === seq) {
        ui.setSelected(currentId);
        ui.setStatus(report(err));
      }
      return { ok: false, reason: err.reason ?? 'error', message: err.message };
    }
  }

  /** Tashlangan fayl: nom/hajm → MThd → parse → nota bor. Xatoda joriy holat buzilmaydi (AC-17) */
  async function loadFile(file) {
    const bad = checkMidiFile(file);
    if (bad) {
      const err = new SongError(bad, bad === 'size' ? sizeDetail(file.size) : undefined);
      ui.setStatus(report(err));
      return { ok: false, reason: bad, message: err.message };
    }
    const token = ++seq;
    ui.setStatus("Fayl o'qilmoqda…");
    try {
      const next = await songFromMidi(await file.arrayBuffer(), titleFromFileName(file.name), { maxNotes: MAX_MIDI_NOTES });
      if (token !== seq) return { ok: false, reason: 'stale' };
      droppedSong = next;
      ui.setDropped(next.title);
      await switchTo(next, DROPPED_ID);
      ui.setStatus(player.playing ? '' : 'Fayl tayyor — ▶ Play bosing');
      return { ok: true };
    } catch (err) {
      if (token === seq) ui.setStatus(report(err));
      return { ok: false, reason: err.reason ?? 'error', message: err.message };
    }
  }

  const ui = createControls(document.getElementById('controls'), player, {
    songs: visibleSongs(currentId),
    currentId,
    onSelect: selectSong,
  });
  if (initError) ui.setStatus(initError);
  attachDropZone({ onFile: loadFile });

  renderer.setAnimationLoop(() => {
    animator.update(player.getVisualTime(), player.fromTime);
    controls.update();
    ui.update();
    renderer.render(scene, camera);
  });

  if (import.meta.env.DEV) {
    // QA avtomatik tekshiruvi uchun (faqat dev rejim)
    window.__piano = {
      get song() {
        return player.song;
      },
      get songId() {
        return currentId;
      },
      loadSongById: selectSong, // → { ok, reason?, message? }
      loadFile, // File/Blob ({ name, size, arrayBuffer }) — drop bilan bir xil yo'l
      player,
      piano,
      getTime: () => player.getTime(),
      keyAngle: (midi) => piano.getKey(midi)?.pivot.rotation.x ?? null,
      pedalAngle: () => piano.getPedal('sustain').rotation.x - piano.getPedal('sustain').userData.restRotationX,
      get level() {
        return player.engine?.level ?? 0;
      },
      /** BUG-1 o'lchovi: { events, late, lateMaxMs, tickGapMaxMs } — oxirgi play/seek'dan beri */
      get timing() {
        return player.timing;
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
