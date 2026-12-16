import { getCurrentUser } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import { setClassArchived } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return json({ message: "Teachers archive classes." }, 403);
  const body = (await request.json().catch(() => null)) as { classId?: string; archived?: boolean } | null;
  if (!body?.classId) return json({ message: "Missing class." }, 400);
  await setClassArchived(body.classId, user.id, !!body.archived);
  return json({ ok: true });
}
