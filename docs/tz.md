# TZ — Piano 3D (1-bosqich)

Versiya: 29.12.2026 · Muallif: business-analyst · Holat: qoralama, team-lead tasdig'ini kutmoqda.
Manba: Javlonbek talablari (javlonbek-team-lead orqali, 29.12; piano-3d-team-lead yetkazdi). Belgilar: "talab" — shu manbadan; "taklif" — BA taklifi, tasdiqlanmagan.
Litsenziya va manbalar: `docs/licenses.md`.

## 1. Maqsad
Brauzerda ishlaydigan realistik 3D pianino. U kutubxonadagi kuyni o'zi chaladi: klavishlar va sustain pedali haqiqiy bosilgandek harakatlanadi, ovoz real pianino sample'laridan olinadi. Foydalanuvchi ham o'zi chala oladi. Hammasi faqat lokal ishlaydi.

## 2. Funksiyalar

**F1. 3D pianino (talab)**
- 88 klavish, A0 (MIDI 21) dan C8 (MIDI 108) gacha. Har klavish alohida obyekt (oq 52 ta, qora 36 ta).
- Klavish orqa tomonidagi pivot atrofida aylanadi. Oldingi qirrasi taxminan 10 mm pastga tushadi (taklif: oq klavish ≈ 3.5–4°).
- Tezligi velocity'ga bog'liq: velocity katta bo'lsa, klavish tezroq tushadi. Nota tugagach klavish qaytadi.
- Sustain pedal ko'rinib turadi va harakatlanadi (MIDI CC64: 64 va undan katta qiymat — bosilgan).
- Kamera: sichqoncha bilan aylantirish va zoom. Masofa chegaralangan, kamera poldan pastga tushmaydi. "Ko'rinishni tiklash" tugmasi bor (taklif).

**F2. Ovoz (talab)**
- Ovoz Salamander sample'laridan (sintez emas). Velocity balandlik va tembrga ta'sir qiladi; tembr faqat bir nechta velocity qatlami bo'lsa o'zgaradi.
- Sustain: pedal bosilgan bo'lsa, klavish qaytgandan keyin ham ovoz davom etadi, pedal qo'yib yuborilganda o'chadi.
- Skelet bosqichida sample hali yo'q, shuning uchun vaqtincha Tone.js sintezi ishlaydi (CLAUDE.local.md, 29.12). Bu holatda ekranda "sintez rejimi" yozuvi chiqadi (taklif).

**F3. Kuylar kutubxonasi (talab)**
- Ro'yxat: Bax Prelyudiya C-dur, Für Elise, Oydin sonata 1-qism, Turk marshi, Shopen noktyurni op. 9 no. 2, Gymnopédie 1, Pachelbel kanoni, Arining parvozi, The Entertainer, Kan-kan, Oqqush ko'li. Raxmaninov 3 — ixtiyoriy (licenses.md, 4-bo'lim).
- Faqat licenses.md'da qayd etilgan manbalar ishlatiladi.
- MIDI'dagi barcha kanallar pianinoda chalinadi, 10-kanal (zarbli cholg'u) bundan mustasno (taklif).

**F4. Boshqaruv paneli (talab)**
- Kuy tanlash, play/pause, tempo, ovoz balandligi.
- Tempo 50–200 %, standart 100 % (taklif). Tempo o'zgarganda nota balandligi o'zgarmaydi.
- Ovoz 0–100 %.
- Joriy vaqt va umumiy davomiylik ko'rinadi (taklif).

**F5. Foydalanuvchi chalishi (talab)**
- Sichqoncha: klavishni bosish — nota, qo'yib yuborish — nota tugaydi.
- Kompyuter klaviaturasi (taklif): ikki qator, taxminan 2 oktava (A W S E D F T G Y H U J K …). Z/X tugmalari oktavani suradi. Space — sustain.
- Klaviatura va sichqonchada velocity qat'iy 80 (taklif).
- Avtomatik chalish va foydalanuvchi chalishi bir vaqtda ishlay oladi (taklif).

**F6. MIDI drag & drop (talab)**
- .mid yoki .midi faylni oynaga tashlash — fayl o'qiladi va chalishga tayyor bo'ladi. Fayl serverga yoki tarmoqqa yuborilmaydi.

**F7. Litsenziyalar paneli (taklif — CC BY / BY-SA talabidan kelib chiqadi)**
- Ilovada "Litsenziyalar" oynasi bor, licenses.md 5-bo'limidagi matn ko'rsatiladi.

**F8. Faqat lokal (talab)**
- Deploy, push, CDN, tashqi API yo'q. Barcha assetlar `public/` ichida turadi.

## 3. Qabul mezonlari (QA uchun, har biri alohida tekshiriladi)

- AC-01. Sahnada 88 ta klavish obyekti bor (52 oq, 36 qora). Eng chapdagisi A0, eng o'ngdagisi C8. Tekshirish: sahna obyektlari sanaladi yoki debug ro'yxatidan.
- AC-02. Bitta notani chalganda faqat shu klavish harakatlanadi, qo'shnilari qimirlamaydi.
- AC-03. Klavish pivot atrofida aylanadi: orqa qirrasi joyida qoladi, oldingi qirrasi pastga tushadi.
- AC-04. Velocity 30 va 120 bilan chalinganda: 120 dagi tushish tezroq va ovoz balandroq. Tekshirish: test MIDI yoki debug tugmasi.
- AC-05. Nota tugagach klavish 0.2 soniya ichida joyiga qaytadi (taklif chegarasi).
- AC-06. Bir notaning ketma-ket ikki marta chalinishi (repeat) ikkita alohida bosish bo'lib ko'rinadi va ikkita ovoz chiqadi.
- AC-07. Sustain bosilgan (CC64 ≥ 64): pedal modeli pastga tushadi. Klavishlar qaytadi, lekin ovoz davom etadi. Pedal qo'yib yuborilsa — ovoz 1 soniya ichida so'nadi va pedal ko'tariladi.
- AC-08. Kamera aylanadi va zoom ishlaydi. Kamera chegaradan chiqmaydi: klavishlarning ichiga kirmaydi, poldan pastga tushmaydi.
- AC-09. Sample yuklangan bo'lsa ovoz real pianino. Network/DevTools'da sample'lar faqat localhost'dan keladi. Sample yo'q bo'lsa — sintez ishlaydi va "sintez rejimi" yozuvi chiqadi.
- AC-10. Kutubxonadagi har bir kuy tanlanadi va boshidan oxirigacha xatosiz chalinadi (konsolda xato yo'q).
- AC-11. Pause bosilganda ovoz va klavishlar to'xtaydi, osilib qolgan nota yo'q. Play bosilganda kuy shu joydan davom etadi.
- AC-12. Chalish vaqtida boshqa kuy tanlansa: eski kuy darhol to'xtaydi, hamma klavish va pedal yuqoriga qaytadi, keyin yangi kuy boshlanadi.
- AC-13. Tempo 50 % da kuy taxminan 2 baravar uzoqroq, 200 % da taxminan 2 baravar qisqaroq chalinadi. Nota balandligi o'zgarmaydi.
- AC-14. Ovoz 0 % — jim, 100 % — maksimal. O'zgarish chalish vaqtida darhol eshitiladi.
- AC-15. Sichqoncha bilan bosilgan klavish ovoz chiqaradi va ko'rinib pastga tushadi. Qo'yib yuborilganda (yoki kursor klavishdan chiqib ketsa) nota tugaydi.
- AC-16. Kompyuter klaviaturasidagi tugmalar ro'yxatdagi notalarni chaladi, Z/X oktavani suradi. Tugma uzoq bosib turilganda nota qayta-qayta takrorlanmaydi.
- AC-17. To'g'ri .mid fayl tashlanganda u chalinadi. Noto'g'ri fayl (.txt, buzilgan .mid, 5 MB dan katta — taklif) tashlanganda tushunarli xabar chiqadi va joriy holat buzilmaydi.
- AC-18. Diapazondan tashqaridagi notalar (21 dan kichik yoki 108 dan katta) chalinmaydi, ilova qulamaydi, konsolda ogohlantirish chiqadi.
- AC-19. Tarmoq o'chirilganda (DevTools "Offline") ilova to'liq ishlaydi. Network tabida localhost'dan boshqa so'rov yo'q.
- AC-20. "Litsenziyalar" panelida Salamander va CC BY-SA MIDI'lar mualliflari ko'rsatilgan.
- AC-21. Birinchi ovoz foydalanuvchi bosgandan keyin chiqadi (brauzer autoplay qoidasi), konsolda AudioContext xatosi yo'q.
- AC-22. Unumdorlik (taklif): eng zich kuyda (Arining parvozi yoki Turk marshi) shu noutbukda, 1080p'da kadr tezligi ≥ 50 fps.

## 4. Chegaralar (1-bosqichga kirmaydi)
- Deploy, hosting, PWA, akkaunt, server.
- Haqiqiy MIDI klaviatura (Web MIDI) — keyingi bosqich (taklif).
- Yozib olish yoki audio eksport.
- Una corda va sostenuto pedallari harakatlanmaydi (faqat ko'rinadi — taklif).
- Mobil sensorli boshqaruv kafolatlanmaydi.
- Javlonbek "ha" demaguncha internetdan fayl yuklanmaydi (29.12 qoidasi).

## 5. Ochiq savollar (tavsiya javobi bilan)
1. **3D model:** model protsedurali (kod bilan) yasaladimi yoki tayyor model olinadimi ((c) variant — Javlonbek o'zi yuklaydi)? Tavsiya: skelet protsedurali; tayyor model klavishlari alohida obyekt bo'lsagina olinadi.
2. **Sample to'plami:** A (2–7 MB, 1 qatlam) yoki B (~15 MB, 3 qatlam)? Tavsiya: skelet uchun A, reliz uchun B (velocity tembrga ta'sir qilsin).
3. **Raxmaninov 3:** kiritilsinmi? Tavsiya: yo'q. Mos pianino MIDI yo'q, mavjud CC0 varianti uchun MuseScore akkaunti kerak.
4. **Pachelbel kanoni:** pianino uchun ishonchli manba yo'q. Tavsiya: frontend PD partituradan qisqa aranjirovkani JSON qilib yozadi.
5. **MuseScore fayllari** (Oqqush ko'li, kerak bo'lsa Kanon) uchun akkaunt kerak. Javlonbek o'zi yuklaydimi? Tavsiya: ha, qo'lda yuklaydi.
6. **Arining parvozi / Kan-kan:** sahifalar ⚠️ — yuklashdan oldin litsenziyani Javlonbek ko'zi bilan tasdiqlaydimi? Tavsiya: ha.
7. **Klaviatura sxemasi va velocity 80:** maqulmi? Tavsiya: ha, keyinroq Shift = forte qo'shiladi.
8. **Tempo diapazoni 50–200 % va fps ≥ 50:** maqulmi? Tavsiya: ha.
