# Pianinochi animatsiyasi — qaror (system-architect, 29.12.2026)

Asos: decisions.md 29.12 — Javlonbek: to'liq odam Blender'da noldan, "har xil reactionlar haqiqiy bo'lsin". Kuy ixtiyoriy MIDI (drag&drop) → har nota uchun oldindan yozilgan klip bo'lmaydi.

## 1. Variantlar
| | Narx | Xavf | |
|---|---|---|---|
| A. Faqat Blender bake | har kuyga Blender'da ishlov, drag&drop'da ishlamaydi | talabni bajarmaydi | ✗ |
| B. Hammasi jonli (three.js) | ~5–6 kun, tana/yuz ham kodda | tana "robot"dek, harakat sifati kodga bog'liq | ✗ |
| **C. Aralash** | ~4–5 kun (TA 2–3, FE 3) | qo'l IK + teri og'irliklari (weights) | **✓ tavsiya** |

**C:** Blender'da bake: tana/yuz/ta'zim klip va additive looplar. three.js'da jonli: qo'l (2 suyakli analitik IK), barmoqlar (protsedurali bukish), qarash, reaksiya og'irliklari. three: `AnimationMixer` + `AnimationUtils.makeClipAdditive` (docs, Context7 29.12; kodda tekshirilmagan).

## 2. Ijro algoritmi (`src/pianist/`, piano audio'ni bilmaydi — faqat `t` va Song oladi)
- **Holat = f(t)**: Song yuklanganda bir marta `plan(song)` → har nota uchun {hand, finger, handPos segmenti}. Kadrda faqat `update(t)`; seek/pauza/tempo bepul. setTimeout yo'q, yagona soat `player.getTime()` (keyAnimator bilan bir xil).
- **Qo'llarga bo'lish**: bir vaqtdagi notalar (±30 ms) guruhi; har guruh joriy qo'l pozitsiyasi yaqinroq qo'lga, LH.x < RH.x; qo'l oralig'i ≤ oktava (8 oq klavish, BUG-4 30.12: avval 10), ≤ 5 nota. Ortiqchasi — vizual tashlanadi (ovoz baribir chalinadi).
- **Barmoq (har qo'l, Viterbi DP, 5 holat, O(N·25))**: narx = pozitsiya almashtirish + qora klavishda 1/5-barmoq jarimasi + kesishish (faqat 1-barmoq 3/4 ostidan, yo'nalish bo'yicha) + oraliqning barmoq juftiga mosligi. Akkord: balandlik bo'yicha tartiblab 1→5 (LH teskari).
- **Pozitsiya almashtirish**: keyingi nota yetmasa — sakrash oldingi nota qo'yilganda yoki `onset − 150 ms` dan boshlanadi, bilak 2–4 sm ko'tarilib yoy bo'ylab; oraliq < 60 ms — minimal ko'tarilish. Sustain (CC64) bosilgan bo'lsa barmoq notani erta qo'yib ketishi mumkin.
- **Tegish vaqti**: barmoq `[time − a, time]` da tushadi (a = 120 ms pp … 60 ms ff, ko'tarilish balandligi velocity bilan), `t = note.time` da klavish yuzasiga tegadi; bosilish davomida uchi klavish pivot'iga biriktiriladi (birga tushadi), `time + dur` da ko'tariladi. Tempo 200 % da a ≥ 40 ms clamp.
- **Tana**: tirsak/elka uchun torso qo'llar o'rtasiga qarab og'adi (spine yaw/roll ±10°) — chetki oktavalar (key_021/key_108) shusiz yetmaydi.
- O'ng oyoq `foot_R` CC64 bo'yicha sustain pedalni bosadi (pedal pivot bilan bir vaqtda).

## 3. GLB konvensiyasi (`public/models/pianist.glb`, alohida fayl; metr, Y yuqoriga, piano bilan bir koordinata)
- Suyaklar: `root, hips, spine_01, spine_02, chest, neck, head, eye_L|R, jaw`; `clavicle_L|R, upperarm_L|R, forearm_L|R, hand_L|R`; barmoqlar `thumb|index|middle|ring|pinky_01..03_L|R`; oyoq `thigh, calf, foot, toe _L|R`. ≤ 65 suyak.
- Bo'sh nuqtalar (empty): `tip_<finger>_L|R` (uch — uzunlik o'lchovi), `ik_hand_L|R`, `pole_elbow_L|R`, `look_target`; bench ichida `seat`.
- Shape key (head mesh `pianist_head`, glTF morph target nomlari saqlansin): `blink_L, blink_R, brow_up, brow_down, mouth_serious, mouth_focused, mouth_smile, jaw_open`.
- Kliplar: `pose_sit` (asos), `idle_breath` (loop 4 s), `sway_slow`, `sway_fast` (additive loop), `nod` (additive, 0.4 s), `hands_lap`, `bow_seated` (v1), `bow_stand` (v2, ixtiyoriy).
- Aniqlik (TA bilan 29.12): `bench` — statik node pianist.glb ichida (~2k, budjetdan tashqari), `seat` uning bolasi. Additive kliplar oddiy klip sifatida eksport qilinadi, 0-kadri = `pose_sit`; frontend yuklashda `makeClipAdditive(clip, 0)`. `ik_*`/`pole_*`/`look_target` — `root` bolasi; `tip_*` — `<finger>_03` bolasi. Tos joyi (z ≈ 0.70) oyoq `pedal_sustain` ga yetmasa oldinga suriladi, lekin ustuvorlik — qo'llarning key_021…key_108 ga yetishi.
- Budjet: ≤ 60k uchburchak, GLB ≤ 6 MB, tekstura ≤ 2048² (30.12, Javlonbek "odamni realroq qil!" — realizm 4; avval 30k → 35k); 1 SkinnedMesh + bosh; FPS ≥ 50 (1080p) QA'da tasdiqlangan.

## 4. Reaksiya qatlami (`reactions.js`, f(t, seed))
- Seed = hash(song.title) ⊕ `?seed=`; tasodif per-kadr `Math.random` emas, seed'li value-noise t bo'yicha → seek'da ham bir xil.
- Nafas: 12–16/min, baland qismda tezroq. Ko'z qisish: 2–6 s oralig'ida + fraza chegarasida (pauza > 0.6 s), 120 ms.
- Qarash: `look_target` keyingi 300 ms da sakraydigan qo'lga, ba'zan nota tokchasiga.
- Tebranish/irg'ash: amplituda = 2 s oynadagi o'rtacha velocity, chastota = beat (Song.tempos dan; yo'q bo'lsa onset zichligidan); kuchli downbeat'da `nod`.
- Yuz: asos `serious`; nota zich/forte → `focused + brow_down`; piano lirik → yengil `smile`. Oxirgi notadan 1 s keyin: qo'llar `hands_lap` → `mouth_smile` → `bow_seated`.

## 5. Masshtab (model v2, feat/blender-model 0ab652b, docs/model-status.md)
Klavish yuzasi y ≈ 0, pol y = −0.72, oq qadam 23.5 mm, klavishlar +Z ga (old qirra z ≈ +0.15) → pianinochi +Z tomonda, −Z ga qarab. Bo'y ~1.75 m; o'rindiq y ≈ −0.23 (poldan 0.49), tos klavish old qirrasidan ~0.55 m; ko'krak markazi key_060 ro'parasida, tirsak ≈ klavish balandligida. Joylashuv koddagi konstanta, kalibrovka — klavish world pozitsiyasidan (`getKey(midi).pivot`).

## 6. Bosqichlar va rollback
P1 rig + statik o'tirish sahnada → P2 qo'l IK + pozitsiya → P3 barmoq + fingering → P4 reaksiyalar → P5 ta'zim. Har bosqich alohida branch/QA. Rollback: `?pianist=0` (piano/ovoz pianinochiga bog'liq emas). Egalar: rig/shape key/kliplar — technical-artist (bpy skript, yuklash yo'q); `src/pianist/*` — frontend-developer. Ochiq savol (Javlonbek): v1'da o'tirib ta'zim yetarlimi.
