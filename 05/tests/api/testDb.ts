import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoNetworkError } from "mongodb";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { closeDb, getDb } from "@/lib/mongodb";

const COLLECTIONS = ["todos", "weeklyPlans", "goals", "users", "sessions"];

/**
 * 테스트 파일마다 따로 DB를 쓴다. 기본은 메모리 MongoDB, 이 PC처럼 mongod를 띄울 수 없으면
 * (VC++ 런타임 없음 등) TEST_MONGODB_URI로 실제 클러스터를 쓴다. 실행마다 DB 이름이 달라서
 * (todo_test_<pid>) E2E 서버나 다른 테스트 실행과 섞이지 않고, 끝나면 지운다.
 */
export function setupTestDb(): void {
  let mongod: MongoMemoryServer | undefined;

  beforeAll(async () => {
    if (process.env.TEST_MONGODB_URI) {
      process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
    } else {
      mongod = await MongoMemoryServer.create();
      process.env.MONGODB_URI = mongod.getUri();
    }
    process.env.MONGODB_DB = `todo_test_${process.pid}`;
  });

  afterAll(async () => {
    await (await getDb()).dropDatabase();
    await closeDb();
    await mongod?.stop();
  });

  beforeEach(clearCollections);
}

/**
 * 테스트 사이에 모든 컬렉션을 비운다.
 * 이 네트워크에서는 Atlas 연결이 가끔 ECONNRESET으로 끊긴다. 앱의 단건 쓰기·읽기는 드라이버가
 * 한 번 자동 재시도해서 버티지만, deleteMany는 재시도 대상이 아니라 정리 단계가 그대로 실패했다
 * (다음 테스트의 실패로 보고됨). 드라이버와 같은 규칙으로 네트워크 오류일 때만 한 번 더 시도한다.
 */
async function clearCollections(): Promise<void> {
  const db = await getDb();
  const clear = () => Promise.all(COLLECTIONS.map((c) => db.collection(c).deleteMany({})));
  try {
    await clear();
  } catch (err) {
    if (!(err instanceof MongoNetworkError)) throw err;
    console.warn(`[testDb] 정리 중 연결이 끊겨 한 번 다시 시도합니다: ${err.message}`);
    await clear();
  }
}
