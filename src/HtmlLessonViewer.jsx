
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  PencilLine,
  Send,
} from "lucide-react";

import "./HtmlLessonViewer.css";

const EXERCISE_LABELS = {
  comprehension: "Compréhension",
  cocher: "Cocher",
  choisir: "Choisir",
  compléter: "Compléter",
  completer: "Compléter",
  souligner: "Souligner",
  entourer: "Entourer",
  relier: "Relier",
  conjugaison: "Conjugaison",
  grammaire: "Grammaire",
  orthographe: "Orthographe",
  vocabulaire: "Vocabulaire",
  "expression écrite": "Expression écrite",
  "expression ecrite": "Expression écrite",
  autre: "Autre",
};

const EMPTY_EXERCISES = [];

function getExerciseType(exercise) {
  const raw = String(exercise?.type || "").trim().toLowerCase();
  return EXERCISE_LABELS[raw] || exercise?.type || "Exercice";
}

function getSavedLines(value, preserveText = false) {
  if (Array.isArray(value)) {
    return value.map((item) => (item == null ? "" : String(item)));
  }

  if (preserveText && typeof value === "string") return [value];
  if (typeof value !== "string" || !value) return [];

  // Nouveau format : tableau JSON pour préserver les réponses qui contiennent
  // elles-mêmes des retours à la ligne.
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => (item == null ? "" : String(item)));
    }
  } catch {
    // Ancien format : compatibilité avec les réponses déjà enregistrées.
  }

  if (!value.trim()) return [];
  return value.split("\n").map((line) => line.replace(/^\d+\.\s*/, ""));
}

function makeInput(doc, index, value = "") {
  const input = doc.createElement("input");
  input.type = "text";
  input.className = "exercise-inline-answer";
  input.dataset.answerField = "true";
  input.dataset.answerIndex = String(index);
  input.value = value;
  input.placeholder = "Ta réponse";
  input.autocomplete = "off";
  return input;
}

/* تحويل الفراغات إلى خانات */
function transformBlanks(doc, savedLines, startIndex = 0) {
  let index = startIndex;
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes = [];

  while (walker.nextNode()) nodes.push(walker.currentNode);

  nodes.forEach((textNode) => {
    if (!textNode.parentElement) return;
    if (textNode.parentElement.closest("button, textarea, input, script, style")) return;

    const text = textNode.textContent;
    if (!/_{2,}|\.{3,}/.test(text)) return;

    const fragment = doc.createDocumentFragment();
    const regex = /_{2,}|\.{3,}/g;
    let last = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      fragment.appendChild(doc.createTextNode(text.slice(last, match.index)));
      fragment.appendChild(makeInput(doc, index, savedLines[index] || ""));
      index++;
      last = regex.lastIndex;
    }

    fragment.appendChild(doc.createTextNode(text.slice(last)));
    textNode.replaceWith(fragment);
  });

  return index;
}

/* Compréhension: خانة واحدة لكل سؤال */
function transformComprehension(doc, savedLines) {
  let index = 0;
  const nodes = [...doc.body.querySelectorAll("p, li")];

  nodes.forEach((node) => {
    const text = node.textContent.trim();

    if (!/^\d+[\s.)-]+\S/.test(text)) return;
    if (/^réponse\s*:/i.test(text)) return;
    if (node.querySelector("input, textarea, select")) return;

    const next = node.nextElementSibling;

    if (
      next?.classList.contains("exercise-question-answer-wrapper") ||
      next?.querySelector(".exercise-question-answer")
    ) {
      next.remove();
    }

    const wrapper = doc.createElement("div");
    wrapper.className = "exercise-question-answer-wrapper";

    const textarea = doc.createElement("textarea");
    textarea.className = "exercise-question-answer";
    textarea.dataset.answerField = "true";
    textarea.dataset.answerIndex = String(index);
    textarea.rows = 2;
    textarea.placeholder = "Écris ta réponse ici...";
    textarea.value = savedLines[index] || "";

    wrapper.appendChild(textarea);
    node.insertAdjacentElement("afterend", wrapper);
    index++;
  });

  [...doc.body.querySelectorAll("p, li, div")].forEach((node) => {
    if (node.children.length > 0) return;

    if (/^\s*réponse\s*:\s*$/i.test(node.textContent.trim())) {
      const next = node.nextElementSibling;

      if (
        next?.matches("input, textarea") ||
        next?.querySelector("input, textarea")
      ) {
        next.remove();
      }

      node.remove();
    }
  });
}

/* Souligner */
function transformUnderline(doc, savedLines) {
  let index = 0;
  const paragraphs = [...doc.body.querySelectorAll("p, li")];

  paragraphs.forEach((paragraph) => {
    if (paragraph.children.length > 0) return;

    const words = paragraph.textContent.trim().split(/\s+/);
    if (words.length < 2) return;

    const fragment = doc.createDocumentFragment();

    words.forEach((word, wordIndex) => {
      if (wordIndex > 0) fragment.appendChild(doc.createTextNode(" "));

      const button = doc.createElement("button");
      button.type = "button";
      button.className = "exercise-word-button";
      button.textContent = word;
      button.dataset.answerField = "true";
      button.dataset.answerIndex = String(index);
      button.dataset.answerValue = word;

      if (savedLines[index] === "1") {
        button.classList.add("is-underlined");
      }

      index++;
      fragment.appendChild(button);
    });

    paragraph.replaceChildren(fragment);
  });
}

/* Entourer les mots */
function transformCircle(doc, savedLines) {
  let index = 0;
  const paragraphs = [...doc.body.querySelectorAll("p, li")];

  paragraphs.forEach((paragraph) => {
    if (paragraph.children.length > 0) return;

    const paragraphText = paragraph.textContent.trim();

    // Garder l'instruction intacte : seuls les mots des phrases sont sélectionnables.
    if (/^(entoure|entourer|encercle|encercler)\b/i.test(paragraphText)) {
      return;
    }

    const words = paragraphText.split(/\s+/).filter(Boolean);
    if (words.length < 2) return;

    const fragment = doc.createDocumentFragment();

    words.forEach((word, wordIndex) => {
      if (wordIndex > 0) {
        fragment.appendChild(doc.createTextNode(" "));
      }

      const button = doc.createElement("button");
      button.type = "button";
      button.className = "exercise-circle-word-button";
      button.textContent = word;
      button.dataset.answerField = "true";
      button.dataset.answerIndex = String(index);
      button.dataset.answerValue = word;

      const selected = savedLines[index] === "1";
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.style.border = selected
        ? "2px solid #e53935"
        : "2px solid transparent";
      button.style.borderRadius = "999px";
      button.style.padding = "2px 8px";
      button.style.margin = "1px 0";
      button.style.background = "transparent";
      button.style.color = "inherit";
      button.style.cursor = "pointer";

      index++;
      fragment.appendChild(button);
    });

    paragraph.replaceChildren(fragment);
  });
}

/* Relier: الكلمات والنقط في الوسط */
function transformConnect(doc) {
  const allText = doc.body.textContent || "";

  if (!/relie|relier|associe|associer/i.test(allText)) return false;

  const rows = [...doc.body.querySelectorAll("p, li")];
  const leftItems = [];
  const rightItems = [];

  rows.forEach((node) => {
    const text = node.textContent.replace(/\s+/g, " ").trim();

    // يحذف سطر الإجابات القديم من تمرين الربط فقط
    if (/^écris les associations\s*:/i.test(text)) {
      node.remove();
      return;
    }

    const match = text.match(
      /^(?:[-–—]\s*)?(\d+)[.)]\s*(.+?)\s+([A-Z])[.)]\s*(.+)$/i
    );

    if (!match) return;

    leftItems.push({
      id: match[1],
      text: `${match[1]}. ${match[2].trim()}`,
    });

    rightItems.push({
      id: match[3].toUpperCase(),
      text: `${match[3].toUpperCase()}. ${match[4].trim()}`,
    });

    node.remove();
  });

  if (!leftItems.length || !rightItems.length) return false;

  // حذف سطر الإجابات حتى لو كان في عنصر آخر
  [...doc.body.querySelectorAll("p, li, div")].forEach((node) => {
    if (node.children.length > 0) return;

    if (/^écris les associations\s*:/i.test(node.textContent.trim())) {
      node.remove();
    }
  });

  const wrapper = doc.createElement("div");
  wrapper.className = "exercise-connect exercise-generated";
  wrapper.dataset.connectArea = "true";
  wrapper.dataset.answerField = "true";
  wrapper.dataset.answerIndex = "0";

  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("exercise-connect-lines");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("preserveAspectRatio", "none");

  const leftColumn = doc.createElement("div");
  leftColumn.className = "exercise-connect-column exercise-connect-left";

  const rightColumn = doc.createElement("div");
  rightColumn.className = "exercise-connect-column exercise-connect-right";

  leftItems.forEach((item) => {
    const row = doc.createElement("div");
    row.className = "exercise-connect-row exercise-connect-row-left";

    const label = doc.createElement("span");
    label.className = "exercise-connect-label";
    label.textContent = item.text;

    const dot = doc.createElement("button");
    dot.type = "button";
    dot.className = "exercise-connect-dot";
    dot.dataset.connectSide = "left";
    dot.dataset.connectId = item.id;
    dot.setAttribute("aria-label", `Relier ${item.text}`);

    row.append(label, dot);
    leftColumn.appendChild(row);
  });

  rightItems.forEach((item) => {
    const row = doc.createElement("div");
    row.className = "exercise-connect-row exercise-connect-row-right";

    const dot = doc.createElement("button");
    dot.type = "button";
    dot.className = "exercise-connect-dot";
    dot.dataset.connectSide = "right";
    dot.dataset.connectId = item.id;
    dot.setAttribute("aria-label", `Relier ${item.text}`);

    const label = doc.createElement("span");
    label.className = "exercise-connect-label";
    label.textContent = item.text;

    row.append(dot, label);
    rightColumn.appendChild(row);
  });

  wrapper.append(svg, leftColumn, rightColumn);
  const instruction = [...doc.body.querySelectorAll("p, li, div")].find(
    (node) => /relie chaque|relie les|associe chaque/i.test(node.textContent)
  );

  if (instruction) {
    instruction.insertAdjacentElement("afterend", wrapper);
  } else {
    doc.body.appendChild(wrapper);
  }

  return true;
}

/* رسم الخطوط بين النقط */
function drawConnectionLines(wrapper, pairs) {
  if (!wrapper) return;

  const svg = wrapper.querySelector(".exercise-connect-lines");
  if (!svg) return;

  const rect = wrapper.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
  svg.replaceChildren();

  Object.entries(pairs || {}).forEach(([leftId, rightId]) => {
    const leftDot = wrapper.querySelector(
      `.exercise-connect-dot[data-connect-side="left"][data-connect-id="${CSS.escape(leftId)}"]`
    );

    const rightDot = wrapper.querySelector(
      `.exercise-connect-dot[data-connect-side="right"][data-connect-id="${CSS.escape(rightId)}"]`
    );

    if (!leftDot || !rightDot) return;

    const leftRect = leftDot.getBoundingClientRect();
    const rightRect = rightDot.getBoundingClientRect();

    const x1 = leftRect.left + leftRect.width / 2 - rect.left;
    const y1 = leftRect.top + leftRect.height / 2 - rect.top;
    const x2 = rightRect.left + rightRect.width / 2 - rect.left;
    const y2 = rightRect.top + rightRect.height / 2 - rect.top;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.classList.add("exercise-connect-line");

    svg.appendChild(line);
  });
}

/* Choisir */
function transformRadioChoices(doc, savedLines, startIndex) {
  let index = startIndex;

  [...doc.body.querySelectorAll("p, li, div")].forEach((node) => {
    if (node.children.length > 0) return;

    const text = node.textContent.trim();
    const matches = text.match(/(?:□|☐|○)\s*[^□☐○]+/g);

    if (!matches || matches.length < 2) return;

    const options = matches
      .map((item) => item.replace(/^[□☐○]\s*/, "").trim())
      .filter(Boolean);

    if (options.length < 2) return;

    const groupIndex = index++;
    const wrapper = doc.createElement("div");
    wrapper.className = "exercise-choice-group";

    const firstChoiceIndex = text.search(/[□☐○]/);
    const question = text.slice(0, firstChoiceIndex).trim();
    if (question) {
      const questionNode = doc.createElement("p");
      questionNode.className = "exercise-choice-question";
      questionNode.textContent = question;
      wrapper.appendChild(questionNode);
    }

    options.forEach((option) => {
      const label = doc.createElement("label");
      label.className = "exercise-choice-option";

      const radio = doc.createElement("input");
      radio.type = "radio";
      radio.name = `choice-${groupIndex}`;
      radio.value = option;
      radio.checked = savedLines[groupIndex] === option;
      radio.dataset.answerField = "true";
      radio.dataset.answerIndex = String(groupIndex);
      radio.dataset.answerValue = option;

      const span = doc.createElement("span");
      span.textContent = option;

      label.append(radio, span);
      wrapper.appendChild(label);
    });

    node.replaceWith(wrapper);
  });

  return index;
}

/* Cocher */
function transformCheckboxChoices(doc, savedLines, startIndex) {
  let index = startIndex;

  [...doc.body.querySelectorAll("p, li, div")].forEach((node) => {
    if (node.children.length > 0) return;

    const text = node.textContent.trim();
    const matches = text.match(/(?:□|☐)\s*[^□☐]+/g);

    if (!matches || matches.length < 2) return;

    const wrapper = doc.createElement("div");
    wrapper.className = "exercise-choice-group";

    matches.forEach((item) => {
      const option = item.replace(/^[□☐]\s*/, "").trim();
      if (!option) return;

      const answerIndex = index++;
      const label = doc.createElement("label");
      label.className = "exercise-choice-option";

      const checkbox = doc.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = option;
      checkbox.checked = savedLines[answerIndex] === option;
      checkbox.dataset.answerField = "true";
      checkbox.dataset.answerIndex = String(answerIndex);

      const span = doc.createElement("span");
      span.textContent = option;

      label.append(checkbox, span);
      wrapper.appendChild(label);
    });

    node.replaceWith(wrapper);
  });

  return index;
}

/* الاختيارات بين قوسين */
function transformSlashChoices(doc, savedLines, startIndex) {
  let index = startIndex;

  [...doc.body.querySelectorAll("p, li")].forEach((node) => {
    if (node.children.length > 0) return;

    const text = node.textContent;
    const regex = /\(([^()]*\/[^()]*)\)/g;

    if (!regex.test(text)) return;
    regex.lastIndex = 0;

    const fragment = doc.createDocumentFragment();
    let last = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      fragment.appendChild(doc.createTextNode(text.slice(last, match.index)));

      const groupIndex = index++;
      const group = doc.createElement("span");
      group.className = "exercise-choice-group exercise-inline-choice-group";

      match[1]
        .split("/")
        .map((value) => value.trim())
        .filter(Boolean)
        .forEach((option) => {
          const label = doc.createElement("label");
          label.className = "exercise-choice-option";

          const radio = doc.createElement("input");
          radio.type = "radio";
          radio.name = `slash-${groupIndex}`;
          radio.value = option;
          radio.checked = savedLines[groupIndex] === option;
          radio.dataset.answerField = "true";
          radio.dataset.answerIndex = String(groupIndex);
          radio.dataset.answerValue = option;

          const span = doc.createElement("span");
          span.textContent = option;

          label.append(radio, span);
          group.appendChild(label);
        });

      fragment.appendChild(group);
      last = regex.lastIndex;
    }

    fragment.appendChild(doc.createTextNode(text.slice(last)));
    node.replaceChildren(fragment);
  });

  return index;
}

/* Remettre les mots en ordre */
function transformReorder(doc, savedLines, startIndex) {
  let index = startIndex;
  const nodes = [...doc.body.querySelectorAll("p, li")];

  const instructionIndex = nodes.findIndex((node) =>
    /remets les mots|remets les éléments|dans l'ordre/i.test(node.textContent)
  );

  if (instructionIndex === -1) return index;

  nodes.slice(instructionIndex + 1).forEach((node) => {
    if (!/^\d+[\s.)-]+/.test(node.textContent.trim())) return;
    if (node.querySelector("input, textarea")) return;

    const textarea = doc.createElement("textarea");
    textarea.className = "exercise-reorder-answer";
    textarea.dataset.answerField = "true";
    textarea.dataset.answerIndex = String(index);
    textarea.value = savedLines[index] || "";
    textarea.placeholder = "Écris la phrase dans le bon ordre...";
    textarea.rows = 2;

    const wrapper = doc.createElement("div");
    wrapper.className = "exercise-reorder-answer-wrapper";
    wrapper.appendChild(textarea);

    node.insertAdjacentElement("afterend", wrapper);
    index++;
  });

  return index;
}

function createExerciseContent(exercise, type, answerValue) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(exercise?.html || "", "text/html");
  const savedLines = getSavedLines(answerValue);
  const text = doc.body.textContent || "";

  if (type === "Compréhension") {
    transformComprehension(doc, savedLines);
    return doc.body.innerHTML;
  }

  if (/relie|relier|associe|associer/i.test(text)) {
    transformConnect(doc);
    return doc.body.innerHTML;
  }

  if (/entoure|entourer|encercle|encercler/i.test(text)) {
    transformCircle(doc, savedLines);
    return doc.body.innerHTML;
  }

  if (/souligne|souligner|soulignez/i.test(text)) {
    transformUnderline(doc, savedLines);
    return doc.body.innerHTML;
  }

  let index = 0;

  if (/choisis|choisir|sélectionne|sélectionner|quelle est la bonne réponse/i.test(text)) {
    index = transformRadioChoices(doc, savedLines, index);
  } else if (/coche|cocher/i.test(text)) {
    index = transformCheckboxChoices(doc, savedLines, index);
  }

  index = transformSlashChoices(doc, savedLines, index);

  if (/remets les mots|remets les éléments|dans l'ordre/i.test(text)) {
    index = transformReorder(doc, savedLines, index);
  }

  transformBlanks(doc, savedLines, index);

  return doc.body.innerHTML;
}

function getLocalFieldCount(exercise, type) {
  if (type === "Expression écrite") return 1;

  const html = createExerciseContent(exercise, type, []);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const fields = [...doc.body.querySelectorAll("[data-answer-field='true']")];

  return fields.reduce((count, field) => {
    const index = Number(field.dataset.answerIndex);
    return Number.isInteger(index) && index >= 0
      ? Math.max(count, index + 1)
      : count;
  }, 0);
}

function getResponseValue(answers, responseKey) {
  const response = answers?.responses?.[responseKey];
  return response?.type === "text" ? String(response.value ?? "") : "";
}

function applyResponseValue(field, response) {
  const value = String(response?.value ?? "");

  if (field.classList.contains("exercise-word-button")) {
    field.classList.toggle("is-underlined", value === "1");
    return;
  }

  if (field.classList.contains("exercise-circle-word-button")) {
    const selected = value === "1";
    field.setAttribute("aria-pressed", selected ? "true" : "false");
    field.style.border = selected ? "2px solid #e53935" : "2px solid transparent";
    return;
  }

  if (field.dataset.connectArea === "true") return;

  if (field.type === "checkbox") {
    field.checked = value === field.value;
    return;
  }

  if (field.type === "radio") {
    field.checked = value === (field.dataset.answerValue || field.value);
    return;
  }

  if ("value" in field && field.value !== value) field.value = value;
}

function createExerciseViews(exercises) {
  let responseOffset = 0;

  return exercises.map((exercise, index) => {
    const id = String(exercise.id || `exercise-${index}`);
    const type = getExerciseType(exercise);
    const isWritten = type === "Expression écrite";

    if (isWritten) {
      const responseKey = `field_${responseOffset}`;
      responseOffset += 1;
      return {
        exercise,
        index,
        id,
        type,
        isWritten,
        responseKey,
        html: exercise.html || "",
      };
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(
      createExerciseContent(exercise, type, []),
      "text/html"
    );
    const fields = [...doc.body.querySelectorAll("[data-answer-field='true']")];
    let fieldCount = 0;

    fields.forEach((field) => {
      const localIndex = Number(field.dataset.answerIndex);
      if (!Number.isInteger(localIndex) || localIndex < 0) return;

      field.dataset.responseKey = `field_${responseOffset + localIndex}`;
      fieldCount = Math.max(fieldCount, localIndex + 1);
    });

    const html = doc.body.innerHTML;
    responseOffset += fieldCount;

    return { exercise, index, id, type, isWritten, responseKey: null, html };
  });
}

export function normalizeLessonAnswers(lesson, savedAnswers) {
  const source = savedAnswers?.answers ?? savedAnswers;

  if (
    source?.version === 1 &&
    source.responses &&
    typeof source.responses === "object" &&
    !Array.isArray(source.responses)
  ) {
    return {
      version: 1,
      responses: Object.fromEntries(
        Object.entries(source.responses).map(([key, response]) => [
          key,
          { type: "text", value: String(response?.value ?? "") },
        ])
      ),
    };
  }

  const responses = {};
  const usedExerciseIds = new Set();
  const exercises = Array.isArray(lesson?.exercises) ? lesson.exercises : [];
  let responseOffset = 0;

  exercises.forEach((exercise, index) => {
    const id = String(exercise.id || `exercise-${index}`);
    const type = getExerciseType(exercise);
    const isWritten = type === "Expression écrite";
    const values = getSavedLines(source?.[id], isWritten);
    const fieldCount = getLocalFieldCount(exercise, type);

    values.forEach((value, localIndex) => {
      responses[`field_${responseOffset + localIndex}`] = {
        type: "text",
        value,
      };
    });

    responseOffset += Math.max(fieldCount, values.length);
    usedExerciseIds.add(id);
  });

  if (source && typeof source === "object" && !Array.isArray(source)) {
    Object.entries(source).forEach(([key, value]) => {
      if (usedExerciseIds.has(key)) return;

      const values = Array.isArray(value)
        ? value.map((item) => (item == null ? "" : String(item)))
        : typeof value === "string" && value
          ? getSavedLines(value, true)
          : [];

      values.forEach((item, index) => {
        responses[`field_${responseOffset + index}`] = {
          type: "text",
          value: item,
        };
      });
      responseOffset += values.length;
    });
  }

  return { version: 1, responses };
}

export default function HtmlLessonViewer({
  lesson,
  onClose,
  answers: savedAnswers = {},
  onSaveAnswers,
  onSubmitAnswers,
  showCorrections = false,
  readOnly = false,
}) {
  const exercises = Array.isArray(lesson?.exercises)
    ? lesson.exercises
    : EMPTY_EXERCISES;
  const normalizedSavedAnswers = useMemo(
    () => normalizeLessonAnswers(lesson, savedAnswers),
    [lesson, savedAnswers]
  );
  const renderedExercises = useMemo(
    () => createExerciseViews(exercises),
    [exercises]
  );

  const [answers, setAnswers] = useState(normalizedSavedAnswers);
  const [submitted, setSubmitted] = useState(false);
  const [connections, setConnections] = useState({});
  const [selectedDot, setSelectedDot] = useState(null);

  const draftRef = useRef(normalizedSavedAnswers);
  const containerRef = useRef(null);

  useEffect(() => {
    draftRef.current = normalizedSavedAnswers;
    setAnswers(normalizedSavedAnswers);
  }, [normalizedSavedAnswers]);

  useEffect(() => {
    setConnections({});
    setSelectedDot(null);
  }, [lesson?.id]);

  function commit(updated) {
    if (readOnly) return;
    draftRef.current = updated;
    setAnswers(updated);
    setSubmitted(false);
    onSaveAnswers?.(updated);
  }

  function updateResponse(responseKey, value) {
    if (!responseKey) return;

    commit({
      version: 1,
      responses: {
        ...(draftRef.current.responses || {}),
        [responseKey]: { type: "text", value: String(value ?? "") },
      },
    });
  }

  function handleInput(event) {
    const target = event.target;
    if (!target.matches("[data-answer-field='true']")) return;
    if (target.type === "checkbox" || target.type === "radio") return;
    updateResponse(target.dataset.responseKey, target.value);
  }

  function handleChange(event) {
    const target = event.target;
    if (!target.matches("[data-answer-field='true']")) return;
    if (target.type === "radio" && !target.checked) return;

    const value =
      target.type === "checkbox"
        ? target.checked ? target.value : ""
        : target.dataset.answerValue || target.value;

    updateResponse(target.dataset.responseKey, value);
  }

  function handleWordClick(event) {
    const button = event.target.closest(".exercise-word-button");
    if (!button) return;

    const selected = !button.classList.contains("is-underlined");

    button.classList.toggle("is-underlined", selected);
    updateResponse(button.dataset.responseKey, selected ? "1" : "");
  }

  function handleCircleClick(event) {
    const button = event.target.closest(".exercise-circle-word-button");
    if (!button) return;

    const selected = button.getAttribute("aria-pressed") !== "true";

    button.setAttribute("aria-pressed", selected ? "true" : "false");
    button.style.border = selected
      ? "2px solid #e53935"
      : "2px solid transparent";

    updateResponse(button.dataset.responseKey, selected ? "1" : "");
  }

  function handleConnectClick(event, exerciseId) {
    const dot = event.target.closest(".exercise-connect-dot");
    if (!dot) return;

    const side = dot.dataset.connectSide;
    const id = dot.dataset.connectId;

    if (!selectedDot || selectedDot.exerciseId !== exerciseId) {
      setSelectedDot({ exerciseId, side, id });

      dot.closest(".exercise-connect")
        ?.querySelectorAll(".exercise-connect-dot")
        .forEach((item) => item.classList.remove("is-active"));

      dot.classList.add("is-active");
      return;
    }

    if (selectedDot.side === side) {
      setSelectedDot({ exerciseId, side, id });

      dot.closest(".exercise-connect")
        ?.querySelectorAll(".exercise-connect-dot")
        .forEach((item) => item.classList.remove("is-active"));

      dot.classList.add("is-active");
      return;
    }

    const left = side === "left" ? id : selectedDot.id;
    const right = side === "right" ? id : selectedDot.id;

    const wrapper = dot.closest(".exercise-connect");
    const responseKey = wrapper?.dataset.responseKey;
    let current = connections[exerciseId];

    if (!current) {
      try {
        current = JSON.parse(getResponseValue(draftRef.current, responseKey) || "{}");
      } catch {
        current = {};
      }
    }

    const updatedConnections = { ...current, [left]: right };

    setConnections((previous) => ({
      ...previous,
      [exerciseId]: updatedConnections,
    }));

    updateResponse(responseKey, JSON.stringify(updatedConnections));

    setSelectedDot(null);

    wrapper?.querySelectorAll(".exercise-connect-dot").forEach((item) => {
      item.classList.remove("is-active");
    });

    requestAnimationFrame(() => {
      drawConnectionLines(wrapper, updatedConnections);
    });
  }

  function submitAnswers() {
    const responses = { ...(draftRef.current.responses || {}) };

    const fields = containerRef.current?.querySelectorAll(
      ".student-exercise-content [data-answer-field='true']"
    ) || [];

    fields.forEach((field) => {
      const responseKey = field.dataset.responseKey;
      if (!responseKey || field.dataset.connectArea === "true") return;
      if (field.type === "radio" && !field.checked) return;

      let value;
      if (field.classList.contains("exercise-word-button")) {
        value = field.classList.contains("is-underlined") ? "1" : "";
      } else if (field.classList.contains("exercise-circle-word-button")) {
        value =
          field.getAttribute("aria-pressed") === "true" ? "1" : "";
      } else if (field.type === "checkbox") {
        value = field.checked ? field.value : "";
      } else {
        value = field.dataset.answerValue || field.value;
      }

      responses[responseKey] = { type: "text", value: String(value ?? "") };
    });

    const submittedAnswers = { version: 1, responses };
    commit(submittedAnswers);
    onSubmitAnswers?.(submittedAnswers);
    setSubmitted(true);
  }

  useEffect(() => {
    const redraw = () => {
      containerRef.current
        ?.querySelectorAll("[data-response-key]")
        .forEach((field) => {
          const response = answers.responses?.[field.dataset.responseKey];
          applyResponseValue(field, response);
        });

      containerRef.current
        ?.querySelectorAll(".exercise-connect")
        .forEach((wrapper) => {
          const article = wrapper.closest(".student-exercise");
          const index = Number(article?.dataset.exerciseIndex);
          const exercise = exercises[index];
          if (!exercise) return;

          const id = String(exercise.id || `exercise-${index}`);
          const responseKey = wrapper.dataset.responseKey;
          const saved = getResponseValue(draftRef.current, responseKey);
          let pairs = connections[id];

          if (!pairs) {
            try {
              pairs = JSON.parse(saved || "{}");
            } catch {
              pairs = {};
            }
          }

          drawConnectionLines(wrapper, pairs);
        });
    };

    redraw();
    window.addEventListener("resize", redraw);

    return () => window.removeEventListener("resize", redraw);
  }, [answers, connections, exercises, renderedExercises]);

  return (
    <main className={`html-lesson-screen${readOnly ? " is-read-only" : ""}`}>
      {!readOnly && (
        <header className="html-lesson-header">
          <button type="button" onClick={onClose}>
            <ArrowLeft size={20} />
            Retour
          </button>

          <div className="html-lesson-heading">
            <BookOpen size={22} />
            <strong>{lesson?.title || "Leçon"}</strong>
          </div>

          <div className="html-lesson-header-label">
            <BookOpen size={18} />
            <span>Ma leçon</span>
          </div>
        </header>
      )}

      <div className="html-lesson-content">
        <section className="html-lesson-card">
          <div className="html-lesson-section-title">
            <BookOpen size={22} />
            <h2>Leçon</h2>
          </div>

          <article
            className="html-lesson-document"
            dangerouslySetInnerHTML={{ __html: lesson?.html || "" }}
          />
        </section>

        {exercises.length > 0 && (
          <section className="html-lesson-card exercises-card">
            <div className="html-lesson-section-title">
              <PencilLine size={22} />
              <h2>Mes exercices</h2>
            </div>

            <div className="student-exercises-list" ref={containerRef}>
              {renderedExercises.map(
                ({ exercise, index, id, type, isWritten, responseKey, html }) => (
                  <article
                    className="student-exercise"
                    key={id}
                    data-exercise-index={index}
                  >
                    <div className="student-exercise-heading">
                      <span className="student-exercise-number">{index + 1}</span>
                      <h3>{type}</h3>
                    </div>

                    {!isWritten && (
                      <div
                        className="student-exercise-content"
                        onInput={readOnly ? undefined : handleInput}
                        onChange={readOnly ? undefined : handleChange}
                        onClick={readOnly ? undefined : (event) => {
                          handleWordClick(event);
                          handleCircleClick(event);
                          handleConnectClick(event, id);
                        }}
                        inert={readOnly}
                        aria-readonly={readOnly ? "true" : undefined}
                        dangerouslySetInnerHTML={{
                          __html: html,
                        }}
                      />
                    )}

                    {isWritten && (
                      <div className="student-written-expression">
                        {html.trim() && (
                          <div
                            className="student-written-expression-subject"
                            dangerouslySetInnerHTML={{ __html: html }}
                          />
                        )}
                        <textarea
                          className="exercise-answer-textarea"
                          data-response-key={responseKey}
                          rows={12}
                          value={getResponseValue(answers, responseKey)}
                          readOnly={readOnly}
                          onChange={(event) =>
                            updateResponse(responseKey, event.target.value)
                          }
                          placeholder="Écris ton texte ici..."
                        />
                      </div>
                    )}

                    {showCorrections &&
                      (exercise.correctionHtml || lesson?.correctionHtml) && (
                        <div className="student-exercise-correction">
                          <h4>Correction</h4>
                          <div
                            dangerouslySetInnerHTML={{
                              __html: exercise.correctionHtml || lesson.correctionHtml,
                            }}
                          />
                        </div>
                      )}
                  </article>
                )
              )}
            </div>

            {!readOnly && <div className="student-exercises-footer">
              {submitted && (
                <span className="student-answer-confirmation">
                  <CheckCircle2 size={17} />
                  Copie envoyée au parent
                </span>
              )}

              <button
                type="button"
                className="student-submit-answers"
                onClick={submitAnswers}
              >
                <Send size={17} />
                Envoyer mes réponses
              </button>
            </div>}
          </section>
        )}

        {exercises.length === 0 && (
          <section className="html-lesson-card">
            <p className="student-no-exercises">
              Il n’y a pas encore d’exercices pour cette leçon.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
