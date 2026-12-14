import { errorResponse, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteTodo, updateTodo } from "@/lib/repo/todos";
import { todoUpdateSchema } from "@/lib/schemas";

export async function PATCH(req: Request, ctx: RouteContext<"/api/todos/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    const input = await parseBody(req, todoUpdateSchema);
    return Response.json(await updateTodo(user.id, id, input));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/todos/[id]">) {
  try {
    const user = await requireUser(req);
    const { id } = await ctx.params;
    await deleteTodo(user.id, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    return errorResponse(err);
  }
}
