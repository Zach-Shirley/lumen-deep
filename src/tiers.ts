// The food chain of Lumen Deep: eleven creatures, each merging into the next.
export interface Tier {
  name: string;
  r: number; // radius in world units
  hue: number; // main colour hue
  points: number; // base points for creating this tier
}

export const TIERS: Tier[] = [
  { name: "Plankton", r: 14, hue: 185, points: 1 },
  { name: "Jelly", r: 19, hue: 275, points: 3 },
  { name: "Shrimp", r: 25, hue: 12, points: 6 },
  { name: "Lanternfish", r: 32, hue: 150, points: 10 },
  { name: "Puffer", r: 40, hue: 48, points: 15 },
  { name: "Ray", r: 49, hue: 215, points: 21 },
  { name: "Angler", r: 59, hue: 24, points: 28 },
  { name: "Squid", r: 70, hue: 320, points: 36 },
  { name: "Nautilus", r: 82, hue: 40, points: 45 },
  { name: "Whale", r: 95, hue: 235, points: 60 },
  { name: "Leviathan", r: 110, hue: 350, points: 100 }
];

export const MAX_TIER = TIERS.length - 1;
export const DROP_TIERS = 5; // only the first five tiers are ever dropped

export const COMBO_WINDOW = 1.25; // seconds between merges that still chain

/** Score for one merge that creates `tier`, given the running chain length (1 = no chain). */
export function mergeScore(tier: number, chain: number): number {
  const mult = 1 + 0.5 * Math.max(0, chain - 1);
  return Math.round(TIERS[Math.min(tier, MAX_TIER)].points * mult);
}

/** Two Leviathans meeting vanish in a big bonus instead of making a new tier. */
export const LEVIATHAN_BONUS = 500;

/** Seeded-free bag-style picker: weights favour small creatures. */
export function pickDropTier(rand: () => number = Math.random): number {
  const w = [38, 30, 18, 10, 4];
  let t = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < DROP_TIERS; i++) {
    t -= w[i];
    if (t <= 0) return i;
  }
  return 0;
}

export function canMerge(a: number, b: number): boolean {
  return a === b;
}

export function nextTier(t: number): number | null {
  return t >= MAX_TIER ? null : t + 1;
}
