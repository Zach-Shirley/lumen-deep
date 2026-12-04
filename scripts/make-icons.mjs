// Writes public/icon-192.png and icon-512.png: a glowing orb on a dark abyss. No dependencies.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

function crc(buf) {
  let c, crcv = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crcv ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcv = (crcv >>> 8) ^ c;
  }
  return (crcv ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2, cy = size * 0.52;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4;
      const d = Math.hypot(x - cx, y - cy) / size;
      // background: deep navy to near black
      let r = 8 + 10 * (1 - y / size), g = 10 + 24 * (1 - y / size), b = 26 + 40 * (1 - y / size);
      // glow halo
      const halo = Math.max(0, 1 - d / 0.42);
      r += 40 * halo * halo; g += 190 * halo * halo; b += 220 * halo * halo;
      // orb body
      const orb = d < 0.24;
      if (orb) {
        const t = d / 0.24;
        const hx = (x - (cx - size * 0.07)) / size, hy = (y - (cy - size * 0.08)) / size;
        const hl = Math.max(0, 1 - Math.hypot(hx, hy) / 0.16);
        r = 30 + 60 * t + 200 * hl; g = 210 - 90 * t + 40 * hl; b = 235 - 30 * t + 20 * hl;
      }
      raw[o] = Math.min(255, r); raw[o + 1] = Math.min(255, g); raw[o + 2] = Math.min(255, b); raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const s of [192, 512]) writeFileSync(`public/icon-${s}.png`, png(s));
console.log("icons written");
