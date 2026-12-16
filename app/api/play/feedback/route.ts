import { getCurrentUser } from "@/lib/auth";
import { writeShortAnswerFeedback } from "@/lib/ai/feedback";
import { geminiKey } from "@/lib/ai/generate";
import { todayISO } from "@/lib/dates";
import { guardOrigin, json } from "@/lib/http";
import { countGenerations, getPlay, logGeneration, setAiFeedback } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  if (!geminiKey()) return json({ message: "AI feedback needs GEMINI_API_KEY. Your teacher's grade still counts." }, 400);
  const body = (await request.json().catch(() => null)) as { playId?: string } | null;
  const play = body?.playId ? await getPlay(body.playId) : null;
  if (!play || play.userId !== user.id) return json({ message: "That attempt was not found." }, 404);
  const day = todayISO();
  const used = await countGenerations(user.id, day, "feedback");
  if (used >= 8) return json({ message: "The feedback limit for today has been reached." }, 429);
  try {
    await logGeneration(user.id, day, "feedback");
    const items = await writeShortAnswerFeedback(play.snapshot.questions, play.answers);
    await setAiFeedback(play.id, JSON.stringify(items));
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI feedback is unavailable.";
    return json({ message }, 502);
  }
}
