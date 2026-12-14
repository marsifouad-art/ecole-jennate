
import { useEffect, useMemo, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";

import {
  GraduationCap,
  Moon,
  Sun,
  Settings,
  BookOpen,
  Calculator,
  Languages,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock3,
  Home,
  ClipboardCheck,
  ChartNoAxesColumnIncreasing,
  X,
  Search,
  FileText,
  Upload,
  Eye,
  FileCheck,
  RotateCcw,
  AlertCircle,
  Baby,
  LogOut,
} from "lucide-react";

import StudentHome from "./StudentHome";
import PdfWorksheetViewer from "./PdfWorksheetViewer";
import { importDocx } from "./docxImporter";
import DocxLessonPreview from "./DocxLessonPreview";
import HtmlLessonViewer, { normalizeLessonAnswers } from "./HtmlLessonViewer";
import {
  createLesson,
  loadFamilyLessons,
  updateLessonStatus,
  deleteLessonPermanently,
} from "./services/supabaseLessons";
import "./App.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

const STUDENT_ANSWERS_STORAGE_KEY = "ecole-jennate-student-answers-v1";
const APP_VIEW_STORAGE_KEY = "ecole-jennate-app-view-v1";
const EMPTY_STUDENT_ANSWERS = {};
const APP_PAGES = ["Accueil", "Leçons", "Réponses", "Progrès", "Paramètres"];

function loadAppViewState(storageKey, userRole) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const activeSpace = userRole === "student"
      ? "student"
      : saved.activeSpace === "student"
        ? "student"
        : "parent";

    return {
      activeSpace,
      activePage: APP_PAGES.includes(saved.activePage)
        ? saved.activePage
        : "Accueil",
      activeSubject: saved.activeSubject || "Tous",
      search: typeof saved.search === "string" ? saved.search : "",
      activeHtmlLessonId: typeof saved.activeHtmlLessonId === "string"
        ? saved.activeHtmlLessonId
        : null,
      parentCopy: saved.parentCopy || null,
    };
  } catch {
    return {
      activeSpace: userRole === "student" ? "student" : "parent",
      activePage: "Accueil",
      activeSubject: "Tous",
      search: "",
      activeHtmlLessonId: null,
      parentCopy: null,
    };
  }
}

function loadStudentAnswers() {
  try {
    const stored = localStorage.getItem(STUDENT_ANSWERS_STORAGE_KEY);

    if (!stored) {
      return EMPTY_STUDENT_ANSWERS;
    }

    const parsed = JSON.parse(stored);

    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : EMPTY_STUDENT_ANSWERS;
  } catch (error) {
    console.error("Impossible de charger les réponses sauvegardées :", error);
    return EMPTY_STUDENT_ANSWERS;
  }
}

const DOCX_EXERCISE_TYPES = {
  comprehension: "Compréhension",
  conjugaison: "Conjugaison",
  conjuguer: "Conjugaison",
  conjugue: "Conjugaison",
  grammaire: "Grammaire",
  orthographe: "Orthographe",
  vocabulaire: "Vocabulaire",
  "expression ecrite": "Expression écrite",
  "production ecrite": "Expression écrite",
  cocher: "Cocher",
  coche: "Cocher",
  choisir: "Choisir",
  choisis: "Choisir",
  completer: "Compléter",
  complete: "Compléter",
  souligner: "Souligner",
  souligne: "Souligner",
  entourer: "Entourer",
  entoure: "Entourer",
  relier: "Relier",
  relie: "Relier",
  "remettre en ordre": "Grammaire",
  "ordre des mots": "Grammaire",
};

function getDocxExerciseType(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const matchingType = Object.keys(DOCX_EXERCISE_TYPES)
    .sort((left, right) => right.length - left.length)
    .find((type) => normalized.includes(type));

  return matchingType ? DOCX_EXERCISE_TYPES[matchingType] : "Autre";
}

function parseDocxExercises(html) {
  const document = new DOMParser().parseFromString(html || "", "text/html");
  const lessonNodes = [];
  const exercises = [];
  const correctionBlocks = new Map();
  const unassignedCorrections = [];
  let section = "lesson";
  let currentExercise = null;
  let currentCorrectionNumber = null;

  [...document.body.children].forEach((node) => {
    const text = String(node.textContent || "").replace(/\s+/g, " ").trim();

    if (/^(?:CORRECTIONS?|CORRIG[ÉE]S?)$/i.test(text)) {
      section = "correction";
      currentExercise = null;
      currentCorrectionNumber = null;
      return;
    }

    if (section === "correction") {
      const correctionHeading = text.match(
        /^EXERCICE\s*(\d+)(?:\s*(?:[—–:-]|\.)\s*.*)?$/i
      );

      if (correctionHeading) {
        currentCorrectionNumber = Number(correctionHeading[1]);
        if (!correctionBlocks.has(currentCorrectionNumber)) {
          correctionBlocks.set(currentCorrectionNumber, []);
        }
        return;
      }

      if (currentCorrectionNumber === null) {
        unassignedCorrections.push(node.outerHTML);
      } else {
        correctionBlocks.get(currentCorrectionNumber).push(node.outerHTML);
      }
      return;
    }

    if (/^EXERCICES?$/i.test(text)) {
      section = "exercises";
      currentExercise = null;
      return;
    }

    const exerciseHeading = text.match(
      /^EXERCICE\s*(\d+)(?:\s*(?:[—–:-]|\.)\s*(.*))?$/i
    );

    if (exerciseHeading) {
      section = "exercises";
      const number = Number(exerciseHeading[1]);
      currentExercise = {
        id: `exercise-${number}`,
        label: `Exercice ${number}`,
        heading: exerciseHeading[2] || "",
        type: getDocxExerciseType(exerciseHeading[2]),
        html: "",
        correctionHtml: "",
      };
      exercises.push(currentExercise);
      return;
    }

    if (section === "lesson" || !currentExercise) {
      lessonNodes.push(node.outerHTML);
    } else {
      currentExercise.html += node.outerHTML;
    }
  });

  if (!exercises.length) {
    return { lessonHtml: html || "", exercises, correctionHtml: "" };
  }

  exercises.forEach((exercise) => {
    const number = Number(exercise.id.replace("exercise-", ""));
    exercise.correctionHtml = (correctionBlocks.get(number) || []).join("");

    if (exercise.type === "Autre") {
      const body = new DOMParser().parseFromString(exercise.html, "text/html");
      exercise.type = getDocxExerciseType(
        `${exercise.heading} ${body.body.textContent || ""}`
      );
    }
  });

  return {
    lessonHtml: lessonNodes.join(""),
    exercises,
    correctionHtml: unassignedCorrections.join(""),
  };
}

const subjects = [
  {
    name: "Français",
    count: 6,
    icon: BookOpen,
    color: "purple",
  },
  {
    name: "Mathématiques",
    count: 4,
    icon: Calculator,
    color: "blue",
  },
  {
    name: "English",
    count: 2,
    icon: Languages,
    color: "green",
  },
];

function cleanTitle(value) {
  return value
    ?.replace(/\.pdf$/i, "")
    ?.replace(/[\_-]+/g, " ")
    ?.replace(/\s+/g, " ")
    ?.trim();
}

async function extractPdfTitle(file) {
  const data = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const metadata = await pdf.getMetadata();

  let title = cleanTitle(metadata?.info?.Title);

  if (title && title.length > 2) {
    return {
      title,
      pages: pdf.numPages,
    };
  }

  const firstPage = await pdf.getPage(1);
  const textContent = await firstPage.getTextContent();

  const lines = textContent.items
    .map((item) => item.str?.trim())
    .filter(Boolean);

  const firstUsefulLine = lines.find(
    (line) =>
      line.length > 2 &&
      !/^(page|chapitre|leçon)\s+\d+$/i.test(line)
  );

  title = cleanTitle(firstUsefulLine) || cleanTitle(file.name);

  return {
    title,
    pages: pdf.numPages,
  };
}

function App({ userRole = "parent", familyId, currentUser, onLogout }) {
  const viewStorageKey = `${APP_VIEW_STORAGE_KEY}:${userRole}:${currentUser?.id || familyId || "local"}`;
  const [initialViewState] = useState(() =>
    loadAppViewState(viewStorageKey, userRole)
  );
  const [lessons, setLessons] = useState([]);
  const [hasLoadedLessons, setHasLoadedLessons] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [activeSubject, setActiveSubject] = useState(initialViewState.activeSubject);
  const [activePage, setActivePage] = useState(initialViewState.activePage);
  const [activeSpace, setActiveSpace] = useState(initialViewState.activeSpace);

  // Chargement des leçons de la famille depuis Supabase.
  useEffect(() => {
    let cancelled = false;

    async function fetchLessons() {
      if (!familyId) {
        setLessons([]);
        setHasLoadedLessons(true);
        return;
      }

      try {
        const familyLessons = await loadFamilyLessons(familyId);
        if (!cancelled) {
          setLessons(familyLessons);
          setHasLoadedLessons(true);
        }
      } catch (error) {
        console.error("Erreur de chargement des leçons :", error);
        if (!cancelled) {
          setHasLoadedLessons(true);
          window.alert(
            `Impossible de charger les leçons depuis Supabase.\n${error?.message || error}`
          );
        }
      }
    }

    fetchLessons();
    return () => { cancelled = true; };
  }, [familyId]);

  const [darkMode, setDarkMode] = useState(true);
  const [search, setSearch] = useState(initialViewState.search);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState("Français");
  const [isSubjectLocked, setIsSubjectLocked] = useState(false);
  const [preview, setPreview] = useState(null);
  const [activeHtmlLesson, setActiveHtmlLesson] = useState(null);
  const [parentCopy, setParentCopy] = useState(initialViewState.parentCopy);
  const [isReading, setIsReading] = useState(false);
  const [importError, setImportError] = useState("");
  const [viewStateReady, setViewStateReady] = useState(
    !initialViewState.activeHtmlLessonId
  );

  useEffect(() => {
    if (!hasLoadedLessons || viewStateReady) return;

    const savedLesson = lessons.find(
      (lesson) => lesson.id === initialViewState.activeHtmlLessonId
    );
    if (savedLesson && activeSpace === "student") {
      setActiveHtmlLesson(savedLesson);
    }
    setViewStateReady(true);
  }, [
    hasLoadedLessons,
    viewStateReady,
    lessons,
    initialViewState.activeHtmlLessonId,
    activeSpace,
  ]);

  useEffect(() => {
    if (!viewStateReady) return;

    try {
      localStorage.setItem(viewStorageKey, JSON.stringify({
        activeSpace,
        activePage,
        activeSubject,
        search,
        activeHtmlLessonId: activeHtmlLesson?.id || null,
        parentCopy,
      }));
    } catch (error) {
      console.error("Impossible de sauvegarder la dernière page :", error);
    }
  }, [
    viewStorageKey,
    viewStateReady,
    activeSpace,
    activePage,
    activeSubject,
    search,
    activeHtmlLesson,
    parentCopy,
  ]);

  // Réponses saisies par Jennate, classées par leçon.
  const [studentAnswers, setStudentAnswers] = useState(loadStudentAnswers);

  useEffect(() => {
    if (!lessons.length) return;

    setStudentAnswers((current) => {
      let changed = false;
      const updated = { ...current };

      lessons.forEach((lesson) => {
        const stored = current[lesson.id];
        if (!stored) return;

        const previousAnswers = stored.answers ?? stored;
        const normalized = normalizeLessonAnswers(lesson, previousAnswers);

        if (JSON.stringify(normalized) === JSON.stringify(previousAnswers) && stored.answers) {
          return;
        }

        updated[lesson.id] = {
          ...(stored.answers ? stored : {}),
          answers: normalized,
          updatedAt: stored.updatedAt || new Date().toISOString(),
        };
        changed = true;
      });

      return changed ? updated : current;
    });
  }, [lessons]);

  // Sauvegarde durable des réponses de Jennate sur cet ordinateur.
  useEffect(() => {
    try {
      localStorage.setItem(
        STUDENT_ANSWERS_STORAGE_KEY,
        JSON.stringify(studentAnswers)
      );
    } catch (error) {
      console.error("Impossible de sauvegarder les réponses :", error);
    }
  }, [studentAnswers]);

  const filteredLessons = useMemo(() => {
    return lessons.filter((lesson) => {
      const subjectMatch =
        activeSubject === "Tous" ||
        lesson.subject === activeSubject;

      const searchMatch = lesson.title
        .toLowerCase()
        .includes(search.toLowerCase());

      return subjectMatch && searchMatch;
    });
  }, [lessons, activeSubject, search]);

  const submittedCopies = useMemo(
    () => lessons
      .filter((lesson) => lesson.html && lesson.exercises?.length)
      .flatMap((lesson) =>
        (studentAnswers[lesson.id]?.submissions || []).map((copy, index) => ({
          lesson,
          copy: {
            ...copy,
            id: copy.id || `${lesson.id}-copy-${index}`,
          },
        }))
      )
      .sort((a, b) =>
        new Date(b.copy.submittedAt || 0) - new Date(a.copy.submittedAt || 0)
      ),
    [lessons, studentAnswers]
  );

  function saveStudentAnswers(lessonId, newAnswers) {
    setStudentAnswers((current) => {
      const existing = current[lessonId] || {};
      return {
        ...current,
        [lessonId]: {
          ...existing,
          answers: newAnswers,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }

  function restartStudentLesson(lessonId) {
    const lesson = lessons.find((item) => item.id === lessonId);
    const lessonTitle = lesson?.title || "cette leçon";

    if (!window.confirm(
      `Effacer les réponses de Jennate à « ${lessonTitle} » pour recommencer tous les exercices ?`
    )) {
      return;
    }

    setStudentAnswers((current) => {
      const existing = current[lessonId] || {};
      return {
        ...current,
        [lessonId]: {
          ...existing,
          answers: { version: 1, responses: {} },
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }

  function submitStudentAnswers(lessonId, submittedAnswers) {
    const submittedAt = new Date().toISOString();
    const copy = {
      id: crypto.randomUUID(),
      answers: submittedAnswers,
      submittedAt,
      correctionAuthorized: false,
    };

    setStudentAnswers((current) => {
      const existing = current[lessonId] || {};
      return {
        ...current,
        [lessonId]: {
          ...existing,
          answers: submittedAnswers,
          updatedAt: submittedAt,
          submissions: [...(existing.submissions || []), copy],
        },
      };
    });
  }

  function toggleCorrectionForStudent(lessonId, submissionId) {
    setStudentAnswers((current) => {
      const entry = current[lessonId];
      if (!entry) return current;

      return {
        ...current,
        [lessonId]: {
          ...entry,
          submissions: (entry.submissions || []).map((copy) =>
            copy.id === submissionId
              ? { ...copy, correctionAuthorized: !copy.correctionAuthorized }
              : copy
          ),
        },
      };
    });
  }

  function deleteStudentCopy(lessonId, submissionId) {
    const lesson = lessons.find((item) => item.id === lessonId);
    if (!window.confirm(`Supprimer la copie « ${lesson?.title || "Jennate"} » ?`)) {
      return;
    }

    setStudentAnswers((current) => {
      const entry = current[lessonId];
      if (!entry) return current;

      return {
        ...current,
        [lessonId]: {
          ...entry,
          submissions: (entry.submissions || []).filter(
            (copy) => copy.id !== submissionId
          ),
        },
      };
    });
  }

  function openImport(subjectName = null) {
    if (userRole !== "parent") return;

    // Un bouton propre à une matière verrouille cette matière pour toute
    // la création du document, jusqu'à sa publication.
    const requestedSubject =
      typeof subjectName === "string" &&
      ["Français", "Mathématiques", "English"].includes(subjectName)
        ? subjectName
        : null;

    const currentSubject =
      ["Français", "Mathématiques", "English"].includes(activeSubject)
        ? activeSubject
        : "Français";

    setSelectedSubject(requestedSubject || currentSubject);
    setIsSubjectLocked(Boolean(requestedSubject));
    setImportError("");
    setShowImportModal(true);
  }

  async function handlePdfSelection(event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setImportError("Veuillez sélectionner un fichier PDF.");
      return;
    }

    setIsReading(true);
    setImportError("");

    try {
      const result = await extractPdfTitle(file);
      const url = URL.createObjectURL(file);

      setPreview({
        file,
        url,
        title: result.title,
        pages: result.pages,
        subject: selectedSubject,
      });

      setShowImportModal(false);
    } catch (error) {
      console.error("PDF import error:", error);

      setImportError(
        "Impossible de lire ce PDF. Vérifiez que le fichier n'est pas endommagé ou protégé."
      );
    } finally {
      setIsReading(false);
    }
  }

  async function handleDocxSelection(event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setIsReading(true);
    setImportError("");

    try {
      const result = await importDocx(file);
      const extracted = parseDocxExercises(result.html);

      setPreview({
        type: "docx",
        title: result.title,
        html: result.html,
        lessonHtml: extracted.lessonHtml,
        text: result.text,
        exercises: extracted.exercises.length
          ? extracted.exercises
          : Array.isArray(result.exercises)
            ? result.exercises
            : [],
        correctionHtml: extracted.correctionHtml || result.correctionHtml || "",
        fileName: result.fileName || file.name,
        subject: selectedSubject,
        messages: result.messages || [],
      });

      setShowImportModal(false);
    } catch (error) {
      console.error("DOCX import error:", error);

      setImportError(
        error?.message ||
          "Impossible de lire ce document Word. Vérifiez le fichier .docx."
      );
    } finally {
      setIsReading(false);
    }
  }

  async function publishPdf() {
    if (!preview || preview.type === "docx" || userRole !== "parent") return;
    if (!familyId || !currentUser?.id || isPublishing) {
      window.alert("Session ou famille introuvable. Reconnectez-vous puis réessayez.");
      return;
    }

    setIsPublishing(true);
    try {
      // L'enregistrement n'arrive qu'après le clic sur « Valider et publier ».
      await createLesson({
        familyId,
        userId: currentUser.id,
        subjectName: preview.subject,
        title: preview.title,
        file: preview.file,
        pages: preview.pages,
      });

      const refreshedLessons = await loadFamilyLessons(familyId);
      setLessons(refreshedLessons);

      if (preview.url && !preview.existing) URL.revokeObjectURL(preview.url);
      setPreview(null);
      setActivePage("Leçons");
      setActiveSubject(preview.subject);
      setSearch("");
    } catch (error) {
      console.error("Erreur de publication PDF :", error);
      window.alert(`La publication a échoué.\n${error?.message || error}`);
    } finally {
      setIsPublishing(false);
    }
  }

  async function publishDocx() {
    if (!preview || preview.type !== "docx" || userRole !== "parent") return;
    if (!familyId || !currentUser?.id || isPublishing) {
      window.alert("Session ou famille introuvable. Reconnectez-vous puis réessayez.");
      return;
    }

    setIsPublishing(true);
    try {
      // Le DOCX est publié uniquement après validation explicite dans l'aperçu.
      await createLesson({
        familyId,
        userId: currentUser.id,
        subjectName: preview.subject,
        title: preview.title,
        html: preview.lessonHtml ?? preview.html,
        text: preview.text,
        exercises: Array.isArray(preview.exercises) ? preview.exercises : [],
        correctionHtml: preview.correctionHtml || "",
        contentType: "docx",
        pages: 0,
      });

      const refreshedLessons = await loadFamilyLessons(familyId);
      setLessons(refreshedLessons);
      setPreview(null);
      setActivePage("Leçons");
      setActiveSubject(preview.subject);
      setSearch("");
    } catch (error) {
      console.error("Erreur de publication Word :", error);
      window.alert(`La publication a échoué.\n${error?.message || error}`);
    } finally {
      setIsPublishing(false);
    }
  }

  function closePreview() {
    if (preview?.url && !preview.existing) {
      URL.revokeObjectURL(preview.url);
    }

    setPreview(null);
  }

  function openLesson(lesson) {
    if (lesson?.html) {
      if (activeSpace === "student") {
        setActiveHtmlLesson(lesson);
      } else {
        setPreview({
          type: "docx",
          title: lesson.title,
          html: lesson.html,
          text: lesson.text || "",
          exercises: Array.isArray(lesson.exercises)
            ? lesson.exercises
            : [],
          correctionHtml: lesson.correctionHtml || "",
          fileName: lesson.fileName || lesson.title,
          subject: lesson.subject,
          existing: true,
        });
      }

      return;
    }

    if (!lesson?.pdfUrl) return;

    setPreview({
      url: lesson.pdfUrl,
      title: lesson.title,
      subject: lesson.subject,
      file: {
        name: lesson.fileName || lesson.title,
      },
      pages: lesson.pages || 0,
      lessonId: lesson.id,
      existing: true,
    });
  }

  async function toggleLessonStatus(id) {
    if (userRole !== "parent") return;

    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return;

    const nextStatus = lesson.status === "Publié" ? "Brouillon" : "Publié";

    try {
      await updateLessonStatus(id, nextStatus);
      setLessons((current) =>
        current.map((item) =>
          item.id === id ? { ...item, status: nextStatus } : item
        )
      );
    } catch (error) {
      console.error("Erreur de changement de statut :", error);
      window.alert(`Impossible de modifier le statut.\n${error?.message || error}`);
    }
  }

  async function deleteLesson(id) {
    if (userRole !== "parent") return;

    try {
      await deleteLessonPermanently(id);
      setLessons((current) => current.filter((item) => item.id !== id));

      setStudentAnswers((current) => {
        const updated = { ...current };
        delete updated[id];
        return updated;
      });

      setCorrectionsVisible((current) => {
        const updated = { ...current };
        delete updated[id];
        return updated;
      });
    } catch (error) {
      console.error("Erreur de suppression de la leçon :", error);
      window.alert(`Impossible de supprimer la leçon.\n${error?.message || error}`);
    }
  }

  function openStudentSpace() {
    if (userRole !== "parent") return;

    setPreview(null);
    setActiveHtmlLesson(null);
    setActiveSpace("student");
  }

  function returnToParentSpace() {
    // Un compte élève ne peut pas revenir à l'espace Parent.
    if (userRole === "student") return;

    setPreview(null);
    setActiveHtmlLesson(null);
    setActiveSpace("parent");
  }

  const pageItems = [
    { name: "Accueil", icon: Home },
    { name: "Leçons", icon: BookOpen },
    { name: "Réponses", icon: ClipboardCheck },
    {
      name: "Progrès",
      icon: ChartNoAxesColumnIncreasing,
    },
    { name: "Paramètres", icon: Settings },
  ];

  /* ESPACE JENNATE */

  if (activeSpace === "student") {
    return (
      <main className="app student-app">
        {userRole === "student" && (
          <div className="student-session-bar">
            <button
              className="secondary-button"
              type="button"
              onClick={onLogout}
            >
              <LogOut size={17} />
              Déconnexion
            </button>
          </div>
        )}

        <StudentHome
          lessons={lessons}
          onOpenLesson={openLesson}
          onBack={userRole === "parent" ? returnToParentSpace : undefined}
        />

        {preview && preview.type !== "docx" && (
          <PdfWorksheetViewer
            key={preview.lessonId || preview.title}
            url={preview.url}
            title={preview.title}
            lessonId={preview.lessonId || preview.title}
            onClose={closePreview}
          />
        )}

        {activeHtmlLesson && (
          <HtmlLessonViewer
            key={activeHtmlLesson.id}
            lesson={activeHtmlLesson}
            answers={
              studentAnswers[activeHtmlLesson.id]?.answers ||
              EMPTY_STUDENT_ANSWERS
            }
            showCorrections={Boolean(
              studentAnswers[activeHtmlLesson.id]?.submissions?.some(
                (copy) => copy.correctionAuthorized
              )
            )}
            onSaveAnswers={(newAnswers) =>
              saveStudentAnswers(activeHtmlLesson.id, newAnswers)
            }
            onSubmitAnswers={(newAnswers) =>
              submitStudentAnswers(activeHtmlLesson.id, newAnswers)
            }
            onClose={() => setActiveHtmlLesson(null)}
          />
        )}
      </main>
    );
  }

  /* ESPACE PARENT */

  // حماية إضافية: لا نعرض واجهة Parent لحساب Jennate.
  if (userRole === "student") {
    return null;
  }

  return (
    <main className={darkMode ? "app dark" : "app light"}>
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={25} />
          </div>

          <span>
            École <strong>Jennate</strong>
          </span>
        </div>

        <div className="topbar-right">
          <span className="role-label">
            Espace Parent
          </span>

          <button
            className="secondary-button"
            onClick={openStudentSpace}
          >
            <Baby size={18} />
            Espace Jennate
          </button>

          <button
            className="secondary-button"
            type="button"
            onClick={onLogout}
          >
            <LogOut size={17} />
            Déconnexion
          </button>

          <button
            className="icon-button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label="Changer le thème"
          >
            {darkMode ? (
              <Sun size={19} />
            ) : (
              <Moon size={19} />
            )}
          </button>

          <button
            className="icon-button"
            aria-label="Paramètres"
            onClick={() => setActivePage("Paramètres")}
          >
            <Settings size={19} />
          </button>
        </div>
      </header>

      <div className="page-container">
        <section className="welcome-section">
          <div className="welcome-art">
            <div className="art-glow" />

            <div className="book-stack">
              <div className="book book-one" />
              <div className="book book-two" />
              <div className="book book-three" />
            </div>

            <div className="cap-art">
              <GraduationCap size={88} />
            </div>

            <span className="sparkle sparkle-one">✦</span>
            <span className="sparkle sparkle-two">✧</span>
          </div>

          <div className="welcome-copy">
            <span className="eyebrow">
              TABLEAU DE BORD PARENT
            </span>

            <h1>
              Bonjour Papa <span className="wave">👋</span>
            </h1>

            <p>
              Gérez les leçons, suivez les progrès de Jennate et validez ses réponses.
            </p>
          </div>

          <div className="stats-card">
            <div className="stat">
              <div className="stat-icon purple">
                <BookOpen size={22} />
              </div>

              <div>
                <strong>{lessons.length}</strong>
                <span>Leçons</span>
              </div>
            </div>

            <div className="stat">
              <div className="stat-icon green">
                <CheckCircle2 size={22} />
              </div>

              <div>
                <strong>
                  {submittedCopies.length}
                </strong>
                <span>Réponses</span>
              </div>
            </div>

            <div className="stat">
              <div className="stat-icon yellow">
                <ChartNoAxesColumnIncreasing size={22} />
              </div>

              <div>
                <strong>—</strong>
                <span>Progression</span>
              </div>
            </div>
          </div>
        </section>

        <section className="subjects-section">
          {subjects.map((subject) => {
            const Icon = subject.icon;

            const count = lessons.filter(
              (lesson) => lesson.subject === subject.name
            ).length;

            return (
              <button
                key={subject.name}
                className={`subject-card ${subject.color} ${
                  activeSubject === subject.name ? "selected" : ""
                }`}
                onClick={() => {
                  setActiveSubject(
                    activeSubject === subject.name
                      ? "Tous"
                      : subject.name
                  );

                  setActivePage("Leçons");
                }}
              >
                <div className="subject-icon">
                  <Icon size={31} />
                </div>

                <div className="subject-info">
                  <strong>{subject.name}</strong>
                  <span>{count} leçons</span>
                </div>

                <span className="subject-arrow">›</span>
              </button>
            );
          })}
        </section>

        {activePage === "Accueil" && (
          <section className="dashboard-grid">
            <div className="panel lessons-panel">
              <div className="panel-header">
                <div className="panel-title">
                  <BookOpen size={21} />
                  <h2>Gestion des leçons</h2>
                </div>

                <button
                  className="primary-button"
                  onClick={openImport}
                >
                  <Plus size={18} />
                  Nouvelle leçon
                </button>
              </div>

              <div className="lesson-list">
                {lessons.slice(0, 4).map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    onToggle={() =>
                      toggleLessonStatus(lesson.id)
                    }
                    onDelete={() =>
                      deleteLesson(lesson.id)
                    }
                    onPreview={() =>
                      openLesson(lesson)
                    }
                  />
                ))}

                {lessons.length === 0 && (
                  <p className="empty-state">
                    Aucune leçon pour le moment.
                  </p>
                )}
              </div>

              <button
                className="text-link"
                onClick={() => setActivePage("Leçons")}
              >
                Voir toutes les leçons →
              </button>
            </div>

            <div className="panel answers-panel">
              <div className="panel-header">
                <div className="panel-title">
                  <ClipboardCheck size={21} />
                  <h2>Réponses de Jennate</h2>
                </div>
              </div>

              <div className="answer-list">
                {lessons.filter(
                  (lesson) =>
                    lesson.html && studentAnswers[lesson.id]
                ).length === 0 ? (
                  <p className="empty-state">
                    Aucune réponse envoyée pour le moment.
                  </p>
                ) : (
                  lessons
                    .filter(
                      (lesson) =>
                        lesson.html && studentAnswers[lesson.id]
                    )
                    .map((lesson) => (
                      <div
                        className="answer-row"
                        key={lesson.id}
                      >
                        <div className="answer-icon purple">
                          <BookOpen />
                        </div>

                        <div className="answer-info">
                          <strong>{lesson.title}</strong>
                          <span>
                            {lesson.subject} · Réponses enregistrées
                          </span>
                        </div>

                        <CheckCircle2 className="answer-status success" />
                      </div>
                    ))
                )}
              </div>

              <button
                className="text-link"
                onClick={() => setActivePage("Réponses")}
              >
                Voir les réponses →
              </button>
            </div>
          </section>
        )}

        {activePage === "Leçons" && (
          <section className="panel full-panel">
            <div className="panel-header">
              <div>
                <span className="eyebrow">
                  ESPACE PARENT
                </span>

                <h2 className="large-heading">
                  Mes leçons
                </h2>
              </div>

              <button
                className="primary-button"
                onClick={() => openImport(
                  ["Français", "Mathématiques", "English"].includes(activeSubject)
                    ? activeSubject
                    : null
                )}
              >
                <Plus size={18} />
                {["Français", "Mathématiques", "English"].includes(activeSubject)
                  ? `Nouvelle leçon – ${activeSubject}`
                  : "Nouvelle leçon"}
              </button>
            </div>

            <div className="toolbar">
              <div className="search-box">
                <Search size={18} />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher une leçon..."
                />
              </div>

              <select
                value={activeSubject}
                onChange={(e) =>
                  setActiveSubject(e.target.value)
                }
              >
                <option>Tous</option>
                <option>Français</option>
                <option>Mathématiques</option>
                <option>English</option>
              </select>
            </div>

            <div className="lesson-list">
              {filteredLessons.map((lesson) => (
                <LessonRow
                  key={lesson.id}
                  lesson={lesson}
                  onToggle={() =>
                    toggleLessonStatus(lesson.id)
                  }
                  onDelete={() =>
                    deleteLesson(lesson.id)
                  }
                  onPreview={() =>
                    openLesson(lesson)
                  }
                />
              ))}

              {filteredLessons.length === 0 && (
                <p className="empty-state">
                  Aucun résultat.
                </p>
              )}
            </div>
          </section>
        )}

        {activePage === "Réponses" && (
          <section className="panel full-panel">
            <span className="eyebrow">
              TRAVAIL DE JENNATE
            </span>

            <h2 className="large-heading">
              Réponses à examiner
            </h2>

            <p className="muted-text">
              Les copies apparaissent ici uniquement après que Jennate a cliqué sur « Envoyer mes réponses ». Ouvre une copie pour examiner ses réponses et la correction.
            </p>

            {parentCopy ? (() => {
              const lesson = lessons.find((item) => item.id === parentCopy.lessonId);
              const copy = studentAnswers[parentCopy.lessonId]?.submissions?.find(
                (item) => item.id === parentCopy.submissionId
              );

              if (!lesson || !copy) {
                return (
                  <div>
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => setParentCopy(null)}
                    >
                      Retour aux réponses
                    </button>
                    <p className="empty-state">Cette copie n'est plus disponible.</p>
                  </div>
                );
              }

              return (
                <div className="parent-copy-view">
                  <div className="panel-header parent-copy-header">
                    <div>
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => setParentCopy(null)}
                      >
                        Retour aux réponses
                      </button>
                      <h3>Copie Jennate — {lesson.title}</h3>
                      <span className="muted-text">
                        {lesson.subject} · envoyée le {new Date(copy.submittedAt).toLocaleString("fr-FR")}
                      </span>
                    </div>

                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => toggleCorrectionForStudent(lesson.id, copy.id)}
                    >
                      <Eye size={16} />
                      {copy.correctionAuthorized
                        ? "Retirer l'autorisation"
                        : "Autoriser la correction"}
                    </button>
                  </div>

                  <HtmlLessonViewer
                    key={`parent-copy-${copy.id}`}
                    lesson={lesson}
                    answers={copy.answers || {}}
                    readOnly
                    showCorrections={false}
                  />

                  <div className="parent-answer-correction">
                    <h4>Correction</h4>
                    {lesson.exercises.map((exercise, index) => {
                      const correction =
                        exercise.correctionHtml || lesson.correctionHtml || "";

                      if (!correction.trim()) return null;

                      return (
                        <div
                          className="parent-answer-exercise"
                          key={exercise.id || index}
                        >
                          <strong>{exercise.id || `Exercice ${index + 1}`}</strong>
                          <div
                            className="student-exercise-correction"
                            dangerouslySetInnerHTML={{ __html: correction }}
                          />
                        </div>
                      );
                    })}

                    {!lesson.correctionHtml &&
                      !lesson.exercises.some((exercise) => exercise.correctionHtml?.trim()) && (
                        <p className="muted-text">
                          Aucune correction n'a été ajoutée à cette leçon.
                        </p>
                      )}
                  </div>
                </div>
              );
            })() : (
              submittedCopies.length === 0 ? (
                <p className="empty-state">
                  Jennate n'a pas encore envoyé de copie.
                </p>
              ) : (
                <div className="parent-answer-lessons">
                  {submittedCopies.map(({ lesson, copy }) => (
                    <article
                      className="parent-answer-card"
                      key={copy.id}
                    >
                      <div className="parent-answer-copy-info">
                        <h3>{lesson.title}</h3>
                        <span className="muted-text">
                          {lesson.subject} · {lesson.exercises.length} exercice(s)
                          {copy.submittedAt && ` · ${new Date(copy.submittedAt).toLocaleString("fr-FR")}`}
                        </span>
                      </div>

                      <div className="parent-answer-actions">
                        <button
                          className="secondary-button"
                          type="button"
                          onClick={() => setParentCopy({
                            lessonId: lesson.id,
                            submissionId: copy.id,
                          })}
                        >
                          <FileCheck size={16} />
                          Copie Jennate
                        </button>

                        <button
                          className="secondary-button"
                          type="button"
                          onClick={() => restartStudentLesson(lesson.id)}
                          title="Effacer les réponses en cours pour recommencer tous les exercices"
                        >
                          <RotateCcw size={16} />
                          Recommencer
                        </button>

                        <button
                          className="secondary-button"
                          type="button"
                          onClick={() => toggleCorrectionForStudent(lesson.id, copy.id)}
                        >
                          <Eye size={16} />
                          {copy.correctionAuthorized
                            ? "Retirer l'autorisation"
                            : "Autoriser la correction"}
                        </button>

                        <button
                          className="secondary-button delete-button"
                          type="button"
                          onClick={() => deleteStudentCopy(lesson.id, copy.id)}
                          aria-label={`Supprimer la copie ${lesson.title}`}
                          title="Supprimer cette copie"
                        >
                          <Trash2 size={16} />
                          Supprimer
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )
            )}
          </section>
        )}

        {activePage === "Progrès" && (
          <section className="panel full-panel">
            <span className="eyebrow">
              SUIVI PÉDAGOGIQUE
            </span>

            <h2 className="large-heading">
              Progrès de Jennate
            </h2>

            <p className="muted-text">
              Les statistiques seront disponibles lorsque les leçons et les réponses seront synchronisées.
            </p>

            <div className="progress-subjects">
              {subjects.map((subject) => (
                <div
                  className="progress-item"
                  key={subject.name}
                >
                  <span>{subject.name}</span>
                  <span>En attente des données</span>

                  <div className="progress-track">
                    <div />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activePage === "Paramètres" && (
          <section className="panel full-panel">
            <span className="eyebrow">
              APPLICATION
            </span>

            <h2 className="large-heading">
              Paramètres
            </h2>

            <div className="setting-row">
              <div>
                <strong>Mode sombre</strong>
                <span>
                  Choisir l'apparence de l'application
                </span>
              </div>

              <button
                className="icon-button"
                onClick={() => setDarkMode(!darkMode)}
              >
                {darkMode ? <Sun /> : <Moon />}
              </button>
            </div>

            <p className="muted-text">
              Les paramètres de connexion et de synchronisation seront configurés dans une prochaine étape.
            </p>
          </section>
        )}
      </div>

      <nav className="bottom-nav">
        {pageItems.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.name}
              className={`nav-item ${
                activePage === item.name ? "active" : ""
              }`}
              onClick={() => {
                setActivePage(item.name);
                setActiveSubject("Tous");
                setSearch("");
              }}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </nav>

      {showImportModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowImportModal(false)}
        >
          <div
            className="modal import-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="eyebrow">
                  NOUVELLE LEÇON
                </span>

                <h2>Ajouter une leçon</h2>
              </div>

              <button
                className="icon-button"
                onClick={() => setShowImportModal(false)}
              >
                <X size={19} />
              </button>
            </div>

            <label htmlFor="import-subject">
              Matière
            </label>

            {isSubjectLocked ? (
              <div className="selected-subject-label" aria-live="polite">
                {selectedSubject}
              </div>
            ) : (
              <select
                id="import-subject"
                value={selectedSubject}
                onChange={(event) =>
                  setSelectedSubject(event.target.value)
                }
              >
                <option>Français</option>
                <option>Mathématiques</option>
                <option>English</option>
              </select>
            )}

            <label
              className="pdf-dropzone"
              htmlFor="pdf-file"
            >
              <div className="upload-icon">
                <Upload size={30} />
              </div>

              <strong>
                {isReading
                  ? "Lecture du fichier..."
                  : "Choisir un fichier PDF"}
              </strong>

              <span>
                Le titre sera détecté automatiquement
              </span>

              <small>
                Format accepté : PDF
              </small>

              <span className="primary-button">
                <FileText size={17} />
                Parcourir les fichiers
              </span>
            </label>

            <input
              id="pdf-file"
              type="file"
              accept="application/pdf,.pdf"
              className="hidden-file-input"
              onChange={handlePdfSelection}
              disabled={isReading}
            />

            <label
              className="pdf-dropzone"
              htmlFor="docx-file"
            >
              <div className="upload-icon">
                <FileText size={30} />
              </div>

              <strong>
                {isReading
                  ? "Lecture du document..."
                  : "Choisir un document Word"}
              </strong>

              <span>
                Le contenu, les titres, les tableaux et les images seront importés
              </span>

              <small>
                Format accepté : DOCX uniquement
              </small>

              <span className="primary-button">
                <Upload size={17} />
                Parcourir les fichiers Word
              </span>
            </label>

            <input
              id="docx-file"
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden-file-input"
              onChange={handleDocxSelection}
              disabled={isReading}
            />

            {importError && (
              <p className="import-error">
                <AlertCircle size={16} />
                {importError}
              </p>
            )}

            {isReading && (
              <p className="muted-text">
                Extraction du titre et lecture du nombre de pages…
              </p>
            )}

            <p className="modal-note">
              Après sélection, tu pourras vérifier le contenu avant de publier la leçon. Le PDF reste accepté.
            </p>
          </div>
        </div>
      )}

      {preview?.type === "docx" && (
        <DocxLessonPreview
          title={preview.title}
          html={preview.html}
          exercises={preview.exercises || []}
          correctionHtml={preview.correctionHtml || ""}
          fileName={preview.fileName}
          subject={preview.subject}
          onBack={closePreview}
          onPublish={
            preview.existing ? undefined : publishDocx
          }
        />
      )}

      {preview && preview.type !== "docx" && (
        <div className="modal-backdrop preview-backdrop">
          <section className="pdf-preview-modal">
            <header className="pdf-preview-header">
              <div className="preview-heading">
                <div className="pdf-file-icon">
                  <FileText size={24} />
                </div>

                <div>
                  <span className="eyebrow">
                    APERÇU AVANT PUBLICATION
                  </span>

                  <h2>{preview.title}</h2>

                  <p>
                    {preview.subject} · {preview.pages} pages · {preview.file?.name}
                  </p>
                </div>
              </div>

              <button
                className="icon-button"
                onClick={closePreview}
              >
                <X size={20} />
              </button>
            </header>

            <div className="student-preview-label">
              <Eye size={17} />
              <strong>Aperçu — Vue de Jennate</strong>
              <span>
                Le document tel qu'il sera consulté
              </span>
            </div>

            <div className="pdf-viewer">
              <iframe
                title="Aperçu du PDF"
                src={preview.url}
              />
            </div>

            <footer className="pdf-preview-footer">
              <div className="preview-status">
                <CheckCircle2 size={18} />
                <span>
                  Vérifie le document avant de le publier
                </span>
              </div>

              <div className="preview-actions">
                <button
                  className="secondary-button"
                  onClick={closePreview}
                >
                  Fermer
                </button>

                {!preview.existing && (
                  <button
                    className="primary-button"
                    onClick={publishPdf}
                    disabled={isPublishing}
                  >
                    <FileCheck size={18} />
                    {isPublishing ? "Publication…" : "Valider et publier"}
                  </button>
                )}
              </div>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

function LessonRow({
  lesson,
  onToggle,
  onDelete,
  onPreview,
}) {
  const Icon =
    lesson.subject === "Français"
      ? BookOpen
      : lesson.subject === "English"
      ? Languages
      : Calculator;

  return (
    <div className="lesson-row">
      <div
        className={`lesson-icon ${
          lesson.subject === "Français"
            ? "purple"
            : lesson.subject === "English"
            ? "green"
            : "blue"
        }`}
      >
        <Icon size={23} />
      </div>

      <div className="lesson-info">
        <strong>{lesson.title}</strong>

        <span>
          {lesson.subject}
          {lesson.fileName
            ? lesson.pages
              ? ` · ${lesson.pages} pages`
              : ` · ${
                  lesson.format === "html" || lesson.html
                    ? "DOCX / HTML"
                    : lesson.fileName
                }`
            : ""}
        </span>
      </div>

      {(lesson.pdfUrl || lesson.html) && (
        <button
          className="row-icon-button"
          title={lesson.html ? "Voir le document" : "Voir le PDF"}
          onClick={onPreview}
        >
          <Eye size={17} />
        </button>
      )}

      <button
        className={`status-pill ${
          lesson.status === "Publié"
            ? "published"
            : "draft"
        }`}
        onClick={onToggle}
        title="Changer le statut"
      >
        {lesson.status === "Publié" ? (
          <CheckCircle2 size={15} />
        ) : (
          <Clock3 size={15} />
        )}

        {lesson.status}
      </button>

      <button
        className="row-icon-button"
        title="Modification à venir"
        disabled
      >
        <Pencil size={17} />
      </button>

      <button
        className="row-icon-button delete-button"
        title="Supprimer"
        onClick={onDelete}
      >
        <Trash2 size={17} />
      </button>
    </div>
  );
}

export default App;

