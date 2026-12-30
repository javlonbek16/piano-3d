# Stage2 QA holati (qa-engineer, 29.12.2026, token limiti tufayli to'xtatildi)
- O'tdi: BUG-2/E9 zoom — feat/stage2 @ 169c211, kamera 9/9 holat, npm test 10/10. Ochiq: BUG-1 audio kechikishi (sekin kadrlarda 297 ms gacha) — fix kutilmoqda.
- 850abf8 (1-band: kutubxona + MIDI drop): faqat npm test 20/20 va kod ko'rigi qilindi; brauzer testi BOSHLANMAGAN. Snapshot: /tmp/qa-piano-850abf8 (npm ci qilingan).
- Ertaga (30.12) reja: lokal sintetik .mid fixture'lar (type-0 ch1+ch10 aralash, faqat zarbli, MThd'siz, buzilgan, bo'sh, 5 MB chegarasi, .txt/.MIDI) → AC-10/12/17/18/19 + tez ketma-ket tanlash + haqiqiy drop hodisasi.
- Kod ko'rigidan xavf: 10-kanal `track.channel === 9` bo'yicha butun track tashlanadi — type-0 (bitta trekda ko'p kanal) faylda zarbli notalar chalinishi yoki pianino notalari yo'qolishi mumkin; tekshirish kerak.
