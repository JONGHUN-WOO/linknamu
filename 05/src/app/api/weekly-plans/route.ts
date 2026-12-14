import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createWeeklyPlan, listWeeklyPlans } from "@/lib/repo/weeklyPlans";
import { weeklyPlanCreateSchema } from "@/lib/schemas";

// 진행률(total/done/progress)을 포함해 돌려준다.
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json(await listWeeklyPlans(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const input = await parseBody(req, weeklyPlanCreateSchema);
    return Response.json(await createWeeklyPlan(user.id, input), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
