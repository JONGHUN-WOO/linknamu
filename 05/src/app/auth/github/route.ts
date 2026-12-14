import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { STATE_COOKIE, stateCookieOptions } from "@/lib/authCookies";
import { authorizeUrl, callbackUrl, getGithubConfig } from "@/lib/github";

// GET /auth/github → GitHub 로그인 화면으로 보낸다.
// state 값을 쿠키에 두었다가 콜백에서 비교해 위조된 콜백(CSRF)을 막는다.
export function GET(req: Request) {
  const config = getGithubConfig();
  if (!config) return NextResponse.redirect(new URL("/login?error=config", req.url));

  const state = randomBytes(16).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(config, callbackUrl(req.url), state));
  res.cookies.set(STATE_COOKIE, state, stateCookieOptions);
  return res;
}
