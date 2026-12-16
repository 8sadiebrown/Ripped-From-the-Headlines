import { getCurrentUser, setActiveClassId } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import { classByCode, enroll } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user || user.role !== "student") return json({ message: "Log in as a student to join." }, 403);
  const body = (await request.json().catch(() => null)) as { code?: string } | null;
  const classroom = await classByCode(body?.code ?? "");
  if (!classroom) return json({ message: "Check the code and try again." }, 400);
  if (classroom.archived) return json({ message: "That class is archived. Ask your teacher for the current code." }, 400);
  await enroll(classroom.id, user.id);
  await setActiveClassId(classroom.id);
  return json({ id: classroom.id, name: classroom.name });
}
