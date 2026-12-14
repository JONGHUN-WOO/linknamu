import { NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/authCookies";

// POST /auth/logout → DB의 세션 문서를 지우고 쿠키도 만료시킨다.
// 303: 폼 POST 뒤 브라우저가 /login을 GET으로 연다.
export async function POST(req: Request) {
  await deleteSession(req);
  const res = NextResponse.redirect(new URL("/login", req.url), 303);
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
  return res;
}
