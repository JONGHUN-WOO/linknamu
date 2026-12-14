import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createGoal, listGoals } from "@/lib/repo/goals";
import { goalCreateSchema } from "@/lib/schemas";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json(await listGoals(user.id));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const input = await parseBody(req, goalCreateSchema);
    return Response.json(await createGoal(user.id, input), { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
