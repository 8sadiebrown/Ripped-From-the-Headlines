import { getCurrentUser } from "@/lib/auth";
import { getClass, extraPlaysForClass, roster } from "@/lib/store";

export const dynamic = "force-dynamic";

function cell(value: string | number | null): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export async function GET(request: Request, context: { params: Promise<{ classId: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return new Response("Unauthorized", { status: 401 });
  const { classId } = await context.params;
  const classroom = await getClass(classId);
  if (!classroom || classroom.teacherId !== user.id) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const day = url.searchParams.get("day") ?? "";
  const kind = url.searchParams.get("kind") === "extra" ? "extra" : "official";
  const header = ["name", "email", "kind", "day", "headline", "status", "auto_score", "auto_max", "total_max", "teacher_score", "completed_at"];
  const lines = [header.join(",")];
  if (kind === "official") {
    const students = await roster(classId, day);
    for (const student of students) {
      const play = student.play;
      lines.push(
        [
          cell(student.name),
          cell(student.email),
          cell("daily"),
          cell(day),
          cell(play?.snapshot.headline ?? ""),
          cell(play ? "finished" : "missing"),
          cell(play ? play.autoScore : ""),
          cell(play ? play.autoMax : ""),
          cell(play ? play.totalMax : ""),
          cell(play?.teacherScore ?? ""),
          cell(play?.createdAt ?? ""),
        ].join(","),
      );
    }
  } else {
    const plays = await extraPlaysForClass(classId);
    for (const play of plays) {
      lines.push(
        [
          cell(play.name),
          cell(play.email),
          cell("extra"),
          cell(play.createdAt.slice(0, 10)),
          cell(play.snapshot.headline),
          cell("finished"),
          cell(play.autoScore),
          cell(play.autoMax),
          cell(play.totalMax),
          cell(play.teacherScore),
          cell(play.createdAt),
        ].join(","),
      );
    }
  }
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${kind}-${day || "all"}.csv"`,
    },
  });
}
