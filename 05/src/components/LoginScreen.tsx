"use client";

import { useSearchParams } from "next/navigation";

const ERROR_MESSAGE: Record<string, string> = {
  config: "GitHub 로그인이 아직 설정되지 않았습니다. GITHUB_CLIENT_ID와 GITHUB_CLIENT_SECRET을 확인하세요.",
  state: "로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.",
  github: "GitHub에서 사용자 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.",
  denied: "GitHub 로그인을 취소했습니다.",
};

export function LoginScreen() {
  const error = useSearchParams().get("error");
  const message = error ? (ERROR_MESSAGE[error] ?? "로그인에 실패했습니다. 다시 시도해 주세요.") : null;

  return (
    <div className="mx-auto mt-16 flex max-w-sm flex-col gap-6 rounded-2xl border border-gray-200 bg-white p-6 text-center break-keep">
      <div>
        <h1 className="text-2xl font-bold">할 일 관리</h1>
        <p className="mt-2 text-gray-600">하루 할 일, 주간 계획, 1년 목표를 한 곳에서</p>
      </div>
      {message && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-left text-sm text-red-700">
          {message}
        </p>
      )}
      {/* 라우트 핸들러로 가는 링크라 <Link> 대신 <a> (클라이언트 라우팅·프리페치 없이 전체 이동) */}
      <a
        href="/auth/github"
        className="flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-3 font-semibold text-white hover:bg-gray-700"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-5 w-5 fill-current">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        GitHub로 로그인
      </a>
    </div>
  );
}
