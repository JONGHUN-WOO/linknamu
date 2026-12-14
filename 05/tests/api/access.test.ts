import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import * as goalItem from "@/app/api/goals/[id]/route";
import * as goalsRoute from "@/app/api/goals/route";
import * as meRoute from "@/app/api/me/route";
import * as todoItem from "@/app/api/todos/[id]/route";
import * as reorderRoute from "@/app/api/todos/reorder/route";
import * as todosRoute from "@/app/api/todos/route";
import * as planItem from "@/app/api/weekly-plans/[id]/route";
import * as plansRoute from "@/app/api/weekly-plans/route";
import { createSession, upsertGithubUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import type { Goal, Todo, TodoWithNames, WeeklyPlan } from "@/lib/schemas";
import { proxy } from "@/proxy";
import { setupTestDb } from "./testDb";

setupTestDb();

const BASE = "http://localhost";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

/** GitHub 로그인을 마친 것과 같은 상태(사용자 + 세션)를 만들고 Cookie 헤더 값을 돌려준다. */
async function login(githubId: number, username: string): Promise<string> {
  const userId = await upsertGithubUser({ id: githubId, login: username, avatar_url: `https://avatars.githubusercontent.com/u/${githubId}` });
  return `todo_session=${await createSession(userId)}`;
}

function req(cookie: string | null, method = "GET", body?: unknown, url = BASE): Request {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function ok<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status).toBe(status);
  return r.status === 204 ? (undefined as T) : r.json();
}

/** 할 일·주간 계획·1년 목표 API의 모든 메서드를 같은 쿠키로 부른다. */
function everyEndpoint(cookie: string | null, id: string) {
  return [
    ["GET /api/todos", todosRoute.GET(req(cookie, "GET", undefined, `${BASE}/api/todos?date=2026-12-14`))],
    ["POST /api/todos", todosRoute.POST(req(cookie, "POST", { title: "x", date: "2026-12-14" }))],
    ["PATCH /api/todos/:id", todoItem.PATCH(req(cookie, "PATCH", { title: "y" }), ctx(id))],
    ["DELETE /api/todos/:id", todoItem.DELETE(req(cookie, "DELETE"), ctx(id))],
    ["PATCH /api/todos/reorder", reorderRoute.PATCH(req(cookie, "PATCH", { ids: [id] }))],
    ["GET /api/weekly-plans", plansRoute.GET(req(cookie))],
    ["POST /api/weekly-plans", plansRoute.POST(req(cookie, "POST", { title: "x", weekStart: "2026-12-14" }))],
    ["PATCH /api/weekly-plans/:id", planItem.PATCH(req(cookie, "PATCH", { title: "y" }), ctx(id))],
    ["DELETE /api/weekly-plans/:id", planItem.DELETE(req(cookie, "DELETE"), ctx(id))],
    ["GET /api/goals", goalsRoute.GET(req(cookie))],
    ["POST /api/goals", goalsRoute.POST(req(cookie, "POST", { title: "x", year: 2026 }))],
    ["PATCH /api/goals/:id", goalItem.PATCH(req(cookie, "PATCH", { title: "y" }), ctx(id))],
    ["DELETE /api/goals/:id", goalItem.DELETE(req(cookie, "DELETE"), ctx(id))],
    ["GET /api/me", meRoute.GET(req(cookie))],
  ] as const;
}

async function expectAll401(cookie: string | null) {
  const id = new ObjectId().toHexString();
  for (const [name, p] of everyEndpoint(cookie, id)) {
    const res = await p;
    expect(res.status, name).toBe(401);
    expect(await res.json(), name).toEqual({ error: "로그인이 필요합니다." });
  }
}

async function collectionCounts() {
  const db = await getDb();
  const out: Record<string, number> = {};
  for (const c of ["todos", "weeklyPlans", "goals"]) out[c] = await db.collection(c).countDocuments();
  return out;
}

describe("로그인하지 않은 요청", () => {
  it("쿠키가 없으면 모든 API가 401이고 아무것도 만들어지지 않는다", async () => {
    await expectAll401(null);
    expect(await collectionCounts()).toEqual({ todos: 0, weeklyPlans: 0, goals: 0 });
  });

  it("위조된 세션 토큰이면 401", async () => {
    await login(1, "alice");
    await expectAll401("todo_session=forged-token-value-forged-token-value");
  });

  it("만료된 세션이면 401 (TTL 삭제 전이라도)", async () => {
    const cookie = await login(1, "alice");
    await (await getDb()).collection("sessions").updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await expectAll401(cookie);
  });

  it("세션 문서가 지워졌으면 401", async () => {
    const cookie = await login(1, "alice");
    await (await getDb()).collection("sessions").deleteMany({});
    await expectAll401(cookie);
  });

  it("로그인하면 GET /api/me가 username·avatarUrl을 돌려준다", async () => {
    const cookie = await login(77, "alice");
    expect(await ok(meRoute.GET(req(cookie)))).toEqual({
      username: "alice",
      avatarUrl: "https://avatars.githubusercontent.com/u/77",
    });
  });
});

describe("proxy.ts (화면 접근)", () => {
  const run = (path: string, cookie?: string) =>
    proxy(new NextRequest(`${BASE}${path}`, { headers: cookie ? { cookie } : {} }));

  it("세션 쿠키 없이 화면에 들어가면 /login으로", () => {
    for (const path of ["/dashboard", "/board", "/board?date=2026-12-14", "/todos", "/weekly", "/goals"]) {
      const res = run(path);
      expect([302, 307], path).toContain(res.status);
      expect(res.headers.get("location"), path).toBe(`${BASE}/login`);
    }
  });

  it("세션 쿠키 없이 API를 부르면 401 JSON", async () => {
    const res = run("/api/todos");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "로그인이 필요합니다." });
  });

  it("세션 쿠키가 있으면 통과 (진위는 API가 DB로 확인)", () => {
    const res = run("/board", "todo_session=abc");
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("matcher는 /login과 /auth/*를 막지 않는다", async () => {
    const { config } = await import("@/proxy");
    const covered = (path: string) =>
      config.matcher.some((m) => new RegExp(`^${m.replace("/:path*", "(/.*)?")}$`).test(path));
    expect(covered("/login")).toBe(false);
    expect(covered("/auth/github")).toBe(false);
    expect(covered("/auth/github/callback")).toBe(false);
    expect(covered("/dashboard")).toBe(true);
    expect(covered("/api/todos/reorder")).toBe(true);
  });
});

describe("사용자별 데이터 격리", () => {
  async function seedAlice(alice: string) {
    const goal = await ok<Goal>(goalsRoute.POST(req(alice, "POST", { title: "A 목표", year: 2026 })), 201);
    const plan = await ok<WeeklyPlan>(plansRoute.POST(req(alice, "POST", { title: "A 계획", weekStart: "2026-12-14", goalId: goal.id })), 201);
    const t1 = await ok<Todo>(todosRoute.POST(req(alice, "POST", { title: "A1", date: "2026-12-14", weeklyPlanId: plan.id })), 201);
    const t2 = await ok<Todo>(todosRoute.POST(req(alice, "POST", { title: "A2", date: "2026-12-14" })), 201);
    return { goal, plan, t1, t2 };
  }

  it("새 문서에는 만든 사용자의 userId가 저장된다", async () => {
    const alice = await login(1, "alice");
    await seedAlice(alice);
    const db = await getDb();
    const aliceId = (await db.collection("users").findOne({ username: "alice" }))!._id;
    for (const c of ["todos", "weeklyPlans", "goals"]) {
      const docs = await db.collection(c).find().toArray();
      expect(docs.length, c).toBeGreaterThan(0);
      for (const d of docs) expect(d.userId, c).toEqual(aliceId);
    }
  });

  it("B는 A의 할 일을 볼 수도, 바꾸거나 지울 수도 없고 A의 데이터는 그대로다", async () => {
    const alice = await login(1, "alice");
    const bob = await login(2, "bob");
    const { plan, t1, t2 } = await seedAlice(alice);
    const before = await ok<TodoWithNames[]>(todosRoute.GET(req(alice, "GET", undefined, `${BASE}/api/todos`)));

    // 목록·필터 어디에도 나오지 않는다
    for (const q of ["", "?date=2026-12-14", `?weeklyPlanId=${plan.id}`, "?status=todo", "?weeklyPlanId=none"]) {
      expect(await ok(todosRoute.GET(req(bob, "GET", undefined, `${BASE}/api/todos${q}`))), q).toEqual([]);
    }
    expect((await todoItem.PATCH(req(bob, "PATCH", { title: "해킹", status: "done" }), ctx(t1.id))).status).toBe(404);
    expect((await todoItem.DELETE(req(bob, "DELETE"), ctx(t1.id))).status).toBe(404);
    expect((await reorderRoute.PATCH(req(bob, "PATCH", { ids: [t2.id, t1.id] }))).status).toBe(400);

    // B의 할 일과 섞어서 reorder해도 거부되고 아무 order도 바뀌지 않는다
    const bobTodo = await ok<Todo>(todosRoute.POST(req(bob, "POST", { title: "B1", date: "2026-12-14" })), 201);
    expect((await reorderRoute.PATCH(req(bob, "PATCH", { ids: [bobTodo.id, t1.id] }))).status).toBe(400);

    expect(await ok(todosRoute.GET(req(alice, "GET", undefined, `${BASE}/api/todos`)))).toEqual(before);
  });

  it("B는 A의 주간 계획·1년 목표를 조회·수정·삭제할 수 없다", async () => {
    const alice = await login(1, "alice");
    const bob = await login(2, "bob");
    const { goal, plan } = await seedAlice(alice);

    expect(await ok(plansRoute.GET(req(bob)))).toEqual([]);
    expect(await ok(goalsRoute.GET(req(bob)))).toEqual([]);
    expect((await planItem.PATCH(req(bob, "PATCH", { title: "해킹" }), ctx(plan.id))).status).toBe(404);
    expect((await planItem.DELETE(req(bob, "DELETE"), ctx(plan.id))).status).toBe(404);
    expect((await goalItem.PATCH(req(bob, "PATCH", { title: "해킹" }), ctx(goal.id))).status).toBe(404);
    expect((await goalItem.DELETE(req(bob, "DELETE"), ctx(goal.id))).status).toBe(404);

    const plans = await ok<WeeklyPlan[]>(plansRoute.GET(req(alice)));
    expect(plans).toMatchObject([{ id: plan.id, title: "A 계획", goalId: goal.id, total: 1 }]);
    expect(await ok(goalsRoute.GET(req(alice)))).toMatchObject([{ id: goal.id, title: "A 목표", planCount: 1 }]);
  });

  it("B는 A의 주간 계획·목표에 자기 데이터를 연결할 수 없다", async () => {
    const alice = await login(1, "alice");
    const bob = await login(2, "bob");
    const { goal, plan } = await seedAlice(alice);

    expect((await todosRoute.POST(req(bob, "POST", { title: "B", date: "2026-12-14", weeklyPlanId: plan.id }))).status).toBe(400);
    const bobTodo = await ok<Todo>(todosRoute.POST(req(bob, "POST", { title: "B", date: "2026-12-14" })), 201);
    expect((await todoItem.PATCH(req(bob, "PATCH", { weeklyPlanId: plan.id }), ctx(bobTodo.id))).status).toBe(400);
    expect((await plansRoute.POST(req(bob, "POST", { title: "B", weekStart: "2026-12-14", goalId: goal.id }))).status).toBe(400);

    // A의 진행률은 B 때문에 바뀌지 않는다
    expect(await ok(plansRoute.GET(req(alice)))).toMatchObject([{ id: plan.id, total: 1, done: 0 }]);
  });

  it("각자 자기 데이터만 본다", async () => {
    const alice = await login(1, "alice");
    const bob = await login(2, "bob");
    await seedAlice(alice);
    await ok(todosRoute.POST(req(bob, "POST", { title: "B만", date: "2026-12-14" })), 201);
    const titles = async (c: string) =>
      (await ok<TodoWithNames[]>(todosRoute.GET(req(c, "GET", undefined, `${BASE}/api/todos`)))).map((t) => t.title);
    expect(await titles(alice)).toEqual(["A1", "A2"]);
    expect(await titles(bob)).toEqual(["B만"]);
  });
});
