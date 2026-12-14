import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteGoal, updateGoal } from "@/lib/repo/goals";
import { goalUpdateSchema } from "@/lib/schemas";

export async function PATCH(req: Request, ctx: RouteContext<"/api/goals/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    const input = await parseBody(req, goalUpdateSchema);
    return Response.json(await updateGoal(user.id, id, input));
  } catch (err) {
    return errorResponse(err);
  }
}

// 연결된 주간 계획은 남기고 연결만 해제한다.
export async function DELETE(req: Request, ctx: RouteContext<"/api/goals/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    await deleteGoal(user.id, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
