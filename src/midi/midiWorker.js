// MIDI parse alohida oqimda (BUG-3: 5 MB gacha fayl asosiy oqimni daqiqalab qotirardi).
import { parseMidi } from './parseMidi.js';

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ song: await parseMidi(data) });
  } catch (err) {
    self.postMessage({ error: err?.message ?? String(err) });
  }
};
