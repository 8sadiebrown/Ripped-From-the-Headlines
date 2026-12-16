import { safeEqual } from "@/lib/auth";
import { runDailyJob } from "@/lib/daily";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!secret || !token || !safeEqual(token, secret)) return json({ message: "Unauthorized." }, 401);
  try {
    const result = await runDailyJob();
    return json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Daily job failed.";
    return json({ ok: false, message }, 500);
  }
}

export function GET(request: Request) {
  return handle(request);
}

export function POST(request: Request) {
  return handle(request);
}
