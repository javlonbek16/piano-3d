# FPP (birinchi shaxs) QA test-case va xavflar (qa-engineer, 30.12.2026, v1)

Asos: Javlonbek 30.12 (team-lead orqali), frontend qabul mezonlari (feat/fpp 3481d80). DEV: `__fpp {toggle(), active, eye, mode}`, `__userPlay.press/release(m,'dev')`, `__pianist.activeFinger(m)`.

## A. Yoqish / o'chirish
- FP-1 V tugmasi va "Ko'z bilan (V)" tugmasi FPP'ni yoqadi/o'chiradi, `aria-pressed` holatga mos.
- FP-2 Ctrl/Alt/Meta+V, input/select/slider fokusda V — rejim o'zgarmaydi; V uzoq bosilsa (auto-repeat) miltillamaydi.
- FP-3 O'chirilganda orbit kamera oldingi pozitsiyaga qaytadi, bosh/soch/ko'z yana ko'rinadi, orbit/zoom ishlaydi.
- FP-4 FPP'da orbit/zoom (sichqoncha g'ildiragi, sudrash) kamerani ko'zdan chiqarmaydi.
- FP-5 Pianinochi yo'q (`?pianist=0` yoki glb 404) — V xatosiz e'tiborsiz yoki tushunarli holat; konsolda xato yo'q.

## B. Kamera
- FP-6 Kamera bosh ichida emas: bosh/soch/ko'z/qosh mesh'lari kadrda yo'q (near-plane kesishi yo'q), qo'llar va 88 klavish ko'rinadi.
- FP-7 Chekka klavishlar (A0, C8) bosilganda tana og'adi — kamera ham bosh bilan yuradi, lekin sakramaydi (kadrlar orasida ≤ 2 sm).
- FP-8 Oyna o'lchami o'zgarishi (1080p, 640×360, portret) — aspect to'g'ri, klaviatura kesilmaydi.

## C. Jonli chalish (klaviatura/sichqoncha)
- FP-9 Ovoz kechikmaydi: noteOn ≤ 1 kadr (pianinochi yo'q holat bilan bir xil); barmoq ≤ 70 ms da klavish yuzasida (≤5 mm, to'g'ri klavish eni ichida).
- FP-10 Qo'l tanlash: C4 dan past — chap, yuqori — o'ng; qo'llar kesishmaydi (LH.x < RH.x har kadrda).
- FP-11 Akkord 3–5 nota (bir qo'lda): barmoqlar takrorlanmaydi, tartib saqlanadi (RH 1→5 chapdan o'ngga, LH teskari); 6+ nota — ortiqchasi barmoqsiz, ovoz baribir chiqadi.
- FP-12 Tez trel (ikki nota, 10–15 Hz, 3 s): har bosishda barmoq klavishga yetadi yoki aniq tashlanadi; osilib qolgan barmoq/klavish yo'q; ovoz har bosishda.
- FP-13 Uzoq ushlab turish — barmoq klavishda qoladi; qo'yib yuborganda ko'tariladi; sustain (Space) — barmoq ko'tariladi, ovoz davom etadi.
- FP-14 Sichqoncha raycast: FPP kamerasidan bosilgan klavish = kursor ostidagi klavish (qora/oq chegarasi, qora klavish orqa qismi); qo'l ustidan bosish — qo'l mesh'i raycast'ni to'smaydi (yoki to'sishi kelishilgan).
- FP-15 Glissando (sudrab) FPP'da — kamera aylanmaydi, qo'l ketma-ket klavishlarga o'tadi.
- FP-16 Oyna fokusi yo'qolsa / tab almashsa — nota va barmoq osilib qolmaydi.

## D. Avtomatik chalish + FPP
- FP-17 FPP'da Play — mode=midi, qo'llar MIDI plan bo'yicha (BUG-4 metrikasi FPP'da ham ≥ 99 %).
- FP-18 Kuy chalinayotganda jonli nota — faqat ovoz (ma'lum cheklov), qo'llar kuyda qoladi, xato yo'q.
- FP-19 Pauza/seek/kuy almashtirish FPP'da — kamera sakramaydi, qo'llar to'g'ri pozaga; Pause'dan keyin jonli chalish qayta qo'llarga o'tadi (mode=live).
- FP-20 Kuy oxiri FPP'da: ta'zim (bow) kamerani silkitadimi — kelishilsin (ko'ngil aynishi xavfi).

## E. Unumdorlik
- FP-21 AC-22: 1920×1080, haqiqiy GPU, FPP + Turk marshi — ≥ 50 fps; jonli tez trel bilan ham.
- FP-22 Jonli barmoqlash `update` ≤ 2 ms/kadr; FPP o'chiq/yoqiq FPS farqi ≤ 10 %.

## Xavflar (dev uchun)
1. Kamera boshga bog'lansa — bosh animatsiyasi (nafas, reaksiya, ta'zim) kamerani silkitadi; filtr kerak.
2. Bosh yashirish `visible=false` skinned mesh'da soya/ko'zgu qoldirishi mumkin.
3. Raycast qo'l mesh'iga tegib klavishni topmasligi.
4. Jonli va MIDI rejim almashinuvida barmoq holati yo'qolishi (pauza ↔ chalish).
5. Ikki soat: jonli rejim wall-clock, MIDI rejim player.getTime() — aralashmasin.
