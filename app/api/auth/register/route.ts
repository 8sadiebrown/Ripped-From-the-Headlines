import { createUser, startSession, validateNewAccount } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { name?: string; email?: string; password?: string; role?: string } | null;
  if (!body) return json({ message: "Missing details." }, 400);
  const problem = validateNewAccount({
    name: body.name ?? "",
    email: body.email ?? "",
    password: body.password ?? "",
    role: body.role ?? "",
  });
  if (problem) return json({ message: problem }, 400);
  try {
    const user = await createUser({
      name: body.name ?? "",
      email: body.email ?? "",
      password: body.password ?? "",
      role: body.role === "teacher" ? "teacher" : "student",
    });
    await startSession(user.id);
    return json({ role: user.role, solo: body.role === "solo" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/unique/i.test(message)) return json({ message: "An account with that email already exists." }, 400);
    return json({ message: "Could not create the account." }, 500);
  }
}
