# Reliz QA: ~160 kuy, kutubxona UI, prod build, Netlify (qa-engineer, 30.12.2026, v1.2 — team-lead qarorlari, GPL-3.0)

Asos: decisions.md 30.12 (Javlonbek: GitHub public `javlonbek16/piano-3d`, deploy `nj-piano.netlify.app`, Mutopia'dan ~150 MIDI), team-lead 30.12 topshirig'i.
Egalari: kuylar — frontend-developer-2; kutubxona UI — frontend; build/deploy — devops-engineer.
Birinchi deploy hozirgi `main` bilan bo'ladi. Unda E (jonli smoke) va P (build) bo'limlari tekshiriladi, M/L/U esa kuylar kelganda.

## M. Har bir MIDI — avtomatik skript (node, brauzersiz)
Taklif: `npm run check:songs` (masalan `scripts/check-songs.mjs`). U `LIBRARY` ni aylanib, har yozuv uchun `loadEntry` yo'lini node'da yurgizadi (`loadSong`, `@tonejs/midi`). Chiqishi — JSON yoki jadval; birorta xato bo'lsa exit ≠ 0.
- M-1 `id` takrorlanmaydi; `title` bo'sh emas; `src` fayli `public/midi/` da bor. **Harf registri aynan mos bo'lsin**: Netlify (Linux) registrni farqlaydi, lokal ham.
- M-2 Fayl yuklanadi: SongError yo'q, nota > 0 (zarbli kanal tashlangandan keyin), ≤ 2 MB, ≤ 100k nota, davomiylik ≤ 2 soat.
- M-3 Sog'lomlik ogohlantirishlari: 21..108 dan tashqari tashlangan notalar soni, 0/manfiy davomiylik, birlashtirilgan takror notalar, tick'dagi eng katta zichlik (≤128), tempo oralig'i. Davomiylik 10 s – 20 daqiqadan chiqsa — "ko'rib chiq" belgisi.
- M-4 Tarkib: type 0/1, trek soni, 10-kanal bor-yo'qligi, CC64 (pedal) bor-yo'qligi — statistika sifatida.
- M-5 `public/midi/` da kutubxonaga kirmagan (yetim) fayl yo'q; bir xil fayl (sha256) yoki bir asar ikki marta kirmagan.
- M-6 Jami hajm (MB) va eng katta 5 fayl hisobotda chiqadi (Netlify/repo hajmi).
- M-7 Pianinochi rejasi node'da quriladi (planner sof modul bo'lsa): istisno yo'q, `dropped` soni hisobotda. Plan 10k notada ≤ 100 ms.
- M-8 Mavjud 11 kuy natijasi o'zgarmaydi (regressiya bazasi).
- M-9 Brauzerdagi namuna (QA): 10 ta tasodifiy va 5 ta eng uzun/zich kuy oxirigacha chalinadi. Yo'qolgan yoki ortiqcha nota 0, osilgan nota 0, konsolda xato yo'q.

## L. Litsenziya maydonlari (har kuy)
- L-1 Har kutubxona yozuvi uchun `docs/licenses.md` 5.1 jadvalida qator bor. **Taklif**: jadvalga `id` ustuni qo'shilsin (hozir moslik nom bo'yicha, 160 kuyda adashadi); M-skripti 1:1 moslikni tekshiradi.
- L-2 Maydonlar to'liq: kompozitor/asar, tersuvchi (Mutopia maintainer), litsenziya, Mutopia sahifasi havolasi (`https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=N`), id fayl bilan mos.
- L-3 Litsenziya faqat ruxsat etilganlardan: Public Domain, CC BY x.y, CC BY-SA x.y. **NC/ND yoki noma'lum bo'lsa — rad.**
- L-4 `LICENSE_URLS` da har bir uchragan versiya bor. Hozir faqat 2.5/3.0/4.0 bor — masalan "CC BY-SA 2.0" havolasiz chiqadi. Skript havolasi yo'q CC qatorni xato deb sanaydi.
- L-5 Panel 160+ qatorni ko'rsatadi: aylantirish ishlaydi, mobil kenglikda sig'adi, ochilishi ≤ 100 ms, guruhlar tartibi saqlanadi.
- L-6 6-bo'lim (yuklash ro'yxati) va 5.1 jadvali bir-biriga mos.
- L-7 Public repo litsenziyasi — **qaror (Javlonbek 30.12, decisions.md 2129a17): kod GPL-3.0.** Tekshiriladi:
  - ildizda `LICENSE` — GPL-3.0 ning to'liq, o'zgartirilmagan matni;
  - `package.json` da `"license": "GPL-3.0-or-later"`;
  - README'da litsenziyalar bo'limi: kod GPL-3.0; Salamander CC BY 3.0 (Alexander Holm); MIDI'lar o'z litsenziyasida (PD / CC BY / CC BY-SA, ro'yxat docs/licenses.md); o'z aranjirovkalarimiz va 3D modellar holati;
  - kodga GPL qo'yilishi CC BY-SA MIDI va CC BY sample'larning litsenziyasini o'zgartirmaydi — README'da shunday aniq yozilgan bo'lishi kerak.

## U. Kutubxona UI (qidiruv, guruhlash, keyingi/tasodifiy)
- U-1 Qidiruv: registrdan va diakritikadan mustaqil (Für ↔ fur, Gymnopédie ↔ gymnopedie, Chopin ↔ Shopen?). O'zbekcha apostrof (o' / oʻ / o‘) bir xil topiladi. Natija yo'q bo'lsa tushunarli holat ko'rsatiladi.
- U-2 Qidiruv maydonida yozish nota chalmaydi, sustain bermaydi, V bilan FPP'ni yoqmaydi (isTypingTarget / closest input). Esc qidiruvni tozalaydi yoki yopadi, lekin pleyerni to'xtatmaydi.
- U-3 Guruhlash (kompozitor/davr): har kuy aynan bitta guruhda, guruhlar ichida tartib barqaror, bo'sh guruh yo'q, yashirin `test` ko'rinmaydi.
- U-4 Keyingi: ro'yxat tartibida (qidiruv filtri qo'llansa — filtr ichida), oxiridan keyin aylanadi yoki o'chadi (qaror). Kuy oxirida avtomatik keyingisiga o'tadi — **qaror (team-lead, 30.12): toggle bilan, default YOQIQ**. Tekshiriladi: toggle o'chiq bo'lsa kuy oxirida to'xtaydi; yoqiq bo'lsa keyingi kuy o'zi boshlanadi (pianinochi ta'zimi bilan to'qnashmaydi, osilgan nota yo'q); toggle holati UI bilan mos; kuy oxirida qo'lda seek yoki pauza qilinsa ortiqcha o'tish bo'lmaydi.
- U-5 Tasodifiy: joriy kuyni qayta tanlamaydi; 50 marta bosilganda taqsimot bir tekisga yaqin; filtrga bo'ysunadimi — qaror.
- U-6 Tez ketma-ket keyingi/tasodifiy (10× < 1 s): faqat oxirgi tanlangan kuy chaladi, eski yuklash kechroq kelsa uni bosib ketmaydi (AC-12 poygasi), osilgan nota yo'q, pianinochi rejasi joriy kuyga mos.
- U-7 Chalayotganda tanlash, pauza va seek — oldingi AC-12 xulqi saqlanadi. `?song=<id>` havolasi ishlaydi, noma'lum id — standart kuy va xabar.
- U-8 Unumdorlik: 160 elementli ro'yxat ≤ 100 ms chiziladi, qidiruvda har harfda qotish yo'q.
- U-9 Klaviatura va a11y: Tab/strelka/Enter bilan tanlash, fokus ko'rinadi, aria nomlari bor.
- U-10 Mobil (360×640, 390×844, landshaft): ro'yxat, qidiruv va tugmalar sig'adi, sahna to'silib qolmaydi, touch bilan tanlanadi.
- U-11 Fayl yo'q yoki buzilgan kuy (404) — "Kuy fayli yo'q", joriy kuy saqlanadi, keyingi/tasodifiy ishlashda davom etadi.

## P. Production build (dist, `vite preview`)
- P-1 `npm run build` xatosiz (og'ir ish: `uptime` ≤ 18, bittadan). Ogohlantirishlar ro'yxati va dist hajmi (jami va eng katta chunk) hisobotda chiqadi.
- P-2 `vite preview`: barcha 160 kuy yuklanadi. `src: () => import()` kuylar alohida chunk bo'lib yuklanadi, `.mid` `/midi/` dan keladi.
- P-3 Worker'lar prod'da ishlaydi: `schedulerWorker.js` va `midiWorker.js` (`new URL(..., import.meta.url)`), konsolda Worker xatosi yo'q. Katta MIDI drop'da ham tekshiriladi.
- P-4 `licenses.md?raw` dist'ga kirgan, panel to'liq.
- P-5 GLB, sample'lar, model fallback (`?model=procedural`, `?pianist=0`) prod'da ishlaydi.
- P-6 DEV hook'lar (`window.__piano`, `__pianist`, `__fpp`, `__userPlay`) prod'da **yo'q**. Shu sababli QA harness'lari prod'da ishlamaydi. **Qaror (30.12): hook'lar faqat alohida `vite build --mode qa` build'ida yoqiladi; prod deploy'ga KIRMAYDI.** Tekshiriladi:
  - prod `dist/` da `grep -r '__pianist\|__piano\|__fpp\|__userPlay'` natijasi 0 ta;
  - prod `vite preview` da `window.__piano` va boshqalar `undefined`;
  - jonli saytda (E) ham shu;
  - `--mode qa` build'da hook'lar bor va QA harness'lari ishlaydi.
- P-7 Sahifa yangilanganda va `?song=` deep-link bilan ochilganda 404 yo'q (base `/`, vite.config yo'q).
- P-8 Source map: dist'ga kiradimi — qaror (public repo bo'lgani uchun xavf past).

## E. Jonli sayt smoke — faqat ko'rish, yuklamasiz (nj-piano.netlify.app)
Faqat GET/HEAD, bir martalik. Yuklama yoki stress testi YO'Q. Login/token ishlatilmaydi.
- E-1 HTTPS 200, HTTP→HTTPS redirect, eski versiya almashganini tasdiqlash: index'dagi asset hash dist bilan bir xil.
- E-2 Konsolda xato/ogohlantirish yo'q (desktop Chrome). Network'da 4xx/5xx yo'q: index, JS/CSS, GLB, 30 sample, barcha `.mid`. Ro'yxat dist manifest'idan olinadi, har biriga bitta HEAD so'rov.
- E-3 Header'lar:
  - `content-type`: `.mid` → audio/midi yoki octet-stream, `.glb` → model/gltf-binary, `.mp3` → audio/mpeg, `.js` → text/javascript;
  - hash'li asset'larda `cache-control` immutable, index'da no-cache;
  - siqish: gzip/br;
  - xavfsizlik: `X-Content-Type-Options: nosniff`, `Referrer-Policy`; CSP bo'lsa `worker-src 'self' blob:` va `media-src` ga ruxsat bo'lsin, aks holda ovoz yoki Worker sinadi.
- E-4 Funksional smoke: kuy tanlash va Play, 10 s ovoz, pauza/seek, litsenziya paneli, FPP (V), sichqoncha bilan chalish.
- E-5 Mobil emulyatsiya (Pixel 7 / iPhone 14): sahna ko'rinadi, touch bilan klavish chaladi, birinchi tegishda AudioContext ochiladi. Haqiqiy iOS Safari — Javlonbek qurilmasida (mendan emas).
- E-6 Birinchi yuklanish: uzatilgan hajm (MB) va LCP/vaqt hisobotga yoziladi (taxminan 4G, bir marta).
- E-7 Rollback qadami (Netlify deploy tarixi) deploydan oldin yozilgan bo'lsin; smoke o'tmasa — team-lead'ga darhol.

## G. Public GitHub — push'dan oldin
- G-1 Sirlar: `.env`, token, kalit yo'q (joriy daraxt va butun git tarixi; `git log -p` grep). Ichki kompaniya ma'lumoti yo'q (docs'da Ishonch/Jira havolalari).
- G-2 `.worktrees/`, `CLAUDE.local.md`, agent fayllari repoga kirmagan (`.git/info/exclude` — push'da ham chiqmaydi, tekshiriladi).
- G-3 Katta fayllar: > 10 MB fayl yo'q, repo hajmi hisobotda.
- G-4 Commit muallifi email'i public bo'ladi — Javlonbek bilishi kerak (bu Javlonbekning o'z qarori, faqat eslatma).

## Xavflar (dev/devops uchun)
1. Registr: `Fur_Elise.mid` vs `fur_elise.mid` lokalda topilishi mumkin, Netlify'da esa 404 bo'ladi.
2. Mutopia MIDI'larining xilma-xilligi: type-0 ko'p kanal, bir trekda drum va pianino aralash, juda uzun pauzalar, 0-tempo, sysex — M-skripti bularni ushlaydi.
3. Prod'da DEV hook'lar yo'q, shuning uchun avtomatik QA prod'ni ko'rmaydi. `qa` rejimi kerak (P-6).
4. CSP yoki Netlify `_headers` noto'g'ri bo'lsa, Worker, blob: yoki AudioWorklet sinadi (E-3).
5. 160 qatorli litsenziya paneli va ro'yxat mobil ekranda sig'maydi (L-5, U-10).
6. Keyingi/tasodifiy tez bosilganda yuklash poygasi (U-6).
7. Litsenziya va fayl nomga qarab bog'langani uchun nomlar ajrab ketadi (L-1 `id` ustuni).
