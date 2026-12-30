# Stage2 QA holati (qa-engineer, 29.12.2026, token limiti tufayli to'xtatildi)
- O'tdi: BUG-2/E9 zoom — feat/stage2 @ 169c211, kamera 9/9 holat, npm test 10/10. Ochiq: BUG-1 audio kechikishi (sekin kadrlarda 297 ms gacha) — fix kutilmoqda.
- 850abf8 (1-band: kutubxona + MIDI drop): faqat npm test 20/20 va kod ko'rigi qilindi; brauzer testi BOSHLANMAGAN. Snapshot: /tmp/qa-piano-850abf8 (npm ci qilingan).
- Ertaga (30.12) reja: lokal sintetik .mid fixture'lar (type-0 ch1+ch10 aralash, faqat zarbli, MThd'siz, buzilgan, bo'sh, 5 MB chegarasi, .txt/.MIDI) → AC-10/12/17/18/19 + tez ketma-ket tanlash + haqiqiy drop hodisasi.
- Kod ko'rigidan xavf: 10-kanal `track.channel === 9` bo'yicha butun track tashlanadi — type-0 (bitta trekda ko'p kanal) faylda zarbli notalar chalinishi yoki pianino notalari yo'qolishi mumkin; tekshirish kerak.

## 30.12 — cc08676 (sample'lar + 6 MIDI) QA
- Harness: /tmp/qa-piano-h/s2.cjs <lib|drop|switch|play|big|net> <url> [ids]; fixture'lar /tmp/qa-piano-h/fx/mid (mkmid.py); snapshot /tmp/qa-piano-cc08676, vite 5174.
- lib: 7 kuy yuklanadi; canon/bumblebee/cancan/swan-lake → "Kuy fayli yo'q: /midi/<f>.mid", joriy kuy saqlanadi. 6 MIDI'da CC64 yo'q (pedal harakatlanmaydi — fayl xususiyati).
- drop: 14 fixture — barcha xato turlari to'g'ri xabar, holat buzilmaydi; type-0 ch1+ch10 aralash — faqat zarbli tashlanadi (29.12 xavfi yopildi); AC-18 OK.
- BUG-3 (minor): 4.9 MB/642k nota MIDI → asosiy oqim 151 s qotadi (@tonejs/midi parse superlinear).
- switch (AC-12): OK; eski kuy yangi fayl yuklanguncha (ms) davom etadi, keyin darhol to'xtaydi.
- YAKUN cc08676: AC-10/12/18/19 o'tdi; AC-17 BUG-3 bilan o'tmadi. npm 20/20, brauzer 31/33. 7/7 kuy sampler'da to'liq (yo'qolgan/ortiqcha nota 0, ghost 0, oxirida klavish/pedal/ovoz 0). Nit: DevTools Offline'da yuklanmagan kuy → "Kuy fayli yo'q" (chalg'ituvchi).

## 31.12 reja — 7161b9e (frontend: 87b6c59 o'rniga, limitga 10-kanal ham sanaladi; drums150k_piano10 endi rad bo'lishi kerak) — avval 87b6c59 (ichida 451863d GLB, 6b93f48 tempo/seek/ovoz, 35b9741 worker, 87b6c59 limit 2 MB/100k)
- Harness tayyor: /tmp/qa-piano-h/s3.cjs <timing|tempo|volume|seek|bug3|limit> <url> (VW/VH env). Snapshot /tmp/qa-piano-87b6c59 (npm ci, npm test 26/26 o'tdi). vite 5175 da oching.
- Limit fixture'lar: /tmp/qa-piano-h/fx/mid2 (mklim.py): exact_2mb (qabul), 2mb_plus1 (rad), notes_100000 (qabul), notes_100001 (rad), drums150k_piano10, mixedtrack, sysex_fake_notes. Sanagich vs @tonejs: barcha fayllarda mos (cnt.mjs).
- Ochiq xavf: sanagich 10-kanalni sanamaydi, parse esa sanaydi → drums150k_piano10 (0.9 MB) limitdan o'tadi, worker'da ~16 s. Nit: "2mb_plus1" xabari "(2.0 MB), limit 2 MB" bo'lishi mumkin.
- GLB: E9 9 holat (e9.cjs ni 1280×720 da), object3D.name, 88 klavish, Bax'da sustain pedal harakati, ?model=procedural, .glb route abort → fallback warn.
- BUG-1: __piano.timing (late, lateMaxMs, tickGapMaxMs) 1280×720 headless'da Turk marshi 30 s.

## 30.12 — reviewer topgan MIDI limit muammolari uchun test-case (fix kelganda)
Fixture'lar: /tmp/qa-piano-h/fx/mid3 (generator fx/mkrev.py). 9cc1601 da sanagich vs @tonejs parse: a_* fayllarda count 1 / parse 100000–150001 — muammo tasdiqlandi.
- L-a1 `a_meta_rs_150000.mid` (meta'dan keyin running status, 0.9 MB) → rad, xabar "… 150 001 nota, limit …", joriy kuy saqlanadi.
- L-a2 `a_sysex_rs_150000.mid` (sysex'dan keyin) → rad. L-a3 `a_meta_rs_ch9_150000.mid` (10-kanal) → rad.
- L-a4 `a_meta_rs_99999.mid` (jami 100 000) → qabul, chalinadi (chegara siljimasin).
- L-a5 regressiya: mid2 dagi 11 fayl natijasi o'zgarmasin (exact_2mb/notes_100000/sysex_fake_notes qabul; qolgani rad); sanagich unit testi meta+RS, sysex+RS holatlari bilan.
- L-b1 `b_delta0_100000.mid` (100k nota tick 0 da, 0.6 MB): drop → Play → 5 s: asosiy oqim bloki ≤ 300 ms (bitta kadr), UI javob beradi, Pause darhol ishlaydi, konsolda xato yo'q, ovozlar soni chegaralangan (activeVoices ≤ polifoniya).
- L-b2 `b_delta0_10000.mid` — xuddi shu, regressiya bazasi. L-b3 L-b1 da seek boshiga/o'rtaga va kuy almashtirish — osilgan nota/klavish yo'q.
- Ochiq savol (dev/BA): (b) da rad qilish yoki bir vaqtdagi notalarni cheklash (masalan ≤ N/tick) — qabul mezoni kelishilsin.

## 30.12 kech — pianinochi (feat/stage2) QA, token limiti tufayli TO'XTATILDI (WIP)
- Hash: 7d17ce1 (kod) → 23dfde4 (faqat GLB bosh barmoq fix). npm test 59/59 ikkalasida. Snapshot'lar /tmp/qa-piano-7d17ce1, /tmp/qa-piano-23dfde4 (npm ci qilingan; vite 5187).
- Harness: /tmp/qa-piano-h/p1.cjs <base> <sync|live|perf|rollback|end|switch> (VW/VH env). Natija: /tmp/qa-piano-h/out-p1/.
- O'TDI (7d17ce1): K3/K2 seek determinizmi (tip farqi ≤0.035 mm, morph 0); S6 qo'llar kesishmaydi (min oraliq 21–80 mm), teleport yo'q (qo'l ≤11 m/s); update o'rtacha 0.2–0.27 ms, max 1.5 ms; dropped 0; konsolda xato yo'q.
- S1 (23dfde4, statik, nota boshida, klavish dam holatida) — "to'g'ri klavish eni ichida %": Für Elise 99.9, Alla Turca 97.6, Bax 98.9, Chopin 97.4, Gymnopedie 93.3, Entertainer 95.1, Moonlight 87.8; test-edges 83 %. Barmoq botib ketishi (ly<−5 mm) yo'q. Off-key asosan keng oraliqda 5-barmoq (25–28 mm = qo'shni klavish) — team-lead mezoni bo'yicha BUG nomzodi, ayniqsa Moonlight.
- Ehtimoliy minor: test-edges'dagi 12 notali 36..84 arpedjio (110 ms) — dropped 0, L5 klavishdan 133 mm uzoq (S4: ortiqchasi tashlanishi kerak edi).
- Tempo ×2 da masofa max 39.8 mm (×1 da 27) — ko'rib chiqish kerak.
- QOLDI: `live` rejimi (haqiqiy ijroda, klavish bosilgan holatda) — 0 kadr yozildi, harness bug (rAF g() birinchi chaqiruvda playing=false → to'xtaydi; play'dan KEYIN o'rnatish kerak). So'ng perf (F1 100k plan), rollback (R1/R2/R4), end (K5), switch (K4) rejimlari yurgizilmagan. Hisobotda ikkala raqam: "to'g'ri klavishda %" va "yuzadan ≤5 mm %".
- Dev bilan o'lchov ta'rifi kelishilmagan: dev IK nishonigacha o'lchaydi (nishon 6 mm surilgan), QA — klavish geometriyasiga nisbatan.

## 30.12 kech (2) — yakunlangan verdiktlar
- 23dfde4 pianinochi: o'tmadi (BUG-4 qo'shni klavish ~10 %), qolgan K4/K5/rollback/AC-22 o'tdi. BUG-4 fix 37fdf5d → ef5b6d6 da o'tdi (live Moonlight 100 %).
- d02a8b9 reviewer (a)/(b): o'tdi (npm 64/64, brauzer 13/13). BUG-1 da0c3c6 + F7 3b67902: o'tdi (npm 70/70).
- feat/fpp ef5b6d6: BUG-4, AC-15/16 (14/14), AC-10 (4 kuy, e22a590), review fix'lari 7/7 o'tdi; FPP o'tmadi — BUG-5 (6+ notali R akkordda L1 → qo'llar kesishadi), BUG-6 (FPP kamera qo'llarga buriladi, kursor ostidagi klavish siljiydi). npm 124/124, brauzer 41/44.
- Harness: /tmp/qa-piano-h/{p1,s3 rev,f7,up,fpp,fpp2,fpp3}.cjs; FPS/sinxron faqat HEADED=1 (GPU). FPP test-case: docs/qa/fpp-checklist.md.
