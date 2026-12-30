# Blender model holati — grand-piano.glb (technical-artist-2, 29.12.2026)

**Holat:** barcha 5 qabul mezoni bo'yicha GLB tayyor; three.js'da hali ULANMAGAN va tekshirilmagan.

- Yig'ish (repo ildizidan, ~10 s): `blender -b --python tools/blender/build_piano.py` → `public/models/grand-piano.glb`. Oxirida `PIANO_STATS {...}` va `PIANO_OK`/`PIANO_FAIL` chiqadi (88 klavish + 3 pedal nodi, budjet tekshiruvi).
- Preview (EEVEE, 960×540, GLB'ni qayta import qiladi): `blender -b --python tools/blender/render_previews.py [-- keys-front three-quarter inside-top keys-close]` → `docs/model-previews/`.
- O'lchov: 46 048 uchburchak, 1.59 MB, 10 material, 102 node; kengaytma faqat `KHR_materials_clearcoat`. Bitta tekstura (deka yog'ochi, numpy'da yasaladi, 1024×256). Tarmoqdan hech narsa olinmagan.
- Nodelar: `key_021…key_108` (origin = orqa-yuqori qirra, glTF'da y=0, z=0, klavish +Z ga cho'ziladi — `ProceduralPiano` bilan bir xil; +X burilish = old uchi pastga), `pedal_soft|sostenuto|sustain` (origin lira ichida, tinch burchak 0), `lid` (origin = oshiq-moshiq o'qi, 38° ochiq), `music_desk`, statik qismlar material bo'yicha: `piano_lacquer|satin|brass|plate|wood|steel|copper|felt|white`.
- O'lchamlar: oq qadam 23.5 mm (eni 22.5 + tirqish), uzunligi 150; qora 13×95, oq ustidan 12 mm; pol y = −0.72 (glTF). Korpus 1.50 × 2.75 m.
- Tayyor: egri korpus (rim), yon qo'llar, fallboard, key slip, tirgakli ochiq qopqoq (old qismi buklangan), nota tokchasi, cho'yan rama (teshiklar, 4 tirgak), deka, 236 tor (bass mis, ustidan diagonal), kolki, agraffe, demperlar, ko'priklar, qizil kigiz, 3 oyoq + mis g'ildirak, lira, 3 pedal.

**Qolgan / ma'lum muammolar**
1. `GltfPiano` yo'q — frontend `?model=glb` bilan ulaydi; klavish burilish yo'nalishi va clearcoat ko'rinishi brauzerda tekshirilmagan.
2. `lid` ochiq holatda eksport qilinadi; tirgak `piano_lacquer` ichida statik — qopqoq animatsiya qilinsa tirgak mos kelmaydi.
3. Pedal tinch burchagi 0 (`ProceduralPiano` da −0.06) — `restRotationX` ni node'dan o'qing.
4. Soddalashtirilgan: fallboard tekis (yozuv/qulf yo'q), bolg'acha mexanikasi yo'q, korpus tagi tekis panel, torlar 4 qirrali prizma (uzoqdan aliasing bo'lishi mumkin).
5. 2-bosqich (lira egri yog'och ustunlar + profilli quti, arkali nota tokchasi + tirgak, 3 bo'g'imli oshiq-moshiq, qopqoq/key slip/cheek/rim pastki qirrasi yumaloq) dan keyin faqat three-quarter va keys-front qayta render qilingan; inside-top va keys-close eski.
6. Yorug'lik/soyalar faqat Blender preview'da sozlangan; three.js sahnasida qora lak uchun envMap kerak (RoomEnvironment).
