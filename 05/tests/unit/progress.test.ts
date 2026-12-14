import { describe, expect, it } from "vitest";
import { calcAverageProgress, calcProgress } from "@/lib/progress";

describe("calcProgress", () => {
  it("연결된 할 일이 0개면 0%", () => expect(calcProgress(0, 0)).toBe(0));
  it("1/3 → 33%", () => expect(calcProgress(1, 3)).toBe(33));
  it("2/3 → 67% (정수 반올림)", () => expect(calcProgress(2, 3)).toBe(67));
  it("3/3 → 100%", () => expect(calcProgress(3, 3)).toBe(100));
});

describe("calcAverageProgress", () => {
  it("계획이 없으면 0", () => expect(calcAverageProgress([])).toBe(0));
  it("[0,100] → 50", () => expect(calcAverageProgress([0, 100])).toBe(50));
  it("[33,100] → 67 (66.5 반올림)", () => expect(calcAverageProgress([33, 100])).toBe(67));
  it("[33] → 33", () => expect(calcAverageProgress([33])).toBe(33));
});
