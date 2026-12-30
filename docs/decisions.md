# Qarorlar (texnik, TZ ichida)

Format: sana · kim · qaror · sabab · qaytarish mumkinmi

- 29.12 · team-lead · Loyiha turi shaxsiy (README, Javlonbek 29.12) · lokal commit, push yo'q · —
- 29.12 · team-lead · Branch ishi .worktrees/ ichida, QA+review o'tgach lokal ff-merge main'ga · Desktop toza, push yo'q · ha
- 29.12 · javlonbek-team-lead · Fayl yuklash (sample/MIDI/model) faqat Javlonbek 'ha'si bilan; skelet sintez + config'dagi sample yo'li · Javlonbek javobi kutilmoqda · ha
- 29.12 · team-lead · Klaviatura sxemasi TZ bo'yicha, standart velocity 80 (keyin Shift = forte) · BA tavsiyasi · ha
- 29.12 · team-lead · Tempo diapazoni 50–200 %, maqsad fps ≥ 50 · BA tavsiyasi · ha
- 29.12 · Javlonbek (team-lead sessiyasida, 29.12: "keraklilarni claude in chrome dan foydalanib modellarni yuklab olsang ham mayli") · Kerakli 3D modellarni Chrome orqali yuklash ruxsat; manba fayllar assets-src/ (git'ga kirmaydi) · ha
- 29.12 · Javlonbek (team-lead sessiyasida: "bo'ldi maqul A lekin realroq bo'lsin") · 3D model: (b) Blender bpy → GLB, realistik grand royal; technical-artist yollandi · ha
- 29.12 · Javlonbek (team-lead sessiyasida: "qani odam? odam bosmayaptiku tugmalarni" → variant "To'liq odam, o'zimiz yasaymiz") · Stulda o'tirgan pianinochi (tana, bosh, qo'llar, barmoqlar) Blender'da noldan, barmoqlar notaga qarab klavish bosadi; yuklash yo'q; ~4–6 kun; TZ kengaytmasi · ha
- 29.12 · Javlonbek (team-lead sessiyasida: "har xil reactionlar haqiqy bo'lsin") · Pianinochi tirik ko'rinsin: nafas, ko'z qisish, qo'llarga/notaga qarash, musiqaga qarab tana tebranishi va bosh irg'ashi (tempo/dinamikaga bog'liq), yuz ifodalari (shape key: jiddiy, berilgan, tabassum), kuy oxirida tabassum/ta'zim · ha
- 29.12 · Javlonbek (team-lead sessiyasida, variant "Ha, ovoz namunalari ham") · 6 ta Mutopia MIDI + Salamander minimal (30 mp3, 2 MB) yuklandi, USE_SAMPLES=true (feat/stage2 cc08676) · ha
- 29.12 · team-lead · Pianinochi animatsiyasi: aralash yo'l (bake + jonli IK), docs/pianist-animation.md; v1 da ta'zim o'tirgan holda, tik turib ta'zim v2'da · architect tavsiyasi · ha
- 30.12 · frontend-developer · pianist.glb feat/stage2 ga faqat GLB ko'chirish emas, `git merge feat/pianist` (5cf03ed) bilan olindi: bpy skript, docs, preview birga keladi; TA'ning keyingi GLB yangilanishlari shu yo'l bilan qayta merge qilinadi · team-lead tanlovni dev'ga berdi · ha (merge revert)
- 30.12 · frontend-developer · BUG-1: ikkalasi — adaptiv lookahead (0.25 s dan, tick uzilishi oshsa 1.5·uzilish+50 ms gacha darhol, ≤1.0 s, sekin qaytadi) + scheduler taymeri Web Worker'da (Worker yo'q bo'lsa setInterval). Sabab: SwiftShader'dagi kechikish sekin kadrlardan — main thread band bo'lsa Worker xabari ham kutadi, shuning uchun asosiy tuzatish oyna; Worker fon tab sekinlashuvidan saqlaydi. Narx: tempo o'zgarishi oyna qadar (≤1 s) kech kuchga kiradi; pauza/seek gate bilan darhol jim, eski tick'lar id bilan tashlanadi · ha (config.js konstantalari)
- 30.12 · frontend-developer · BUG-4 (barmoq qo'shni klavishga): kaft yaw = bilak burilishining 0.25 ×, ≤ ±4° (avval 0.5 ×, 20–25° — kaft qiya, oktava x bo'yicha qisqarardi); IK bilak o'tishlari 3 → 6; qora klavishda stretch siljishi 0; bitta qo'l oralig'i MAX_SPAN 9 → 7 (oktava — model kafti 9-/10-likka yetmaydi; Moonlight'da 1 nota vizual tashlanadi). Node o'lchovi (QA metrikasi, GLB royal): Moonlight 86 → 99.9 %, Entertainer 90 → 99.9 %, qolganlar ≥ 99.6 %; pianist updateMs median 0.2 → 0.5 ms · ha
- 30.12 · frontend-developer-2 · Pachelbel kanoni, Arining parvozi, Kan-kan, Oqqush ko'li — o'z soddalashtirilgan aranjirovkamiz (src/songs/*.js default export, generator scripts/gen-arrangements.mjs), MIDI yuklanmaydi · kompozitsiyalar PD, team-lead vazifasi 30.12, yuklash ruxsati kerak emas · ha (keyin .mid qo'yilsa src qaytariladi)
