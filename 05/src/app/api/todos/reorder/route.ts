import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { reorderTodos } from "@/lib/repo/todos";
import { todoReorderSchema } from "@/lib/schemas";

// PATCH /api/todos/reorder  { ids: [...] } → 배열 순서대로 order 0,1,2...
export async function PATCH(req: Request) {
  try {
    const user = await requireUser(req);
    const { ids } = await parseBody(req, todoReorderSchema);
    return Response.json(await reorderTodos(user.id, ids));
  } catch (err) {
    return errorResponse(err);
  }
}
