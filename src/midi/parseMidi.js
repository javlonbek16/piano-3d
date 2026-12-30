// MIDI baytlari → xom Song (normalize'dan oldin). Worker'da ham, asosiy oqimda ham ishlaydi (DOM'siz).
export async function parseMidi(buffer) {
  // @tonejs/midi faqat MIDI fayl kerak bo'lganda yuklanadi (CJS paket: named yoki default eksport)
  const mod = await import('@tonejs/midi');
  const Midi = mod.Midi ?? mod.default.Midi;
  const midi = new Midi(buffer);
  const notes = [];
  const pedals = [];
  for (const track of midi.tracks) {
    if (track.channel === 9) continue; // 10-kanal — zarbli cholg'u, pianinoda chalinmaydi (TZ F3)
    for (const n of track.notes) notes.push({ midi: n.midi, time: n.time, dur: n.duration, vel: n.velocity });
    for (const cc of track.controlChanges[64] ?? []) pedals.push({ time: cc.time, value: Math.round(cc.value * 127) });
  }
  return { title: midi.name, notes, pedals, duration: midi.duration };
}
