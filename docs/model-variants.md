# 3D model variantlari — piano-3d (system-architect, 29.12.2026)

Talab: 88 klavish alohida node (pivot = orqa uchi), pedal ixtiyoriy, GLB/procedural `PianoModel` interfeysiga mos (architecture.md §5). Hech narsa yuklab olinmagan — (c) faqat sahifalardan.

## Variantlar

| | (a) three.js protsedurali | (b) Blender 5.3.1 bpy skript → GLB | (c) Tayyor CC0/CC-BY model |
|---|---|---|---|
| Imkoniyat | Klavishlar, korpus (box/extrude), qopqoq, pedal — kod bilan; nomlash/pivot to'liq nazoratda | Bevel, subdivision, egri korpus (grand shakli), PBR material, AO bake; skript → `key_021…key_108` nomlari va origin'lar avtomatik | Eng boy detal (ichki mexanizm, tekstura) |
| Mehnat | 0.5–1 kun | 1.5–3 kun (skript + material + eksport tekshiruvi) | Yuklash (Javlonbek) + Blender'da ajratish/nomlash/decimate: 0.5–3 kun, modelga bog'liq |
| Sifat | O'rta (silliq, lekin "CAD"ga o'xshaydi) | Yaxshi–yuqori, uslub bir xil | Yuqori, lekin noma'lum (klavish/pedal tuzilishi tekshirilmagan) |
| Xavf | Past | O'rta: snap Blender headless rejimi, glTF eksport sozlamalari (tekshirilmagan) | Klavishlar yaxlit mesh bo'lishi, og'ir poligon, CC-BY atributsiyasi, .blend protsedural tekstura glTF'ga o'tmaydi |
| Litsenziya | O'zimizniki | O'zimizniki | CC0 / CC-BY 4.0 (`docs/licenses.md`) |

## (c) nomzodlari (sahifadan o'qildi 29.12; "?" = sahifada yo'q, tekshirilmagan)

| # | Model · havola | Litsenziya · muallif | Poligon | Klavish alohida | Pedal | Format · izoh |
|---|---|---|---|---|---|---|
| 1 | Realistic Custom Concert Grand · sketchfab.com/3d-models/realistic-custom-concert-grand-piano-1331f07bb85f4a3f9ed3e2f03b244902 | CC-BY 4.0 · Meast (@mert16art) | 550k tri | ? ("action fully modeled, animatable by origin") | ? | Sketchfab (format login'siz ko'rinmaydi); eng realistik, og'ir, 12 tekstura → decimate |
| 2 | пианино (upright) · sketchfab.com/3d-models/6e3a46b6ae5f451ea8e629dd55efdd67 | CC-BY 4.0 · Prist130986 | 21k tri | **ha** (tavsif: har klavish animatsiya qilinadi) | ? | Yengil; 71 material — birlashtirish kerak |
| 3 | Baby Grand Piano · blendswap.com/blend/29080 | **CC0 1.0** · Roy_1508348 | ? | ? ("hamma qism nomlangan") | ? | Faqat .blend (2.8x, Cycles), 98.9 MB → glTF eksport + optimizatsiya |
| 4 | Upright Piano · sketchfab.com/3d-models/upright-piano-0b51ee5fbe5d4a3fbba7efc6d5b2ec44 | CC-BY 4.0 · Tall3 | 175k tri | ? | ? | Tavsif qisqa |
| 5 | Rigged Cell-Shaded Grand · sketchfab.com/3d-models/rigged-cell-shaded-grand-piano-e9f77ab00f204dbeb046f17c553ec071 | CC-BY 4.0 · Stekapinko | 32k tri | ? ("rigged") | ? | Toon uslub — realistik emas |
| 6 | Yamaha Upright Grand · blendswap.com/blend/19214 | CC-BY 4.0 · billhails | ? | **yo'q** | ? | .blend 2.7x, protsedural tekstura glTF'ga o'tmaydi |

Chiqarildi: BlenderKit Grand piano (Royalty free, CC emas, login), OpenGameArt/Smithsonian (sahifa 403 — tekshirilmagan), Poly Haven/Kenney/Quaternius (pianino topilmadi).

## Tavsiya
1. **Hozir (a)** — skelet va `PianoModel` interfeysini sinash uchun (frontend-dev boshlagan).
2. **Asosiy yo'l (b)** — bpy skript repo'da (`tools/blender/build_piano.py`), GLB `public/models/` ga. Sabab: litsenziya toza, nomlash/pivot konvensiyasi kafolatlangan, pedallar bilan, sifatni bosqichma-bosqich oshirish mumkin; tashqi modelga bog'liqlik yo'q.
3. **(c) ixtiyoriy** — Javlonbek №3 (CC0) yoki №2 (klavishlar tayyor) ni yuklasa, Outliner'da tuzilma tekshiriladi; korpus olinib, klavishlar (b) skriptidan qo'yilishi ham mumkin (gibrid). Qaror Javlonbek'da: (c) ni yuklaymizmi, qaysi biri.
