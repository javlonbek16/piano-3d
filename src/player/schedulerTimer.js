// Scheduler taymeri: imkon bo'lsa Web Worker (schedulerWorker.js), aks holda (Node testlar, Worker xatosi) setInterval.
// Har start()/stop() id'ni oshiradi — oldingi sessiyadan navbatda qolgan tick xabarlari onTick'ga yetib bormaydi.
export function createSchedulerTimer(onTick, ms) {
  let id = 0;
  let running = false;
  let interval = null;
  let worker = null;
  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./schedulerWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (running && data === id) onTick();
      };
      worker.onerror = () => {
        // Worker ishga tushmasa — setInterval'ga o'tiladi, joriy sessiya davom etadi
        worker.terminate();
        worker = null;
        if (running && interval === null) interval = setInterval(onTick, ms);
      };
    } catch {
      worker = null;
    }
  }
  return {
    start() {
      this.stop();
      running = true;
      if (worker) worker.postMessage({ cmd: 'start', id, ms });
      else interval = setInterval(onTick, ms);
    },
    stop() {
      running = false;
      id++;
      worker?.postMessage({ cmd: 'stop' });
      clearInterval(interval);
      interval = null;
    },
    dispose() {
      this.stop();
      worker?.terminate();
      worker = null;
    },
  };
}
