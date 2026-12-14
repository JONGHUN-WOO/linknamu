"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Me = { username: string; avatarUrl: string };

/** 로그인한 GitHub 사용자(아바타·username)와 로그아웃 버튼. 로그인 화면에서는 숨긴다. */
export function UserMenu() {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const onLogin = pathname === "/login";

  useEffect(() => {
    if (onLogin) return;
    let alive = true;
    // 401이면 api()가 /login으로 보낸다. 그 밖의 실패는 사용자 영역만 비워 두고 기록한다.
    api<Me>("/api/me")
      .then((m) => alive && setMe(m))
      .catch((err) => console.error("사용자 정보를 불러오지 못했습니다.", err));
    return () => {
      alive = false;
    };
  }, [onLogin]);

  if (onLogin || !me) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Image
        src={me.avatarUrl}
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 shrink-0 rounded-full border border-gray-200"
      />
      <span className="min-w-0 truncate text-sm font-medium" title={me.username}>
        {me.username}
      </span>
      <form action="/auth/logout" method="post" className="shrink-0">
        <button type="submit" className="btn-ghost text-sm">
          로그아웃
        </button>
      </form>
    </div>
  );
}
