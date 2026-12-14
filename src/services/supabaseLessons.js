
import { supabase } from "../supabase";

const BUCKET = "ecole-jennate";

function checkError(error) {
  if (error) throw error;
}

function extensionOf(filename = "") {
  return filename.split(".").pop()?.toLowerCase() || "file";
}

// رفع ملف PDF أو Word إلى Supabase Storage
export async function uploadLessonFile(file, familyId) {
  if (!file || !familyId) {
    throw new Error("Fichier ou famille manquant.");
  }

  const path = `${familyId}/lessons/${crypto.randomUUID()}.${extensionOf(file.name)}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      upsert: false,
      contentType: file.type || "application/octet-stream",
    });

  checkError(error);
  return path;
}

// إنشاء رابط مؤقت لعرض ملف PDF
export async function getLessonFileUrl(path) {
  if (!path) return null;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600);

  checkError(error);
  return data.signedUrl;
}

// إنشاء ونشر درس بعد تأكيد الوالد
export async function createLesson({
  familyId,
  userId,
  subjectName,
  title,
  description = "",
  file = null,
  html = "",
  text = "",
  exercises = [],
  correctionHtml = "",
  pages = 0,
  contentType,
}) {
  if (!familyId || !subjectName || !title) {
    throw new Error("Informations de la leçon incomplètes.");
  }

  const { data: subject, error: subjectError } = await supabase
    .from("subjects")
    .select("id")
    .eq("name", subjectName)
    .single();

  checkError(subjectError);

  let storagePath = null;
  let lessonId = null;

  try {
    if (file) {
      storagePath = await uploadLessonFile(file, familyId);
    }

    // القيم المقبولة في قاعدة البيانات
    const resolvedContentType =
      contentType || (file ? extensionOf(file.name) : "rich_text");

    const allowedTypes = [
      "rich_text",
      "image",
      "video",
      "pdf",
      "docx",
      "file",
    ];

    if (!allowedTypes.includes(resolvedContentType)) {
      throw new Error(
        `Type de contenu non autorisé : ${resolvedContentType}`
      );
    }

    // إنشاء الدرس بحالة منشور بعد ضغط زر التأكيد
    const { data: lesson, error: lessonError } = await supabase
      .from("lessons")
      .insert({
        family_id: familyId,
        subject_id: subject.id,
        title,
        description,
        status: "published",
        created_by: userId || null,
        published_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    checkError(lessonError);
    lessonId = lesson.id;

    const content = {
      html,
      text,
      exercises,
      correctionHtml,
      fileName:
        file?.name ||
        (resolvedContentType === "docx" ? `${title}.docx` : null),
      pages,
    };

    const { error: contentError } = await supabase
      .from("lesson_content")
      .insert({
        lesson_id: lessonId,
        content_type: resolvedContentType,
        title,
        content,
        storage_path: storagePath,
        sort_order: 0,
      });

    checkError(contentError);

    return lesson;
  } catch (error) {
    // حذف الدرس إذا فشل تسجيل المحتوى
    if (lessonId) {
      await supabase
        .from("lessons")
        .delete()
        .eq("id", lessonId);
    }

    // حذف الملف المرفوع إذا فشل النشر
    if (storagePath) {
      await supabase.storage
        .from(BUCKET)
        .remove([storagePath]);
    }

    throw error;
  }
}

// تحميل جميع دروس العائلة
export async function loadFamilyLessons(familyId) {
  if (!familyId) {
    throw new Error("Family ID manquant.");
  }

  const { data, error } = await supabase
    .from("lessons")
    .select(`
      *,
      subjects ( name ),
      lesson_content (
        id,
        content_type,
        content,
        storage_path,
        sort_order
      )
    `)
    .eq("family_id", familyId)
    .order("created_at", { ascending: false });

  checkError(error);

  return Promise.all(
    (data || []).map(async (row) => {
      const contentRow = [...(row.lesson_content || [])].sort(
        (a, b) => a.sort_order - b.sort_order
      )[0];

      const content = contentRow?.content || {};

      const isPdf = contentRow?.content_type === "pdf";
      const isDocx = contentRow?.content_type === "docx";

      let pdfUrl = null;

      if (isPdf && contentRow?.storage_path) {
        pdfUrl = await getLessonFileUrl(
          contentRow.storage_path
        );
      }

      return {
        id: row.id,
        title: row.title,
        subject: row.subjects?.name || "",

        status:
          row.status === "published"
            ? "Publié"
            : row.status === "archived"
              ? "Archivé"
              : "Brouillon",

        description: row.description || "",
        html: content.html || "",
        text: content.text || "",
        exercises: content.exercises || [],
        correctionHtml: content.correctionHtml || "",
        fileName: content.fileName || row.title,
        pages: content.pages || 0,
        pdfUrl,
        storagePath: contentRow?.storage_path || null,

        format: isPdf
          ? "pdf"
          : isDocx
            ? "docx"
            : "html",
      };
    })
  );
}

// تغيير حالة الدرس
export async function updateLessonStatus(lessonId, status) {
  const statusMap = {
    "Publié": "published",
    "Brouillon": "draft",
    "Archivé": "archived",
    published: "published",
    draft: "draft",
    archived: "archived",
  };

  const dbStatus = statusMap[status];

  if (!dbStatus) {
    throw new Error(`Statut non reconnu : ${status}`);
  }

  const { error } = await supabase
    .from("lessons")
    .update({
      status: dbStatus,
      published_at:
        dbStatus === "published"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", lessonId);

  checkError(error);
}

// الحذف النهائي للدرس والملفات المرتبطة به
export async function deleteLessonPermanently(lessonId) {
  const { data: contents, error: readError } = await supabase
    .from("lesson_content")
    .select("storage_path")
    .eq("lesson_id", lessonId);

  checkError(readError);

  const paths = (contents || [])
    .map((item) => item.storage_path)
    .filter(Boolean);

  const { error } = await supabase
    .from("lessons")
    .delete()
    .eq("id", lessonId);

  checkError(error);

  if (paths.length) {
    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove(paths);

    checkError(storageError);
  }
}
