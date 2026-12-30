# Litsenziyalar va manbalar ro'yxati

Yurituvchi: business-analyst (BA). Boshqa xodimlar yangi qator **qo'shadi**, mavjudini o'chirmaydi/ustidan yozmaydi.
Ma'lumotlar manba sahifalaridan **29.12.2026** da o'qilgan. Bu huquqiy maslahat emas — loyiha shaxsiy va lokal.

**Qoida (javlonbek-team-lead orqali, 29.12):** tarmoqdan hech qanday fayl (sample, MIDI, model, rasm, font, arxiv) Javlonbek "ha" demaguncha yuklanmaydi. Istisno faqat npm paketlari. Yuklash uchun pastdagi 6-bo'lim ("Yuklash ro'yxati")ga qarang.

Belgilar: ✅ sahifada tasdiqlandi · ⚠️ sahifa to'liq ochilmadi yoki qidiruv natijasidan olindi (yuklashdan oldin qayta tekshirish kerak) · ❌ mos manba topilmadi.

## 1. Kutubxonalar (npm, `npm view` bilan tekshirildi)

| Paket | Versiya (29.12) | Litsenziya | Izoh |
|---|---|---|---|
| three | 0.188.0 | MIT ✅ | 3D render, OrbitControls (`three/examples`) |
| tone | 15.1.22 | MIT ✅ | Web Audio, Sampler |
| @tonejs/midi | 2.0.28 | MIT ✅ | MIDI faylni o'qish |
| vite | 8.4.6 | MIT ✅ | dev-server/build (faqat dev) |

MIT: kutubxona ichidagi copyright va litsenziya matnini saqlash kifoya (`node_modules` da bor). Alohida attribution shart emas.

## 2. Ovoz sample'lari — Salamander Grand Piano

| Nima | Muallif | Litsenziya | Manba | Holat |
|---|---|---|---|---|
| Salamander Grand Piano V3 (Yamaha C5, 48 kHz/24 bit, 16 velocity qatlam, har kichik tertsiyada, pedal shovqini bilan) | Alexander Holm | CC BY 3.0 | https://archive.org/details/SalamanderGrandPianoV3 | ✅ |
| Tone.js minimal to'plami (Salamander'dan 30 nota, 1 velocity qatlam, mp3+ogg) | Alexander Holm (sample), Tone.js (kesish) | CC BY 3.0 | https://github.com/Tonejs/audio/tree/master/salamander | ✅ (papkadagi README V2 ni tasvirlaydi — V2 asosida bo'lishi mumkin) |

**Attribution matni:** "Salamander Grand Piano by Alexander Holm, CC BY 3.0 — https://archive.org/details/SalamanderGrandPianoV3"

## 3. Kuylar (MIDI) — har asar uchun

Hamma asarlarning muallif huquqi tugagan (PD). Pastdagi litsenziya — **MIDI faylning / aranjirovkaning** litsenziyasi.

| # | Asar | Manba (MIDI) | Aranjirovka / tersuvchi | MIDI litsenziyasi | Holat |
|---|---|---|---|---|---|
| 1 | Bax, Prelyudiya C-dur BWV 846 (WTC I) | Mutopia id 5 — https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5 | Tobias Erbsland | PD (CC "No rights reserved") | ✅ Frontend notalarni kodda JSON qilib yozadi — fayl yuklanmaydi; manba faqat solishtirish uchun |
| 2 | Betxoven, Für Elise WoO 59 | Mutopia id 931 | Stelios Samelis (Breitkopf & Härtel 1888) | PD | ✅ |
| 3 | Betxoven, Oydin sonata op. 27 no. 2, 1-qism | Mutopia id 276 (3 qism zip ichida) | Stewart Holmes (Berners 1908, tahr. A. Winterberger) | CC BY-SA 2.5 | ✅ |
| 4 | Motsart, Turk marshi (KV 331, 3-qism) | Mutopia id 108 | Rune Zedeler, Chris Sawer | PD | ✅ |
| 5 | Shopen, Noktyurn op. 9 no. 2 | Mutopia id 1590 | Renato Biolcati Rinaldi (G. Schirmer 1881) | CC BY-SA 3.0 | ✅ |
| 6 | Sati, Gymnopédie no. 1 | Mutopia id 37 | Evin Robertson (Dover) | PD | ✅ |
| 7 | Pachelbel, Kanon D-dur | ❌ Pianino uchun ishonchli manba topilmadi. Variantlar: (a) MuseScore "Canon in D (easy)" https://musescore.com/user/3349846/scores/1376056 — PD Mark, yuklash uchun akkaunt kerak; (b) Mutopia id 1700 — faqat skripka, CC BY 3.0, aranjirovka manbasi mfiles.co.uk; (c) **tavsiya:** frontend PD partituradan qisqa aranjirovkani o'zi JSON qilib yozadi (Bax kabi) | o'z aranjirovkamiz ((c) variant) | (a) PD Mark, (b) CC BY 3.0, (c) o'zimizniki | ✅ **o'z aranjirovkamiz, PD kompozitsiya — fayl yuklanmaydi**, `src/songs/canon.js`, generator `scripts/gen-arrangements.mjs` (30.12); manbalar faqat ma'lumot uchun |
| 8 | Rimskiy-Korsakov, Arining parvozi | Mutopia'da yo'q. (a) free-scores.com #12672 — tersuvchi PD deb e'lon qilgan, IMSLP klavirdan (sahifa bot-tekshiruv bilan yopiq); (b) MidiShow id 130067 — CC0 deb belgilangan; (c) IMSLP, Raxmaninov transkripsiyasi (J. Knuth) — CC BY-NC-SA 3.0 | o'z aranjirovkamiz | o'zimizniki | ✅ **o'z aranjirovkamiz, PD kompozitsiya — fayl yuklanmaydi**, `src/songs/bumblebee.js`, generator `scripts/gen-arrangements.mjs` (30.12); manbalar faqat ma'lumot uchun |
| 9 | Joplin, The Entertainer | Mutopia id 263 | Chris Sawer (1902 asl nashr) | PD | ✅ |
| 10 | Offenbax, Kan-kan (Galop infernal) | Mutopia'da yo'q. (a) **tavsiya:** isiliconx "Another Can-Can" — Heugel 1862 klavirining qisqartmasi, Noctave'ning CC0 MusicXML'idan, MIDI GitHub repoda https://isiliconx.github.io/astra6-musicalvariations/ ; (b) MuseScore, Austin Kitchell "Infernally Hard Galop" — CC0, juda qiyin; (c) vivace-music.org, gabriel_j_young — CC0 (PDMX) | o'z aranjirovkamiz | o'zimizniki | ✅ **o'z aranjirovkamiz, PD kompozitsiya — fayl yuklanmaydi**, `src/songs/cancan.js`, generator `scripts/gen-arrangements.mjs` (30.12); manbalar faqat ma'lumot uchun |
| 11 | Chaykovskiy, Oqqush ko'li (II parda, No. 10 "Sahna") | (a) **tavsiya:** MuseScore, kevinhoras — https://musescore.com/user/9988566/scores/12916384 (N. Kashkin pianino aranjirovkasi, k. 1920 vafot etgan, PD), yuklash uchun akkaunt kerak; (b) free-scores #33971 — E. Langer aranjirovkasi, PD, faqat PDF; (c) Mutopia id 896 "Napolitan Dance" — truba+pianino, PD (asosiy mavzu emas) | o'z aranjirovkamiz | o'zimizniki | ✅ **o'z aranjirovkamiz, PD kompozitsiya — fayl yuklanmaydi**, `src/songs/swan-lake.js`, generator `scripts/gen-arrangements.mjs` (30.12); manbalar faqat ma'lumot uchun |
| 12 | Raxmaninov, 3-konsert op. 30 (ixtiyoriy) | 4-bo'limga qarang | — | — | ⚠️ |

**CC BY-SA ogohlantirishi (Oydin sonata, Shopen):** faylni o'zgartirsak (JSON'ga o'tkazish, qisqartirish) — natija ham CC BY-SA bo'ladi va mualliflar ko'rsatiladi. Shaxsiy lokal loyiha uchun muammo emas.
**NC (notijorat) ogohlantirishi:** 8(c) faqat notijorat foydalanishga ruxsat beradi — loyiha tijoratga chiqsa olib tashlanadi.

## 4. Raxmaninov, 3-konsert (1909) — PD holati

Asar 1909 da yozilgan, 1910 da nashr etilgan. Muallif 28.03.1943 da vafot etgan.

| Yurisdiksiya | Qoida | Holat |
|---|---|---|
| AQSh | 1931-yildan oldin nashr etilgan asarlar | PD |
| EI | muallif vafotidan + 70 yil | PD (01.01.2014 dan) |
| Rossiya | muallif vafotidan + 70 yil | PD (01.01.2014 dan) |
| O'zbekiston | muallif vafotidan + 50 yil (70 yil bo'lsa ham natija o'zgarmaydi) | PD |

Asar PD, lekin **mos MIDI yo'q**: bu orkestr bilan konsert. Topilganlar:
- (a) MuseScore, hmscomp — ikki pianino uchun 1-qism (49 bet) va 2-qism, CC0. 3-qism yo'q, yuklash uchun akkaunt kerak.
- (b) Tirol's midi works — orkestr MIDI, CC BY-NC-SA 2.1 JP.
- (c) kunstderfuge.com — R. Finley, litsenziyasi ko'rsatilmagan.

Tavsiya: 1-bosqichga kiritmaslik. Kiritilsa — (a) 1-qismdan 2–3 daqiqalik parcha, ikki pianino qismi bitta klaviaturada.

## 5. Ilova ichidagi attribution (CC BY / BY-SA uchun majburiy)

"Litsenziyalar" panelida kamida quyidagilar chiqadi:
- Salamander Grand Piano by Alexander Holm — CC BY 3.0
- Beethoven, Moonlight Sonata — Mutopia Project, Stewart Holmes — CC BY-SA 2.5
- Chopin, Nocturne op. 9 no. 2 — Mutopia Project, Renato Biolcati Rinaldi — CC BY-SA 3.0
- PD manbalar ham ko'rsatiladi (shart emas, lekin to'g'ri): Mutopia Project va tersuvchi nomi
- Kanon, Arining parvozi, Kan-kan, Oqqush ko'li — PD kompozitsiya, aranjirovka: loyihaning o'zi (5.1 jadvalida)

### 5.1. Panel ro'yxati (ilova shu jadvaldan avtomatik yig'adi)

Ilovadagi "Litsenziyalar" paneli **faqat** shu ikki belgi orasidagi jadval qatorlarini ko'rsatadi (`src/ui/licensesData.js`).
Format: 5 ustun — Guruh · Asar / resurs · Muallif / manba · Litsenziya · Havola. Katakda `|` belgisi bo'lmasin;
bo'sh katak — `—`. Havola `https://` bilan boshlanadi yoki `—`. Guruhlar panelda jadvaldagi birinchi uchrash tartibida chiqadi.
Yangi kuy/resurs qo'shilsa — shu jadvalga qator qo'shiladi, kod o'zgarmaydi.

<!-- panel:start -->
| Guruh | Asar / resurs | Muallif / manba | Litsenziya | Havola |
|---|---|---|---|---|
| Ovoz | Salamander Grand Piano | Alexander Holm | CC BY 3.0 | https://archive.org/details/SalamanderGrandPianoV3 |
| Kuylar | Bax, Prelyudiya C-dur BWV 846 | Mutopia Project, Tobias Erbsland | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5 |
| Kuylar | Betxoven, Für Elise WoO 59 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931 |
| Kuylar | Betxoven, Oydin sonata op. 27 no. 2, 1-qism | Mutopia Project, Stewart Holmes | CC BY-SA 2.5 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=276 |
| Kuylar | Motsart, Turk marshi (KV 331, 3-qism) | Mutopia Project, Rune Zedeler, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108 |
| Kuylar | Shopen, Noktyurn op. 9 no. 2 | Mutopia Project, Renato Biolcati Rinaldi | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1590 |
| Kuylar | Sati, Gymnopédie no. 1 | Mutopia Project, Evin Robertson | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=37 |
| Kuylar | Joplin, The Entertainer | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=263 |
| Kuylar | Pachelbel, Kanon D-dur | Kompozitsiya PD (Johann Pachelbel); aranjirovka — piano-3d loyihasining o'z ishi | Public Domain (kompozitsiya), aranjirovka — o'z ishimiz | — |
| Kuylar | Rimskiy-Korsakov, Arining parvozi | Kompozitsiya PD (Nikolay Rimskiy-Korsakov); aranjirovka — piano-3d loyihasining o'z ishi | Public Domain (kompozitsiya), aranjirovka — o'z ishimiz | — |
| Kuylar | Offenbach, Kan-kan (Galop infernal) | Kompozitsiya PD (Jacques Offenbach); aranjirovka — piano-3d loyihasining o'z ishi | Public Domain (kompozitsiya), aranjirovka — o'z ishimiz | — |
| Kuylar | Chaykovskiy, Oqqush ko'li (II parda sahnasi) | Kompozitsiya PD (Pyotr Chaykovskiy); aranjirovka — piano-3d loyihasining o'z ishi | Public Domain (kompozitsiya), aranjirovka — o'z ishimiz | — |
| 3D modellar | Konsert royali (grand piano) | piano-3d loyihasining o'z ishi — Blender bpy skripti tools/blender/build_piano.py | O'z ishimiz | — |
| 3D modellar | Pianinochi | piano-3d loyihasining o'z ishi — Blender bpy skripti tools/blender/build_pianist.py | O'z ishimiz | — |
| Kutubxonalar | three, tone, @tonejs/midi | npm paketlari | MIT | — |
<!-- panel:end -->

## 6. Yuklash ro'yxati (Javlonbek "ha" berganidan keyin)

Hajm sahifadan olingan; "?" — sahifada ko'rsatilmagan (MIDI odatda 0.1 MB dan kam).

| Fayl/papka (public/ ichida) | Aniq manba URL | Hajm | Litsenziya | Attribution |
|---|---|---|---|---|
| **A. Minimal (skelet uchun tavsiya):** `public/samples/salamander/` — 30 nota (A0, C1, Ds1, Fs1 … C8), 1 velocity qatlam | https://tonejs.github.io/audio/salamander/ (repo: github.com/Tonejs/audio/tree/master/salamander) | mp3 2.0 MB yoki ogg 6.9 MB | CC BY 3.0 | Salamander Grand Piano, Alexander Holm |
| **B. O'rta (3 velocity qatlami):** to'liq OGG arxividan 30 nota × 3 qatlam ajratib olinadi (masalan, 4, 8, 12-qatlamlar) | https://archive.org/download/SalamanderGrandPianoV3/SalamanderGrandPianoV3_OggVorbis.tar.bz2 | arxiv 74.4 MB → ajratilgani ~15 MB (taxmin) | CC BY 3.0 | xuddi shu |
| C. To'liq: FLAC / WAV 16 bit / WAV 24 bit | archive.org (xuddi shu element) yoki freepats.zenvoid.org | 707 MiB / 466 MB / 1381 MB | CC BY 3.0 | xuddi shu |
| `public/midi/fur_elise.mid` | https://www.mutopiaproject.org/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.mid | ? | PD | Mutopia, S. Samelis |
| `public/midi/moonlight_1.mid` (zip'dan 1-qism) | https://www.mutopiaproject.org/ftp/BeethovenLv/O27/moonlight/moonlight-mids.zip | ? | CC BY-SA 2.5 | Mutopia, Stewart Holmes |
| `public/midi/alla_turca.mid` | https://www.mutopiaproject.org/ftp/MozartWA/KV331/KV331_3_RondoAllaTurca/KV331_3_RondoAllaTurca.mid | ? | PD | Mutopia, R. Zedeler, C. Sawer |
| `public/midi/chopin_op9_2.mid` | https://www.mutopiaproject.org/ftp/ChopinFF/O9/chopin_nocturne_op9_n2/chopin_nocturne_op9_n2.mid | ? | CC BY-SA 3.0 | Mutopia, R. Biolcati Rinaldi |
| `public/midi/gymnopedie_1.mid` | https://www.mutopiaproject.org/ftp/SatieE/gymnopedie_1/gymnopedie_1.mid | ? | PD | Mutopia, Evin Robertson |
| `public/midi/entertainer.mid` | https://www.mutopiaproject.org/ftp/JoplinS/entertainer/entertainer.mid | ? | PD | Mutopia, Chris Sawer |
| ~~`public/midi/bumblebee.mid`~~ | o'z aranjirovkamiz, PD kompozitsiya — **fayl yuklanmaydi**: `src/songs/bumblebee.js`, generator `scripts/gen-arrangements.mjs` (30.12) | — | PD (kompozitsiya) | — |
| ~~`public/midi/cancan.mid`~~ | o'z aranjirovkamiz, PD kompozitsiya — **fayl yuklanmaydi**: `src/songs/cancan.js`, generator `scripts/gen-arrangements.mjs` (30.12) | — | PD (kompozitsiya) | — |
| ~~`public/midi/swan_lake.mid`~~ | o'z aranjirovkamiz, PD kompozitsiya — **fayl yuklanmaydi**: `src/songs/swan-lake.js`, generator `scripts/gen-arrangements.mjs` (30.12) | — | PD (kompozitsiya) | — |
| ~~`public/midi/canon.mid`~~ | o'z aranjirovkamiz, PD kompozitsiya — **fayl yuklanmaydi**: `src/songs/canon.js`, generator `scripts/gen-arrangements.mjs` (30.12) | — | PD (kompozitsiya) | — |
| Bax prelyudiya | yuklanmaydi — frontend JSON qilib yozadi (manba Mutopia id 5, PD) | — | PD | Mutopia, T. Erbsland |
| Raxmaninov 3 | tavsiya — 1-bosqichda yo'q (4-bo'lim) | — | — | — |
