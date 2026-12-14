import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as githubStart from "@/app/auth/github/route";
import * as githubCallback from "@/app/auth/github/callback/route";
import { getDb } from "@/lib/mongodb";
import { setupTestDb } from "./testDb";

setupTestDb();

const BASE = "http://localhost:3001";
const GH_USER = { id: 4242, login: "octo-user", avatar_url: "https://avatars.githubusercontent.com/u/4242?v=4" };

/** GitHub 토큰 교환·사용자 조회 응답을 흉내 낸다. 그 밖의 URL이 불리면 테스트 실패. */
function stubGithub(opts: { token?: object; tokenStatus?: number; user?: object; userStatus?: number } = {}) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://github.com/login/oauth/access_token") {
      return Response.json(opts.token ?? { access_token: "gho_test", token_type: "bearer" }, {
        status: opts.tokenStatus ?? 200,
      });
    }
    if (url === "https://api.github.com/user") {
      return Response.json(opts.user ?? GH_USER, { status: opts.userStatus ?? 200 });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const callback = (query: string, stateCookie?: string) =>
  githubCallback.GET(
    new Request(`${BASE}/auth/github/callback?${query}`, {
      headers: stateCookie ? { cookie: `gh_oauth_state=${stateCookie}` } : {},
    }),
  );

/** Set-Cookie 헤더들을 이름 → 원문으로 */
function setCookies(res: Response): Map<string, string> {
  return new Map(res.headers.getSetCookie().map((c) => [c.slice(0, c.indexOf("=")), c]));
}

async function counts() {
  const db = await getDb();
  return { users: await db.collection("users").countDocuments(), sessions: await db.collection("sessions").countDocuments() };
}

beforeEach(() => {
  process.env.GITHUB_CLIENT_ID = "test-client-id";
  process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /auth/github", () => {
  it("GitHub 인가 페이지로 보내고 같은 state를 httpOnly 쿠키에 둔다", async () => {
    const res = githubStart.GET(new Request(`${BASE}/auth/github`));
    expect([302, 307]).toContain(res.status);
    const location = new URL(res.headers.get("location")!);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("test-client-id");
    expect(location.searchParams.get("redirect_uri")).toBe(`${BASE}/auth/github/callback`);
    expect(location.searchParams.get("scope")).toBe("read:user");
    const state = location.searchParams.get("state");
    expect(state).toMatch(/^[\w-]{16,}$/);

    const cookie = setCookies(res).get("gh_oauth_state")!;
    expect(cookie).toContain(`gh_oauth_state=${state}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/auth\/github/);
    // 비밀값은 URL에 실리지 않는다
    expect(res.headers.get("location")).not.toContain("test-client-secret");
  });

  it("요청마다 state가 다르다", () => {
    const s = () => new URL(githubStart.GET(new Request(`${BASE}/auth/github`)).headers.get("location")!).searchParams.get("state");
    expect(s()).not.toBe(s());
  });

  it("CLIENT_ID나 CLIENT_SECRET이 없으면 /login?error=config", () => {
    delete process.env.GITHUB_CLIENT_SECRET;
    const res = githubStart.GET(new Request(`${BASE}/auth/github`));
    expect(res.headers.get("location")).toBe(`${BASE}/login?error=config`);
    delete process.env.GITHUB_CLIENT_ID;
    process.env.GITHUB_CLIENT_SECRET = "x";
    expect(githubStart.GET(new Request(`${BASE}/auth/github`)).headers.get("location")).toBe(`${BASE}/login?error=config`);
  });
});

describe("GET /auth/github/callback", () => {
  it("state가 없거나 쿠키와 다르면 /login?error=state, 사용자·세션 없음, GitHub 호출 없음", async () => {
    const fetchMock = stubGithub();
    for (const res of [
      await callback("code=abc&state=s1", "s2"),
      await callback("code=abc&state=s1"),
      await callback("code=abc", "s1"),
      await callback("state=s1", "s1"),
    ]) {
      expect(res.headers.get("location")).toBe(`${BASE}/login?error=state`);
      expect(setCookies(res).has("todo_session")).toBe(false);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await counts()).toEqual({ users: 0, sessions: 0 });
  });

  it("성공하면 username·avatar_url 저장, 해시된 세션, httpOnly·SameSite=Lax 쿠키, /dashboard로", async () => {
    const fetchMock = stubGithub();
    const res = await callback("code=good-code&state=st8", "st8");
    expect(res.headers.get("location")).toBe(`${BASE}/dashboard`);

    // 토큰 교환에 비밀값과 code, 같은 redirect_uri를 보냈다
    const init = fetchMock.mock.calls[0][1]!;
    expect(JSON.parse(init.body as string)).toEqual({
      client_id: "test-client-id",
      client_secret: "test-client-secret",
      code: "good-code",
      redirect_uri: `${BASE}/auth/github/callback`,
    });

    const db = await getDb();
    const users = await db.collection("users").find().toArray();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ githubId: 4242, username: "octo-user", avatarUrl: GH_USER.avatar_url });

    const cookies = setCookies(res);
    const session = cookies.get("todo_session")!;
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(session).toMatch(/Path=\//);
    const token = session.slice("todo_session=".length, session.indexOf(";"));
    expect(token.length).toBeGreaterThanOrEqual(32);

    const sessions = await db.collection("sessions").find().toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].userId).toEqual(users[0]._id);
    expect(sessions[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(sessions[0])).not.toContain(token); // 원문은 저장하지 않는다
    expect(sessions[0].expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 24 * 3600 * 1000);

    // state 쿠키는 지운다
    expect(cookies.get("gh_oauth_state")).toMatch(/Max-Age=0/i);
  });

  it("같은 GitHub 사용자가 다시 로그인하면 문서는 하나, username·avatar_url은 갱신", async () => {
    stubGithub();
    await callback("code=c1&state=a", "a");
    stubGithub({ user: { ...GH_USER, login: "renamed", avatar_url: "https://avatars.githubusercontent.com/u/4242?v=5" } });
    await callback("code=c2&state=b", "b");
    const users = await (await getDb()).collection("users").find().toArray();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ githubId: 4242, username: "renamed", avatarUrl: "https://avatars.githubusercontent.com/u/4242?v=5" });
    expect((await counts()).sessions).toBe(2); // 다른 브라우저(쿠키 없음)라 둘 다 남는다
  });

  it("같은 브라우저에서 다시 로그인하면 이전 세션 문서는 지워진다", async () => {
    stubGithub();
    const first = await callback("code=c1&state=a", "a");
    const oldToken = setCookies(first).get("todo_session")!.split(";")[0];
    stubGithub();
    const again = await githubCallback.GET(
      new Request(`${BASE}/auth/github/callback?code=c2&state=b`, { headers: { cookie: `gh_oauth_state=b; ${oldToken}` } }),
    );
    expect(again.headers.get("location")).toBe(`${BASE}/dashboard`);
    expect((await counts()).sessions).toBe(1);
  });

  it("토큰 교환이 실패하면(잘못된 code) 세션 없이 /login?error=github", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubGithub({ token: { error: "bad_verification_code" } });
    const res = await callback("code=bad&state=s", "s");
    expect(res.headers.get("location")).toBe(`${BASE}/login?error=github`);
    expect(setCookies(res).has("todo_session")).toBe(false);
    expect(await counts()).toEqual({ users: 0, sessions: 0 });
  });

  it("사용자 조회가 실패하면 세션 없이 /login?error=github", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubGithub({ userStatus: 401, user: { message: "Bad credentials" } });
    const res = await callback("code=x&state=s", "s");
    expect(res.headers.get("location")).toBe(`${BASE}/login?error=github`);
    expect(await counts()).toEqual({ users: 0, sessions: 0 });
  });

  it("GitHub에서 취소(error=access_denied)하면 /login?error=denied", async () => {
    const fetchMock = stubGithub();
    const res = await callback("error=access_denied&state=s", "s");
    expect(res.headers.get("location")).toBe(`${BASE}/login?error=denied`);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
