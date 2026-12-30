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
