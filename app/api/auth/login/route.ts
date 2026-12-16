import { authenticate, loginThrottled, startSession } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email ?? "";
  const password = body?.password ?? "";
  if (loginThrottled(email)) return json({ message: "Too many attempts. Try again in a few minutes." }, 429);
  const user = await authenticate(email, password);
  if (!user) return json({ message: "Email or password is wrong." }, 401);
  await startSession(user.id);
  return json({ role: user.role });
}
