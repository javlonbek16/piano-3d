# Pianinochi holati — pianist.glb (technical-artist, 30.12.2026, oraliq)

**Holat:** P1 uchun GLB tayyor (tana, bosh, yuz, banketka, rig, IK empty, shape key, kliplar); three.js'da hali ULANMAGAN.

- Yig'ish (~10 s): `blender -b --python tools/blender/build_pianist.py` → `public/models/pianist.glb`; oxirida `PIANIST_STATS` va `PIANIST_OK|FAIL` (suyak/empty/ota-node, shape key, klip nomlari, morph default 0, budjet).
- Preview: `blender -b --python tools/blender/render_pianist_previews.py [-- three-quarter side back face-34 hands ...] [pose=curl] [anim=bow_seated frame=30] [shape=blink_L]` → `docs/pianist-previews/`.
- O'lchov: 28 190 uchburchak (+ banketka 560), 2.14 MB, 8 material, 56 suyak, 2 tekstura (soch rang+normal, numpy). Tarmoqdan hech narsa olinmagan.
- Nomlar docs/pianist-animation.md §3 bo'yicha: mesh `pianist_body` + `pianist_head` (skinned), `bench` > `seat`; `tip_*` = `<finger>_03` bolasi; `ik_hand_*`, `pole_elbow_*`, `look_target` = `root` bolasi.
- Shape key: blink_L/R, brow_up/down, mouth_serious/focused/smile, jaw_open. Kliplar: pose_sit 1 s, idle_breath 4 s, sway_slow 4 s, sway_fast 1 s, nod 0.4 s, hands_lap 1.2 s, bow_seated 2.6 s (qo'llar tizzada boshlanadi va tugaydi).
- Bind (rest) poza = o'tirish, qo'llar klavishlarda (C3/C5 atrofi); additive kliplar 0-kadri = rest.
- Suyak o'qlari: barmoq/kaft — mahalliy +X atrofida aylanish = bukish; umurtqa/bo'yin/bosh +X = oldinga egilish; jag' +X = ochilish.
- Teri rangi COLOR_0 (lab, soqol soyasi, yonoq) — three.js'da `vertexColors` loader avtomatik yoqadi.

**Qolgan / ma'lum muammolar**
1. Yuz hali "manekenga" yaqin: lab/iyak shakli, burun osti va yonoq relyefini yaxshilash kerak.
2. Barmoq uchlari to'mtoq, tirnoq yo'q; bosh barmoq asosi kaftdan sal ajralib ko'rinadi.
3. Pidjak etagi tizzaga tushmaydi, yoqa orqasi soddalashtirilgan.
4. Tekshirilmagan: three.js'da yuklash, IK (oyoq `pedal_sustain` ga yetishi), `makeClipAdditive`, ekstremal oktavalarga yetish.
