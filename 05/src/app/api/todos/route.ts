import { ApiError, errorResponse, parseBody } from "@/lib/api";
import { isValidDate } from "@/lib/dates";
import { requireUser } from "@/lib/auth";
import { createTodo, listTodos } from "@/lib/repo/todos";
import { statusSchema, todoCreateSchema } from "@/lib/schemas";

// GET /api/todos?date=YYYY-MM-DD&weeklyPlanId=<id|none>&status=todo  (모두 선택, 함께 쓰면 AND)
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const params = new URL(req.url).searchParams;
    const date = params.get("date") ?? undefined;
    const weeklyPlanId = params.get("weeklyPlanId") ?? undefined;
    const statusRaw = params.get("status") ?? undefined;

    if (date !== undefined && !isValidDate(date)) throw new ApiError(400, "날짜는 YYYY-MM-DD 형식이어야 합니다.");
    const status = statusRaw === undefined ? undefined : statusSchema.safeParse(statusRaw).data;
    if (statusRaw !== undefined && !status) throw new ApiError(400, "잘못된 상태값입니다.");

    return Response.json(await listTodos(user.id, { date, weeklyPlanId, status }));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const input = await parseBody(req, todoCreateSchema);
    return Response.json(await createTodo(user.id, input), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
