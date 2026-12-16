import { isEnrolled, listClassesForStudent } from "./store";

/**
 * The class whose edition a student sees. Uses the active-class cookie when the student is
 * enrolled in it, otherwise their first open class. Solo learners and teachers get null.
 */
export async function resolveStudentClassId(user: { id: string; role: string }, cookieClassId: string | null): Promise<string | null> {
  if (user.role !== "student") return null;
  if (cookieClassId && (await isEnrolled(cookieClassId, user.id))) return cookieClassId;
  const classes = await listClassesForStudent(user.id);
  return classes.find((item) => !item.archived)?.id ?? classes[0]?.id ?? null;
}
