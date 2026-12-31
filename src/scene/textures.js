// Protsedural teksturalar (canvas) — internetdan hech narsa yuklanmaydi.
// Sahna poli (taxta + roughness), parda (burma normal map), contact shadow (yumshoq dog').
import * as THREE from 'three';

/** Deterministik RNG (mulberry32): har yuklashda bir xil pol */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/**
 * Sahna poli: 1 plitka = 2×2 m, 16 qator taxta (12.5 sm), choklari siljigan, har taxtada ton va roughness farqi,
 * tola chiziqlari. Plitka chetlari ulanadi (wrap). Qaytaradi { map, roughnessMap }.
 */
export function makeStageFloorTextures(size = 1024) {
  const rand = rng(1907);
  const [cc, c] = canvas(size, size);
  const [rc, r] = canvas(size, size);
  const rows = 16;
  const rowH = size / rows;
  for (let row = 0; row < rows; row++) {
    const y0 = row * rowH;
    let x = rand() * size;
    const end = x + size;
    while (x < end) {
      const len = Math.min(size * (0.35 + rand() * 0.5), end - x);
      const hue = 22 + rand() * 6;
      const light = 16 + rand() * 4;
      const rough = 165 + rand() * 40; // 0.65…0.8
      for (const dx of [0, -size]) {
        // wrap: plitka o'ng chetidan chiqqan qism chapda davom etadi
        const sx = x + dx;
        if (sx + len < 0 || sx > size) continue;
        c.fillStyle = `hsl(${hue}, 34%, ${light}%)`;
        c.fillRect(sx, y0, len, rowH);
        r.fillStyle = `rgb(${rough},${rough},${rough})`;
        r.fillRect(sx, y0, len, rowH);
        // tola: taxta bo'ylab ingichka to'lqinli chiziqlar
        for (let k = 0; k < 14; k++) {
          const gy = y0 + 2 + rand() * (rowH - 4);
          const amp = 0.6 + rand() * 1.8;
          const ph = rand() * 6.28;
          const dark = rand() < 0.6;
          c.strokeStyle = dark ? `rgba(20,10,4,${0.10 + rand() * 0.16})` : `rgba(255,220,170,${0.04 + rand() * 0.05})`;
          r.strokeStyle = dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
          c.lineWidth = r.lineWidth = 0.6 + rand() * 1.4;
          c.beginPath();
          r.beginPath();
          for (let t = 0; t <= len; t += 16) {
            const yy = gy + amp * Math.sin(t / (60 + k * 7) + ph);
            if (t === 0) {
              c.moveTo(sx + t, yy);
              r.moveTo(sx + t, yy);
            } else {
              c.lineTo(sx + t, yy);
              r.lineTo(sx + t, yy);
            }
          }
          c.stroke();
          r.stroke();
        }
        // taxta uchidagi chok
        c.fillStyle = 'rgba(8,4,2,0.75)';
        c.fillRect(sx, y0, 2, rowH);
        r.fillStyle = '#fff';
        r.fillRect(sx, y0, 2, rowH);
      }
      x += len;
    }
    // qatorlar orasidagi chok
    c.fillStyle = 'rgba(6,3,1,0.85)';
    c.fillRect(0, y0, size, 2);
    r.fillStyle = '#fff';
    r.fillRect(0, y0, size, 2);
  }
  // yirik dog'lar (oyoq izi, eskirish): juda yumshoq, roughness'ga ham
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 40 + rand() * 160;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.05 + rand() * 0.06;
    g.addColorStop(0, rand() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,230,200,${a * 0.6})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    const gr = r.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(0,0,0,${a * 1.5})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    r.fillStyle = gr;
    r.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rc);
  for (const t of [map, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return { map, roughnessMap };
}

/** Parda burmalari: gorizontal sinus yig'indisi → normal map (+ yengil rang soyasi). Qaytaradi { map, normalMap } */
export function makeCurtainTextures(w = 512) {
  const rand = rng(77);
  const waves = [
    [1, 0.55, rand() * 6.28],
    [2, 0.25, rand() * 6.28],
    [5, 0.12, rand() * 6.28],
    [11, 0.05, rand() * 6.28],
  ];
  const height = new Float32Array(w);
  for (let i = 0; i < w; i++) {
    const x = (i / w) * Math.PI * 2;
    height[i] = waves.reduce((s, [f, a, p]) => s + a * Math.sin(f * x + p), 0);
  }
  const [cc, c] = canvas(w, 4);
  const [nc, n] = canvas(w, 4);
  const ci = c.createImageData(w, 4);
  const ni = n.createImageData(w, 4);
  for (let i = 0; i < w; i++) {
    const d = (height[(i + 1) % w] - height[(i - 1 + w) % w]) * (w / 12); // qiyalik
    const len = Math.hypot(d, 1);
    const nx = -d / len;
    const nz = 1 / len;
    const shade = 0.78 + 0.22 * (height[i] / 1.0);
    for (let y = 0; y < 4; y++) {
      const o = (y * w + i) * 4;
      ni.data[o] = (nx * 0.5 + 0.5) * 255;
      ni.data[o + 1] = 128;
      ni.data[o + 2] = (nz * 0.5 + 0.5) * 255;
      ni.data[o + 3] = 255;
      ci.data[o] = ci.data[o + 1] = ci.data[o + 2] = Math.max(0, Math.min(255, shade * 255));
      ci.data[o + 3] = 255;
    }
  }
  c.putImageData(ci, 0, 0);
  n.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  for (const t of [map, normalMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { map, normalMap };
}

/** Contact shadow dog'i: markazda to'q, chetga yumshoq so'nadi (alpha kanalida) */
export function makeBlobTexture(size = 128) {
  const [cc, c] = canvas(size, size);
  const h = size / 2;
  const g = c.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(cc);
}

/** Fallboard yozuvi: oltin harflar shaffof fonda (alpha) */
export function makeLogoTexture(text = 'NJ  GRAND', w = 512, h = 64) {
  const [cc, c] = canvas(w, h);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `600 ${Math.round(h * 0.62)}px Georgia, 'Times New Roman', serif`;
  if ('letterSpacing' in c) c.letterSpacing = `${Math.round(h * 0.12)}px`;
  c.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(cc);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
