import { z } from "zod";

// GitHub OAuth (Authorization Code 흐름). 비밀값은 환경변수로만 읽는다.
// https://docs.github.com/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const USER_URL = "https://api.github.com/user";

type GithubConfig = { clientId: string; clientSecret: string };

/** 둘 중 하나라도 없으면 null (로그인 화면에 설정 안내를 띄운다). */
export function getGithubConfig(): GithubConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function callbackUrl(requestUrl: string): string {
  return new URL("/auth/github/callback", requestUrl).toString();
}

export function authorizeUrl(config: GithubConfig, redirectUri: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "read:user"); // 공개 프로필(username, avatar)만
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "true");
  return url.toString();
}

const tokenResponse = z.object({ access_token: z.string().min(1) });

export async function exchangeCode(config: GithubConfig, code: string, redirectUri: string): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
    cache: "no-store",
  });
  // GitHub는 code가 틀려도 200에 { error } 를 담아 보낸다.
  const data: unknown = await res.json().catch(() => null);
  const parsed = tokenResponse.safeParse(data);
  if (!res.ok || !parsed.success) {
    const reason = (data as { error?: string } | null)?.error ?? `HTTP ${res.status}`;
    throw new Error(`GitHub 토큰 교환 실패: ${reason}`);
  }
  return parsed.data.access_token;
}

const githubUser = z.object({ id: z.number().int(), login: z.string().min(1), avatar_url: z.url() });
export type GithubUser = z.infer<typeof githubUser>;

export async function fetchGithubUser(accessToken: string): Promise<GithubUser> {
  const res = await fetch(USER_URL, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${accessToken}`,
      "user-agent": "todo-app",
      "x-github-api-version": "2022-11-28",
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GitHub 사용자 조회 실패: HTTP ${res.status}`);
  const parsed = githubUser.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new Error("GitHub 사용자 응답 형식이 예상과 다릅니다.");
  return parsed.data;
}
