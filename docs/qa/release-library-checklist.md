# Reliz QA (yengil): kuylar, kutubxona UI, prod build, Netlify (qa-engineer, 30.12.2026, v2)

Javlonbek 30.12 (team-lead orqali): "QA unaqa ko'p testlamasin, bu unaqangi jiddiy project emas". QA endi yengil: katta matritsa ham, o'lchov sikllari ham yo'q.
Qarorlar: avto-keyingi toggle bilan, default YOQIQ; kod GPL-3.0; DEV hook'lar faqat `npm run build:qa` da bor.

## Kutubxona / Mutopia paketi
1. `npm test` — hammasi yashil.
2. `npm run check:songs` — har bir MIDI node'da parse qilinadi, exit 0. Skript tekshiradi:
   - fayl bor va nomi registrigacha mos;
   - ≤2 MB, ≤100k nota, ≤2 soat;
   - litsenziya faqat PD / CC BY / CC BY-SA;
   - har kuyga panelda qator bor.
3. Brauzerda bir marta qisqa ko'rish (≤5 daqiqa):
   - Kuylar paneli ochiladi;
   - qidiruvda "fur elise" Für Elise'ni topadi;
   - Keyingi va Tasodifiy ishlaydi;
   - avto-keyingi default yoqiq;
   - 1 Mutopia kuyi chalinadi;
   - litsenziya panelida shu kuyning qatori bor;
   - konsol toza.

## Jonli sayt (nj-piano.netlify.app) — har deploydan keyin, ≤5 daqiqa, natija 2 qator
Sayt ochiladi, konsol toza, 1 kuy chaladi, V (FPP) ishlaydi. Faqat ko'rish rejimida, yuklama testi yo'q.

## Bir martalik (30.12 bajarildi)
- Prod build + CSP (655432b): DEV hook'lar runtime'da yo'q, Worker'lar ishlaydi, CSP buzilishi yo'q, iPhone/Pixel emulyatsiyasida chaladi.
- LICENSE: kanonik GPL-3.0 matni; package.json `GPL-3.0-or-later`; README'da litsenziyalar bo'limi bor.
- Jonli sayt smoke o'tdi; header'lar: CSP, HSTS, nosniff, no-cache.

## Xavflar (dev uchun eslatma)
- Netlify fayl nomida registrni farqlaydi: `.mid` nomi aynan mos bo'lishi kerak.
- Mutopia'da type-0 ko'p kanalli va drum aralash fayllar bor — `check:songs` ularni ushlaydi.
