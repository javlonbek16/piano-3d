# Pianinochi QA test-case va xavflar (qa-engineer, 30.12.2026, v1)

Asos: docs/pianist-animation.md (architect 29.12), decisions.md 29.12. Bosqichlar P1–P5, har biri alohida QA.

## DEV hook (avtomatik tekshiruv uchun, iltimos qo'shing)
`window.__pianist` (faqat DEV): `ready`, `tipWorld(hand, finger)` → {x,y,z}, `activeFinger(midi)` → {hand, finger}|null,
`plan` (nota → hand/finger/segment), `morph(name)` → 0..1, `clip(name)` → weight, `lastUpdateT`, `updateMs` (oxirgi kadr), `dropped` (vizual tashlangan nota soni).

## A. Barmoq ↔ klavish sinxroni (P2–P3)
- S1 `t = note.time` da shu nota barmog'i uchi klavish yuzasidan ≤ 5 mm (tipWorld vs getKey(midi).pivot); `[time−a, time]` dan oldin tegmaydi.
- S2 Bosilish davomida uch klavish bilan birga tushadi (keyAngle bilan farq ≤ 2 mm); `time+dur` da ko'tariladi.
- S3 Ovoz va barmoq bitta soat: `player.getTime()` — tegish vaqti vs noteOn farqi ≤ 1 kadr (BUG-1 sekin kadr holatida ham).
- S4 Akkord 1→5 (LH teskari); 5+ notali akkord/oraliq > 10 oq klavish → ortiqchasi vizual tashlanadi, ovoz baribir chalinadi (`dropped` > 0, activeVoices to'liq).
- S5 Chekka: key_021 (A0) va key_108 (C8) — qo'l yetadi, torso og'adi (±10° dan oshmaydi), qo'l korpus ichiga kirmaydi.
- S6 Qo'llar kesishmaydi: har kadrda LH.x < RH.x; tez sakrash (< 60 ms) — teleport yo'q (bilak tezligi chegarasi).
- S7 Qora klavish 1/5 barmoq kam; 1-barmoq ostidan o'tish to'g'ri yo'nalishda.
- S8 Tempo 50 % / 200 %: a ≥ 40 ms clamp, sinxron S1 saqlanadi.
- S9 Sustain (CC64) — foot_R pedal pivot bilan bir vaqtda; CC64 yo'q faylda oyoq qimirlamaydi (Mutopia fayllarda CC64 yo'q!).

## B. Seek / pause / kuy almashtirish
- K1 Pauza: qo'l/barmoq joyida qotadi, klavishga tegmaydi; nafas/ko'z qisish wall-clock'da davom etadi (frontend kelishuvi 30.12).
- K2 Seek oldinga/orqaga (o'rtaga, boshiga, oxiriga yaqin): bir kadrda to'g'ri poza, oraliq "uchish" yo'q, osilib qolgan bosilgan barmoq yo'q.
- K3 Bir xil t ga ikki marta seek → qo'l/barmoq/tana/yuz reaksiyasi bir xil (seed, Math.random yo'q); istisno: nafas va ko'z qisish (wall-clock).
- K4 Kuy almashtirish (AC-12) va MIDI drop: eski plan tashlanadi, qo'llar yangi kuy boshiga; tez ketma-ket 3 almashtirish — xato/leak yo'q.
- K5 Kuy oxiri: oxirgi notadan ~1 s keyin hands_lap → smile → bow_seated, bir marta; keyin seek orqaga — ta'zim bekor, qayta chaladi.
- K6 Bo'sh/faqat zarbli kuy (0 nota): pianinochi o'tiradi, xato yo'q.

## C. Unumdorlik (FPS)
- F1 `plan(song)` 100k notada (limit) ≤ 1 s va asosiy oqimni qotirmaydi (yoki worker); 10k notada ≤ 100 ms.
- F2 Kadrda `update(t)` ≤ 2 ms (desktop); pianinochi bilan va `?pianist=0` FPS farqi ≤ 10 %.
- F3 Uchburchak ≤ 30k (pianist) + piano jami < 100k; tekstura ≤ 1024²; draw call soni hisobotda.
- F4 Fon tabdan qaytish / uzun pauza (dt katta) — qo'l "sakramaydi", mixer dt clamp.
- F5 Uzun ijro (10 daqiqa yoki Turk marshi ×3) — xotira o'smaydi (heap), GC to'xtalishi yo'q.

## D. Rollback `?pianist=0` va fallback
- R1 `?pianist=0`: pianist.glb SO'RALMAYDI (network), ovoz/klavish/pedal/kamera to'liq ishlaydi, konsolda xato yo'q.
- R2 pianist.glb 404/abort → warn, piano ishlashda davom etadi (sahna qora/qotib qolmaydi).
- R3 `?model=procedural` + pianinochi: joylashuv kalibrovkasi getKey(midi).pivot'dan — qo'l procedural klavishga ham tegadi (yoki pianinochi o'chiriladi — qaror kerak).
- R4 `?seed=` turli qiymat — reaksiya farq qiladi, ijro (barmoq) farq qilmaydi.

## E. Vizual (P1)
- V1 O'tirish: banketka polda, tos o'rindiqda, oyoq poldan o'tmaydi, piano korpusi bilan kesishish yo'q (yon/old/yuqori kamera).
- V2 Shape key nomlari (blink_L/R, brow_*, mouth_*, jaw_open) GLB'da saqlangan; ko'z qisish 120 ms, 2–6 s oralig'i.
- V3 Kamera zoom/orbit (E9 9 holat) pianinochi tanasiga kirmaydi yoki ichidan ko'rinmaydi.

## Xavflar (dev uchun)
1. Ikki soat: mixer `clock.getDelta()` va `player.getTime()` aralashsa — pauza/seek/tempo'da poza ovozdan ajraladi. Faqat t'dan hisoblang.
2. Seek'da IK oldingi holatdan interpolyatsiya qilsa — uchish/teleport; f(t) sof bo'lishi kerak.
3. Viterbi O(N·25) katta faylda asosiy oqimda — 100k nota × 2 qo'l; worker yoki bo'laklash.
4. ±30 ms guruhlash tempo 200 % da (haqiqiy vaqt vs musiqa vaqti) — qaysi vaqtda guruhlanadi, aniq bo'lsin.
5. Additive klip 0-kadr = pose_sit; makeClipAdditive noto'g'ri referens → tana "uchib" ketadi.
6. Skinned mesh frustum culling (bounding sphere bind pozada) — qo'l kadrda yo'qolishi.
7. `?pianist=0` da ham pianist.glb fetch qilinsa — rollback to'liq emas.
8. BUG-1 (sekin kadrda audio kechikishi) ochiq — sinxron test SwiftShader'da emas, haqiqiy GPU yoki kichik viewport'da baholanadi.
