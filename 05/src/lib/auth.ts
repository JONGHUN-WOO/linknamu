import { createHash, randomBytes } from "node:crypto";
import type { ObjectId } from "mongodb";
import { ApiError } from "./api";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "./authCookies";
import type { GithubUser } from "./github";
import { getDb } from "./mongodb";

type UserDoc = {
  githubId: number;
  username: string;
  avatarUrl: string;
  createdAt: Date;
  updatedAt: Date;
};

/** DB에는 토큰 원문이 아니라 해시만 둔다. DB가 새도 세션을 가로챌 수 없게. */
type SessionDoc = {
  tokenHash: string;
  userId: ObjectId;
  createdAt: Date;
  expiresAt: Date;
};

type SessionUser = { id: ObjectId; username: string; avatarUrl: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function collections() {
  const db = await getDb();
  return { users: db.collection<UserDoc>("users"), sessions: db.collection<SessionDoc>("sessions") };
}

/** GitHub 사용자 id 기준으로 저장한다. 다시 로그인하면 username·avatar_url만 갱신된다. */
export async function upsertGithubUser(gh: GithubUser): Promise<ObjectId> {
  const { users } = await collections();
  const now = new Date();
  const doc = await users.findOneAndUpdate(
    { githubId: gh.id },
    {
      $set: { username: gh.login, avatarUrl: gh.avatar_url, updatedAt: now },
      $setOnInsert: { githubId: gh.id, createdAt: now },
    },
    { upsert: true, returnDocument: "after" },
  );
  return doc!._id;
}

/** 새 세션을 만들고 쿠키에 넣을 토큰 원문을 돌려준다. */
export async function createSession(userId: ObjectId): Promise<string> {
  const { sessions } = await collections();
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await sessions.insertOne({
    tokenHash: hashToken(token),
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MAX_AGE * 1000),
  });
  return token;
}

/** Cookie 헤더에서 이름에 맞는 값을 꺼낸다. 테스트에서 평범한 Request도 쓸 수 있게 직접 읽는다. */
export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const { users, sessions } = await collections();
  // TTL 삭제는 최대 1분가량 늦으므로 만료 시각도 직접 확인한다.
  const session = await sessions.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const user = await users.findOne({ _id: session.userId });
  return user ? { id: user._id, username: user.username, avatarUrl: user.avatarUrl } : null;
}

/** 로그인한 사용자. 없으면 401. */
export async function requireUser(req: Request): Promise<SessionUser> {
  const user = await getSessionUser(req);
  if (!user) throw new ApiError(401, "로그인이 필요합니다.");
  return user;
}

/** 요청의 세션을 DB에서 지운다. 쿠키 삭제는 호출한 쪽에서 응답에 한다. */
export async function deleteSession(req: Request): Promise<void> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return;
  const { sessions } = await collections();
  await sessions.deleteOne({ tokenHash: hashToken(token) });
}
