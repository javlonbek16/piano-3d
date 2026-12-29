# Piano 3D

Lokal shaxsiy loyiha (Javlonbek, 29.12.2026): brauzerdagi realistik 3D pianino o'zi kuy chaladi —
klavishlar haqiqiy bosilgandek harakatlanadi, ovoz real pianino sample'laridan, kuylar kutubxonasi (MIDI).
Faqat lokal; deploy/push yo'q.

## Ishga tushirish

```
npm install
npm run dev        # http://localhost:5173 → ▶ Play
npm test           # klavish/pedal harakati va qo'shiq ma'lumoti unit testlari
```

- `?song=test` — chekka klavishlar (A0…C8), takroriy nota, akkord+pedal sinovi.
- Ovoz hozircha Tone.js sintezi. Salamander sample'lari `public/samples/salamander/` ga qo'yilgach
  `src/config.js` da `USE_SAMPLES = true` (fayl bo'lmasa sintezga qaytadi).
- Bax prelyudiyasi (BWV 846, public domain) `scripts/gen-bach-prelude.mjs` bilan `src/songs/bach-prelude-c.json` ga yoziladi.
