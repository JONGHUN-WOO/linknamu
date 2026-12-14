import { spawnSync } from "node:child_process";
import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { getDb } from "@/lib/mongodb";
import { migrateUserId } from "../../scripts/migrate-user-id.mjs";
import { setupTestDb } from "./testDb";

setupTestDb();

/** 로그인 도입 전 데이터: userId 없음 */
async function seedLegacy() {
  const db = await getDb();
  const goal = await db.collection("goals").insertOne({ title: "옛 목표", year: 2026, createdAt: new Date() });
  const plan = await db.collection("weeklyPlans").insertOne({
    title: "옛 계획", weekStart: "2026-12-14", weekEnd: "2026-12-20", goalId: goal.insertedId, createdAt: new Date(),
  });
  await db.collection("todos").insertMany([
    { title: "옛1", date: "2026-12-14", status: "todo", weeklyPlanId: plan.insertedId, order: 1, createdAt: new Date() },
    { title: "옛2", date: "2026-12-14", status: "done", weeklyPlanId: null, order: 2, createdAt: new Date() },
  ]);
}

async function addUser(username: string) {
  const { insertedId } = await (await getDb()).collection("users").insertOne({
    githubId: Math.floor(Math.random() * 1e9), username, avatarUrl: "https://example.com/a.png", createdAt: new Date(), updatedAt: new Date(),
  });
  return insertedId;
}

async function userIds(collection: string) {
  return (await (await getDb()).collection(collection).find().toArray()).map((d) => d.userId);
}

function runCli(...args: string[]) {
  return spawnSync(process.execPath, ["scripts/migrate-user-id.mjs", ...args], {
    env: { ...process.env, MONGODB_URL: "" },
    encoding: "utf8",
  });
}

describe("userId 마이그레이션 (scripts/migrate-user-id.mjs)", () => {
  it("userId 없는 todos·weeklyPlans·goals를 지정한 사용자에게 넘기고 건수를 돌려준다", async () => {
    await seedLegacy();
    const alice = await addUser("Alice");
    const { userId, counts } = await migrateUserId(await getDb(), "alice"); // 대소문자 무시
    expect(userId).toEqual(alice);
    expect(counts).toEqual({ todos: 2, weeklyPlans: 1, goals: 1 });
    for (const c of ["todos", "weeklyPlans", "goals"]) expect(await userIds(c), c).toEqual((await userIds(c)).map(() => alice));
  });

  it("--dry-run은 건수만 세고 아무것도 바꾸지 않는다", async () => {
    await seedLegacy();
    await addUser("alice");
    const { counts } = await migrateUserId(await getDb(), "alice", { dryRun: true });
    expect(counts).toEqual({ todos: 2, weeklyPlans: 1, goals: 1 });
    for (const c of ["todos", "weeklyPlans", "goals"]) {
      expect((await userIds(c)).every((v) => v === undefined), c).toBe(true);
    }
  });

  it("이미 userId가 있는 문서는 그대로 두고, 두 번째 실행은 0건", async () => {
    await seedLegacy();
    const alice = await addUser("alice");
    const bobTodo = { _id: new ObjectId(), userId: new ObjectId(), title: "밥", date: "2026-12-14", status: "todo", weeklyPlanId: null, order: 3 };
    await (await getDb()).collection("todos").insertOne(bobTodo);

    expect((await migrateUserId(await getDb(), "alice")).counts).toEqual({ todos: 2, weeklyPlans: 1, goals: 1 });
    expect((await migrateUserId(await getDb(), "alice")).counts).toEqual({ todos: 0, weeklyPlans: 0, goals: 0 });
    const after = await (await getDb()).collection("todos").findOne({ _id: bobTodo._id });
    expect(after!.userId).toEqual(bobTodo.userId);
    expect(after!.userId).not.toEqual(alice);
  });

  it("없는 username이면 아무것도 바꾸지 않고 오류", async () => {
    await seedLegacy();
    await expect(migrateUserId(await getDb(), "nobody")).rejects.toThrow(/찾을 수 없습니다/);
    expect((await userIds("todos")).every((v) => v === undefined)).toBe(true);
  });

  it("CLI: 성공하면 종료 코드 0과 컬렉션별 건수, 없는 사용자·인자 없음은 0이 아닌 종료 코드", async () => {
    await seedLegacy();
    await addUser("alice");

    const dry = runCli("alice", "--dry-run");
    expect(dry.status, dry.stderr).toBe(0);
    expect(dry.stdout).toContain("[dry-run]");
    expect(dry.stdout).toMatch(/todos: 2건 옮길 예정/);
    expect((await userIds("todos")).every((v) => v === undefined)).toBe(true);

    const real = runCli("alice");
    expect(real.status, real.stderr).toBe(0);
    expect(real.stdout).toMatch(/todos: 2건 옮김/);
    expect(real.stdout).toMatch(/weeklyPlans: 1건 옮김/);
    expect(real.stdout).toMatch(/goals: 1건 옮김/);

    const missing = runCli("nobody");
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toMatch(/찾을 수 없습니다/);
    expect(runCli().status).not.toBe(0);
  }, 60_000); // 프로세스 4개가 각자 Atlas에 새로 연결한다
});

describe("인덱스", () => {
  it("userId 인덱스, users.githubId 유니크, sessions TTL이 만들어진다", async () => {
    const db = await getDb();
    const keys = async (c: string) => (await db.collection(c).indexes()).map((i) => ({ key: i.key, unique: i.unique, ttl: i.expireAfterSeconds }));
    expect(await keys("todos")).toContainEqual(expect.objectContaining({ key: { userId: 1, date: 1 } }));
    expect(await keys("weeklyPlans")).toContainEqual(expect.objectContaining({ key: { userId: 1 } }));
    expect(await keys("goals")).toContainEqual(expect.objectContaining({ key: { userId: 1 } }));
    expect(await keys("users")).toContainEqual(expect.objectContaining({ key: { githubId: 1 }, unique: true }));
    expect(await keys("sessions")).toContainEqual(expect.objectContaining({ key: { tokenHash: 1 }, unique: true }));
    expect(await keys("sessions")).toContainEqual(expect.objectContaining({ key: { expiresAt: 1 }, ttl: 0 }));
  });
});
