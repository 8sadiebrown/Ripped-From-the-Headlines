import { getCurrentUser, setActiveClassId } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import { isEnrolled } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  const body = (await request.json().catch(() => null)) as { classId?: string } | null;
  const classId = body?.classId ?? "";
  if (!(await isEnrolled(classId, user.id))) return json({ message: "You are not in that class." }, 403);
  await setActiveClassId(classId);
  return json({ ok: true });
}
