import { describe, expect, it } from "vitest";
import { addDays, isValidDate, todayKST, weekEndOf, weekStartOf } from "@/lib/dates";

describe("isValidDate", () => {
  it("정상 날짜", () => expect(isValidDate("2026-12-14")).toBe(true));
  it("윤년 2/29", () => expect(isValidDate("2028-02-29")).toBe(true));
  it("존재하지 않는 날짜", () => expect(isValidDate("2026-02-30")).toBe(false));
  it("형식 오류", () => {
    expect(isValidDate("2026-1-1")).toBe(false);
    expect(isValidDate("")).toBe(false);
  });
});

describe("주 계산 (월요일 시작)", () => {
  // 2026-12-14는 월요일
  it("월요일은 그대로", () => expect(weekStartOf("2026-12-14")).toBe("2026-12-14"));
  it("수요일 → 그 주 월요일", () => expect(weekStartOf("2026-12-16")).toBe("2026-12-14"));
  it("일요일 → 그 주 월요일 (다음 주가 아님)", () => expect(weekStartOf("2026-12-20")).toBe("2026-12-14"));
  it("월·연 경계", () => expect(weekStartOf("2027-01-01")).toBe("2026-12-28"));
  it("주 종료일은 일요일", () => expect(weekEndOf("2026-12-16")).toBe("2026-12-20"));
  it("addDays 월 경계", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
});

describe("todayKST", () => {
  it("UTC 14:59 = KST 23:59 → 같은 날", () =>
    expect(todayKST(new Date("2026-12-13T14:59:00Z"))).toBe("2026-12-13"));
  it("UTC 15:00 = KST 다음 날 00:00", () =>
    expect(todayKST(new Date("2026-12-13T15:00:00Z"))).toBe("2026-12-14"));
});
