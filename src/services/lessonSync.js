
import { supabase } from "../supabase";

const TABLES = {
  lessons: "lessons",
  content: "lesson_content",
  exercises: "exercises",
  submissions: "submissions",
  corrections: "corrections",
  progress: "lesson_progress",
};

function checkError(error) {
  if (error) throw error;
}

export async function loadFamilyLessons(familyId) {
  if (!familyId) throw new Error("Family ID manquant.");

  const { data: lessons, error } = await supabase
    .from(TABLES.lessons)
    .select("*")
    .eq("family_id", familyId)
    .order("created_at", { ascending: false });

  checkError(error);

  if (!lessons?.length) return [];

  const ids = lessons.map((lesson) => lesson.id);

  const [
    contentResult,
    exercisesResult,
  ] = await Promise.all([
    supabase
      .from(TABLES.content)
      .select("*")
      .in("lesson_id", ids)
      .order("sort_order", { ascending: true }),

    supabase
      .from(TABLES.exercises)
      .select("*")
      .in("lesson_id", ids)
      .order("sort_order", { ascending: true }),
  ]);

  checkError(contentResult.error);
  checkError(exercisesResult.error);

  return lessons.map((lesson) => ({
    ...lesson,
    contents: (contentResult.data || []).filter(
      (item) => item.lesson_id === lesson.id
    ),
    exercises: (exercisesResult.data || []).filter(
      (item) => item.lesson_id === lesson.id
    ),
  }));
}

export async function saveLessonStatus(lessonId, status) {
  const { error } = await supabase
    .from(TABLES.lessons)
    .update({ status })
    .eq("id", lessonId);

  checkError(error);
}

export async function removeLesson(lessonId) {
  const { error } = await supabase
    .from(TABLES.lessons)
    .delete()
    .eq("id", lessonId);

  checkError(error);
}

export async function loadStudentSubmissions(studentUserId) {
  if (!studentUserId) {
    throw new Error("Identifiant de l'élève manquant.");
  }

  const { data, error } = await supabase
    .from(TABLES.submissions)
    .select("*")
    .eq("student_user_id", studentUserId)
    .order("submitted_at", { ascending: false });

  checkError(error);
  return data || [];
}
