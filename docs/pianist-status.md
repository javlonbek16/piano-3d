# Pianinochi holati — pianist.glb (technical-artist, 30.12.2026, realizm 2-iteratsiya)

**Holat:** P1 uchun GLB tayyor (tana, bosh, yuz, banketka, rig, IK empty, shape key, kliplar); three.js'da hali ULANMAGAN.

- Yig'ish (~10 s): `blender -b --python tools/blender/build_pianist.py` → `public/models/pianist.glb`; oxirida `PIANIST_STATS` va `PIANIST_OK|FAIL` (suyak/empty/ota-node, shape key, klip nomlari, morph default 0, budjet).
- Preview: `blender -b --python tools/blender/render_pianist_previews.py [-- three-quarter side back face-34 face-front hands nails tips-front ear elbow ...] [nopiano=1] [pose=curl] [anim=bow_seated frame=30] [shape=blink_L]` → `docs/pianist-previews/`.
- O'lchov: 34 418 uchburchak (+ banketka 560 = 34 978 ≤ 35k), 2.61 MB (≤ 3 MB), 9 material, 56 suyak, 3 tekstura (soch rang+normal, qosh alfa — numpy). Tarmoqdan hech narsa olinmagan. Byudjet tekshiruvi skriptda: 35k (banketka bilan) va 3 MB.
- Realizm (30.12): burun — tor qanshar, lobula, qanotlar va egati, teshiklar; lablar — Kupidon kamoni, qizil hoshiya chegarasi, filtrum, lab osti chuquri; ko'z — qovoq qirrasi qalinligi, ustki qovoq burmasi, pastki qovoq va ko'z osti egati; quloq — helix, skafa, antiheliks, konxa, tragus, solincha; teri rangida botiqlik soyasi (cavity). Barmoq uchi yostiqchali, 10 ta tirnoq (alohida yuzlar, `skin` materiali, rang COLOR_0). Kostyum burmalari: tirsak bukilmasi, bilak (manjet ustida), qo'ltiq, tugmadan diagonal, bel orqasi, son ustida chovdan, tizza orti, pocha.
- 2-iteratsiya (30.12): yuzdagi gorizontal soya chiziqlari tuzatildi — sabab bosh profil jadvallarining bo'lakli-chiziqli interpolyatsiyasi edi (normal/eksport emas), endi PCHIP + HNF silliqlangan. Qosh — teriga yopishgan karta (0.25 mm), `pianist_brow` materiali alphaMode BLEND, tukli alfa tekstura, dumiga qarab ingichka. Ko'z olmasi kichikroq (R 11.2 mm) va 1.4 mm chuqurroq, kamalak kichikroq va to'q jigarrang, ustki qovoq pastroq. Teri: yonoq/burun/quloq/qovoqda qizillik, past chastotali dog'lanish, barmoq uchi va bo'g'imlari qizilroq, roughness 0.60. Ustki lab qalinroq, og'iz chizig'i yumshoq (qora yuzlar olib tashlandi, vertex rang bilan).
- Skelet, suyak o'qlari, empty, shape key va klip nomlari O'ZGARMADI (frontend kontrakti saqlangan).
- Nomlar docs/pianist-animation.md §3 bo'yicha: mesh `pianist_body` + `pianist_head` (skinned), `bench` > `seat`; `tip_*` = `<finger>_03` bolasi; `ik_hand_*`, `pole_elbow_*`, `look_target` = `root` bolasi.
- Shape key: blink_L/R, brow_up/down, mouth_serious/focused/smile, jaw_open. Kliplar: pose_sit 1 s, idle_breath 4 s, sway_slow 4 s, sway_fast 1 s, nod 0.4 s, hands_lap 1.2 s, bow_seated 2.6 s (qo'llar tizzada boshlanadi va tugaydi).
- Bind (rest) poza = o'tirish, qo'llar klavishlarda (C3/C5 atrofi); additive kliplar 0-kadri = rest.
- Suyak o'qlari: barmoq/kaft — mahalliy +X atrofida aylanish = bukish; umurtqa/bo'yin/bosh +X = oldinga egilish; jag' +X = ochilish.
- Teri rangi COLOR_0 (lab, soqol soyasi, yonoq) — three.js'da `vertexColors` loader avtomatik yoqadi.

**Qolgan / ma'lum muammolar**
1. Qosh ostida tepadan yorug'likda kuchli soya (qosh suyagi bo'rtig'i); soch qobig'i silliq. Ko'z suyagi (`eye_L/R` bosh nuqtasi) ~1.4 mm orqaga siljidi — nomlar/o'qlar o'zgarmagan.
2. Bosh barmoq asosi kaftdan sal ajralib ko'rinadi; tirnoq rangi yuz bo'yicha (silliq o'tish yo'q).
3. Pidjak etagi tizzaga tushmaydi, yoqa orqasi soddalashtirilgan; qora matoda burmalar nozik ko'rinadi.
4. Tekshirilmagan: three.js'da yuklash, IK (oyoq `pedal_sustain` ga yetishi), `makeClipAdditive`, ekstremal oktavalarga yetish.
