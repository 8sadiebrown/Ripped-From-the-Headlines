import { getCurrentUser } from "@/lib/auth";
import { generateMore } from "@/lib/daily";
import { guardOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  const result = await generateMore(user.id);
  if (!result.ok) return json({ message: result.message, remaining: result.remaining }, 400);
  return json(result);
}
