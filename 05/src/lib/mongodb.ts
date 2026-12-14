import { MongoClient, ObjectId, type Db } from "mongodb";

// 개발 모드에서는 코드가 바뀔 때마다 모듈이 다시 실행되므로,
// 전역 변수에 연결을 보관해 연결이 계속 늘어나지 않게 한다.
const globalForMongo = globalThis as unknown as {
  _todoMongoClient?: Promise<MongoClient>;
  _todoIndexes?: Promise<void>;
};

function getClient(): Promise<MongoClient> {
  // 링크나무 프로젝트와 같은 이름(MONGODB_URL)도 받는다.
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
  if (!uri) throw new Error("MONGODB_URI(또는 MONGODB_URL) 환경변수가 설정되지 않았습니다 (.env.local 확인).");

  if (!globalForMongo._todoMongoClient) {
    globalForMongo._todoMongoClient = new MongoClient(uri).connect().catch((err) => {
      // 연결에 실패하면 다음 요청에서 다시 시도할 수 있게 비워 둔다.
      globalForMongo._todoMongoClient = undefined;
      throw err;
    });
  }
  return globalForMongo._todoMongoClient;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("todos").createIndex({ date: 1, status: 1, order: 1 }),
    db.collection("todos").createIndex({ weeklyPlanId: 1 }),
    db.collection("weeklyPlans").createIndex({ goalId: 1 }),
    db.collection("weeklyPlans").createIndex({ weekStart: 1 }),
    // 로그인 이후: 모든 조회는 사용자 범위(userId)로 좁혀진다.
    db.collection("todos").createIndex({ userId: 1, date: 1 }),
    db.collection("weeklyPlans").createIndex({ userId: 1 }),
    db.collection("goals").createIndex({ userId: 1 }),
    db.collection("users").createIndex({ githubId: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
    // 만료된 세션은 MongoDB가 알아서 지운다 (TTL).
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || "todo_app");
  if (!globalForMongo._todoIndexes) {
    globalForMongo._todoIndexes = ensureIndexes(db).catch((err) => {
      globalForMongo._todoIndexes = undefined;
      throw err;
    });
  }
  await globalForMongo._todoIndexes;
  return db;
}

/** 테스트용: 연결을 닫고 싱글턴을 비운다 */
export async function closeDb(): Promise<void> {
  const p = globalForMongo._todoMongoClient;
  globalForMongo._todoMongoClient = undefined;
  globalForMongo._todoIndexes = undefined;
  if (p) await (await p).close();
}

/** 올바른 ObjectId 문자열이면 ObjectId, 아니면 null */
export function toObjectId(id: string): ObjectId | null {
  return /^[0-9a-f]{24}$/i.test(id) ? new ObjectId(id) : null;
}
