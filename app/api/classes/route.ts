import { getCurrentUser } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import { createClass } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return json({ message: "Teachers create classes." }, 403);
  const body = (await request.json().catch(() => null)) as { name?: string; schoolYear?: string } | null;
  const name = body?.name?.trim().replace(/\s+/g, " ") ?? "";
  if (name.length < 2 || name.length > 80) return json({ message: "Give the class a name." }, 400);
  const schoolYear = body?.schoolYear?.trim() || null;
  const classroom = await createClass(user.id, name, schoolYear && schoolYear.length <= 40 ? schoolYear : null);
  return json({ id: classroom.id, joinCode: classroom.joinCode });
}
