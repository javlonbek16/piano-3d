// Minimal boshqaruv: Play/Pause + vaqt. Player bilan faqat public API orqali.
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createControls(root, player) {
  root.innerHTML = `
    <div class="title"></div>
    <button type="button" class="play" aria-label="Play">▶ Play</button>
    <span class="time">0:00 / 0:00</span>
    <span class="status" role="status"></span>`;
  const btn = root.querySelector('.play');
  const time = root.querySelector('.time');
  const status = root.querySelector('.status');
  root.querySelector('.title').textContent = player.song.title;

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
  render();

  return {
    update() {
      time.textContent = `${fmt(Math.min(player.getTime(), player.duration))} / ${fmt(player.duration)}`;
    },
  };
}
