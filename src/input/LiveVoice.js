// Foydalanuvchi chalishi ovozi. Player'ning AudioEngine'i (player.engine) ishlatiladi, lekin o'z instrumenti bilan:
// output → reverb → master — umumiy ovoz balandligi amal qiladi, Player pauza/seek (allOff) unga tegmaydi.
// Tone.js statik import qilinmaydi: engine yo'q bo'lsa AudioEngine dinamik import qilinadi (gesture ichida).
// Engine yuklanmaguncha bosilgan nota — tayyor bo'lganda, hali bosib turilgan bo'lsagina chalinadi.
import { LIVE_VEL, noteName } from './keyMap.js';

const RETRIGGER_S = 0.001; // qayta urilish: release'dan keyin attack (AudioEngine.noteOn bilan bir xil)
const READY_POLL_MS = 50;
const READY_WAIT_MS = 30_000;

/** Engine to'liq yuklanganmi: sampler rejimida bufer ham kerak (Player.play parallel yuklayotgan bo'lishi mumkin) */
const isReady = (e) => !!e?.output && (e.mode !== 'sampler' || !!e.buffers);

async function defaultCreateEngine() {
  const { AudioEngine } = await import('../audio/AudioEngine.js');
  return new AudioEngine();
}

export class LiveVoice {
  /**
   * @param player { engine, volume } — engine yo'q bo'lsa shu yerda yaratilib (yuklangach) player.engine ga yoziladi
   * @param createEngine async () → AudioEngine (testda soxta)
   */
  constructor(player, { createEngine = defaultCreateEngine, pollMs = READY_POLL_MS } = {}) {
    this.player = player;
    this.createEngine = createEngine;
    this.pollMs = pollMs;
    this.engine = null; // instrument qaysi engine'da yaratilgan
    this.output = null; // va qaysi output'ga ulangan
    this.instrument = null;
    this.held = new Set(); // foydalanuvchi bosib turgan notalar
    this.sounding = new Set(); // ovozi chiqib turgan notalar
    this.sustain = false;
    this.loading = null; // Promise — engine yuklanmoqda
  }

  noteOn(midi) {
    this.held.add(midi);
    const inst = this._instrument();
    if (inst) this._attack(inst, midi);
    else this.whenReady();
  }

  noteOff(midi) {
    this.held.delete(midi);
    if (this.sustain) return; // sustain: damper ko'tarilgan
    this._release(midi);
  }

  setSustain(down) {
    this.sustain = down;
    this.player.engine?.setLiveSustain?.(down); // simpatik rezonans
    if (down) return;
    for (const midi of [...this.sounding]) if (!this.held.has(midi)) this._release(midi);
  }

  allOff() {
    this.held.clear();
    if (this.sustain) this.player.engine?.setLiveSustain?.(false);
    this.sustain = false;
    for (const midi of [...this.sounding]) this._release(midi);
  }

  /** Engine tayyor bo'lishini kutish; tayyor bo'lgach hali bosib turilgan notalar chalinadi */
  whenReady() {
    this.loading ??= this._load().finally(() => (this.loading = null));
    return this.loading;
  }

  async _load() {
    const own = !this.player.engine;
    const engine = this.player.engine ?? (await this.createEngine());
    // Player engine'ining load()'i allaqachon ketmoqda: AudioEngine.load() parallel chaqiruvga himoyalanmagan
    // (ikkinchi reverb/master yaratadi) — shuning uchun begona engine faqat kutiladi, load qilinmaydi
    if (own) await engine.load(); // Tone.start — gesture ichida
    await this._waitReady(engine);
    // player.engine'ga faqat to'liq yuklangach yoziladi: aks holda shu orada bosilgan Play yarim yuklangan
    // engine'da sessiya ochardi. Shu orada Player o'z engine'ini yaratgan bo'lsa — o'shanisi yutadi.
    if (!this.player.engine && isReady(engine)) {
      this.player.engine = engine;
      engine.setVolume(this.player.volume ?? 1);
      engine.setReverb?.(this.player.reverb ?? true);
    }
    await this._waitReady(this.player.engine);
    const inst = this._instrument();
    if (!inst) return;
    for (const midi of this.held) if (!this.sounding.has(midi)) this._attack(inst, midi);
  }

  /** Player.play parallel yuklayotgan bo'lsa load() erta qaytadi — sample'lar tugashini kutamiz */
  async _waitReady(engine) {
    for (let waited = 0; engine && !isReady(engine) && waited < READY_WAIT_MS; waited += this.pollMs) {
      await new Promise((r) => setTimeout(r, this.pollMs));
    }
  }

  /** player.engine bilan mos instrument; engine/output almashgan bo'lsa qayta yaratiladi. Tayyor bo'lmasa — null */
  _instrument() {
    const engine = this.player.engine;
    if (!isReady(engine)) return null;
    if (this.instrument && this.engine === engine && this.output === engine.output) return this.instrument;
    this.instrument?.dispose();
    this.sounding.clear();
    this.engine = engine;
    this.output = engine.output;
    this.instrument = engine._createInstrument().connect(engine.output);
    return this.instrument;
  }

  _attack(inst, midi) {
    const t = this.engine.context.currentTime;
    const name = noteName(midi);
    if (this.sounding.has(midi)) {
      inst.triggerRelease(name, t);
      inst.triggerAttack(name, t + RETRIGGER_S, LIVE_VEL);
    } else inst.triggerAttack(name, t, LIVE_VEL);
    this.sounding.add(midi);
  }

  _release(midi) {
    if (!this.sounding.has(midi)) return;
    this.sounding.delete(midi);
    if (!this.instrument) return;
    this.instrument.triggerRelease(noteName(midi), this.engine.context.currentTime);
  }
}
