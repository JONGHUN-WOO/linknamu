import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";

// 로그인한 사용자의 GitHub username·아바타
export async function GET(req: Request) {
  try {
    const { username, avatarUrl } = await requireUser(req);
    return Response.json({ username, avatarUrl });
  } catch (err) {
    return errorResponse(err);
  }
}
