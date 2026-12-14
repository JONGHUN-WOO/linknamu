// 브라우저에서 API를 부를 때 쓰는 헬퍼. 실패하면 서버가 준 메시지로 Error를 던진다.
export async function api<T = unknown>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  // 세션이 없거나 만료·로그아웃됨 → 로그인 화면으로. 화면 상태(숨겨져 마운트된 라우트 포함)를
  // 모두 버리도록 클라이언트 라우팅이 아닌 전체 이동을 하고, 뒤로 가기로 돌아오지 않게 replace.
  if (res.status === 401 && typeof window !== "undefined") window.location.replace("/login");
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? `요청에 실패했습니다 (${res.status}).`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const STATUS_LABEL = { todo: "할 일", doing: "진행 중", done: "완료" } as const;
