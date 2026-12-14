
import { useState } from "react";
import {
  BookOpen,
  ArrowLeft,
  FileText,
} from "lucide-react";

import "./StudentHome.css";
import heroImage from "./assets/jennate-home.png";

export default function StudentHome({
  lessons = [],
  onOpenLesson,
  onBack,
}) {
  const [selectedSubject, setSelectedSubject] = useState(null);

  const publishedLessons = lessons.filter(
    (lesson) =>
      lesson.subject === selectedSubject &&
      lesson.status === "Publié"
  );

  if (selectedSubject) {
    return (
      <div className="student-lessons-page">
        <div className="student-lessons-header">
          <button
            className="student-back-button"
            onClick={() => setSelectedSubject(null)}
          >
            <ArrowLeft size={21} />
            Retour aux matières
          </button>

          <h1>{selectedSubject}</h1>
          <p>Choisis une leçon pour commencer !</p>
        </div>

        <div className="student-lesson-list">
          {publishedLessons.map((lesson) => {
            const canOpen =
              Boolean(lesson.pdfUrl) ||
              Boolean(lesson.html);

            return (
              <button
                key={lesson.id}
                className="student-lesson-card"
                onClick={() => onOpenLesson?.(lesson)}
                disabled={!canOpen}
              >
                <span className="student-lesson-icon">
                  <FileText size={25} />
                </span>

                <span className="student-lesson-title">
                  {lesson.title}
                </span>

                <span className="student-lesson-arrow">›</span>
              </button>
            );
          })}

          {publishedLessons.length === 0 && (
            <div className="student-empty">
              <BookOpen size={44} />
              <p>Pas encore de leçon dans cette matière.</p>
            </div>
          )}
        </div>

        {onBack && (
          <button
            type="button"
            className="real-parent-back-button"
            onClick={onBack}
          >
            <ArrowLeft size={22} />
            Retour à l'espace Parent
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="student-image-stage">
      <img
        className="student-background-image"
        src={heroImage}
        alt="École Jennate"
        draggable="false"
      />

      {onBack && (
        <button
          type="button"
          className="real-parent-back-button"
          onClick={onBack}
        >
          <ArrowLeft size={22} />
          Retour à l'espace Parent
        </button>
      )}

      <button
        className="image-hotspot french-hotspot"
        onClick={() => setSelectedSubject("Français")}
        aria-label="Français"
      />

      <button
        className="image-hotspot math-hotspot"
        onClick={() => setSelectedSubject("Mathématiques")}
        aria-label="Mathématiques"
      />

      <button
        className="image-hotspot english-hotspot"
        onClick={() => setSelectedSubject("English")}
        aria-label="English"
      />
    </div>
  );
}
