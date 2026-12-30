// Scheduler taymeri Web Worker ichida: fon tab'da main thread taymerlari (setInterval) ~1 s gacha
// sekinlashtiriladi, Worker taymerlari esa yo'q. Xabar: { cmd: 'start', id, ms } | { cmd: 'stop' } → har ms da id.
let timer = null;
self.onmessage = ({ data }) => {
  clearInterval(timer);
  timer = null;
  if (data.cmd === 'start') {
    const { id, ms } = data;
    timer = setInterval(() => self.postMessage(id), ms);
  }
};
