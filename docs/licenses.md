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
**Mutopia katalogi (30.12, Javlonbek ruxsati):** `public/midi/mutopia/<id>.mid` — `tools/fetch-mutopia.mjs` yig'adi (faqat PD / CC BY / CC BY-SA), manifest `src/songs/catalog.json`, attribution 5.1 jadvalida "Kuylar: <bastakor>" guruhlarida. Mutopia'da faqat `-mids.zip` ko'rinishida bo'lgan ko'p qismli asarlar (Bax partitalari, fransuz syuitalari va h.k.) skript tomonidan qismlari ketma-ket bitta MIDI'ga birlashtirilgan, notalar o'zgarmagan. Bu CC BY-SA asarlarida ham o'sha litsenziya va o'sha atributsiya bilan qoladi.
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
| Kuylar: Bax | Bax, BWV 1006a - Gavotte en Rondeau, BWV 1006a | Mutopia Project, Hajo Dezelski | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1480 |
| Kuylar: Bax | Bax, BWV 1006a - Prélude, BWV 1006a | Mutopia Project, Hajo Dezelski | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1476 |
| Kuylar: Bax | Bax, Chromatic Fantasy and Fugue, BWV 903 (Fantasy), BWV 903 | Mutopia Project, Greg Louis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1603 |
| Kuylar: Bax | Bax, Chromatic Fantasy and Fugue, BWV 903 (Fugue), BWV 903 | Mutopia Project, Greg Louis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1604 |
| Kuylar: Bax | Bax, Das Wohltemperierte Clavier I, Fuga XXIV, BWV 869 | Mutopia Project, Itay Perl | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1563 |
| Kuylar: Bax | Bax, Die Kunst der Fuge, Contrapunctus XVII - Fuga a 2 Clav. (rectus, inversus), BWV 1080 | Mutopia Project, Arnaud Gossart | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=752 |
| Kuylar: Bax | Bax, English Suite II: Bourree I, BWV 807 | Mutopia Project, Allen Garvin | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=82 |
| Kuylar: Bax | Bax, English Suite II: Gigue, BWV 807 | Mutopia Project, Allen Garvin | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=84 |
| Kuylar: Bax | Bax, French Suite no. 3 in B minor, BWV 814 | Mutopia Project, Knute Snortum and Joel Mayes | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=100 |
| Kuylar: Bax | Bax, French Suite no. 5 in G major, BWV 816 | Mutopia Project, Joel Mayes | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=99 |
| Kuylar: Bax | Bax, French Suite no. 6 in E major, BWV 817 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1935 |
| Kuylar: Bax | Bax, Goldberg Variations - 10, BWV 988 | Mutopia Project, Hajo Dezelski | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1387 |
| Kuylar: Bax | Bax, Goldberg Variations - 24, BWV 988 | Mutopia Project, Hajo Dezelski | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1404 |
| Kuylar: Bax | Bax, Keyboard partita in A minor, BWV 827 | Mutopia Project, Steven McDougall | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1080 |
| Kuylar: Bax | Bax, Keyboard partita in E minor, BWV 830 | Mutopia Project, Steven McDougall | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1497 |
| Kuylar: Bax | Bax, Musicalisches Opfer, Ricercare, BWV 1079 | Mutopia Project, Arnaud Gossart | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=690 |
| Kuylar: Bax | Bax, Musikalisches Opfer, Ricercare a 6, BWV 1079 | Mutopia Project, Arnaud Gossart | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=702 |
| Kuylar: Bax | Bax, Six Partitas (Clavierubung part I): No. 1, BWV 825 | Mutopia Project, Carl Bolstad | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=474 |
| Kuylar: Bax | Bax, Six Partitas (Clavierubung part I): No. 2, BWV 826 | Mutopia Project, Carl Bolstad | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=602 |
| Kuylar: Bax | Bax, Six Partitas (Clavierubung part I): No. 5, BWV 829 | Mutopia Project, Carl Bolstad | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=421 |
| Kuylar: Betxoven | Betxoven, Rondo A Capriccio, Op. 129 | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=498 |
| Kuylar: Betxoven | Betxoven, Seven Variations - Opus WoO 78, WoO 78 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1024 |
| Kuylar: Betxoven | Betxoven, Six Variations, Op. 76 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=934 |
| Kuylar: Betxoven | Betxoven, Sonata No. 17 (1st Movement: Largo - Allegro), Op. 31, No. 2 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1509 |
| Kuylar: Betxoven | Betxoven, Sonata No. 17 (2nd Movement: Adagio), Op. 31, No. 2 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1510 |
| Kuylar: Betxoven | Betxoven, Sonata No. 23 “Appassionata” (2nd Movement: Andante con moto), Op. 57 | Mutopia Project, Andreas Scherer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=288 |
| Kuylar: Betxoven | Betxoven, Sonata No. 23 “Appassionata” (3rd Movement: Allegro, ma non troppo - Presto), Op. 57 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=937 |
| Kuylar: Betxoven | Betxoven, Sonata No. 27 (1st Movement: Mit Lebhaftigkeit), Op. 90 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=906 |
| Kuylar: Betxoven | Betxoven, Sonata No. 27 (2nd Movement: Nicht zu geschwind), Op. 90 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=909 |
| Kuylar: Betxoven | Betxoven, Sonata No. 32 (1st Movement), Op. 111 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1022 |
| Kuylar: Betxoven | Betxoven, Sonata No. 5 (1st Movement: Allegro molto e con brio), Op. 10, No. 1 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=778 |
| Kuylar: Betxoven | Betxoven, Sonata No. 8 “Pathétique” (1st Movement: Grave, Allegro molto e con brio), Op. 13 | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=299 |
| Kuylar: Betxoven | Betxoven, Sonata No. 8 “Pathétique” (2nd Movement: Adagio cantabile), Op. 13 | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=295 |
| Kuylar: Betxoven | Betxoven, Sonata No. 8 “Pathétique” (3rd Movement: Rondo), Op. 13 | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=296 |
| Kuylar: Brams | Brams, 2. Intermezzo, Op. 118, No. 2 | Mutopia Project, Aron Fay | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=535 |
| Kuylar: Burgmyuller | Burgmyuller, Ballade, Opus 100. | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=227 |
| Kuylar: Burgmyuller | Burgmyuller, EL PERDÓN DE PLOËRMEL | Mutopia Project, Alberto Corella | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=972 |
| Kuylar: Burgmyuller | Burgmyuller, La Pastorale, Opus 100. | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=218 |
| Kuylar: Chaykovskiy | Chaykovskiy, Doumka, Op. 59 | Mutopia Project, Vassily Checkin | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=341 |
| Kuylar: Chaykovskiy | Chaykovskiy, The Seasons: August, O 37,8 | Mutopia Project, Till Rettig | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=803 |
| Kuylar: Chaykovskiy | Chaykovskiy, The Seasons: February, O 37,2 | Mutopia Project, Till Rettig | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1398 |
| Kuylar: Chaykovskiy | Chaykovskiy, The Seasons: January, O 37,1 | Mutopia Project, Till Rettig | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1171 |
| Kuylar: Debyussi | Debyussi, Deuxième Arabesque, L66 No.2 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1994 |
| Kuylar: Debyussi | Debyussi, Première Arabesque, L66 No.1 | Mutopia Project, Keith OHara | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1777 |
| Kuylar: Debyussi | Debyussi, Prélude 4: Les sons et les parfums tournent dans l'air du soir, CD 125; L.117 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2002 |
| Kuylar: Debyussi | Debyussi, Suite Bergamasque: Clair de Lune, L75 | Mutopia Project, Keith OHara | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1778 |
| Kuylar: Fild | Fild, Nocturne, H.37 | Mutopia Project, Alex Schreiber | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2137 |
| Kuylar: Gaydn | Gaydn, Sonate I, I - Allegro con brio, Hob. XVI:27 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=185 |
| Kuylar: Gaydn | Gaydn, Sonate I, II - Menuetto, Hob. XVI:27 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=186 |
| Kuylar: Gaydn | Gaydn, Sonate I, III - Presto, Hob. XVI:27 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=187 |
| Kuylar: Gaydn | Gaydn, Sonate II, I - Allegro moderato, Hob. XVI:28 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=210 |
| Kuylar: Gaydn | Gaydn, Sonate II, II - Menuetto, Hob. XVI:28 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=211 |
| Kuylar: Gaydn | Gaydn, Sonate II, III - Presto, Hob. XVI:28 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=212 |
| Kuylar: Grig | Grig, Wedding-day at Troldhaugen, O 65 | Mutopia Project, David Whipple | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=781 |
| Kuylar: Joplin | Joplin, Bethena | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=463 |
| Kuylar: Joplin | Joplin, Elite Syncopations | Mutopia Project, Benjamin Bloomfield | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1540 |
| Kuylar: Joplin | Joplin, Maple Leaf Rag | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=23 |
| Kuylar: Joplin | Joplin, Original Rags | Mutopia Project, Tom Harke | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=345 |
| Kuylar: Joplin | Joplin, Peacherine Rag | Mutopia Project, Antonio Palamà | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=335 |
| Kuylar: Joplin | Joplin, Pineapple Rag | Mutopia Project, Coyau | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1899 |
| Kuylar: Joplin | Joplin, Search-Light Rag | Mutopia Project, Chris Sawer | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=275 |
| Kuylar: Joplin | Joplin, Solace | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=482 |
| Kuylar: Joplin | Joplin, Sun Flower Slow Drag | Mutopia Project, Daniel Škarda | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=465 |
| Kuylar: Joplin | Joplin, The Easy Winners | Mutopia Project, Tom Harke | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=352 |
| Kuylar: Joplin | Joplin, Wall Street Rag | Mutopia Project, Benjamin Bloomfield | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1543 |
| Kuylar: Klementi | Klementi, Sonatina, O 36 | Mutopia Project, Brian D. Rude | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=804 |
| Kuylar: Kulau | Kulau, Sonatine I - Allegro, O 20, No. 1: 1 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=232 |
| Kuylar: Kulau | Kulau, Sonatine I - Rondo, O 20, No. 1: 3 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=234 |
| Kuylar: Kuperen | Kuperen, L'Art de toucher le clavecin | Mutopia Project, Nicolas Sceaux | CC BY 2.5 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=907 |
| Kuylar: List | List, Consolation, S.172 No.3, S.172 | Mutopia Project, Ryan Prince | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1647 |
| Kuylar: List | List, Consolation, S.172 No.4, S.172 | Mutopia Project, Ryan Prince | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1650 |
| Kuylar: List | List, Second Ballade | Mutopia Project, Vassily Checkin | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=236 |
| Kuylar: Mendelson | Mendelson, Inquiétude, Op. 19, No. 5 | Mutopia Project, Neil Puttock | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=989 |
| Kuylar: Mendelson | Mendelson, Lieder ohne Worte: Venetianisches Gondellied, Op.19 No.6, Op.19 | Mutopia Project, Ryan Prince | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1679 |
| Kuylar: Mendelson | Mendelson, Lieder ohne Worte: Venetianisches Gondellied, Op.30 No.6, Op. 30, No. 6 | Mutopia Project, Ryan Prince | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1741 |
| Kuylar: Mendelson | Mendelson, Scherzo in E minor, Op. 16, No. 2 | Mutopia Project, Andrew C. Norman | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1653 |
| Kuylar: Motsart | Motsart, Fantasy in D minor, KV 397 | Mutopia Project, Andrés Necochea | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2034 |
| Kuylar: Motsart | Motsart, Piano Sonata in C Major - KV 309 (1st Part), KV 309 | Mutopia Project, Stelios Samelis | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1379 |
| Kuylar: Motsart | Motsart, Piano Sonata in C Minor - KV. 457 (1st Movement), KV 457 | Mutopia Project, Will Oram | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=356 |
| Kuylar: Motsart | Motsart, Piano Sonata in C Minor - KV. 457 (2nd Movement), KV 457 | Mutopia Project, Will Oram | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=357 |
| Kuylar: Motsart | Motsart, Piano Sonata in C Minor - KV. 457 (3rd Movement), KV 457 | Mutopia Project, Will Oram | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=358 |
| Kuylar: Motsart | Motsart, Sonata Facile - First movement, K 545 | Mutopia Project, Alejandro Sierra | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=998 |
| Kuylar: Motsart | Motsart, Sonata Facile - Second movement, K 545 | Mutopia Project, Alejandro Sierra | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1007 |
| Kuylar: Motsart | Motsart, Sonata Facile - Third movement, K 545 | Mutopia Project, Alejandro Sierra | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1027 |
| Kuylar: Musorgskiy | Musorgskiy, Night on Bald Mountain | Mutopia Project, Robert Clausecker | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1892 |
| Kuylar: Musorgskiy | Musorgskiy, Pictures at an Exhibition | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=475 |
| Kuylar: Ramo | Ramo, Les Sauvages | Mutopia Project, Ludovic Sardain | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=407 |
| Kuylar: Ramo | Ramo, Tambourin | Mutopia Project, Ludovic Sardain | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=487 |
| Kuylar: Raxmaninov | Raxmaninov, Prelude Op. 23, No. 1, Op. 23 | Mutopia Project, Abel Cheung | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1958 |
| Kuylar: Raxmaninov | Raxmaninov, Prelude Op. 23, No. 2, Op. 23 | Mutopia Project, Abel Cheung | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1960 |
| Kuylar: Raxmaninov | Raxmaninov, Prelude Op. 23, No. 3, Op. 23 | Mutopia Project, Abel Cheung | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1990 |
| Kuylar: Sati | Sati, Gnossienne No. 1 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2035 |
| Kuylar: Sati | Sati, Gnossienne No. 2 | Mutopia Project, Frédéric Duperray | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2130 |
| Kuylar: Sati | Sati, Gnossienne No. 3 | Mutopia Project, Frédéric Duperray | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2131 |
| Kuylar: Sati | Sati, Gymnopédie No. 2 | Mutopia Project, Evin Robertson | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=38 |
| Kuylar: Sati | Sati, Gymnopédie No. 3 | Mutopia Project, Evin Robertson | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=39 |
| Kuylar: Shopen | Shopen, Ballade number 4, O 52 | Mutopia Project, Bruce J Keeler | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=422 |
| Kuylar: Shopen | Shopen, Fantaisie-Impromptu, Op. 66 | Mutopia Project, Guy D. Lederfein | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1693 |
| Kuylar: Shopen | Shopen, Mazurka: Op.33, No.1, Op. 33, No. 1 | Mutopia Project, Ryan Prince | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1682 |
| Kuylar: Shopen | Shopen, Mazurka: Op.6, No.1, Op. 6, No. 1 | Mutopia Project, Ryan Prince | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1687 |
| Kuylar: Shopen | Shopen, Nocturne 8 in Db Major, O 27 | Mutopia Project, Keith OHara | CC BY-SA 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=486 |
| Kuylar: Shopen | Shopen, Nocturne No. 1 in B-flat minor, Op. 9, No. 1 | Mutopia Project, Benjamin D. Esham | CC BY-SA 2.5 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=582 |
| Kuylar: Shopen | Shopen, Nocturne No. 19 in E minor, Op. 72, No. 1 | Mutopia Project, Benjamin D. Esham | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=509 |
| Kuylar: Shopen | Shopen, Nocturne No. 3, Opus 9, No. 3 | Mutopia Project, Glen Larsen | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1955 |
| Kuylar: Shopen | Shopen, Prelude, Op. 45 | Mutopia Project, Keith OHara | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1776 |
| Kuylar: Shopen | Shopen, Prelude: Op. 28, No. 15, Op. 28 | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=471 |
| Kuylar: Shopen | Shopen, Prelude: Op. 28, No. 4 ('Suffocation'), Op. 28 | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=468 |
| Kuylar: Shopen | Shopen, Prelude: Op. 28, No. 4 (from Peters source), Op. 28 | Mutopia Project, Roland Goretzki | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=921 |
| Kuylar: Shopen | Shopen, Prelude: Op. 28, No. 6, Op. 28 | Mutopia Project, Magnus Lewis-Smith | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=469 |
| Kuylar: Shopen | Shopen, Première Ballade, Op.23 | Mutopia Project, Javier Ruiz-Alma | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1959 |
| Kuylar: Shopen | Shopen, Trois Nouvelles Etudes, No. 1 F Minor, B.130 | Mutopia Project, Romain Behar | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1895 |
| Kuylar: Shubert | Shubert, Impromptu in As-dur, D.935 (Op. 142, No. 2) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1195 |
| Kuylar: Shubert | Shubert, Impromptu in As-dur, D.899 (Op. 90, No. 4) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1552 |
| Kuylar: Shubert | Shubert, Impromptu in B-dur, D.935 (Op. 142, No. 3) | Mutopia Project, Simon Otten | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1721 |
| Kuylar: Shubert | Shubert, Impromptu in Es-dur, D.899 (Op. 90, No. 2) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1551 |
| Kuylar: Shubert | Shubert, Impromptu in Ges-dur, D.899 (Op. 90, No. 3) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1193 |
| Kuylar: Shubert | Shubert, Impromptu in c-moll, D.899 (Op. 90, No. 1) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1192 |
| Kuylar: Shubert | Shubert, Impromptu in f-moll, D.935 (Op. 142, No. 1) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1194 |
| Kuylar: Shubert | Shubert, Impromptu in f-moll, D.935 (Op. 142, No. 4) | Mutopia Project, Simon Otten | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1689 |
| Kuylar: Shubert | Shubert, Trois Marches militaires, D.733-3 (Op. 51) | Mutopia Project, Ph. Raynaud | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1547 |
| Kuylar: Shuman | Shuman, Kinderscenen - Curiose Geschichte, Op. 15, No. 2 | Mutopia Project, Ying-Chun Liu | CC BY 3.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=355 |
| Kuylar: Skarlatti | Skarlatti, Keyboard Sonata in D Major, K.491 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2088 |
| Kuylar: Skarlatti | Skarlatti, Keyboard Sonata in G Major, K.455 | Mutopia Project, Knute Snortum | CC BY-SA 4.0 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2104 |
| Kuylar: Skarlatti | Skarlatti, Sonata XI from the Essercizi per Gravicembalo, K 11 | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=141 |
| Kuylar: Skarlatti | Skarlatti, Sonata in C major | Mutopia Project, Bas Wassink | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=139 |
| Kuylar: Skryabin | Skryabin, Etude, Op. 2, No. 1 | Mutopia Project, Guy D. Lederfein | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1029 |
| Kuylar: Skryabin | Skryabin, Prelude, Op. 59, No. 2 | Mutopia Project, Federico Bruni | Public Domain | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=445 |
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
| `public/midi/mutopia/` (~130 fayl) | https://www.mutopiaproject.org/ (har fayl manbasi — `src/songs/catalog.json` sourceUrl) | ~3 MB | PD / CC BY / CC BY-SA | 5.1 jadvali, "Kuylar: <bastakor>" |
| Raxmaninov 3 | tavsiya — 1-bosqichda yo'q (4-bo'lim) | — | — | — |
