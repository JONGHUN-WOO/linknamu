import { describe, expect, it } from "vitest";
import { goalCreateSchema, todoCreateSchema, todoUpdateSchema } from "@/lib/schemas";

describe("todoCreateSchema", () => {
  it("제목·날짜가 있으면 통과", () =>
    expect(todoCreateSchema.safeParse({ title: "운동", date: "2026-12-14" }).success).toBe(true));
  it("제목 누락/공백 거부", () => {
    expect(todoCreateSchema.safeParse({ date: "2026-12-14" }).success).toBe(false);
    expect(todoCreateSchema.safeParse({ title: "   ", date: "2026-12-14" }).success).toBe(false);
  });
  it("날짜 누락/오류 거부", () => {
    expect(todoCreateSchema.safeParse({ title: "운동" }).success).toBe(false);
    expect(todoCreateSchema.safeParse({ title: "운동", date: "2026-13-01" }).success).toBe(false);
  });
  it("status는 생성 입력에서 제거된다", () => {
    const r = todoCreateSchema.parse({ title: "운동", date: "2026-12-14", status: "done" });
    expect("status" in r).toBe(false);
  });
});

describe("todoUpdateSchema", () => {
  it("빈 변경 거부", () => expect(todoUpdateSchema.safeParse({}).success).toBe(false));
  it("잘못된 상태 거부", () => expect(todoUpdateSchema.safeParse({ status: "later" }).success).toBe(false));
  it("연결 해제(null) 허용", () => expect(todoUpdateSchema.safeParse({ weeklyPlanId: null }).success).toBe(true));
});

describe("goalCreateSchema", () => {
  it("정수 연도만 허용", () => {
    expect(goalCreateSchema.safeParse({ title: "책 24권", year: 2027 }).success).toBe(true);
    expect(goalCreateSchema.safeParse({ title: "책 24권", year: 2027.5 }).success).toBe(false);
  });
});
