import "@fontsource-variable/outfit";
import "./style.css";
import Matter from "matter-js";
import { TIERS, LORE, MAX_TIER, COMBO_WINDOW, LEVIATHAN_BONUS, mergeScore, pickDropTier, mulberry32, dailyKey, seedFromKey } from "./tiers";
import { sprite } from "./art";
import * as audio from "./audio";

const { Engine, Bodies, Body, Composite, Events } = Matter;

// ---- world layout (world units; the canvas scales to fit) ----
const W = 400, H = 660;
const WALL_L = 14, WALL_R = 386, FLOOR = 650;
const LINE_Y = 122; // cross it and the abyss overflows
const SPAWN_Y = 70;
const DROP_COOLDOWN = 0.5;
const OVER_SECONDS = 2.2;

interface Item { body: Matter.Body; tier: number; born: number; dead: boolean; pop: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; hue: number; size: number; light: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; hue: number; w: number }
interface Floater { text: string; x: number; y: number; life: number; max: number; hue: number; size: number }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("game");
const ctx = canvas.getContext("2d")!;
const nextCv = $<HTMLCanvasElement>("next");
const nextCtx = nextCv.getContext("2d")!;
const scoreEl = $("score"), bestEl = $("best"), overlay = $("overlay"), panel = $("panel");
const muteBtn = $("mute"), pauseBtn = $("pause");

type Mode = "classic" | "daily" | "rush" | "zen";
const counts: number[] = (() => { try { const a = JSON.parse(localStorage.getItem("lumendeep.counts") || "[]"); return TIERS.map((_, i) => Number(a[i]) || 0); } catch { return TIERS.map(() => 0); } })();
const saveCounts = () => localStorage.setItem("lumendeep.counts", JSON.stringify(counts));
const RUSH_SECONDS = 90;
let bonusTime = 0, endReason: "overflow" | "time" = "overflow";
let mode: Mode = "classic";
let dayKey = dailyKey();
let rng: () => number = Math.random;
const bestKey = () => (mode === "daily" ? `lumendeep.best.daily.${dayKey}` : mode === "rush" ? "lumendeep.best.rush" : mode === "zen" ? "lumendeep.best.zen" : "lumendeep.best");
const readBest = () => Number(localStorage.getItem(bestKey()) || 0);
let seen = Number(localStorage.getItem("lumendeep.seen") || 0); // highest creature ever discovered
let best = readBest();
let state: "title" | "play" | "pause" | "over" = "title";
let score = 0, gt = 0, lastDrop = -10, lastMerge = -10, chain = 0, overT = 0;
let topTier = 0, merges = 0, bestChain = 0;
let held = 0, next = 0, aimX = W / 2;
let shake = 0, flash = 0, flashHue = 190;
let items = new Map<number, Item>();
let particles: Particle[] = [], floaters: Floater[] = [], rings: Ring[] = [];
let zoom = 0;
let scale = 1, dpr = 1, q = 1;
const keys = new Set<string>();

// ---- physics ----
const engine = Engine.create({ gravity: { x: 0, y: 1.55 }, positionIterations: 10, velocityIterations: 8 });
const wallOpts = { isStatic: true, friction: 0.3, restitution: 0.05 };
Composite.add(engine.world, [
  Bodies.rectangle((WALL_L + WALL_R) / 2, FLOOR + 30, WALL_R - WALL_L + 120, 60, wallOpts),
  Bodies.rectangle(WALL_L - 30, H / 2, 60, H * 3, wallOpts),
  Bodies.rectangle(WALL_R + 30, H / 2, 60, H * 3, wallOpts)
]);

function spawn(tier: number, x: number, y: number, vx = 0, vy = 0, pop = true): Item {
  const body = Bodies.circle(x, y, TIERS[tier].r, { restitution: 0.14, friction: 0.18, frictionStatic: 0.45, frictionAir: 0.003, slop: 0.015 });
  Body.setVelocity(body, { x: vx, y: vy });
  Composite.add(engine.world, body);
  const it: Item = { body, tier, born: gt, dead: false, pop: pop ? 0 : 1 };
  items.set(body.id, it);
  return it;
}

const pendingPairs: [Item, Item][] = [];
function onCollide(e: Matter.IEventCollision<Matter.Engine>) {
  for (const p of e.pairs) {
    const a = items.get(p.bodyA.id), b = items.get(p.bodyB.id);
    if (!a || !b) continue;
    if (a.tier === b.tier) pendingPairs.push([a, b]);
    else if (e.name === "collisionStart") {
      const v = Math.hypot(p.bodyA.velocity.x - p.bodyB.velocity.x, p.bodyA.velocity.y - p.bodyB.velocity.y);
      if (v > 2.5) audio.sfx.thud(v);
    }
  }
}
Events.on(engine, "collisionStart", onCollide);
Events.on(engine, "collisionActive", onCollide);

function resolveMerges() {
  for (const [a, b] of pendingPairs) {
    if (a.dead || b.dead) continue;
    a.dead = b.dead = true;
    const mx = (a.body.position.x * a.body.circleRadius! + b.body.position.x * b.body.circleRadius!) / (a.body.circleRadius! + b.body.circleRadius!);
    const my = (a.body.position.y + b.body.position.y) / 2;
    const vx = (a.body.velocity.x + b.body.velocity.x) / 2, vy = (a.body.velocity.y + b.body.velocity.y) / 2;
    Composite.remove(engine.world, a.body); Composite.remove(engine.world, b.body);
    items.delete(a.body.id); items.delete(b.body.id);
    chain = gt - lastMerge <= COMBO_WINDOW ? chain + 1 : 1;
    setCharge(charge + 7 + chain * 2);
    lastMerge = gt; merges++; bestChain = Math.max(bestChain, chain);
    const hue = TIERS[a.tier].hue;
    if (a.tier >= MAX_TIER) {
      const pts = LEVIATHAN_BONUS * chain;
      addScore(pts);
      burst(mx, my, hue, 70, 9);
      rings.push({ x: mx, y: my, r: 60, life: 0, max: 0.9, hue, w: 8 }, { x: mx, y: my, r: 20, life: 0.15, max: 1.0, hue: 50, w: 5 });
      zoom = 0.05;
      floater(`LEVIATHAN FUSION +${pts}`, mx, my - 30, 40, 48);
      shake = 1; flash = 1; flashHue = 350;
      audio.sfx.big();
      continue;
    }
    const nt = a.tier + 1;
    spawn(nt, mx, my, vx * 0.5, vy * 0.5);
    topTier = Math.max(topTier, nt);
    counts[nt]++; saveCounts();
    rings.push({ x: mx, y: my, r: TIERS[nt].r, life: 0, max: 0.55, hue: TIERS[nt].hue, w: 3 + nt * 0.5 });
    if (nt > seen) {
      seen = nt; localStorage.setItem("lumendeep.seen", String(seen));
      floater(`NEW: ${TIERS[nt].name}!`, W / 2, 250, TIERS[nt].hue, 30);
      flash = Math.max(flash, 0.5); flashHue = TIERS[nt].hue; audio.sfx.newCreature();
    }
    zoom = Math.max(zoom, 0.012 + nt * 0.002);
    const pts = mergeScore(nt, chain);
    addScore(pts);
    burst(mx, my, TIERS[nt].hue, 14 + nt * 4, 3 + nt * 0.5);
    floater(`+${pts}`, mx, my - TIERS[nt].r * 0.5, TIERS[nt].hue, 18 + nt * 1.6);
    audio.sfx.merge(nt, chain);
    shake = Math.max(shake, 0.12 + nt * 0.05);
    if (nt >= 7) { flash = Math.max(flash, 0.5); flashHue = TIERS[nt].hue; audio.sfx.big(); }
    if (chain >= 2) {
      floater(`CHAIN x${chain}!`, W / 2, 190 + Math.min(chain, 6) * 4, 50 + chain * 20, 26 + Math.min(chain, 8) * 3);
      if (mode === "rush" && chain >= 3) { bonusTime += 3; floater("+3s", W / 2, 150, 140, 24); }
      shake = Math.max(shake, 0.25 + chain * 0.08);
      rings.push({ x: W / 2, y: LINE_Y + 120, r: 30, life: 0, max: 0.7, hue: 50 + chain * 20, w: 4 });
      zoom = Math.max(zoom, 0.02 + chain * 0.004);
      flash = Math.max(flash, 0.25); flashHue = TIERS[nt].hue;
      if (navigator.vibrate) navigator.vibrate(Math.min(60, 12 * chain));
    } else if (navigator.vibrate) navigator.vibrate(8);
  }
  pendingPairs.length = 0;
}

function addScore(n: number) {
  score += n;
  scoreEl.textContent = String(score);
  scoreEl.classList.remove("bump"); void scoreEl.offsetWidth; scoreEl.classList.add("bump");
}

// ---- juice ----
function burst(x: number, y: number, hue: number, n: number, speed: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = (0.3 + Math.random()) * speed * 30;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0, max: 0.5 + Math.random() * 0.6, hue: hue + (Math.random() - 0.5) * 30, size: 1.5 + Math.random() * 3.5, light: 60 + Math.random() * 30 });
  }
  if (particles.length > 600) particles.splice(0, particles.length - 600);
}
function floater(text: string, x: number, y: number, hue: number, size: number) {
  floaters.push({ text, x, y, life: 0, max: 1.1, hue, size });
}

// ---- surge (charge by merging, pops small creatures) ----
const surgeBtn = $<HTMLButtonElement>("surge");
let charge = 0;
function setCharge(v: number) {
  charge = Math.max(0, Math.min(100, v));
  (surgeBtn.firstElementChild as HTMLElement).style.width = charge + "%";
  const ready = charge >= 100;
  surgeBtn.disabled = !ready;
  surgeBtn.classList.toggle("ready", ready);
  surgeBtn.setAttribute("aria-label", ready ? "Surge ready: pop small creatures" : `Surge charging ${Math.floor(charge)} percent`);
}
function surge() {
  if (state !== "play" || charge < 100) return;
  let n = 0, pts = 0;
  for (const it of [...items.values()]) {
    if (it.tier > 3 || gt - it.born < 0.25) continue;
    const x = it.body.position.x, y = it.body.position.y;
    burst(x, y, TIERS[it.tier].hue, 12, 4);
    rings.push({ x, y, r: TIERS[it.tier].r, life: 0, max: 0.5, hue: TIERS[it.tier].hue, w: 3 });
    Composite.remove(engine.world, it.body); items.delete(it.body.id);
    n++; pts += (it.tier + 1) * 8;
  }
  setCharge(0);
  if (n === 0) { setCharge(100); return; }
  addScore(pts);
  floater(`SURGE +${pts}`, W / 2, 260, 190, 34);
  rings.push({ x: W / 2, y: H - 80, r: 40, life: 0, max: 0.9, hue: 190, w: 8 });
  flash = 0.5; flashHue = 190; shake = Math.max(shake, 0.5); zoom = Math.max(zoom, 0.03);
  audio.sfx.flush();
  if (navigator.vibrate) navigator.vibrate([20, 30, 40]);
}
surgeBtn.addEventListener("click", () => { audio.unlock(); surge(); });

// ---- game flow ----
let swapped = false;
function reset() {
  for (const it of items.values()) Composite.remove(engine.world, it.body);
  items = new Map(); pendingPairs.length = 0;
  particles = []; floaters = []; rings = []; zoom = 0;
  score = 0; gt = 0; lastDrop = -10; lastMerge = -10; chain = 0; overT = 0; topTier = 0; merges = 0; bestChain = 0;
  dayKey = dailyKey(); bonusTime = 0; endReason = "overflow";
  rng = mode === "daily" ? mulberry32(seedFromKey(dayKey)) : Math.random;
  best = readBest(); bestEl.textContent = String(best);
  setCharge(0); swapped = false; held = pickDropTier(rng); next = pickDropTier(rng); aimX = W / 2;
  scoreEl.textContent = "0";
  drawNext();
}

function start(m: Mode = mode) {
  mode = m;
  audio.unlock(); audio.startMusic();
  reset();
  state = "play";
  overlay.classList.add("hidden");
}

function swap() {
  if (state !== "play" || swapped) return;
  swapped = true;
  [held, next] = [next, held];
  audio.sfx.click();
  drawNext();
}

function drop() {
  if (state !== "play" || gt - lastDrop < DROP_COOLDOWN) return;
  const r = TIERS[held].r;
  const x = Math.min(WALL_R - r - 1, Math.max(WALL_L + r + 1, aimX));
  spawn(held, x, SPAWN_Y, 0, 1.5, false);
  audio.sfx.drop();
  lastDrop = gt;
  held = next; next = pickDropTier(rng); swapped = false;
  drawNext();
}

function flushTank() {
  // Zen: a gentle tide lifts everything above the line away, no penalty.
  overT = 0;
  for (const it of [...items.values()]) {
    if (it.body.position.y - TIERS[it.tier].r < LINE_Y + 40) {
      burst(it.body.position.x, it.body.position.y, TIERS[it.tier].hue, 18, 4);
      rings.push({ x: it.body.position.x, y: it.body.position.y, r: TIERS[it.tier].r, life: 0, max: 0.6, hue: TIERS[it.tier].hue, w: 3 });
      Composite.remove(engine.world, it.body); items.delete(it.body.id);
    }
  }
  floater("The tide clears the top", W / 2, 230, 190, 24);
  flash = 0.4; flashHue = 190; audio.sfx.flush();
}

function endGame(reason: "overflow" | "time" = "overflow") {
  endReason = reason;
  state = "over";
  audio.sfx.over();
  const fresh = score > best;
  if (fresh) { best = score; localStorage.setItem(bestKey(), String(best)); }
  bestEl.textContent = String(best);
  showPanel("over", fresh);
}

function togglePause() {
  if (state === "play") { state = "pause"; showPanel("pause"); }
  else if (state === "pause") { state = "play"; overlay.classList.add("hidden"); }
}

// ---- overlay panels ----
function chainStrip(): string {
  return `<div class="chain">${TIERS.map((t, i) => `<canvas data-t="${i}" title="${i <= seen ? t.name : "Undiscovered"}"></canvas>`).join("")}</div>
  <div class="seen">${seen >= MAX_TIER ? "Every creature discovered!" : `Creatures discovered: ${seen + 1} / ${TIERS.length}`}</div>`;
}
function paintChain() {
  panel.querySelectorAll<HTMLCanvasElement>(".chain canvas").forEach((cv) => {
    const t = Number(cv.dataset.t), px = 34;
    cv.width = cv.height = px * 2; const c = cv.getContext("2d")!;
    const sp = sprite(t, 2);
    const f = 0.42 + (t / MAX_TIER) * 0.58;
    const w = (px * 2) * f;
    if (t > seen) c.filter = "brightness(0) opacity(.35)";
    c.drawImage(sp, (px * 2 - w) / 2, (px * 2 - w) / 2, w, w);
  });
}

function dailyBest() { return Number(localStorage.getItem(`lumendeep.best.daily.${dailyKey()}`) || 0); }

function showPanel(kind: "title" | "pause" | "over" | "log", fresh = false) {
  overlay.classList.remove("hidden");
  let shareText = "";
  if (kind === "log") {
    panel.innerHTML = `<div class="logo small">COLLECTION</div>
      <div class="seen" style="margin:0">Discovered ${seen + 1} / ${TIERS.length}</div>
      <div class="cards">${TIERS.map((t, i) => i <= seen
        ? `<div class="card"><canvas data-t="${i}"></canvas><div><b>${t.name}</b><span>Made ${counts[i]}×</span><p>${LORE[i]}</p></div></div>`
        : `<div class="card locked"><canvas data-t="${i}"></canvas><div><b>???</b><p>Keep merging to find this creature.</p></div></div>`).join("")}</div>
      <button class="primary" id="back">Back</button>`;
    panel.querySelectorAll<HTMLCanvasElement>(".card canvas").forEach((cv) => {
      const t = Number(cv.dataset.t); cv.width = cv.height = 120; const c = cv.getContext("2d")!;
      const sp = sprite(t, 2), w = 120 * (0.8 + 0.2 * t / MAX_TIER);
      if (t > seen) c.filter = "brightness(0) opacity(.35)";
      c.drawImage(sp, (120 - w) / 2, (120 - w) / 2, w, w);
    });
    document.getElementById("back")?.addEventListener("click", () => { audio.sfx.click(); showPanel("title"); });
    return;
  }
  if (kind === "title") {
    panel.innerHTML = `
      <div class="logo">MERGE<span>DROP</span></div>
      <p class="tag">Drop glowing sea creatures. Two of a kind evolve into the next. Don't let the abyss overflow.</p>
      ${chainStrip()}
      <button class="primary" id="go" autofocus>Dive in</button>
      <button id="zen" class="alt">Zen <small>no game over, no timer, just relax</small></button>
      <button id="rush" class="alt">Rush <small>90 seconds, chains of 3+ add time${localStorage.getItem("lumendeep.best.rush") ? ` · best ${localStorage.getItem("lumendeep.best.rush")}` : ""}</small></button>
      <button id="daily" class="alt">Daily Dive <small>same drops for everyone today${dailyBest() ? ` · best ${dailyBest()}` : ""}</small></button>
      <button id="log" class="link">Collection log</button>
      <ul class="how">
        <li><b>Move</b> mouse / finger, or ← → / A D</li>
        <li><b>Drop</b> click, release, Space or ↓</li>
        <li><b>P</b> pause &nbsp; <b>M</b> mute &nbsp; <b>R</b> restart</li>
      </ul>`;
  } else if (kind === "pause") {
    panel.innerHTML = `<div class="logo small">PAUSED</div>${chainStrip()}
      <button class="primary" id="go">Resume</button><button id="again">Restart</button><button id="menu">Menu</button>`;
  } else {
    const t = TIERS[topTier];
    const isDaily = mode === "daily", isRush = mode === "rush";
    shareText = `Merge Drop ${isRush ? "Rush" : "Daily Dive " + dayKey}: ${score} pts, reached ${t.name}, best chain x${Math.max(1, bestChain)}. https://zach-shirley.github.io/lumen-deep/`;
    panel.innerHTML = `
      <div class="logo small">${endReason === "time" ? "TIME'S UP" : "THE ABYSS OVERFLOWS"}</div>
      ${isDaily ? `<div class="modetag">Daily Dive · ${dayKey}</div>` : mode === "rush" ? `<div class="modetag">Rush · 90 seconds</div>` : ""}
      ${fresh ? '<div class="newbest">New best!</div>' : ""}
      <div class="final">${score}</div>
      <div class="stats"><span>Best <b>${best}</b></span><span>Top creature <b>${t.name}</b></span><span>Longest chain <b>x${Math.max(1, bestChain)}</b></span></div>
      <button class="primary" id="go" autofocus>${isDaily ? "Try today again" : isRush ? "Rush again" : "Dive again"}</button>
      ${isDaily || isRush ? '<button id="share" class="alt">Copy result</button>' : ""}
      <button id="menu">Menu</button>`;
  }
  paintChain();
  const go = document.getElementById("go");
  go?.addEventListener("click", () => { audio.unlock(); audio.sfx.click(); if (state === "pause") togglePause(); else start("classic" === mode || kind === "over" ? mode : "classic"); });
  document.getElementById("zen")?.addEventListener("click", () => { audio.unlock(); audio.sfx.click(); start("zen"); });
  document.getElementById("log")?.addEventListener("click", () => { audio.unlock(); audio.sfx.click(); showPanel("log"); });
  document.getElementById("rush")?.addEventListener("click", () => { audio.unlock(); audio.sfx.click(); start("rush"); });
  document.getElementById("daily")?.addEventListener("click", () => { audio.unlock(); audio.sfx.click(); start("daily"); });
  document.getElementById("again")?.addEventListener("click", () => start());
  document.getElementById("menu")?.addEventListener("click", () => { state = "title"; mode = "classic"; best = readBest(); bestEl.textContent = String(best); showPanel("title"); });
  const sh = document.getElementById("share");
  sh?.addEventListener("click", () => {
    const done = (ok: boolean) => { sh.textContent = ok ? "Copied!" : "Copy failed - select and copy manually"; };
    const legacy = () => {
      const ta = document.createElement("textarea");
      ta.value = shareText; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      done(ok);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(shareText).then(() => done(true), legacy);
    else legacy();
  });
  go?.focus();
}

function drawNext() {
  const s = nextCv.width;
  nextCtx.clearRect(0, 0, s, s);
  const sp = sprite(next, 2);
  const f = Math.min(1, (s * 0.92) / sp.width * 1.0);
  const w = sp.width * f * 1.0;
  nextCtx.drawImage(sp, (s - w) / 2, (s - w) / 2, w, w);
}

// ---- input ----
function worldX(clientX: number) {
  const r = canvas.getBoundingClientRect();
  return ((clientX - r.left) / r.width) * W;
}
canvas.addEventListener("pointerdown", (e) => { audio.unlock(); aimX = worldX(e.clientX); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { aimX = worldX(e.clientX); });
canvas.addEventListener("pointerup", (e) => { aimX = worldX(e.clientX); drop(); });
canvas.addEventListener("pointercancel", () => {});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("keydown", (e) => {
  if (e.repeat && !["ArrowLeft", "ArrowRight", "a", "d"].includes(e.key)) return;
  const k = e.key;
  audio.unlock();
  if (state === "title" || state === "over") { if (k === "Enter" || k === " ") { e.preventDefault(); start(); } return; }
  if (k === "ArrowLeft" || k === "a" || k === "A") keys.add("L");
  else if (k === "ArrowRight" || k === "d" || k === "D") keys.add("R");
  else if (k === " " || k === "ArrowDown" || k === "s" || k === "S" || k === "Enter") { e.preventDefault(); if (state === "play") drop(); }
  else if (k === "q" || k === "Q" || k === "e" || k === "E") surge();
  else if (k === "w" || k === "W" || k === "x" || k === "X" || k === "Tab") { e.preventDefault(); swap(); }
  else if (k === "p" || k === "P" || k === "Escape") togglePause();
  else if (k === "r" || k === "R") start();
  else if (k === "m" || k === "M") toggleMute();
});
window.addEventListener("keyup", (e) => {
  const k = e.key;
  if (k === "ArrowLeft" || k === "a" || k === "A") keys.delete("L");
  if (k === "ArrowRight" || k === "d" || k === "D") keys.delete("R");
});
function toggleMute() { audio.unlock(); audio.setMuted(!audio.isMuted()); syncMute(); }
function syncMute() { muteBtn.setAttribute("aria-pressed", String(audio.isMuted())); muteBtn.textContent = audio.isMuted() ? "🔇" : "🔊"; muteBtn.setAttribute("aria-label", audio.isMuted() ? "Unmute sound" : "Mute sound"); }
muteBtn.addEventListener("click", toggleMute);
nextCv.addEventListener("click", () => { audio.unlock(); swap(); });
nextCv.style.cursor = "pointer";
pauseBtn.addEventListener("click", () => { audio.unlock(); togglePause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") togglePause(); });

// ---- sizing ----
function resize() {
  const stage = $("stage");
  const aw = stage.clientWidth, ah = stage.clientHeight;
  scale = Math.min(aw / W, ah / H);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  q = Math.round(scale * dpr * 4) / 4 || 1;
  canvas.style.width = W * scale + "px"; canvas.style.height = H * scale + "px";
  canvas.width = Math.round(W * scale * dpr); canvas.height = Math.round(H * scale * dpr);
  drawNext();
}
window.addEventListener("resize", resize);

// ---- background ----
const bubbles = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2.4, s: 6 + Math.random() * 16, p: Math.random() * 6 }));

function drawBackground(t: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0a1230"); g.addColorStop(0.55, "#060a1d"); g.addColorStop(1, "#02030b");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // light shafts
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 95 + Math.sin(t * 0.2 + i) * 30;
    const sg = ctx.createLinearGradient(x, 0, x + 60, H * 0.8);
    sg.addColorStop(0, "rgba(60,160,255,.07)"); sg.addColorStop(1, "rgba(60,160,255,0)");
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.moveTo(x - 14, 0); ctx.lineTo(x + 24, 0); ctx.lineTo(x + 110, H * 0.8); ctx.lineTo(x + 20, H * 0.8); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(160,220,255,.35)";
  for (const b of bubbles) {
    const y = ((b.y - t * b.s) % H + H) % H;
    ctx.globalAlpha = 0.15 + 0.25 * Math.abs(Math.sin(t + b.p));
    ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 0.6 + b.p) * 6, y, b.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTank(t: number) {
  const top = 96;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(WALL_L, top, WALL_R - WALL_L, FLOOR - top + 2, [0, 0, 26, 26]);
  const fill = ctx.createLinearGradient(0, top, 0, FLOOR);
  fill.addColorStop(0, "rgba(40,120,200,.04)"); fill.addColorStop(1, "rgba(40,170,230,.14)");
  ctx.fillStyle = fill; ctx.fill();
  ctx.shadowColor = "rgba(60,200,255,.55)"; ctx.shadowBlur = 18;
  ctx.strokeStyle = "rgba(120,225,255,.7)"; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
  // danger line
  const warn = Math.min(1, overT / OVER_SECONDS);
  ctx.save();
  ctx.setLineDash([10, 9]); ctx.lineDashOffset = -t * 20;
  ctx.strokeStyle = `rgba(255,${Math.round(90 - warn * 60)},${Math.round(110 - warn * 80)},${0.4 + warn * 0.6 * (0.6 + 0.4 * Math.sin(t * 14))})`;
  ctx.lineWidth = 2 + warn * 2;
  ctx.beginPath(); ctx.moveTo(WALL_L + 4, LINE_Y); ctx.lineTo(WALL_R - 4, LINE_Y); ctx.stroke();
  ctx.restore();
}

function render(t: number) {
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (shake > 0.01) ctx.translate((Math.random() - 0.5) * shake * 9, (Math.random() - 0.5) * shake * 9);
  if (zoom > 0.001) { ctx.translate(W / 2, H / 2); ctx.scale(1 + zoom, 1 + zoom); ctx.translate(-W / 2, -H / 2); }
  drawBackground(t);
  drawTank(t);

  // aim guide + held piece
  if (state === "play") {
    const r = TIERS[held].r;
    const x = Math.min(WALL_R - r - 1, Math.max(WALL_L + r + 1, aimX));
    let stopY = FLOOR;
    for (const it of items.values()) {
      const dx = Math.abs(it.body.position.x - x);
      const ir = TIERS[it.tier].r;
      if (dx < ir + r) stopY = Math.min(stopY, it.body.position.y - Math.sqrt((ir + r) ** 2 - dx * dx));
    }
    ctx.save();
    ctx.setLineDash([3, 9]); ctx.lineCap = "round";
    ctx.strokeStyle = `hsla(${TIERS[held].hue},100%,75%,.35)`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, SPAWN_Y + r); ctx.lineTo(x, stopY - r + 4); ctx.stroke();
    ctx.restore();
    const ready = gt - lastDrop >= DROP_COOLDOWN;
    ctx.globalAlpha = ready ? 1 : 0.25;
    const sp = sprite(held, q), k = 1 / q;
    ctx.drawImage(sp, x - sp.width * k / 2, SPAWN_Y - sp.height * k / 2, sp.width * k, sp.height * k);
    ctx.globalAlpha = 1;
  }

  // creatures
  for (const it of items.values()) {
    const sp = sprite(it.tier, q), k = 1 / q;
    const p = it.body.position;
    let s = 1;
    if (it.pop < 1) s = 0.55 + 0.45 * easeOutBack(it.pop);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(it.body.angle); ctx.scale(s, s);
    ctx.drawImage(sp, -sp.width * k / 2, -sp.height * k / 2, sp.width * k, sp.height * k);
    ctx.restore();
  }

  // shockwave rings
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (const r of rings) {
    if (r.life < 0) continue;
    const k = r.life / r.max;
    ctx.strokeStyle = `hsla(${r.hue},100%,70%,${(1 - k) * 0.85})`; ctx.lineWidth = r.w * (1 - k) + 0.5;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (1 + k * 1.6), 0, 7); ctx.stroke();
  }
  ctx.restore();
  // particles
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (const p of particles) {
    const a = 1 - p.life / p.max;
    ctx.fillStyle = `hsla(${p.hue},100%,${p.light}%,${a * 0.9})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, 7); ctx.fill();
  }
  ctx.restore();
  // floaters
  ctx.textAlign = "center"; ctx.font = "800 20px 'Outfit Variable', system-ui, sans-serif";
  for (const f of floaters) {
    const a = 1 - f.life / f.max, pop = Math.min(1, f.life * 8);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a * 1.6);
    ctx.translate(f.x, f.y - f.life * 38); ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
    ctx.font = `800 ${f.size}px 'Outfit Variable', system-ui, sans-serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(4,8,22,.85)"; ctx.strokeText(f.text, 0, 0);
    ctx.shadowColor = `hsl(${f.hue},100%,60%)`; ctx.shadowBlur = 14;
    ctx.fillStyle = `hsl(${f.hue},100%,80%)`; ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  // rush timer
  if (mode === "rush" && (state === "play" || state === "pause")) {
    const left = Math.max(0, RUSH_SECONDS + bonusTime - gt);
    ctx.save(); ctx.textAlign = "right";
    ctx.font = "800 30px 'Outfit Variable', system-ui, sans-serif";
    ctx.fillStyle = left < 10 ? `hsl(${350},100%,${60 + 15 * Math.sin(t * 12)}%)` : "#d9f6ff";
    ctx.shadowColor = ctx.fillStyle as string; ctx.shadowBlur = 12;
    ctx.fillText(left.toFixed(1) + "s", WALL_R - 8, 44);
    ctx.restore();
  }
  // combo meter
  if (state === "play" && chain >= 2) {
    const left = 1 - (gt - lastMerge) / COMBO_WINDOW;
    if (left > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.roundRect(WALL_L + 6, 100, WALL_R - WALL_L - 12, 7, 4); ctx.fill();
      ctx.fillStyle = `hsl(${50 + chain * 20},100%,65%)`; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.roundRect(WALL_L + 6, 100, (WALL_R - WALL_L - 12) * left, 7, 4); ctx.fill();
      ctx.restore();
    }
  }
  // screen flash
  if (flash > 0.01) {
    ctx.fillStyle = `hsla(${flashHue},100%,65%,${flash * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
}
const easeOutBack = (x: number) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

// ---- main loop ----
let last = performance.now(), acc = 0, clock = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; clock += dt;
  if (state === "play") {
    if (keys.has("L")) aimX -= 280 * dt;
    if (keys.has("R")) aimX += 280 * dt;
    aimX = Math.min(WALL_R, Math.max(WALL_L, aimX));
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 3) {
      Engine.update(engine, 1000 / 60);
      resolveMerges();
      gt += 1 / 60; acc -= 1 / 60; n++;
    }
    if (n === 3) acc = 0;
    let over = false;
    for (const it of items.values()) {
      if (it.pop < 1) it.pop = Math.min(1, it.pop + dt * 5);
      const age = gt - it.born;
      if (age > 1.6 && it.body.position.y - TIERS[it.tier].r < LINE_Y) over = true;
    }
    overT = over ? overT + dt : Math.max(0, overT - dt * 2);
    if (overT >= OVER_SECONDS && mode === "zen") flushTank();
    else if (overT >= OVER_SECONDS) endGame();
    else if (mode === "rush" && gt >= RUSH_SECONDS + bonusTime) endGame("time");
  }
  for (const p of particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; }
  particles = particles.filter((p) => p.life < p.max);
  for (const r of rings) r.life += dt;
  rings = rings.filter((r) => r.life < r.max);
  zoom = Math.max(0, zoom - dt * 0.12);
  for (const f of floaters) f.life += dt;
  floaters = floaters.filter((f) => f.life < f.max);
  shake = Math.max(0, shake - dt * 2.2); flash = Math.max(0, flash - dt * 2.5);
  render(clock);
  requestAnimationFrame(frame);
}

// ---- boot ----
bestEl.textContent = String(best);
syncMute();
reset();
resize();
showPanel("title");
requestAnimationFrame(frame);
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
(window as any).__lumen = {
  spawn: (tier: number, x: number, y: number) => { spawn(tier, x, y, 0, 0, false).born = -10; },
  get mode() { return mode; }, get gt() { return gt; },
  get state() { return state; }, get score() { return score; }, get count() { return items.size; },
  get best() { return best; }, get overT() { return overT; }
};
