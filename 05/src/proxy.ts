import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/authCookies";

// 빠른 1차 확인: 세션 쿠키가 아예 없으면 화면은 /login으로, API는 401.
// 쿠키가 진짜인지(위조·만료·로그아웃)는 각 API가 DB로 확인한다(requireUser).
// 그때 받은 401은 클라이언트(lib/client.ts)가 /login으로 보낸다.
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/board/:path*",
    "/todos/:path*",
    "/weekly/:path*",
    "/goals/:path*",
    "/api/:path*",
  ],
};
