// Boshqaruv: kuy tanlash + Play/Pause + seek + tempo (50–200 %) + ovoz (0–100 %). Player bilan faqat public API orqali.
// Kuyni yuklash/almashtirish main.js'da (onSelect) — bu yerda faqat ko'rinish.
import { RATE_MIN, RATE_MAX } from '../player/Player.js';
import { createLicensesButton } from './licenses.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const DROPPED_ID = 'dropped';

export function createControls(root, player, { songs = [], currentId, onSelect } = {}) {
  root.innerHTML = `
    <select class="song" aria-label="Kuy tanlash"></select>
    <div class="title"></div>
    <button type="button" class="play" aria-label="Play">▶ Play</button>
    <input type="range" class="seek" aria-label="Kuy joyi" min="0" max="0" step="0.1" value="0" />
    <span class="time">0:00 / 0:00</span>
    <label class="tempo">Tempo <input type="range" aria-label="Tempo" min="${RATE_MIN * 100}" max="${RATE_MAX * 100}" step="5" value="100" /><output>100 %</output></label>
    <label class="volume">Ovoz <input type="range" aria-label="Ovoz" min="0" max="100" step="1" value="100" /><output>100 %</output></label>
    <span class="status" role="status"></span>`;
  root.append(createLicensesButton());
  const select = root.querySelector('.song');
  const title = root.querySelector('.title');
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

  for (const s of songs) select.append(new Option(s.title, s.id));
  if (currentId) select.value = currentId;
  select.addEventListener('change', () => onSelect?.(select.value));

  const renderTitle = () => {
    title.textContent = player.song.title;
    seek.max = String(player.duration);
  };
  const render = () => {
    tempo.value = String(Math.round(player.rate * 100));
    tempoOut.textContent = `${Math.round(player.rate * 100)} %`;
    vol.value = String(Math.round(player.volume * 100));
    volOut.textContent = `${Math.round(player.volume * 100)} %`;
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
      select.value = id;
    },
    /** Tashlangan fayl uchun ro'yxatdagi yozuv (bitta, har yangi faylda nomi yangilanadi) */
    setDropped(name) {
      let opt = select.querySelector(`option[value="${DROPPED_ID}"]`);
      if (!opt) select.append((opt = new Option('', DROPPED_ID)));
      opt.textContent = `Fayl: ${name}`;
    },
  };
}
