import { ObjectId } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import * as goalItem from "@/app/api/goals/[id]/route";
import * as goalsRoute from "@/app/api/goals/route";
import * as todoItem from "@/app/api/todos/[id]/route";
import * as reorderRoute from "@/app/api/todos/reorder/route";
import * as todosRoute from "@/app/api/todos/route";
import * as planItem from "@/app/api/weekly-plans/[id]/route";
import * as plansRoute from "@/app/api/weekly-plans/route";
import type { Goal, GoalWithProgress, Todo, TodoWithNames, WeeklyPlan } from "@/lib/schemas";
import { setupTestDb } from "./testDb";

setupTestDb();

// 이 파일은 CRUD 동작만 본다. 로그인은 한 사용자로 고정하고,
// 실제 세션 확인·사용자 간 격리는 tests/api/access.test.ts에서 검증한다.
const TEST_USER = vi.hoisted(() => ({ username: "tester", avatarUrl: "" }));
vi.mock("@/lib/auth", async (importOriginal) => {
  const id = new ObjectId();
  return {
    ...(await importOriginal<typeof import("@/lib/auth")>()),
    requireUser: async () => ({ id, ...TEST_USER }),
  };
});

const BASE = "http://localhost";
const json = (method: string, body: unknown) =>
  new Request(BASE, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function createTodo(body: object): Promise<Todo> {
  const res = await todosRoute.POST(json("POST", body));
  expect(res.status).toBe(201);
  return res.json();
}
async function createPlan(body: object): Promise<WeeklyPlan> {
  const res = await plansRoute.POST(json("POST", body));
  expect(res.status).toBe(201);
  return res.json();
}
async function createGoal(body: object): Promise<Goal> {
  const res = await goalsRoute.POST(json("POST", body));
  expect(res.status).toBe(201);
  return res.json();
}
async function listPlans(): Promise<WeeklyPlan[]> {
  return (await plansRoute.GET(new Request(BASE))).json();
}

describe("할 일 API", () => {
  it("생성하면 status는 todo (요청에 done을 넣어도)", async () => {
    const todo = await createTodo({ title: "운동", date: "2026-12-14", status: "done" });
    expect(todo.status).toBe("todo");
    expect(todo.weeklyPlanId).toBeNull();
  });

  it("제목 또는 날짜가 없으면 400", async () => {
    expect((await todosRoute.POST(json("POST", { date: "2026-12-14" }))).status).toBe(400);
    expect((await todosRoute.POST(json("POST", { title: "운동" }))).status).toBe(400);
  });

  it("잘못된 JSON이면 400", async () => {
    const req = new Request(BASE, { method: "POST", body: "{not json" });
    expect((await todosRoute.POST(req)).status).toBe(400);
  });

  it("날짜로 조회하면 그 날짜 것만", async () => {
    await createTodo({ title: "a", date: "2026-12-14" });
    await createTodo({ title: "b", date: "2026-12-15" });
    const res = await todosRoute.GET(new Request(`${BASE}/api/todos?date=2026-12-14`));
    const list: Todo[] = await res.json();
    expect(list.map((t) => t.title)).toEqual(["a"]);
  });

  it("상태 변경·수정·삭제", async () => {
    const todo = await createTodo({ title: "운동", date: "2026-12-14" });
    const res = await todoItem.PATCH(json("PATCH", { status: "doing", title: "달리기" }), ctx(todo.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "doing", title: "달리기" });

    expect((await todoItem.DELETE(new Request(BASE), ctx(todo.id))).status).toBe(204);
    expect((await todoItem.DELETE(new Request(BASE), ctx(todo.id))).status).toBe(404);
  });

  it("없는 id는 404, 형식 오류 id는 400", async () => {
    expect((await todoItem.PATCH(json("PATCH", { status: "done" }), ctx("0".repeat(24)))).status).toBe(404);
    expect((await todoItem.PATCH(json("PATCH", { status: "done" }), ctx("abc"))).status).toBe(400);
  });

  it("존재하지 않는 주간 계획에 연결하면 400", async () => {
    const res = await todosRoute.POST(json("POST", { title: "a", date: "2026-12-14", weeklyPlanId: "0".repeat(24) }));
    expect(res.status).toBe(400);
  });
});

describe("주간 계획 / 1년 목표 API", () => {
  it("weekStart는 그 주 월요일로 맞춰지고 weekEnd는 일요일", async () => {
    const plan = await createPlan({ title: "12월 3주", weekStart: "2026-12-17" });
    expect(plan).toMatchObject({ weekStart: "2026-12-14", weekEnd: "2026-12-20", progress: 0, total: 0 });
  });

  it("상태를 done으로 바꾸면 진행률이 즉시 바뀐다", async () => {
    const plan = await createPlan({ title: "w", weekStart: "2026-12-14" });
    const todos = await Promise.all(
      ["a", "b", "c"].map((title) => createTodo({ title, date: "2026-12-14", weeklyPlanId: plan.id })),
    );
    expect((await listPlans())[0].progress).toBe(0);

    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(todos[0].id));
    expect((await listPlans())[0]).toMatchObject({ total: 3, done: 1, progress: 33 });

    // 연결 해제와 삭제도 바로 반영된다
    await todoItem.PATCH(json("PATCH", { weeklyPlanId: null }), ctx(todos[1].id));
    expect((await listPlans())[0]).toMatchObject({ total: 2, done: 1, progress: 50 });
    await todoItem.DELETE(new Request(BASE), ctx(todos[2].id));
    expect((await listPlans())[0]).toMatchObject({ total: 1, done: 1, progress: 100 });
  });

  it("주간 계획을 삭제해도 할 일은 남고 연결만 해제된다", async () => {
    const plan = await createPlan({ title: "w", weekStart: "2026-12-14" });
    const todo = await createTodo({ title: "a", date: "2026-12-14", weeklyPlanId: plan.id });

    expect((await planItem.DELETE(new Request(BASE), ctx(plan.id))).status).toBe(204);

    const list: Todo[] = await (await todosRoute.GET(new Request(`${BASE}/api/todos`))).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: todo.id, weeklyPlanId: null });
  });

  it("1년 목표를 삭제해도 주간 계획은 남고 연결만 해제된다", async () => {
    const goal = await createGoal({ title: "책 24권", year: 2027 });
    const plan = await createPlan({ title: "w", weekStart: "2026-12-14", goalId: goal.id });
    expect(plan.goalId).toBe(goal.id);

    expect((await goalItem.DELETE(new Request(BASE), ctx(goal.id))).status).toBe(204);

    const plans = await listPlans();
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ id: plan.id, goalId: null });
    expect(await (await goalsRoute.GET(new Request(BASE))).json()).toEqual([]);
  });

  it("목표·계획 수정", async () => {
    const goal = await createGoal({ title: "g", year: 2027 });
    const g = await (await goalItem.PATCH(json("PATCH", { year: 2028 }), ctx(goal.id))).json();
    expect(g.year).toBe(2028);
    const plan = await createPlan({ title: "w", weekStart: "2026-12-14" });
    const p = await (await planItem.PATCH(json("PATCH", { goalId: goal.id, weekStart: "2026-12-25" }), ctx(plan.id))).json();
    expect(p).toMatchObject({ goalId: goal.id, weekStart: "2026-12-21", weekEnd: "2026-12-27" });
  });
});

describe("할 일 순서 변경 API (PATCH /api/todos/reorder)", () => {
  const reorder = (ids: unknown) => reorderRoute.PATCH(json("PATCH", { ids }));
  const orderOf = async (date: string) =>
    ((await (await todosRoute.GET(new Request(`${BASE}/api/todos?date=${date}`))).json()) as Todo[]).map((t) => t.title);

  it("배열 순서대로 order를 0,1,2로 저장하고 갱신된 목록을 돌려준다", async () => {
    const [a, b, c] = [
      await createTodo({ title: "a", date: "2026-12-14" }),
      await createTodo({ title: "b", date: "2026-12-14" }),
      await createTodo({ title: "c", date: "2026-12-14" }),
    ];
    const res = await reorder([c.id, a.id, b.id]);
    expect(res.status).toBe(200);
    const body: Todo[] = await res.json();
    expect(body.map((t) => [t.title, t.order])).toEqual([["c", 0], ["a", 1], ["b", 2]]);
    expect(await orderOf("2026-12-14")).toEqual(["c", "a", "b"]); // 다시 조회해도 유지
  });

  it("빈 배열·잘못된 id·중복은 400", async () => {
    const a = await createTodo({ title: "a", date: "2026-12-14" });
    expect((await reorder([])).status).toBe(400);
    expect((await reorder(["nope"])).status).toBe(400);
    expect((await reorder([a.id, a.id])).status).toBe(400);
    expect((await reorderRoute.PATCH(json("PATCH", {}))).status).toBe(400);
  });

  it("없는 id가 섞이면 400이고 아무 order도 바뀌지 않는다", async () => {
    const a = await createTodo({ title: "a", date: "2026-12-14" });
    const b = await createTodo({ title: "b", date: "2026-12-14" });
    expect((await reorder([b.id, "0".repeat(24), a.id])).status).toBe(400);
    expect(await orderOf("2026-12-14")).toEqual(["a", "b"]);
  });

  it("날짜나 상태가 다른 할 일이 섞이면 400이고 아무 order도 바뀌지 않는다", async () => {
    const a = await createTodo({ title: "a", date: "2026-12-14" });
    const b = await createTodo({ title: "b", date: "2026-12-14" });
    const other = await createTodo({ title: "x", date: "2026-12-15" });
    expect((await reorder([b.id, a.id, other.id])).status).toBe(400);

    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(b.id));
    expect((await reorder([b.id, a.id])).status).toBe(400);

    const list: Todo[] = await (await todosRoute.GET(new Request(`${BASE}/api/todos?date=2026-12-14`))).json();
    expect(list.find((t) => t.id === a.id)!.order).toBe(a.order);
  });
});

describe("할 일 목록의 주간 계획 / 1년 목표 이름", () => {
  const list = async (): Promise<TodoWithNames[]> =>
    (await todosRoute.GET(new Request(`${BASE}/api/todos?date=2026-12-14`))).json();

  it("연결 상태에 따라 weeklyPlanTitle·goalTitle이 채워지거나 null", async () => {
    const goal = await createGoal({ title: "책 24권", year: 2027 });
    const withGoal = await createPlan({ title: "독서 주간", weekStart: "2026-12-14", goalId: goal.id });
    const noGoal = await createPlan({ title: "운동 주간", weekStart: "2026-12-14" });
    await createTodo({ title: "both", date: "2026-12-14", weeklyPlanId: withGoal.id });
    await createTodo({ title: "planOnly", date: "2026-12-14", weeklyPlanId: noGoal.id });
    await createTodo({ title: "none", date: "2026-12-14" });

    const byTitle = Object.fromEntries((await list()).map((t) => [t.title, t]));
    expect(byTitle.both).toMatchObject({ weeklyPlanTitle: "독서 주간", goalTitle: "책 24권" });
    expect(byTitle.planOnly).toMatchObject({ weeklyPlanTitle: "운동 주간", goalTitle: null });
    expect(byTitle.none).toMatchObject({ weeklyPlanTitle: null, goalTitle: null });
  });

  it("주간 계획을 삭제하면 두 이름 모두 null", async () => {
    const goal = await createGoal({ title: "g", year: 2027 });
    const plan = await createPlan({ title: "p", weekStart: "2026-12-14", goalId: goal.id });
    await createTodo({ title: "a", date: "2026-12-14", weeklyPlanId: plan.id });
    expect((await list())[0]).toMatchObject({ weeklyPlanTitle: "p", goalTitle: "g" });

    await planItem.DELETE(new Request(BASE), ctx(plan.id));
    expect((await list())[0]).toMatchObject({ weeklyPlanId: null, weeklyPlanTitle: null, goalTitle: null });
  });
});

describe("1년 목표 진행률 (GET /api/goals)", () => {
  const goalsList = async (): Promise<GoalWithProgress[]> => (await goalsRoute.GET(new Request(BASE))).json();

  it("연결된 주간 계획이 없으면 planCount 0, progress 0", async () => {
    await createGoal({ title: "g", year: 2027 });
    expect((await goalsList())[0]).toMatchObject({ planCount: 0, progress: 0 });
  });

  it("계획 진행률 33%·100% → 목표 67%, 할 일 상태 변경이 즉시 반영", async () => {
    const goal = await createGoal({ title: "g", year: 2027 });
    const p1 = await createPlan({ title: "p1", weekStart: "2026-12-14", goalId: goal.id });
    const p2 = await createPlan({ title: "p2", weekStart: "2026-12-21", goalId: goal.id });
    const t1 = await Promise.all(["a", "b", "c"].map((title) => createTodo({ title, date: "2026-12-14", weeklyPlanId: p1.id })));
    const t2 = await createTodo({ title: "d", date: "2026-12-21", weeklyPlanId: p2.id });
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(t1[0].id));
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(t2.id));
    expect((await goalsList())[0]).toMatchObject({ planCount: 2, progress: 67 });

    await todoItem.PATCH(json("PATCH", { status: "todo" }), ctx(t2.id)); // p2: 100% → 0%
    expect((await goalsList())[0]).toMatchObject({ planCount: 2, progress: 17 }); // (33 + 0) / 2 = 16.5
  });

  it("할 일이 0개인 계획(0%)도 평균에 포함: 0%와 100% → 50%", async () => {
    const goal = await createGoal({ title: "g", year: 2027 });
    await createPlan({ title: "empty", weekStart: "2026-12-14", goalId: goal.id });
    const full = await createPlan({ title: "full", weekStart: "2026-12-21", goalId: goal.id });
    const t = await createTodo({ title: "x", date: "2026-12-21", weeklyPlanId: full.id });
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(t.id));
    expect((await goalsList())[0]).toMatchObject({ planCount: 2, progress: 50 });
  });

  it("다른 목표의 계획은 섞이지 않는다", async () => {
    const g1 = await createGoal({ title: "g1", year: 2027 });
    const g2 = await createGoal({ title: "g2", year: 2027 });
    const p = await createPlan({ title: "p", weekStart: "2026-12-14", goalId: g2.id });
    const t = await createTodo({ title: "x", date: "2026-12-14", weeklyPlanId: p.id });
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(t.id));
    const byTitle = Object.fromEntries((await goalsList()).map((g) => [g.title, g]));
    expect(byTitle.g1).toMatchObject({ id: g1.id, planCount: 0, progress: 0 });
    expect(byTitle.g2).toMatchObject({ planCount: 1, progress: 100 });
  });
});

describe("할 일 목록 필터 (GET /api/todos)", () => {
  const get = async (qs: string) => todosRoute.GET(new Request(`${BASE}/api/todos?${qs}`));
  const titles = async (qs: string) => ((await (await get(qs)).json()) as Todo[]).map((t) => t.title).sort();

  it("weeklyPlanId=none은 연결되지 않은 할 일만", async () => {
    const plan = await createPlan({ title: "p", weekStart: "2026-12-14" });
    await createTodo({ title: "linked", date: "2026-12-14", weeklyPlanId: plan.id });
    await createTodo({ title: "free1", date: "2026-12-14" });
    await createTodo({ title: "free2", date: "2026-12-20" });
    expect(await titles("weeklyPlanId=none")).toEqual(["free1", "free2"]);
    expect(await titles(`weeklyPlanId=${plan.id}`)).toEqual(["linked"]);
  });

  it("status와 weeklyPlanId를 함께 쓰면 둘 다 만족하는 것만", async () => {
    const plan = await createPlan({ title: "p", weekStart: "2026-12-14" });
    const a = await createTodo({ title: "a", date: "2026-12-14", weeklyPlanId: plan.id });
    await createTodo({ title: "b", date: "2026-12-14", weeklyPlanId: plan.id });
    const c = await createTodo({ title: "c", date: "2026-12-14" });
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(a.id));
    await todoItem.PATCH(json("PATCH", { status: "done" }), ctx(c.id));
    expect(await titles(`status=done&weeklyPlanId=${plan.id}`)).toEqual(["a"]);
    expect(await titles("status=done&weeklyPlanId=none")).toEqual(["c"]);
    expect(await titles("status=done&date=2026-12-14")).toEqual(["a", "c"]);
  });

  it("잘못된 status·date·weeklyPlanId는 400", async () => {
    expect((await get("status=later")).status).toBe(400);
    expect((await get("date=2026-02-30")).status).toBe(400);
    expect((await get("weeklyPlanId=abc")).status).toBe(400);
  });
});
