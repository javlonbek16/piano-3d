// Minimal boshqaruv: kuy tanlash + Play/Pause + vaqt. Player bilan faqat public API orqali.
// Kuyni yuklash/almashtirish main.js'da (onSelect) — bu yerda faqat ko'rinish.
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const DROPPED_ID = 'dropped';

export function createControls(root, player, { songs = [], currentId, onSelect } = {}) {
  root.innerHTML = `
    <select class="song" aria-label="Kuy tanlash"></select>
    <div class="title"></div>
    <button type="button" class="play" aria-label="Play">▶ Play</button>
    <span class="time">0:00 / 0:00</span>
    <span class="status" role="status"></span>`;
  const select = root.querySelector('.song');
  const title = root.querySelector('.title');
  const btn = root.querySelector('.play');
  const time = root.querySelector('.time');
  const status = root.querySelector('.status');

  for (const s of songs) select.append(new Option(s.title, s.id));
  if (currentId) select.value = currentId;
  select.addEventListener('change', () => onSelect?.(select.value));

  const renderTitle = () => {
    title.textContent = player.song.title;
  };
  const render = () => {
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
      time.textContent = `${fmt(Math.min(player.getTime(), player.duration))} / ${fmt(player.duration)}`;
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
