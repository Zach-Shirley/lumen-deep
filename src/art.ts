import { TIERS } from "./tiers";

// Every creature is drawn in code: a glowing orb body, a tier-specific feature, and a face.
const cache = new Map<string, HTMLCanvasElement>();

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function face(c: CanvasRenderingContext2D, r: number, tier: number) {
  const ey = -r * 0.08, ex = r * 0.3, er = Math.max(2.2, r * (tier === 10 ? 0.17 : 0.14));
  for (const s of [-1, 1]) {
    c.fillStyle = "#fff";
    c.beginPath(); c.arc(s * ex, ey, er, 0, 7); c.fill();
    c.fillStyle = "#07101e";
    c.beginPath(); c.arc(s * ex + er * 0.12, ey + er * 0.1, er * 0.62, 0, 7); c.fill();
    c.fillStyle = "#fff";
    c.beginPath(); c.arc(s * ex + er * 0.35, ey - er * 0.2, er * 0.22, 0, 7); c.fill();
  }
  // little smile
  c.strokeStyle = "rgba(7,16,30,.75)";
  c.lineWidth = Math.max(1.4, r * 0.05);
  c.lineCap = "round";
  c.beginPath();
  c.arc(0, ey + r * 0.2, r * 0.17, 0.25, Math.PI - 0.25);
  c.stroke();
}

function feature(c: CanvasRenderingContext2D, r: number, tier: number, h: number) {
  c.save();
  c.lineCap = "round";
  switch (tier) {
    case 0: // cilia
      c.strokeStyle = hsl(h, 90, 80, 0.9); c.lineWidth = 1.2;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95); c.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2); c.stroke(); }
      break;
    case 1: // jelly spots
      c.fillStyle = hsl(h, 90, 85, 0.55);
      for (const [x, y, s] of [[-0.45, -0.5, 0.16], [0.1, -0.7, 0.12], [0.5, -0.4, 0.15], [-0.1, -0.4, 0.09]]) { c.beginPath(); c.arc(x * r, y * r, s * r, 0, 7); c.fill(); }
      c.strokeStyle = hsl(h, 80, 80, 0.7); c.lineWidth = 2;
      for (const x of [-0.4, 0, 0.4]) { c.beginPath(); c.moveTo(x * r, r * 0.75); c.bezierCurveTo(x * r - 5, r * 1.0, x * r + 5, r * 1.1, x * r, r * 1.3); c.stroke(); }
      break;
    case 2: // shrimp segments + antennae
      c.strokeStyle = hsl(h, 80, 35, 0.5); c.lineWidth = 2;
      for (const y of [0.25, 0.5, 0.75]) { c.beginPath(); c.arc(0, 0, r * 0.97, Math.PI * (0.5 - y * 0.35), Math.PI * (0.5 + y * 0.35)); c.stroke(); }
      c.strokeStyle = hsl(h, 90, 75); c.lineWidth = 2;
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.4, -r * 0.9); c.quadraticCurveTo(s * r * 0.8, -r * 1.3, s * r * 1.1, -r * 1.25); c.stroke(); }
      break;
    case 3: // photophores
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.15 + 0.7 * (i / 6));
        const x = Math.cos(a) * r * 0.82, y = Math.sin(a) * r * 0.82;
        const g = c.createRadialGradient(x, y, 0, x, y, r * 0.16);
        g.addColorStop(0, "#fff"); g.addColorStop(0.4, hsl(h, 100, 70)); g.addColorStop(1, hsl(h, 100, 60, 0));
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 0.16, 0, 7); c.fill();
      }
      break;
    case 4: // spikes
      c.fillStyle = hsl(h, 85, 80);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283;
        c.beginPath();
        c.moveTo(Math.cos(a - 0.1) * r * 0.96, Math.sin(a - 0.1) * r * 0.96);
        c.lineTo(Math.cos(a) * r * 1.16, Math.sin(a) * r * 1.16);
        c.lineTo(Math.cos(a + 0.1) * r * 0.96, Math.sin(a + 0.1) * r * 0.96);
        c.fill();
      }
      break;
    case 5: // ray fins
      c.fillStyle = hsl(h, 80, 55, 0.9);
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.8, -r * 0.1); c.quadraticCurveTo(s * r * 1.4, r * 0.15, s * r * 0.9, r * 0.5); c.quadraticCurveTo(s * r * 0.95, r * 0.2, s * r * 0.8, -r * 0.1); c.fill(); }
      c.strokeStyle = hsl(h, 90, 85, 0.5); c.lineWidth = 2;
      for (const s of [-1, 1]) { c.beginPath(); c.arc(0, r * 0.1, r * 0.7, s > 0 ? -0.5 : Math.PI - 0.5 + 0.5 - 0.5, s > 0 ? 0.2 : Math.PI + 0.2 + 0.0); }
      c.beginPath(); c.moveTo(0, r * 0.9); c.quadraticCurveTo(0, r * 1.25, r * 0.12, r * 1.5); c.stroke();
      break;
    case 6: { // angler lure
      c.strokeStyle = hsl(h, 70, 30); c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, -r * 0.92); c.bezierCurveTo(0, -r * 1.35, r * 0.5, -r * 1.5, r * 0.55, -r * 1.2); c.stroke();
      const g = c.createRadialGradient(r * 0.55, -r * 1.2, 0, r * 0.55, -r * 1.2, r * 0.3);
      g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#fff2a0"); g.addColorStop(1, "rgba(255,230,120,0)");
      c.fillStyle = g; c.beginPath(); c.arc(r * 0.55, -r * 1.2, r * 0.3, 0, 7); c.fill();
      c.fillStyle = "#fff";
      for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * r * 0.1 - 3, r * 0.35); c.lineTo(i * r * 0.1, r * 0.5); c.lineTo(i * r * 0.1 + 3, r * 0.35); c.fill(); }
      break; }
    case 7: // squid tentacles
      c.strokeStyle = hsl(h, 85, 70, 0.9); c.lineWidth = r * 0.07;
      for (let i = -3; i <= 3; i++) { const x = i * r * 0.25; c.beginPath(); c.moveTo(x, r * 0.75); c.bezierCurveTo(x - 8, r * 1.1, x + 10, r * 1.2, x + (i % 2 ? 6 : -6), r * 1.35); c.stroke(); }
      c.fillStyle = hsl(h, 80, 50, 0.7);
      c.beginPath(); c.moveTo(-r * 0.3, -r * 0.9); c.lineTo(0, -r * 1.3); c.lineTo(r * 0.3, -r * 0.9); c.fill();
      break;
    case 8: // nautilus spiral
      c.strokeStyle = hsl(h, 70, 28, 0.65); c.lineWidth = Math.max(2, r * 0.045);
      c.beginPath();
      for (let t = 0; t < 12.5; t += 0.2) { const rr = r * 0.12 + t * r * 0.052; const x = -r * 0.08 + Math.cos(t) * rr, y = r * 0.42 + Math.sin(t) * rr; t === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
      break;
    case 9: { // whale belly + spout
      c.fillStyle = "rgba(230,245,255,.55)";
      c.beginPath(); c.ellipse(0, r * 0.55, r * 0.8, r * 0.38, 0, 0, Math.PI); c.fill();
      c.fillStyle = "rgba(190,230,255,.85)";
      for (const [x, y, s] of [[0, -1.2, 0.07], [-0.15, -1.38, 0.05], [0.18, -1.4, 0.05], [0.0, -1.55, 0.04]]) { c.beginPath(); c.arc(x * r, y * r, s * r, 0, 7); c.fill(); }
      break; }
    case 10: { // leviathan crown + runes
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.3;
        const g = c.createLinearGradient(0, 0, Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3);
        g.addColorStop(0.7, hsl(h, 100, 60)); g.addColorStop(1, "#fff");
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(Math.cos(a - 0.08) * r * 0.95, Math.sin(a - 0.08) * r * 0.95);
        c.lineTo(Math.cos(a) * r * (i === 3 ? 1.32 : 1.2), Math.sin(a) * r * (i === 3 ? 1.32 : 1.2));
        c.lineTo(Math.cos(a + 0.08) * r * 0.95, Math.sin(a + 0.08) * r * 0.95);
        c.fill();
      }
      c.strokeStyle = "rgba(255,230,220,.6)"; c.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) { const a = 0.5 + i * 0.45; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55 + r * 0.1); c.lineTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75 + r * 0.1); c.stroke(); }
      break; }
  }
  c.restore();
}

export function sprite(tier: number, dpr: number): HTMLCanvasElement {
  const key = tier + ":" + dpr;
  const hit = cache.get(key);
  if (hit) return hit;
  const { r, hue } = TIERS[tier];
  const pad = r * 0.9; // room for glow + protruding features
  const size = Math.ceil((r + pad) * 2);
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.ceil(size * dpr);
  const c = cv.getContext("2d")!;
  c.scale(dpr, dpr);
  c.translate(size / 2, size / 2);
  // halo
  const halo = c.createRadialGradient(0, 0, r * 0.7, 0, 0, r + pad);
  halo.addColorStop(0, hsl(hue, 100, 60, 0.38)); halo.addColorStop(1, hsl(hue, 100, 60, 0));
  c.fillStyle = halo; c.beginPath(); c.arc(0, 0, r + pad, 0, 7); c.fill();
  feature(c, r, tier, hue);
  // body
  const body = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  body.addColorStop(0, hsl(hue, 95, 80)); body.addColorStop(0.55, hsl(hue, 85, 52)); body.addColorStop(1, hsl(hue + 12, 80, 28));
  c.fillStyle = body; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  // rim light
  c.strokeStyle = hsl(hue, 100, 85, 0.75); c.lineWidth = Math.max(1.5, r * 0.04);
  c.beginPath(); c.arc(0, 0, r - c.lineWidth / 2, 0, 7); c.stroke();
  // belly glow + gloss
  const gl = c.createRadialGradient(0, r * 0.5, 0, 0, r * 0.5, r * 0.7);
  gl.addColorStop(0, hsl(hue, 100, 75, 0.35)); gl.addColorStop(1, hsl(hue, 100, 75, 0));
  c.fillStyle = gl; c.beginPath(); c.arc(0, 0, r - 1, 0, 7); c.fill();
  c.fillStyle = "rgba(255,255,255,.35)";
  c.beginPath(); c.ellipse(-r * 0.4, -r * 0.55, r * 0.22, r * 0.11, -0.7, 0, 7); c.fill();
  // tier 8 and 9 draw their detail on top of body
  if (tier === 8 || tier === 9 || tier === 3 || tier === 1) feature(c, r, tier, hue);
  face(c, r, tier);
  cache.set(key, cv);
  return cv;
}
