import type { ObjectId, WithId } from "mongodb";
import { ApiError } from "../api";
import { getDb, toObjectId } from "../mongodb";
import type { Status, Todo, TodoWithNames } from "../schemas";

export type TodoDoc = {
  userId: ObjectId; // 소유자 (users._id)
  title: string;
  date: string;
  status: Status;
  weeklyPlanId: ObjectId | null;
  order: number;
  createdAt: Date;
};

async function todos() {
  return (await getDb()).collection<TodoDoc>("todos");
}

export function serializeTodo(doc: WithId<TodoDoc>): Todo {
  return {
    id: doc._id.toHexString(),
    title: doc.title,
    date: doc.date,
    status: doc.status,
    weeklyPlanId: doc.weeklyPlanId ? doc.weeklyPlanId.toHexString() : null,
    order: doc.order,
  };
}

/** 연결할 주간 계획 id를 확인한다. null이면 연결 해제. 다른 사용자의 계획은 없는 것으로 본다. */
async function resolveWeeklyPlanId(userId: ObjectId, id: string | null): Promise<ObjectId | null> {
  if (id === null) return null;
  const oid = toObjectId(id);
  const db = await getDb();
  if (!oid || !(await db.collection("weeklyPlans").countDocuments({ _id: oid, userId }, { limit: 1 }))) {
    throw new ApiError(400, "연결하려는 주간 계획이 없습니다.");
  }
  return oid;
}

function requireId(id: string): ObjectId {
  const oid = toObjectId(id);
  if (!oid) throw new ApiError(400, "잘못된 id 형식입니다.");
  return oid;
}

/** weeklyPlanId: ObjectId 문자열 또는 "none"(연결 없음) */
export type TodoFilter = { date?: string; weeklyPlanId?: string; status?: Status };

/** 할 일 목록 + 연결된 주간 계획 이름, 그 계획이 연결된 1년 목표 이름 */
export async function listTodos(userId: ObjectId, filter: TodoFilter): Promise<TodoWithNames[]> {
  const query: Record<string, unknown> = { userId };
  if (filter.date) query.date = filter.date;
  if (filter.status) query.status = filter.status;
  // "none" = 주간 계획에 연결되지 않은 할 일
  if (filter.weeklyPlanId === "none") query.weeklyPlanId = null;
  else if (filter.weeklyPlanId) query.weeklyPlanId = requireId(filter.weeklyPlanId);
  const rows = await (await todos())
    .aggregate<WithId<TodoDoc> & { plan: { title: string }[]; goal: { title: string }[] }>([
      { $match: query },
      { $sort: { date: 1, order: 1, _id: 1 } },
      {
        $lookup: {
          from: "weeklyPlans",
          localField: "weeklyPlanId",
          foreignField: "_id",
          as: "plan",
          // 연결은 resolveWeeklyPlanId가 소유자를 확인하지만, 조회에서도 한 번 더 좁힌다.
          pipeline: [{ $match: { userId } }, { $project: { title: 1, goalId: 1 } }],
        },
      },
      {
        $lookup: {
          from: "goals",
          localField: "plan.goalId",
          foreignField: "_id",
          as: "goal",
          pipeline: [{ $match: { userId } }, { $project: { title: 1 } }],
        },
      },
    ])
    .toArray();
  return rows.map((r) => ({
    ...serializeTodo(r),
    weeklyPlanTitle: r.plan[0]?.title ?? null,
    goalTitle: r.goal[0]?.title ?? null,
  }));
}

export async function createTodo(
  userId: ObjectId,
  input: {
  title: string;
  date: string;
    weeklyPlanId?: string | null;
  },
): Promise<Todo> {
  const doc: TodoDoc = {
    userId,
    title: input.title,
    date: input.date,
    status: "todo", // 새 할 일은 항상 todo로 시작
    weeklyPlanId: await resolveWeeklyPlanId(userId, input.weeklyPlanId ?? null),
    order: Date.now(), // 컬럼 맨 아래에 붙는다
    createdAt: new Date(),
  };
  const { insertedId } = await (await todos()).insertOne(doc);
  return serializeTodo({ _id: insertedId, ...doc });
}

export async function updateTodo(
  userId: ObjectId,
  id: string,
  input: { title?: string; date?: string; status?: Status; weeklyPlanId?: string | null },
): Promise<Todo> {
  const oid = requireId(id);
  const set: Partial<TodoDoc> = {};
  if (input.title !== undefined) set.title = input.title;
  if (input.date !== undefined) set.date = input.date;
  if (input.status !== undefined) {
    set.status = input.status;
    set.order = Date.now(); // 다른 컬럼으로 옮기면 그 컬럼 맨 아래로
  }
  if (input.weeklyPlanId !== undefined) set.weeklyPlanId = await resolveWeeklyPlanId(userId, input.weeklyPlanId);

  const doc = await (await todos()).findOneAndUpdate({ _id: oid, userId }, { $set: set }, { returnDocument: "after" });
  if (!doc) throw new ApiError(404, "할 일을 찾을 수 없습니다.");
  return serializeTodo(doc);
}

/**
 * 같은 날짜·같은 상태의 할 일들을 ids 순서대로 order 0,1,2...로 저장한다.
 * 검증을 모두 통과한 뒤에만 쓰므로, 400이면 아무것도 바뀌지 않는다.
 */
export async function reorderTodos(userId: ObjectId, ids: string[]): Promise<Todo[]> {
  const oids = ids.map(requireId);
  const col = await todos();
  const docs = await col.find({ _id: { $in: oids }, userId }).toArray();
  if (docs.length !== oids.length) throw new ApiError(400, "존재하지 않는 할 일이 들어 있습니다.");
  const { date, status } = docs[0];
  if (docs.some((d) => d.date !== date || d.status !== status)) {
    throw new ApiError(400, "같은 날짜·같은 상태의 할 일끼리만 순서를 바꿀 수 있습니다.");
  }
  await col.bulkWrite(
    oids.map((_id, order) => ({ updateOne: { filter: { _id, userId }, update: { $set: { order } } } })),
    { ordered: true },
  );
  const byId = new Map(docs.map((d) => [d._id.toHexString(), d]));
  return ids.map((id, order) => serializeTodo({ ...byId.get(id)!, order }));
}

export async function deleteTodo(userId: ObjectId, id: string): Promise<void> {
  const { deletedCount } = await (await todos()).deleteOne({ _id: requireId(id), userId });
  if (!deletedCount) throw new ApiError(404, "할 일을 찾을 수 없습니다.");
}
