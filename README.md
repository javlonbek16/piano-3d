# Piano 3D

Brauzerdagi 3D konsert royali va pianinochi kuyni o'zi chaladi: klavishlar haqiqiy bosilgandek harakatlanadi,
ovoz Salamander Grand Piano sample'laridan, kuylar MIDI kutubxonasidan. Klaviatura yoki sichqoncha bilan o'zingiz ham chalishingiz mumkin.

Jonli sayt: https://nj-piano.netlify.app

Stek: Vite, three.js, Tone.js, @tonejs/midi. Server qismi yo'q — hammasi statik fayl, tashqi CDN ishlatilmaydi.

## Ishga tushirish

Node.js 20.19+ (yoki 22.12+) kerak.

```
npm install
npm run dev        # http://localhost:5173 → ▶ Play
npm test           # unit testlar
npm run build      # production build → dist/
npm run preview    # dist/ ni lokal ko'rish
```

URL parametrlari:
- `?song=<id>` — shu kuy bilan ochiladi (`?song=test` — chekka klavishlar, akkord va pedal sinovi).
- `?model=procedural` — GLB o'rniga protsedurali royal.
- `?pianist=0` — pianinochisiz.

## Boshqaruv

| Nima | Qanday |
|---|---|
| Kuy tanlash, Play/Pauza | panel: ro'yxat va ▶ tugmasi |
| Kuy joyi, tempo, ovoz | panel slayderlari |
| O'zingiz chalish | klaviatura: `A S D F G H J K L ; '` — oq klavishlar, `W E T Y U O P` — qora klavishlar; sichqoncha bilan klavishni bosish |
| Oktava pastga / yuqoriga | `Z` / `X` |
| Pedal (sustain) | `Space` (ushlab turiladi) |
| Pianinochi ko'zi bilan ko'rish (FPP) | `V` yoki "Ko'z bilan (V)" tugmasi |
| Kamera | sichqoncha: aylantirish, g'ildirak — yaqinlashtirish |
| O'z MIDI faylingiz | `.mid` faylni sahifaga tashlang (≤ 2 MB) |

## Litsenziyalar

- **Kod** — GPL-3.0-or-later ([LICENSE](LICENSE)).
- **Sample, MIDI va modellar** — har biri o'z litsenziyasida, to'liq ro'yxat: [docs/licenses.md](docs/licenses.md)
  (ilova ichida "Litsenziyalar" panelida ham bor). Kodga GPL qo'yilgani ularning litsenziyasini **o'zgartirmaydi**.

Atributsiya:
- **Ovoz:** Salamander Grand Piano — Alexander Holm, CC BY 3.0
  (https://archive.org/details/SalamanderGrandPianoV3; Tone.js to'plamidagi 30 notali qisqartma).
- **Kuylar (MIDI):** Mutopia Project (https://www.mutopiaproject.org) tersuvchilarining fayllari —
  Public Domain, CC BY yoki CC BY-SA (har kuyning tersuvchisi, litsenziyasi va havolasi docs/licenses.md da).
  CC BY-SA fayllar o'zgartirilsa, o'sha litsenziyada tarqatiladi.
- **O'z aranjirovkalarimiz** (`src/songs/*`, `scripts/gen-*.mjs`) va **3D modellar** (royal va pianinochi,
  `tools/blender/*.py` bilan yaratilgan) — loyihaning o'z ishi; asl kompozitsiyalar public domain.
