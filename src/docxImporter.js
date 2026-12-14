
import mammoth from "mammoth/mammoth.browser";

const MAX_FILE_SIZE = 30 * 1024 * 1024;

const imageHandler = mammoth.images.imgElement((image) =>
  image.read("base64").then((imageBuffer) => ({
    src: `data:${image.contentType};base64,${imageBuffer}`,
    alt: "Image du cours",
  }))
);

const ALLOWED_TAGS = new Set([
  "P", "H1", "H2", "H3", "H4", "H5", "H6",
  "STRONG", "B", "EM", "I", "U", "S",
  "BR", "HR", "UL", "OL", "LI",
  "TABLE", "THEAD", "TBODY", "TFOOT",
  "TR", "TH", "TD", "IMG", "A",
  "BLOCKQUOTE", "SUB", "SUP",
  "SPAN", "DIV",
]);

const EXERCISE_TYPES = {
  COMPREHENSION: "Compréhension",
  COMPREHENSIONDETEXTE: "Compréhension",
  COMPREHENSIONECRITE: "Compréhension",
  CONJUGAISON: "Conjugaison",
  GRAMMAIRE: "Grammaire",
  ORTHOGRAPHE: "Orthographe",
  EXPRESSIONECRITE: "Expression écrite",
  VOCABULAIRE: "Vocabulaire",
};

const INTERACTION_RULES = [
  {
    type: "choice",
    patterns: [
      /\bchoisis\b/i,
      /\bchoisir\b/i,
      /\bcoche\b/i,
      /\bcocher\b/i,
      /\bsélectionne\b/i,
      /\bsélectionner\b/i,
      /\bentoure la bonne réponse\b/i,
      /\bquelle est la bonne réponse\b/i,
    ],
  },
  {
    type: "underline",
    patterns: [
      /\bsouligne\b/i,
      /\bsouligner\b/i,
      /\bsoulignez\b/i,
      /\bsouligne les\b/i,
    ],
  },
  {
    type: "circle",
    patterns: [
      /\bentoure\b/i,
      /\bentourer\b/i,
      /\bencercle\b/i,
      /\bencercler\b/i,
    ],
  },
  {
    type: "connect",
    patterns: [
      /\brelie\b/i,
      /\brelier\b/i,
      /\bassocie\b/i,
      /\bassocier\b/i,
      /\brelie chaque\b/i,
    ],
  },
  {
    type: "classify",
    patterns: [
      /\bclasse\b/i,
      /\bclasser\b/i,
      /\brange\b/i,
      /\branger\b/i,
      /\btrie\b/i,
      /\btrier\b/i,
      /\brépartis\b/i,
      /\brépartir\b/i,
      /\bregroupe\b/i,
      /\bregrouper\b/i,
    ],
  },
  {
    type: "reorder",
    patterns: [
      /\bremets?\s+(?:les\s+)?(?:mots|phrases|éléments)?\s*(?:en|dans l')ordre\b/i,
      /\bremets?\s+en\s+ordre\b/i,
      /\bremets?\s+dans\s+l'ordre\b/i,
      /\bordonne\b/i,
      /\bordonner\b/i,
      /\breconstitue\b/i,
      /\breconstituer\b/i,
    ],
  },
  {
    type: "complete",
    patterns: [
      /\bcomplète\b/i,
      /\bcompléter\b/i,
      /\bcomplétez\b/i,
      /\bremplis\b/i,
      /\bremplir\b/i,
      /\bconjugue\b/i,
      /\bconjuguer\b/i,
    ],
  },
  {
    type: "write",
    patterns: [
      /\bréponds\b/i,
      /\brépondre\b/i,
      /\brépondez\b/i,
      /\bexplique\b/i,
      /\bexpliquer\b/i,
      /\bjustifie\b/i,
      /\bjustifier\b/i,
      /\brédige\b/i,
      /\brédiger\b/i,
      /\bécris\b/i,
      /\bécrire\b/i,
      /\braconte\b/i,
      /\braconter\b/i,
    ],
  },
];

function normalizeHeading(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[:：]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function getExerciseType(value) {
  const normalized = normalizeHeading(value)
    .replace(/^\d+\s*[.)-]?\s*/, "")
    .replace(/[\s_-]+/g, "");

  return EXERCISE_TYPES[normalized] || null;
}

function extractExerciseHeading(text) {
  const match = String(text || "").trim().match(
    /^(?:EXERCICE|EXERCISE)\s+([A-Z0-9_-]+)(?:\s*[—–:-]\s*(.+))?$/i
  );

  if (!match) return null;

  return {
    id: match[1].toUpperCase(),
    type: match[2] ? getExerciseType(match[2]) : null,
  };
}

function isSectionHeading(text, sectionName) {
  return normalizeHeading(text) === normalizeHeading(sectionName);
}

function sanitizeHtml(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const cleanNode = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType !== Node.ELEMENT_NODE) {
        if (
          child.nodeType !== Node.TEXT_NODE &&
          child.nodeType !== Node.COMMENT_NODE
        ) {
          child.remove();
        }
        return;
      }

      if (!ALLOWED_TAGS.has(child.tagName)) {
        cleanNode(child);
        child.replaceWith(...child.childNodes);
        return;
      }

      const tag = child.tagName;

      if (tag === "IMG") {
        const src = child.getAttribute("src") || "";

        const validImage = [
          "image/png",
          "image/jpeg",
          "image/gif",
          "image/webp",
        ].some((type) => src.startsWith(`data:${type};base64,`));

        if (!validImage) {
          child.remove();
          return;
        }

        const image = document.createElement("img");
        image.src = src;
        image.alt = child.getAttribute("alt") || "Image du cours";
        image.loading = "lazy";

        child.replaceWith(image);
        return;
      }

      if (tag === "A") {
        const href = child.getAttribute("href") || "";

        [...child.attributes].forEach((attribute) => {
          child.removeAttribute(attribute.name);
        });

        if (/^(https?:|mailto:)/i.test(href)) {
          child.setAttribute("href", href);
          child.setAttribute("target", "_blank");
          child.setAttribute("rel", "noopener noreferrer");
        }
      } else if (tag === "TD" || tag === "TH") {
        const colspan = child.getAttribute("colspan");
        const rowspan = child.getAttribute("rowspan");

        [...child.attributes].forEach((attribute) => {
          child.removeAttribute(attribute.name);
        });

        if (colspan && /^\d+$/.test(colspan)) {
          child.setAttribute("colspan", colspan);
        }

        if (rowspan && /^\d+$/.test(rowspan)) {
          child.setAttribute("rowspan", rowspan);
        }
      } else {
        [...child.attributes].forEach((attribute) => {
          child.removeAttribute(attribute.name);
        });
      }

      cleanNode(child);
    });
  };

  cleanNode(doc.body);

  return doc.body.innerHTML;
}

function extractTitle(html, fileName) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const headings = [...doc.querySelectorAll("h1, h2, h3")];

  const usefulHeading = headings.find((heading) => {
    const text = heading.textContent.trim();
    return (
      text &&
      !["LECON", "EXERCICES", "CORRECTION"].includes(
        normalizeHeading(text)
      )
    );
  });

  const fallback = String(fileName || "Fiche d'exercices")
    .replace(/\.docx$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();

  return usefulHeading?.textContent?.trim() || fallback;
}

function extractText(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");

  return (doc.body.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
}

function detectInteractions(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const text = doc.body.textContent || "";

  const interactions = [];

  INTERACTION_RULES.forEach((rule) => {
    const matched = rule.patterns.some((pattern) => pattern.test(text));

    if (matched && !interactions.includes(rule.type)) {
      interactions.push(rule.type);
    }
  });

  if (doc.querySelector("table")) {
    interactions.push("table");
  }

  if (
    /\bexpression écrite\b/i.test(text) ||
    /\brédige un texte\b/i.test(text) ||
    /\bécris un texte\b/i.test(text)
  ) {
    if (!interactions.includes("writing")) {
      interactions.push("writing");
    }
  }

  return interactions;
}

function createExercise(id, type) {
  return {
    id,
    type: type || "Autre",
    html: "",
    correctionHtml: "",
    interactions: [],
  };
}

function splitDocument(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");

  let currentSection = "lesson";
  let currentExercise = null;
  let currentCorrection = null;
  let currentType = null;
  let automaticExerciseMode = false;
  let explicitExerciseSection = false;
  let automaticId = 0;

  const lessonNodes = [];
  const exercises = [];
  const corrections = [];

  const nodes = [...doc.body.children];

  const addExercise = (id, type) => {
    const exercise = createExercise(id, type);
    exercises.push(exercise);
    currentExercise = exercise;
    return exercise;
  };

  const addCorrection = (id) => {
    const correction = {
      exerciseId: id,
      html: "",
    };

    corrections.push(correction);
    currentCorrection = correction;
    return correction;
  };

  const nextAutomaticId = () => {
    automaticId += 1;
    return `auto-${automaticId}`;
  };

  nodes.forEach((node) => {
    const text = (node.textContent || "").trim();
    const heading = normalizeHeading(text);

    if (isSectionHeading(text, "LECON") || isSectionHeading(text, "LEÇON")) {
      currentSection = "lesson";
      currentExercise = null;
      currentCorrection = null;
      currentType = null;
      return;
    }

    if (isSectionHeading(text, "EXERCICES")) {
      currentSection = "exercises";
      explicitExerciseSection = true;
      automaticExerciseMode = false;
      currentExercise = null;
      currentCorrection = null;
      currentType = null;
      return;
    }

    if (isSectionHeading(text, "CORRECTION") || isSectionHeading(text, "CORRIGÉ")) {
      currentSection = "correction";
      currentExercise = null;
      currentCorrection = null;
      currentType = null;
      return;
    }

    const exerciseHeading = extractExerciseHeading(text);

    if (exerciseHeading) {
      if (currentSection === "correction") {
        addCorrection(exerciseHeading.id);
        return;
      }

      if (
        currentSection === "exercises" ||
        currentSection === "lesson"
      ) {
        currentSection = "exercises";

        addExercise(
          exerciseHeading.id,
          exerciseHeading.type || currentType || "Autre"
        );

        currentType = null;
        return;
      }
    }

    const detectedType = getExerciseType(text);

    if (detectedType) {
      if (
        currentSection === "lesson" &&
        !explicitExerciseSection
      ) {
        currentSection = "exercises";
        automaticExerciseMode = true;
      }

      if (currentSection === "exercises") {
        currentType = detectedType;

        if (!currentExercise || automaticExerciseMode) {
          addExercise(nextAutomaticId(), detectedType);
        } else {
          currentExercise.type = detectedType;
        }

        return;
      }
    }

    if (currentSection === "lesson") {
      lessonNodes.push(node.outerHTML);
      return;
    }

    if (currentSection === "exercises") {
      if (!currentExercise && automaticExerciseMode && currentType) {
        addExercise(nextAutomaticId(), currentType);
      }

      if (currentExercise) {
        currentExercise.html += node.outerHTML;
      }

      return;
    }

    if (currentSection === "correction") {
      if (currentCorrection) {
        currentCorrection.html += node.outerHTML;
      } else {
        // Correction générale sans identifiant d'exercice.
        if (!corrections.some((item) => item.exerciseId === "__general__")) {
          addCorrection("__general__");
        }

        currentCorrection.html += node.outerHTML;
      }
    }
  });

  const correctionMap = new Map();

  corrections.forEach((correction) => {
    const previous = correctionMap.get(correction.exerciseId) || "";
    correctionMap.set(
      correction.exerciseId,
      previous + correction.html
    );
  });

  const generalCorrection = correctionMap.get("__general__") || "";

  const finalExercises = exercises.map((exercise) => ({
    ...exercise,
    correctionHtml:
      correctionMap.get(exercise.id) || "",
    interactions: detectInteractions(exercise.html),
  }));

  let lessonHtml = lessonNodes.join("");

  if (!lessonHtml.trim()) {
    lessonHtml = "<h1>Fiche d'exercices</h1>";
  }

  return {
    lessonHtml,
    exercises: finalExercises,
    correctionHtml:
      [generalCorrection, ...corrections
        .filter((item) => item.exerciseId !== "__general__")
        .map((item) => item.html)]
        .filter(Boolean)
        .join(""),
  };
}

export async function importDocx(file) {
  if (!file) {
    throw new Error("Veuillez sélectionner un fichier Word.");
  }

  if (!file.name?.toLowerCase().endsWith(".docx")) {
    throw new Error(
      "Format non accepté. Sélectionnez un fichier DOCX."
    );
  }

  if (!file.size) {
    throw new Error("Le fichier Word est vide.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      "Le fichier est trop volumineux. Maximum : 30 MB."
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();

    const result = await mammoth.convertToHtml(
      { arrayBuffer },
      {
        includeDefaultStyleMap: true,
        convertImage: imageHandler,
      }
    );

    const cleanHtml = sanitizeHtml(result.value);

    if (!cleanHtml.trim()) {
      throw new Error(
        "Aucun contenu exploitable dans ce document."
      );
    }

    const separated = splitDocument(cleanHtml);

    if (
      !separated.lessonHtml.trim() &&
      separated.exercises.length === 0
    ) {
      throw new Error(
        "Aucun contenu de leçon ou exercice n'a été détecté."
      );
    }

    return {
      title: extractTitle(separated.lessonHtml, file.name),
      html: separated.lessonHtml,
      text: extractText(separated.lessonHtml),
      exercises: separated.exercises,
      correctionHtml: separated.correctionHtml,
      messages: result.messages || [],
      fileName: file.name,
    };
  } catch (error) {
    console.error("DOCX import error:", error);

    throw new Error(
      error.message ||
      "Impossible de lire ce fichier Word. Vérifiez le document."
    );
  }
}

export default importDocx;
