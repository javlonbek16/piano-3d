// Boshqaruv: kuy tanlash (kutubxona paneli, Keyingi, Tasodifiy, Avto-keyingi) + Play/Pause + seek + tempo (50–200 %) + ovoz (0–100 %). Player bilan faqat public API orqali.
// Kuyni yuklash/almashtirish main.js'da (onSelect) — bu yerda faqat ko'rinish.
import { RATE_MIN, RATE_MAX } from '../player/Player.js';
import { createLicensesButton } from './licenses.js';
import { createLibraryPanel } from './library.js';
import { findSong, DROPPED_ID } from '../songs/library.js';
import { AUDIO_FX } from '../config.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export { DROPPED_ID };

const AUTO_NEXT_KEY = 'piano3d.autoNext';
// Avto-keyingi: kalit yo'q — yoqiq; '0' / '1' — foydalanuvchi tanlovi (localStorage yopiq bo'lsa ham ishlaydi)
const readAutoNext = () => {
  try {
    return localStorage.getItem(AUTO_NEXT_KEY) !== '0';
  } catch {
    return true;
  }
};
const REVERB_KEY = 'piano3d.reverb';
// Zal reverbi: kalit yo'q — yoqiq; '0' / '1' — foydalanuvchi tanlovi
const readReverb = () => {
  try {
    return localStorage.getItem(REVERB_KEY) !== '0';
  } catch {
    return true;
  }
};
const saveAutoNext = (on) => {
  try {
    localStorage.setItem(AUTO_NEXT_KEY, on ? '1' : '0');
  } catch {
    // saqlanmasa ham sessiya ichida ishlaydi
  }
};

/**
 * @param songs kutubxona paneli ro'yxati (pleylist tartibida)
 * @param onSelect (id) → void; onNext / onRandom — () → void (pleylist main.js'da)
 */
export function createControls(root, player, { songs = [], currentId, onSelect, onNext, onRandom } = {}) {
  root.innerHTML = `
    <button type="button" class="song" aria-haspopup="dialog"><span class="song-title"></span> ▾</button>
    <button type="button" class="next" title="Keyingi kuy">⏭ Keyingi</button>
    <button type="button" class="shuffle" title="Tasodifiy kuy">🔀 Tasodifiy</button>
    <button type="button" class="autonext" title="Kuy tugagach keyingisi o'zi boshlanadi">Avto-keyingi</button>
    <button type="button" class="reverb" title="Zal reverbi (konsert zali akustikasi)">Zal</button>
    <button type="button" class="play" aria-label="Play">▶ Play</button>
    <input type="range" class="seek" aria-label="Kuy joyi" min="0" max="0" step="0.1" value="0" />
    <span class="time">0:00 / 0:00</span>
    <label class="tempo">Tempo <input type="range" aria-label="Tempo" min="${RATE_MIN * 100}" max="${RATE_MAX * 100}" step="5" value="100" /><output>100 %</output></label>
    <label class="volume">Ovoz <input type="range" aria-label="Ovoz" min="0" max="100" step="1" value="100" /><output>100 %</output></label>
    <span class="status" role="status"></span>`;
  root.append(createLicensesButton());
  const songBtn = root.querySelector('.song');
  const songTitle = root.querySelector('.song-title');
  const autoBtn = root.querySelector('.autonext');
  const revBtn = root.querySelector('.reverb');
  const btn = root.querySelector('.play');
  const time = root.querySelector('.time');
  const status = root.querySelector('.status');
  const seek = root.querySelector('.seek');
  const tempo = root.querySelector('.tempo input');
  const tempoOut = root.querySelector('.tempo output');
  const vol = root.querySelector('.volume input');
  const volOut = root.querySelector('.volume output');

  // Seek: sudrash paytida faqat vaqt yozuvi, qo'yib yuborilganda (change) o'tiladi — ovoz har qadamda uzilmasin
  let dragging = false;
  seek.addEventListener('input', () => {
    dragging = true;
    time.textContent = `${fmt(Number(seek.value))} / ${fmt(player.duration)}`;
  });
  seek.addEventListener('change', () => {
    dragging = false;
    player.seek(Number(seek.value));
  });
  tempo.addEventListener('input', () => player.setRate(Number(tempo.value) / 100));
  vol.addEventListener('input', () => player.setVolume(Number(vol.value) / 100));
  // Tempo dblclick → 100 %
  tempo.addEventListener('dblclick', () => player.setRate(1));

  let selectedId = currentId ?? null;
  let droppedName = null;
  let autoNext = readAutoNext();
  const panel = createLibraryPanel({ songs, onSelect: (id) => onSelect?.(id) });
  const renderSong = () => {
    const text = selectedId === DROPPED_ID && droppedName != null ? `Fayl: ${droppedName}` : findSong(selectedId)?.title ?? player.song.title;
    songTitle.textContent = text;
    songBtn.title = text;
    songBtn.setAttribute('aria-label', `Kuy tanlash: ${text}`);
  };
  const renderAuto = () => autoBtn.setAttribute('aria-pressed', String(autoNext));
  if (player.reverb !== undefined) player.setReverb(player.reverb && readReverb());
  const renderReverb = () => revBtn.setAttribute('aria-pressed', String(!!player.reverb));
  revBtn.hidden = player.reverb === undefined || !AUDIO_FX.reverb.enabled;
  revBtn.addEventListener('click', () => {
    revBtn.blur();
    player.setReverb(!player.reverb);
    try {
      localStorage.setItem(REVERB_KEY, player.reverb ? '1' : '0');
    } catch {
      // saqlanmasa ham sessiya ichida ishlaydi
    }
  });
  songBtn.addEventListener('click', () => panel.open({ currentId: selectedId, droppedName, returnFocus: songBtn }));
  // blur: keyingi Space (pedal) / Enter tugmani qayta bosmasin — fppView tugmasidagi kabi
  root.querySelector('.next').addEventListener('click', (e) => {
    e.currentTarget.blur();
    onNext?.();
  });
  root.querySelector('.shuffle').addEventListener('click', (e) => {
    e.currentTarget.blur();
    onRandom?.();
  });
  autoBtn.addEventListener('click', () => {
    autoBtn.blur();
    autoNext = !autoNext;
    saveAutoNext(autoNext);
    renderAuto();
  });

  const renderTitle = () => {
    renderSong();
    seek.max = String(player.duration);
  };
  const render = () => {
    tempo.value = String(Math.round(player.rate * 100));
    tempoOut.textContent = `${Math.round(player.rate * 100)} %`;
    vol.value = String(Math.round(player.volume * 100));
    volOut.textContent = `${Math.round(player.volume * 100)} %`;
    renderReverb();
    btn.textContent = player.playing ? '❚❚ Pause' : '▶ Play';
    btn.setAttribute('aria-label', player.playing ? 'Pause' : 'Play');
  };
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    status.textContent = player.engine ? '' : 'Ovoz yuklanmoqda…';
    try {
      await player.toggle();
      status.textContent = '';
    } catch (err) {
      console.error(err);
      status.textContent = `Xato: ${err.message}`;
    } finally {
      btn.disabled = false;
      render();
    }
  });
  player.addEventListener('statechange', render);
  player.addEventListener('songchange', renderTitle);
  render();
  renderTitle();
  renderAuto();

  return {
    update() {
      if (dragging) return;
      const t = Math.min(Math.max(player.getTime(), 0), player.duration);
      time.textContent = `${fmt(t)} / ${fmt(player.duration)}`;
      seek.value = String(t);
    },
    setStatus(text) {
      status.textContent = text;
    },
    setSelected(id) {
      selectedId = id;
      renderSong();
    },
    /** Tashlangan fayl uchun paneldagi yozuv (bitta, har yangi faylda nomi yangilanadi) */
    setDropped(name) {
      droppedName = name;
      renderSong();
    },
    get autoNext() {
      return autoNext;
    },
    setAutoNext(on) {
      autoNext = !!on;
      saveAutoNext(autoNext);
      renderAuto();
    },
  };
}
