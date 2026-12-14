import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteWeeklyPlan, updateWeeklyPlan } from "@/lib/repo/weeklyPlans";
import { weeklyPlanUpdateSchema } from "@/lib/schemas";

export async function PATCH(req: Request, ctx: RouteContext<"/api/weekly-plans/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    const input = await parseBody(req, weeklyPlanUpdateSchema);
    return Response.json(await updateWeeklyPlan(user.id, id, input));
  } catch (err) {
    return errorResponse(err);
  }
}

// 연결된 할 일은 남기고 연결만 해제한다.
export async function DELETE(req: Request, ctx: RouteContext<"/api/weekly-plans/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    await deleteWeeklyPlan(user.id, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
