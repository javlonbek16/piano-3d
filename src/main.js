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
import { Pianist } from './pianist/Pianist.js';
import { hashString } from './pianist/reactions.js';
import { attachUserPlay } from './input/attachUserPlay.js';
import { FppView } from './scene/fppView.js';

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
  // F5: foydalanuvchi chalishi (sichqoncha + klaviatura), avtomatik chalish bilan bir vaqtda.
  // userPlay — EventTarget: 'noteon' {midi, velocity, source, time}, 'noteoff' {midi, source, time}, 'sustain' {down, time}
  const userPlay = attachUserPlay({ piano, getCamera: () => camera, renderer, controls, player });
  // FPP (Javlonbek 30.12): pianinochi qo'llari foydalanuvchi notalarini bosadi; ovoz UserPlay'da darhol
  userPlay.addEventListener('noteon', (e) => pianist?.liveNoteOn(e.detail.midi, e.detail.velocity, e.detail.time));
  userPlay.addEventListener('noteoff', (e) => pianist?.liveNoteOff(e.detail.midi, e.detail.time));
  const fpp = new FppView({ camera, controls, piano, getPianist: () => pianist });
  fpp.attachKey(window);

  // Pianinochi: ?pianist=0 — pianist.glb umuman so'ralmaydi (rollback). Yuklanmasa — warn, piano avvalgidek ishlaydi.
  // Yuklash kutilmaydi: piano/ovoz darhol tayyor, pianinochi kelgach sahnaga qo'shiladi.
  let pianist = null;
  const params = new URLSearchParams(location.search);
  if (params.get('pianist') !== '0') {
    // Standart kamera pianinochi orqasida — klavishlarni yopadi. Foydalanuvchi hali aylantirmagan bo'lsa,
    // pianinochi kelgach o'ng-old yarim burchakka (azimut ~53°, chegara ±72°) o'tadi.
    let cameraTouched = false;
    controls.addEventListener('start', () => (cameraTouched = true));
    const seedParam = params.get('seed');
    const seed = seedParam == null ? 0 : Number.isFinite(Number(seedParam)) ? Number(seedParam) | 0 : hashString(seedParam);
    const p = new Pianist(piano, { seed });
    p.load()
      .then(() => {
        scene.add(p.object3D);
        if (!cameraTouched && !fpp.active) {
          camera.position.set(1.05, 0.85, 0.85);
          controls.update();
        }
        p.setSong(player.song);
        pianist = p;
      })
      .catch((err) => console.warn(`[pianist] pianist.glb yuklanmadi, pianinochisiz davom etiladi: ${err.message}`));
  }

  let droppedSong = null;
  let seq = 0; // eng oxirgi tanlov yutadi: kech kelgan eski yuklash e'tiborsiz qoladi

  // Eski kuy darhol to'xtaydi, klavish/pedal dam holatiga; chalayotgan bo'lsa yangisi boshidan boshlanadi (AC-12)
  const switchTo = async (next, id) => {
    const resume = player.playing;
    player.setSong(next);
    animator.setSong(next);
    try {
      pianist?.setSong(next);
    } catch (err) {
      // Pianinochi rejasi qurilmasa — eski kuyda qolmasin: notasiz (qo'llar dam holatida), ovoz/klavish ishlayveradi
      console.warn(`[pianist] kuy rejasi qurilmadi: ${err.message}`);
      pianist.setSong({ ...next, notes: [], pedals: [] });
    }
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
  document.getElementById('controls').append(fpp.createButton());

  let lastFrame = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    // Yagona soat: klavish va pianinochi bitta t dan (pauzada klavish dam holatida, pianinochi t da qotadi)
    const t = player.getTime();
    animator.update(player.playing ? t : null, player.fromTime);
    userPlay.update(); // foydalanuvchi bosgan klavishlar kuy burchagi ustidan (max)
    pianist?.update(t, player.playing, player.fromTime, player.rate);
    if (fpp.active) fpp.update(dt); // OrbitControls.update kamerani target'ga burib yuboradi — FPP'da chaqirilmaydi
    else controls.update();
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
    // Foydalanuvchi chalishi (F5, AC-15/16): o'sha userPlay obyekti — press(midi)/release(midi) (manba 'dev'),
    // held (midi[]), octave (C4 → 4), sustain, addEventListener('noteon' | 'noteoff' | 'sustain'), keyAngle(midi)
    window.__userPlay = Object.assign(userPlay, { keyAngle: window.__piano.keyAngle });
    // Pianinochi (QA docs/qa/pianist-checklist.md): hand 'L' | 'R', finger 1..5
    // FPP (QA): toggle(), active, eye — [x, y, z] ko'z nuqtasi, mode — 'live' | 'midi'
    window.__fpp = {
      toggle: () => fpp.toggle(),
      get active() {
        return fpp.active;
      },
      get eye() {
        return pianist?.eyeWorld.toArray() ?? null;
      },
      get mode() {
        return pianist?.mode ?? null;
      },
    };
    window.__pianist = {
      get ready() {
        return !!pianist?.ready;
      },
      tipWorld: (hand, finger) => pianist?.tipWorld(hand, finger) ?? null, // → [x, y, z]
      activeFinger: (midi) => pianist?.activeFinger(midi) ?? null, // → {hand, finger} | null (joriy t da)
      morph: (name) => pianist?.morphW[name] ?? null, // → 0..1
      clip: (name) => pianist?.clipWeight(name) ?? null, // → og'irlik
      get updateMs() {
        return pianist?.updateMs ?? null; // oxirgi kadr
      },
      get lastUpdateT() {
        return pianist?.lastUpdateT ?? null;
      },
      get dropped() {
        return pianist?.dropped ?? null; // vizual tashlangan notalar
      },
      get plan() {
        return pianist?.plan ?? null; // { hand[i], finger[i], hands[h].seg* }
      },
      pianist: () => pianist,
    };
  }
}

main().catch((err) => {
  console.error(err);
  document.getElementById('controls').textContent = `Xato: ${err.message}`;
});
