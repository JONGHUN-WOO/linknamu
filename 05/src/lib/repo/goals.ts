import type { ObjectId, WithId } from "mongodb";
import { ApiError } from "../api";
import { getDb, toObjectId } from "../mongodb";
import { calcAverageProgress } from "../progress";
import type { Goal, GoalWithProgress } from "../schemas";
import { listWeeklyPlans } from "./weeklyPlans";

export type GoalDoc = { userId: ObjectId; title: string; year: number; createdAt: Date };

async function goals() {
  return (await getDb()).collection<GoalDoc>("goals");
}

function serializeGoal(doc: WithId<GoalDoc>): Goal {
  return { id: doc._id.toHexString(), title: doc.title, year: doc.year };
}

function requireId(id: string): ObjectId {
  const oid = toObjectId(id);
  if (!oid) throw new ApiError(400, "잘못된 id 형식입니다.");
  return oid;
}

/** 목표 목록 + 진행률. 주간 계획 진행률도 조회 시점에 계산되므로 할 일 변경이 바로 반영된다. */
export async function listGoals(userId: ObjectId): Promise<GoalWithProgress[]> {
  const [docs, plans] = await Promise.all([
    (await goals()).find({ userId }).sort({ year: -1, _id: 1 }).toArray(),
    listWeeklyPlans(userId),
  ]);
  const progressByGoal = new Map<string, number[]>();
  for (const p of plans) {
    if (p.goalId) progressByGoal.set(p.goalId, [...(progressByGoal.get(p.goalId) ?? []), p.progress]);
  }
  return docs.map((doc) => {
    const goal = serializeGoal(doc);
    const progresses = progressByGoal.get(goal.id) ?? [];
    return { ...goal, planCount: progresses.length, progress: calcAverageProgress(progresses) };
  });
}

export async function createGoal(userId: ObjectId, input: { title: string; year: number }): Promise<Goal> {
  const doc: GoalDoc = { userId, ...input, createdAt: new Date() };
  const { insertedId } = await (await goals()).insertOne(doc);
  return serializeGoal({ _id: insertedId, ...doc });
}

export async function updateGoal(
  userId: ObjectId,
  id: string,
  input: { title?: string; year?: number },
): Promise<Goal> {
  const set: Partial<GoalDoc> = {};
  if (input.title !== undefined) set.title = input.title;
  if (input.year !== undefined) set.year = input.year;
  const doc = await (await goals()).findOneAndUpdate(
    { _id: requireId(id), userId },
    { $set: set },
    { returnDocument: "after" },
  );
  if (!doc) throw new ApiError(404, "1년 목표를 찾을 수 없습니다.");
  return serializeGoal(doc);
}

/** 삭제 시 연결된 주간 계획은 지우지 않고 연결만 해제한다. */
export async function deleteGoal(userId: ObjectId, id: string): Promise<void> {
  const oid = requireId(id);
  const db = await getDb();
  const { deletedCount } = await db.collection("goals").deleteOne({ _id: oid, userId });
  if (!deletedCount) throw new ApiError(404, "1년 목표를 찾을 수 없습니다.");
  await db.collection("weeklyPlans").updateMany({ goalId: oid, userId }, { $set: { goalId: null } });
}
