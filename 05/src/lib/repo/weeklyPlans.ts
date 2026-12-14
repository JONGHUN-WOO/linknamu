import type { ObjectId } from "mongodb";
import { ApiError } from "../api";
import { weekEndOf, weekStartOf } from "../dates";
import { getDb, toObjectId } from "../mongodb";
import { calcProgress } from "../progress";
import type { WeeklyPlan } from "../schemas";

export type WeeklyPlanDoc = {
  userId: ObjectId; // 소유자 (users._id)
  title: string;
  weekStart: string;
  weekEnd: string;
  goalId: ObjectId | null;
  createdAt: Date;
};

async function plans() {
  return (await getDb()).collection<WeeklyPlanDoc>("weeklyPlans");
}

function requireId(id: string): ObjectId {
  const oid = toObjectId(id);
  if (!oid) throw new ApiError(400, "잘못된 id 형식입니다.");
  return oid;
}

/** 다른 사용자의 목표는 없는 것으로 본다. */
async function resolveGoalId(userId: ObjectId, id: string | null): Promise<ObjectId | null> {
  if (id === null) return null;
  const oid = toObjectId(id);
  const db = await getDb();
  if (!oid || !(await db.collection("goals").countDocuments({ _id: oid, userId }, { limit: 1 }))) {
    throw new ApiError(400, "연결하려는 1년 목표가 없습니다.");
  }
  return oid;
}

/**
 * 진행률은 저장하지 않고 조회할 때마다 연결된 할 일을 세어 계산한다.
 * 그래서 할 일이 어떤 경로로 바뀌어도 값이 어긋나지 않는다.
 */
async function aggregatePlans(match: { userId: ObjectId; _id?: ObjectId }): Promise<WeeklyPlan[]> {
  const rows = await (await plans())
    .aggregate<{
      _id: ObjectId;
      title: string;
      weekStart: string;
      weekEnd: string;
      goalId: ObjectId | null;
      total: number;
      done: number;
    }>([
      { $match: match },
      {
        $lookup: {
          from: "todos",
          localField: "_id",
          foreignField: "weeklyPlanId",
          as: "todos",
          pipeline: [{ $match: { userId: match.userId } }, { $project: { status: 1 } }],
        },
      },
      {
        $project: {
          title: 1,
          weekStart: 1,
          weekEnd: 1,
          goalId: 1,
          total: { $size: "$todos" },
          done: {
            $size: { $filter: { input: "$todos", cond: { $eq: ["$$this.status", "done"] } } },
          },
        },
      },
      { $sort: { weekStart: -1, _id: -1 } },
    ])
    .toArray();

  return rows.map((r) => ({
    id: r._id.toHexString(),
    title: r.title,
    weekStart: r.weekStart,
    weekEnd: r.weekEnd,
    goalId: r.goalId ? r.goalId.toHexString() : null,
    total: r.total,
    done: r.done,
    progress: calcProgress(r.done, r.total),
  }));
}

export function listWeeklyPlans(userId: ObjectId): Promise<WeeklyPlan[]> {
  return aggregatePlans({ userId });
}

async function getWeeklyPlan(userId: ObjectId, oid: ObjectId): Promise<WeeklyPlan> {
  const [plan] = await aggregatePlans({ userId, _id: oid });
  if (!plan) throw new ApiError(404, "주간 계획을 찾을 수 없습니다.");
  return plan;
}

export async function createWeeklyPlan(
  userId: ObjectId,
  input: { title: string; weekStart: string; goalId?: string | null },
): Promise<WeeklyPlan> {
  const doc: WeeklyPlanDoc = {
    userId,
    title: input.title,
    weekStart: weekStartOf(input.weekStart),
    weekEnd: weekEndOf(input.weekStart),
    goalId: await resolveGoalId(userId, input.goalId ?? null),
    createdAt: new Date(),
  };
  const { insertedId } = await (await plans()).insertOne(doc);
  return getWeeklyPlan(userId, insertedId);
}

export async function updateWeeklyPlan(
  userId: ObjectId,
  id: string,
  input: { title?: string; weekStart?: string; goalId?: string | null },
): Promise<WeeklyPlan> {
  const oid = requireId(id);
  const set: Partial<WeeklyPlanDoc> = {};
  if (input.title !== undefined) set.title = input.title;
  if (input.weekStart !== undefined) {
    set.weekStart = weekStartOf(input.weekStart);
    set.weekEnd = weekEndOf(input.weekStart);
  }
  if (input.goalId !== undefined) set.goalId = await resolveGoalId(userId, input.goalId);

  const { matchedCount } = await (await plans()).updateOne({ _id: oid, userId }, { $set: set });
  if (!matchedCount) throw new ApiError(404, "주간 계획을 찾을 수 없습니다.");
  return getWeeklyPlan(userId, oid);
}

/** 삭제 시 연결된 할 일은 지우지 않고 연결만 해제한다. */
export async function deleteWeeklyPlan(userId: ObjectId, id: string): Promise<void> {
  const oid = requireId(id);
  const db = await getDb();
  const { deletedCount } = await db.collection("weeklyPlans").deleteOne({ _id: oid, userId });
  if (!deletedCount) throw new ApiError(404, "주간 계획을 찾을 수 없습니다.");
  await db.collection("todos").updateMany({ weeklyPlanId: oid, userId }, { $set: { weeklyPlanId: null } });
}
