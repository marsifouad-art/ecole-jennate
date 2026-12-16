import { useEffect, useRef, useState } from "react";
import "./VirtualKeyboard.css";

const LETTER_ROWS = [
  ["a", "z", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["q", "s", "d", "f", "g", "h", "j", "k", "l", "m"],
  ["w", "x", "c", "v", "b", "n", "é", "è", "à", "ç"],
];

const NUMBER_ROWS = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["@", "#", "$", "%", "&", "*", "-", "+", "(", ")"],
  [".", ",", ";", ":", "!", "?", "_", "'", '"'],
];

function isEditable(element) {
  if (!element || element.disabled || element.readOnly) return false;

  if (element.isContentEditable) return true;
  if (element.tagName === "TEXTAREA") return true;

  if (element.tagName !== "INPUT") return false;

  return [
    "text",
    "email",
    "password",
    "search",
    "tel",
    "url",
    "number",
  ].includes(element.type);
}

function updateInputValue(element, newValue, cursorPosition) {
  const prototype =
    element.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;

  const setter = Object.getOwnPropertyDescriptor(
    prototype,
    "value"
  )?.set;

  if (setter) {
    setter.call(element, newValue);
  } else {
    element.value = newValue;
  }

  element.dispatchEvent(
    new Event("input", { bubbles: true })
  );

  try {
    const position = Math.min(cursorPosition, newValue.length);
    element.setSelectionRange(position, position);
  } catch {
    // Certains types d'input ne supportent pas la sélection.
  }
}

export default function VirtualKeyboard() {
  const [visible, setVisible] = useState(false);
  const [shift, setShift] = useState(false);
  const [numbers, setNumbers] = useState(false);

  const keyboardRef = useRef(null);
  const activeInputRef = useRef(null);

  useEffect(() => {
    function handleFocus(event) {
      if (isEditable(event.target)) {
        activeInputRef.current = event.target;
        setVisible(true);
      }
    }

    function handlePointer(event) {
      const target = event.target;

      if (keyboardRef.current?.contains(target)) return;

      if (isEditable(target)) {
        activeInputRef.current = target;
        setVisible(true);
        return;
      }

      setVisible(false);
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setVisible(false);
      }
    }

    document.addEventListener("focusin", handleFocus);
    document.addEventListener("pointerdown", handlePointer, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("pointerdown", handlePointer, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function insertCharacter(character) {
    const element = activeInputRef.current;

    if (!isEditable(element)) return;

    element.focus();

    if (element.isContentEditable) {
      document.execCommand("insertText", false, character);
      return;
    }

    const value = element.value || "";

    let start = value.length;
    let end = value.length;

    try {
      start = element.selectionStart ?? value.length;
      end = element.selectionEnd ?? value.length;
    } catch {
      // Utiliser la fin du texte.
    }

    const newValue =
      value.slice(0, start) +
      character +
      value.slice(end);

    const cursorPosition = start + character.length;

    updateInputValue(element, newValue, cursorPosition);
  }

  function backspace() {
    const element = activeInputRef.current;

    if (!isEditable(element)) return;

    element.focus();

    if (element.isContentEditable) {
      document.execCommand("delete");
      return;
    }

    const value = element.value || "";

    let start = value.length;
    let end = value.length;

    try {
      start = element.selectionStart ?? value.length;
      end = element.selectionEnd ?? value.length;
    } catch {
      return;
    }

    if (start === end && start > 0) {
      start--;
    }

    const newValue =
      value.slice(0, start) +
      value.slice(end);

    updateInputValue(element, newValue, start);
  }

  function pressEnter() {
    const element = activeInputRef.current;

    if (!isEditable(element)) return;

    if (element.tagName === "TEXTAREA") {
      insertCharacter("\n");
      return;
    }

    if (element.form) {
      element.form.requestSubmit();
    }
  }

  function pressKey(key) {
    if (key === "SHIFT") {
      setShift((current) => !current);
      return;
    }

    if (key === "BACKSPACE") {
      backspace();
      return;
    }

    if (key === "SPACE") {
      insertCharacter(" ");
      return;
    }

    if (key === "ENTER") {
      pressEnter();
      return;
    }

    const character = shift
      ? key.toLocaleUpperCase("fr-FR")
      : key;

    insertCharacter(character);
    setShift(false);
  }

  if (!visible) return null;

  const rows = numbers ? NUMBER_ROWS : LETTER_ROWS;

  return (
    <div
      className="virtual-keyboard"
      ref={keyboardRef}
      onPointerDown={(event) => event.preventDefault()}
    >
      <div className="vk-header">
        <span>⌨️ Clavier français AZERTY</span>

        <button
          type="button"
          className="vk-close"
          onClick={() => setVisible(false)}
        >
          ✕
        </button>
      </div>

      {rows.map((row, rowIndex) => (
        <div className="vk-row" key={rowIndex}>
          {row.map((key) => (
            <button
              type="button"
              className="vk-key"
              key={key}
              onClick={() => pressKey(key)}
            >
              {shift
                ? key.toLocaleUpperCase("fr-FR")
                : key}
            </button>
          ))}
        </div>
      ))}

      <div className="vk-row vk-special-row">
        <button
          type="button"
          className={`vk-key vk-special ${shift ? "active" : ""}`}
          onClick={() => pressKey("SHIFT")}
        >
          ⇧ Maj
        </button>

        <button
          type="button"
          className="vk-key vk-special"
          onClick={backspace}
        >
          ⌫
        </button>

        <button
          type="button"
          className="vk-key vk-special"
          onClick={() => setNumbers((current) => !current)}
        >
          {numbers ? "ABC" : "123"}
        </button>

        <button
          type="button"
          className="vk-key vk-space"
          onClick={() => pressKey("SPACE")}
        >
          Espace
        </button>

        <button
          type="button"
          className="vk-key vk-special vk-enter"
          onClick={pressEnter}
        >
          ↵ Entrée
        </button>
      </div>
    </div>
  );
}