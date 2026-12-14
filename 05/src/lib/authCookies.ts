// 쿠키 이름과 옵션. proxy.ts도 가져다 쓰므로 DB 코드를 import하지 않는다.

export const SESSION_COOKIE = "todo_session";
export const STATE_COOKIE = "gh_oauth_state";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30일 (초)
const STATE_MAX_AGE = 60 * 10; // 10분 (초)

const secure = process.env.NODE_ENV === "production";

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure,
  path: "/",
  maxAge: SESSION_MAX_AGE,
} as const;

// state 쿠키는 콜백(/auth/github/callback)에서만 필요하다.
export const stateCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure,
  path: "/auth/github",
  maxAge: STATE_MAX_AGE,
} as const;
