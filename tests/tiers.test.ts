import { describe, expect, it } from "vitest";
import { TIERS, MAX_TIER, mergeScore, pickDropTier, nextTier, canMerge, DROP_TIERS } from "../src/tiers";

describe("tiers", () => {
  it("radii strictly grow and 11 tiers exist", () => {
    expect(TIERS.length).toBe(11);
    for (let i = 1; i < TIERS.length; i++) expect(TIERS[i].r).toBeGreaterThan(TIERS[i - 1].r);
  });
  it("chains multiply score", () => {
    expect(mergeScore(3, 1)).toBe(10);
    expect(mergeScore(3, 3)).toBe(20);
  });
  it("only merges equal tiers, caps at the top", () => {
    expect(canMerge(2, 2)).toBe(true);
    expect(canMerge(2, 3)).toBe(false);
    expect(nextTier(MAX_TIER)).toBeNull();
    expect(nextTier(0)).toBe(1);
  });
  it("only drops small tiers", () => {
    for (let i = 0; i < 500; i++) expect(pickDropTier()).toBeLessThan(DROP_TIERS);
  });
});
