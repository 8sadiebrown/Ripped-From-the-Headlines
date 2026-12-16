import { clearSession } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  await clearSession();
  return json({ ok: true });
}
