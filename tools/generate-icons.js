/* Generator ikon neumorphism untuk PWA (tanpa dependency).
   Menghasilkan PNG RGBA dengan supersampling 4x.
   Jalankan: node tools/generate-icons.js
*/
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SS = 4;
let crcTable = null;
function makeCrcTable() {
  crcTable = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c;
  }
}
function crc32(buf) {
  if (!crcTable) makeCrcTable();
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function render(size, maskable) {
  const W = size * SS;
  const u = W;
  const buf = new Float32Array(W * W * 4);
  const cx = u / 2, cy = u / 2;

  function over(idx, r, g, b, a) {
    if (a <= 0) return;
    const da = buf[idx + 3];
    const na = a + da * (1 - a);
    if (na <= 0) { buf[idx + 3] = 0; return; }
    buf[idx]     = (r * a + buf[idx]     * da * (1 - a)) / na;
    buf[idx + 1] = (g * a + buf[idx + 1] * da * (1 - a)) / na;
    buf[idx + 2] = (b * a + buf[idx + 2] * da * (1 - a)) / na;
    buf[idx + 3] = na;
  }

  function sdfRoundRect(x, y, hw, hh, r) {
    const qx = Math.abs(x - cx) - (hw - r);
    const qy = Math.abs(y - cy) - (hh - r);
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
  }
  function sdfCircle(x, y, rad) {
    return Math.hypot(x - cx, y - cy) - rad;
  }

  function fillShape(sdfFn, colorFn, alpha) {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        if (sdfFn(x + 0.5, y + 0.5) < 0) {
          const idx = (y * W + x) * 4;
          const c = colorFn(x, y);
          over(idx, c[0], c[1], c[2], alpha === undefined ? 1 : alpha);
        }
      }
    }
  }

  function fillShadow(sdfFn, ox, oy, blur, strength, col) {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const sdf = sdfFn(x + 0.5 - ox, y + 0.5 - oy);
        let t = (blur - sdf) / blur;
        if (t <= 0) continue;
        if (t > 1) t = 1;
        const a = strength * (t * t * (3 - 2 * t));
        if (a <= 0.001) continue;
        const idx = (y * W + x) * 4;
        over(idx, col[0], col[1], col[2], a);
      }
    }
  }

  const dark = [174, 184, 198];
  const light = [255, 255, 255];

  // --- base rounded square ---
  const baseHW = maskable ? u * 0.5 : u * 0.43;
  const baseR = maskable ? 0 : u * 0.2;
  const baseSdf = (x, y) => sdfRoundRect(x, y, baseHW, baseHW, baseR);

  fillShadow(baseSdf, u * 0.035, u * 0.035, u * 0.075, 0.60, dark);
  fillShadow(baseSdf, -u * 0.035, -u * 0.035, u * 0.075, 0.90, light);

  fillShape(baseSdf, (x, y) => {
    const t = (x + y) / (2 * u);
    return [
      237 + (217 - 237) * t,
      241 + (223 - 241) * t,
      246 + (232 - 246) * t
    ];
  });

  // --- raised circle ---
  const R = maskable ? u * 0.30 : u * 0.38;
  const circleSdf = (x, y) => sdfCircle(x, y, R);

  fillShadow(circleSdf, u * 0.022, u * 0.022, u * 0.05, 0.55, dark);
  fillShadow(circleSdf, -u * 0.022, -u * 0.022, u * 0.05, 0.85, light);

  fillShape(circleSdf, (x, y) => {
    const dx = (x - cx) / R, dy = (y - cy) / R;
    const t = Math.min(1, Math.max(0, (dx + dy + 1.4) / 2.8));
    return [
      238 + (219 - 238) * t,
      243 + (226 - 243) * t,
      248 + (236 - 248) * t
    ];
  });

  // --- photo frame (accent gradient) ---
  const fhw = R * 0.60, fhh = R * 0.60, fr = R * 0.20;
  const frameSdf = (x, y) => sdfRoundRect(x, y, fhw, fhh, fr);
  fillShape(frameSdf, (x, y) => {
    const t = (x - (cx - fhw) + (y - (cy - fhh))) / (2 * (fhw + fhh));
    const tt = Math.min(1, Math.max(0, t));
    return [
      37 + (29 - 37) * tt,
      99 + (78 - 99) * tt,
      235 + (216 - 235) * tt
    ];
  });

  // --- sun ---
  const sunR = R * 0.12;
  const sunCx = cx - R * 0.22, sunCy = cy - R * 0.20;
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5;
      if (frameSdf(px, py) < 0 && Math.hypot(px - sunCx, py - sunCy) < sunR) {
        over((y * W + x) * 4, 255, 255, 255, 0.92);
      }
    }
  }

  // --- mountains (clipped to frame) ---
  const p1 = [cx - fhw * 0.86, cy + fhh * 0.78];
  const p2 = [cx + fhw * 0.86, cy + fhh * 0.78];
  const p3 = [cx + fhw * 0.06, cy - fhh * 0.10];
  function inTri(px, py) {
    const d1 = (px - p2[0]) * (p1[1] - p2[1]) - (p1[0] - p2[0]) * (py - p2[1]);
    const d2 = (px - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (py - p3[1]);
    const d3 = (px - p1[0]) * (p3[1] - p1[1]) - (p3[0] - p1[0]) * (py - p1[1]);
    const neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(neg && pos);
  }
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5;
      if (frameSdf(px, py) < 0 && inTri(px, py)) {
        over((y * W + x) * 4, 255, 255, 255, 0.85);
      }
    }
  }

  // --- downsample ---
  const out = Buffer.alloc(size * size * 4);
  const n = SS * SS;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const idx = (((y * SS + sy) * W) + (x * SS + sx)) * 4;
          const al = buf[idx + 3];
          r += buf[idx] * al; g += buf[idx + 1] * al; b += buf[idx + 2] * al; a += al;
        }
      }
      const o = (y * size + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round((a / n) * 255);
    }
  }
  return out;
}

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true }
];

targets.forEach(function (t) {
  const px = render(t.size, t.maskable);
  const png = encodePNG(t.size, t.size, px);
  fs.writeFileSync(path.join(outDir, t.file), png);
  console.log('wrote', t.file, t.size + 'x' + t.size, png.length + ' bytes');
});
