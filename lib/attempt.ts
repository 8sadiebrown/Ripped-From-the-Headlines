import { getActiveClassId } from "./auth";
import { resolveStudentClassId } from "./class-context";
import { getAssignment, getDaily, resolveDay, type Assignment } from "./store";

export type AttemptMode = "official" | "redo" | "extra";

export function readMode(value: unknown): AttemptMode {
  return value === "redo" || value === "extra" ? value : "official";
}

/**
 * Loads the assignment a student is answering, applying the class's day override, and the
 * calendar day the attempt belongs to. Same rules as the play page.
 */
export async function loadAttempt(
  user: { id: string; role: string },
  assignmentId: string,
  mode: AttemptMode,
  dayRaw: unknown,
): Promise<{ assignment: Assignment; day: string | null } | null> {
  const loaded = await getAssignment(assignmentId);
  if (!loaded) return null;
  const classId = await resolveStudentClassId(user, await getActiveClassId());
  let day: string | null = null;
  if (mode !== "extra") {
    const requested = typeof dayRaw === "string" ? dayRaw : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(requested) && (await getDaily(requested))) day = requested;
    else day = loaded.publishedOn;
  }
  let assignment = loaded;
  if (mode !== "extra" && day) assignment = (await resolveDay(classId, day)) ?? loaded;
  return { assignment, day };
}
