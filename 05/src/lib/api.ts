import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

/** 라우트에서 그대로 HTTP 응답으로 바꿀 수 있는 오류 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(err: unknown): Response {
  // Next.js 내부 신호(빌드 때 "요청 헤더를 읽었으니 동적 라우트" 등)는 삼키지 말고 넘긴다.
  unstable_rethrow(err);
  if (err instanceof ApiError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error(err);
  return Response.json({ error: "서버 오류가 발생했습니다." }, { status: 500 });
}

/** 요청 본문을 JSON으로 읽고 스키마로 검증한다. 실패하면 400 ApiError. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "요청 본문이 올바른 JSON이 아닙니다.");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(400, result.error.issues.map((i) => i.message).join(" "));
  }
  return result.data;
}
