import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createSession, deleteSession, readCookie, upsertGithubUser } from "@/lib/auth";
import { SESSION_COOKIE, sessionCookieOptions, STATE_COOKIE, stateCookieOptions } from "@/lib/authCookies";
import { callbackUrl, exchangeCode, fetchGithubUser, getGithubConfig } from "@/lib/github";

function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// GET /auth/github/callback?code=...&state=...
// code를 토큰으로 바꾸고 GitHub 사용자 정보를 저장한 뒤 세션 쿠키를 준다.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const finish = (path: string) => {
    const res = NextResponse.redirect(new URL(path, url));
    res.cookies.set(STATE_COOKIE, "", { ...stateCookieOptions, maxAge: 0 }); // state는 한 번만 쓴다
    return res;
  };

  const config = getGithubConfig();
  if (!config) return finish("/login?error=config");
  if (url.searchParams.get("error")) return finish("/login?error=denied"); // 사용자가 GitHub에서 취소

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const savedState = readCookie(req, STATE_COOKIE);
  if (!code || !state || !savedState || !sameState(state, savedState)) return finish("/login?error=state");

  let token: string;
  try {
    const accessToken = await exchangeCode(config, code, callbackUrl(req.url));
    const githubUser = await fetchGithubUser(accessToken);
    await deleteSession(req); // 다시 로그인하면 이 브라우저의 이전 세션은 버린다
    token = await createSession(await upsertGithubUser(githubUser));
  } catch (err) {
    console.error(err);
    return finish("/login?error=github");
  }

  const res = finish("/dashboard");
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return res;
}
