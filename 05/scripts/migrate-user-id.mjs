// 로그인 도입 전에 만든 할 일·주간 계획·1년 목표(userId 없음)를 한 GitHub 사용자에게 넘긴다.
//
//   npm run migrate:user-id -- <github-username>            실제로 바꾼다
//   npm run migrate:user-id -- <github-username> --dry-run  건수만 본다
//
// 그 사용자가 이 앱에 GitHub로 한 번 로그인해서 users에 있어야 한다.
// 이미 userId가 있는 문서는 건드리지 않으므로 여러 번 실행해도 안전하다.
import { MongoClient } from "mongodb";
import { pathToFileURL } from "node:url";

const COLLECTIONS = ["todos", "weeklyPlans", "goals"];

/**
 * @param {import("mongodb").Db} db
 * @param {string} username GitHub username (대소문자 무시)
 * @param {{ dryRun?: boolean }} [options]
 * @returns {Promise<{ userId: import("mongodb").ObjectId, counts: Record<string, number> }>}
 */
export async function migrateUserId(db, username, { dryRun = false } = {}) {
  const user = await db
    .collection("users")
    .findOne({ username }, { collation: { locale: "en", strength: 2 } });
  if (!user) {
    throw new Error(`GitHub 사용자 "${username}"를 찾을 수 없습니다. 먼저 그 계정으로 앱에 한 번 로그인하세요.`);
  }
  const orphan = { userId: null }; // 필드가 없거나 null인 문서
  /** @type {Record<string, number>} */
  const counts = {};
  for (const name of COLLECTIONS) {
    const col = db.collection(name);
    counts[name] = dryRun
      ? await col.countDocuments(orphan)
      : (await col.updateMany(orphan, { $set: { userId: user._id } })).modifiedCount;
  }
  return { userId: user._id, counts };
}

async function main(argv) {
  const dryRun = argv.includes("--dry-run");
  const username = argv.find((a) => !a.startsWith("--"));
  if (!username) {
    console.error("사용법: npm run migrate:user-id -- <github-username> [--dry-run]");
    return 1;
  }
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
  if (!uri) {
    console.error("MONGODB_URI(또는 MONGODB_URL)가 없습니다. .env.local을 확인하세요.");
    return 1;
  }
  const client = new MongoClient(uri);
  try {
    const db = client.db(process.env.MONGODB_DB || "todo_app");
    const { userId, counts } = await migrateUserId(db, username, { dryRun });
    console.log(`${dryRun ? "[dry-run] " : ""}DB ${db.databaseName}, 사용자 ${username} (${userId})`);
    for (const [name, n] of Object.entries(counts)) {
      console.log(`  ${name}: ${n}건 ${dryRun ? "옮길 예정" : "옮김"}`);
    }
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    return 1;
  } finally {
    await client.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
