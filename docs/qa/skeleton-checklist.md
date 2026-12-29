# Skelet QA checklist (qa-engineer, 29.12.2026, v1) — manba: team-lead qabul mezonlari 1–6, architecture.md §2–§5
Muhit: feat/skeleton, `npm run dev` (5173/5174), /usr/bin/google-chrome. Dev'dan iltimos: `window.__piano` (faqat DEV) — `getTime()`, `keyAngle(midi)`, `pedalAngle()`, `song`, `activeVoices` → avtomatik tekshiruv uchun.

## Pozitiv
- P1 Klavish: 88 ta obyekt, MIDI 21 (A0) … 108 (C8); 52 oq + 36 qora; `getKey(m)` har biri uchun alohida pivot (bir xil obyekt qayta ishlatilmaydi).
- P2 Tartib: qora = pitch class 1,3,6,8,10 (C#,D#,F#,G#,A#); A0 oq, A#0 qora, B0 oq, C8 oq (oxirgi, undan keyin qora yo'q). Qora tor/kalta/baland, oqlar orasida ofset bilan; oqlar teng qadamli, oraliqsiz/ustma-ust tushmaydi.
- P3 Pivot orqa uchida: bosilganda faqat old uchi pastga (X o'qi), orqa uchi joyida; max ≈3.5–4°; qora ham shunday.
- P4 Velocity: v=1 chuqurroq va tezroq (≈15 ms), v≈0.2 sayozroq (`0.75+0.25·v`) va sekinroq (≈45 ms). Note-off'da ≈70 ms ichida aniq `restRotationX` ga qaytadi.
- P5 Pedal: sustain pedal ko'rinadi; CC64 ≥64 bosiladi, <64 qo'yib yuboriladi; pedal bosiqda note-off'dan keyin ovoz davom etadi, pedal qo'yilganda o'chadi; klavish esa barmoq note-off'ida ko'tariladi.
- P6 Ovoz: USE_SAMPLES=false → Tone sintez, sample so'rovi YO'Q. Config'da USE_SAMPLES va sample yo'li bor.
- P7 BWV 846: notalar kodda JSON; 4/4, ~35 takt (oxirgi akkord C-dur); notalar soni va birinchi takt (C4 E4 G4 C5 E5 …) nota-bo'yicha tekshiriladi.
- P8 Sinxron: har nota uchun klavish bosilishi ovoz boshlanishidan ≤1 kadr (≤20 ms) farq; 2 daqiqa chalganda drift o'smaydi (boshi va oxirida o'lchanadi).
- P9 Play/Pause tugmasi; OrbitControls: sichqoncha bilan aylantirish + g'ildirak zoom; oyna o'lchami o'zgarsa nisbat buzilmaydi.

## Negativ
- N1 USE_SAMPLES=true, fayllar yo'q → ilova yiqilmaydi, bitta tushunarli warning + sintezga qaytadi (yoki ovozsiz, lekin animatsiya ishlaydi); uncaught error yo'q.
- N2 Tone.start'gacha (foydalanuvchi bosmasdan) avtoplay yo'q; AudioContext "suspended" ogohlantirishi bo'lsa ham konsolda error yo'q.
- N3 JSON'da noto'g'ri nota (midi <21 yoki >108, dur ≤0, vel >1 yoki <0) → clamp/o'tkazib yuborish, yiqilmaydi.
- N4 Konsol: dev rejimida 0 error, 0 uncaught; Network: faqat localhost (CDN, font, analytics yo'q) — butun chalinish davomida.

## Chegaraviy
- E1 A0 va C8 (va B0, C1, B7) test notasi bilan bosiladi — eng chekka klavishlar animatsiyasi to'g'ri (Bax prelyudiyasi bularga yetmaydi → alohida test JSON yoki keyAnimator unit test).
- E2 Ko'p nota bir vaqtda: 10+ notali akkord + pedal → PolySynth maxPolyphony (default 32) oshsa "note dropped" — ovoz yo'qolmasin, konsolda warning toshmasin.
- E3 Takroriy nota (bir klavish release tugamay qayta) — qisman ko'tarilib qayta tushadi, sakramaydi, osilib qolmaydi.
- E4 dur≈0 (juda qisqa nota) — baribir ko'rinarli bosilish; ustma-ust bir xil nota.
- E5 Tez play/pause: 2 s ichida 20 marta → takroriy (ikki marta) chalinish yo'q, osilib qolgan nota/klavish yo'q, activeVoices o'smaydi.
- E6 Pauza: barcha klavishlar va pedal dam holatiga, ovoz to'xtaydi (pedal bosiq bo'lsa ham); davom ettirish aynan shu `t` dan, notalar takrorlanmaydi/tushib qolmaydi.
- E7 Fon tab: 30 s boshqa tabda → qaytganda klavishlar joriy `t` ga mos, osilgan klavish yo'q, audio va vizual sinxron (P8 qayta o'lchanadi).
- E8 Qo'shiq oxiri: hammasi dam holatiga, Play qayta boshidan chaladi; oxirida pedal qo'yib yuboriladi.
- E9 Zoom chegarasi: kamera pianino ichiga/pol ostiga tushmaydi (min/max distance, polar angle).
- E10 Uzoq ish: 3 marta to'liq chalish → xotira/obyektlar soni (scene children, Tone events) o'smaydi.

## Xavflar (dev uchun)
- X1 Vizual soat `Transport.seconds` dan olinsa lookAhead (~0.1 s) qadar oldinda → klavish ovozdan oldin tushadi (P8).
- X2 Pauza/davomda Part/Transport callback'lari tozalanmasa — ikki marta chalish (E5/E6).
- X3 Sustain pedal + 32 ovoz limiti (E2); pauzada pedal holati ovozda qolib ketishi (E6).
