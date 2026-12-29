# Arxitektura — piano-3d (system-architect, 29.12.2026, qoralama → Javlonbek tasdig'i kerak)

Maqsad: brauzerda realistik 3D pianino MIDI kuyni o'zi chaladi; klavish harakati ovoz bilan bir kadrda. Faqat lokal, hamma asset `public/` ichida.

## 1. Stek — TASDIQLANDI (o'zgartirish yo'q)
Vite + three.js + Tone.js (Sampler) + @tonejs/midi. Dev port 5173/5174.

| Savol | Variantlar | Narx · xavf | Tavsiya |
|---|---|---|---|
| Ovoz | **A. Tone.js Sampler** · B. sof Web Audio (AudioBufferSourceNode + playbackRate) · C. `smplr` kutubxonasi | A: ~0.5 kun, oraliq notalarni o'zi repitch qiladi, release/attack bor; pedal va velocity qatlami yo'q → o'zimiz. B: ~2 kun, to'liq nazorat, ko'proq kod. C: velocity qatlamlari tayyor, lekin default CDN'dan yuklaydi (lokal ishlatish tekshirilmagan) | **A**. Realizm yetmasa: 2–3 velocity qatlami = 2–3 Sampler (piano/mf/forte) va gain crossfade — interfeys o'zgarmaydi |
| MIDI parser | **A. @tonejs/midi** · B. `midi-file` (past daraja) · C. o'zimiz | A: tempo xaritasini hisobga olib soniyada notes {midi, time, duration, velocity} + controlChanges (CC64 sustain) beradi. B: tick→soniya o'zimiz | **A** |
| Sinxron | **A. Vaqt funksiyasi** · B. har nota uchun `Tone.getDraw().schedule` | A: render loop har kadrda `t` ni o'qib klavish holatini nota ro'yxatidan hisoblaydi — seek/pauza/tezlik bepul, drift yo'q. B: oddiy, lekin seek/pauzada callback'larni tozalash kerak | **A** |

Ovoz sample'lari: hozircha YUKLANMAYDI (CLAUDE.local.md, 29.12) — skelet vaqtinchalik Tone sintezi bilan, `AudioEngine` ikki rejimli (`synth` | `sampler`), sample yo'li config'da. Nomzod: Salamander Grand Piano (Alexander Holm, CC-BY 3.0 — litsenziya `docs/licenses.md` da manba sahifasidan tekshirilsin), mp3/ogg, har 3-yarim ton (A, C, D#, F#), `public/samples/salamander/`; Javlonbek "ha" deganda u o'zi qo'yadi. CDN yo'q.

## 2. Audio–animatsiya sinxroni
- Audio: player o'z scheduler'i bilan (setInterval 25 ms, 250 ms oldinga, absolyut AudioContext vaqti) noteOn/noteOff/pedalni rejalashtiradi — Tone.Part emas (skelet 2e63426, qabul qilindi 29.12). Pauza/seek'da oldindan rejalangan ovozlar alohida gain node bilan o'chiriladi.
- Vizual: yagona soat `player.getTime()` = `(AudioContext.currentTime − outputLatency − startCtxTime) × rate` (pauza ofsetlari bilan). `Transport.seconds` ni to'g'ridan-to'g'ri ishlatmaslik — u lookAhead qadar oldinda bo'lishi mumkin (kodda tekshirilmagan, prototipda o'lchash).
- `requestAnimationFrame` loop: `t` → `keyAnimator.update(t)` → har klavish uchun faol nota (start ≤ t < end) va attack/release fazasi → burchak. Fon tabda rAF to'xtaydi — qaytganda vaqt funksiyasi o'zi to'g'ri holatni chizadi.
- `Tone.start()` faqat foydalanuvchi bosishida (autoplay siyosati).
- Pedal: MIDI CC64 ≥ 64 → audio'da note-off kechiktiriladi (damper), klavish esa barmoq note-off'ida ko'tariladi (realistik). Pedal modeli CC64 bo'yicha bosiladi.

## 3. Klavish modeli
- Pivot: klavishning orqa uchida (X o'qi atrofida aylanish), old qismi pastga tushadi. Max burchak ≈ 3.5–4° (oldi ~10 mm). Qora klavish ham shu.
- Velocity (0–1): **tezlikka** asosan ta'sir qiladi — bosilish 15 ms (ff) … 45 ms (pp); chuqurlik `0.75 + 0.25·v` × max (vizual ishora; haqiqiy pianinoda klavish doim tubiga yetadi). Ko'tarilish ~70 ms ease-out.
- Bir xil nota qayta bosilsa (repeat) — avval qisman ko'tarilib qayta tushadi, sakramaydi.

## 4. Modul tuzilishi (`src/`)
- `main.js` — yig'ish, rAF loop.
- `scene/` — renderer, kamera + OrbitControls, yorug'lik, `RoomEnvironment` (three ichida, yuklab olinmaydi), soya.
- `piano/` — `PianoModel` interfeysi, `ProceduralPiano`, `GltfPiano`, `keyAnimator` (faqat interfeysga bog'liq).
- `audio/` — `AudioEngine`: `load()`, `noteOn(midi, vel, time)`, `noteOff(midi, time)`, `setPedal(cc, value, time)`, `volume`. Tone shu yerda yashiringan.
- `midi/` — `loadSong(url) → Song {notes[{midi,time,dur,vel}], pedals[{time,value}], duration, title}`; @tonejs/midi faqat shu yerda.
- `player/` — soat, play/pause/seek/rate, Song'ni AudioEngine'ga rejalashtiradi, `getTime()`.
- `ui/` — qo'shiq ro'yxati (hozir `src/songs/*.json`; keyin `public/midi/index.json` + .mid, @tonejs/midi dinamik import), play/pause, progress/seek, ovoz.
Bog'liqlik bir yo'nalishli: ui → player → (audio, midi); main → scene, piano. piano audio'ni bilmaydi, faqat `t` va Song oladi.

## 5. Modelni almashtirish interfeysi (`PianoModel`)
`load(): Promise` · `object3D` · `keyRange {lo:21, hi:108}` · `getKey(midi) → {pivot: Object3D, restRotationX, isBlack}` · `getPedal('sustain'|'soft'|'sostenuto') → pivot | null` · `dispose()`.
GLB konvensiyasi (Blender skripti yoki tashqi model shunga keltiriladi): node nomlari `key_021`…`key_108` (MIDI raqami, 3 xona), `pedal_sustain|soft|sostenuto`; har node origin'i = pivot nuqtasi, mahalliy X — aylanish o'qi; birlik metr; Y yuqoriga. `GltfPiano` nomlar bo'yicha bog'laydi, yo'q klavish — yuklashda xato logi.
Birinchi bosqich: `ProceduralPiano` (tez, interfeysni sinaydi); keyin `GltfPiano` — `?model=glb` bilan almashtiriladi.

## 6. Xavflar
- Sample hajmi (Salamander to'liq ~1 GB+ ko'p qatlamli) — 1 qatlam ~ bir necha MB bilan boshlash.
- Audio kechikish (outputLatency) qurilmaga bog'liq — sozlanadigan `visualOffsetMs`.
- Tashqi GLB'da klavishlar yaxlit mesh bo'lsa — Blender'da ajratish kerak (model-variants.md).
