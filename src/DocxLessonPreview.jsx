
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  ClipboardList,
  Eye,
  EyeOff,
} from "lucide-react";
import { useMemo, useState } from "react";

export default function DocxLessonPreview({
  title = "Nouvelle leçon",
  html = "",
  exercises = [],
  correctionHtml = "",
  fileName = "",
  subject = "Français",
  onBack,
  onPublish,
}) {
  const [showCorrection, setShowCorrection] = useState(true);

  const contentIsAvailable =
    typeof html === "string" && html.trim().length > 0;

  const imageCount = useMemo(() => {
    const matches = html.match(/<img\b/gi);
    return matches ? matches.length : 0;
  }, [html]);

  const exerciseCount = exercises.length;

  const hasCorrection = exercises.some(
    (exercise) =>
      typeof exercise.correctionHtml === "string" &&
      exercise.correctionHtml.trim()
  ) || Boolean(correctionHtml.trim());

  return (
    <main className="docx-preview-page">
      <style>{`
        .docx-preview-page {
          min-height: 100vh;
          background: #10172f;
          color: #f4f6ff;
          padding: 24px;
          font-family: Arial, sans-serif;
        }

        .docx-preview-container {
          max-width: 1050px;
          margin: 0 auto;
        }

        .docx-preview-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 24px;
          flex-wrap: wrap;
        }

        .docx-preview-back,
        .docx-preview-publish,
        .docx-preview-toggle {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          padding: 11px 17px;
          border: none;
          border-radius: 12px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 700;
        }

        .docx-preview-back {
          background: #2b3b63;
          color: #fff;
        }

        .docx-preview-publish {
          background: #0d9488;
          color: white;
        }

        .docx-preview-publish:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .docx-preview-toggle {
          background: #49336f;
          color: #fff;
        }

        .docx-preview-heading {
          margin-bottom: 20px;
        }

        .docx-preview-eyebrow {
          color: #2dd4bf;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.5px;
          text-transform: uppercase;
        }

        .docx-preview-heading h1 {
          margin: 8px 0;
          color: #facc15;
          font-size: clamp(24px, 4vw, 34px);
          overflow-wrap: anywhere;
        }

        .docx-preview-meta {
          color: #b8c5e8;
          font-size: 13px;
        }

        .docx-preview-stats {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 20px;
        }

        .docx-preview-stat {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 12px 15px;
          background: #202d50;
          border: 1px solid #40547f;
          border-radius: 12px;
          font-size: 13px;
          color: #e2eaff;
        }

        .docx-preview-section {
          margin: 24px 0;
        }

        .docx-preview-section-title {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 14px;
          color: #facc15;
          font-size: 21px;
        }

        .docx-preview-paper {
          background: #202d50;
          border: 1px solid #40547f;
          border-radius: 18px;
          padding: clamp(20px, 5vw, 40px);
          min-height: 120px;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.18);
        }

        .docx-preview-content {
          max-width: 800px;
          margin: 0 auto;
          line-height: 1.8;
          font-size: 17px;
          overflow-wrap: anywhere;
          color: #edf2ff;
        }

        .docx-preview-content h1,
        .docx-preview-content h2,
        .docx-preview-content h3,
        .docx-preview-content h4 {
          color: #facc15;
          line-height: 1.35;
          margin: 25px 0 12px;
        }

        .docx-preview-content h1 { font-size: 30px; }
        .docx-preview-content h2 { font-size: 25px; }
        .docx-preview-content h3 { font-size: 21px; }

        .docx-preview-content p {
          margin: 12px 0;
        }

        .docx-preview-content img {
          display: block;
          max-width: 100%;
          max-height: 500px;
          height: auto;
          object-fit: contain;
          margin: 20px auto;
          border-radius: 12px;
        }

        .docx-preview-content table {
          width: 100%;
          border-collapse: collapse;
          margin: 20px 0;
          overflow-wrap: anywhere;
        }

        .docx-preview-content td,
        .docx-preview-content th {
          border: 1px solid #40547f;
          padding: 10px;
          text-align: left;
        }

        .docx-preview-content th {
          background: #354875;
          color: #facc15;
        }

        .docx-preview-content ul,
        .docx-preview-content ol {
          padding-left: 28px;
        }

        .docx-preview-content li {
          margin: 7px 0;
        }

        .docx-preview-exercise {
          background: #25345c;
          border: 1px solid #465b8a;
          border-radius: 14px;
          padding: 18px;
          margin: 14px 0;
        }

        .docx-preview-exercise h3 {
          margin: 0 0 12px;
          color: #93c5fd;
          font-size: 17px;
        }

        .docx-preview-exercise-type {
          display: inline-block;
          margin-bottom: 10px;
          color: #5eead4;
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
        }

        .docx-preview-correction {
          background: rgba(250, 204, 21, 0.08);
          border: 1px solid rgba(250, 204, 21, 0.35);
          border-radius: 14px;
          padding: 18px;
          margin: 14px 0;
        }

        .docx-preview-correction h3 {
          margin: 0 0 12px;
          color: #facc15;
          font-size: 17px;
        }

        .docx-preview-empty {
          min-height: 120px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          color: #b8c5e8;
          gap: 12px;
        }

        .docx-preview-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          flex-wrap: wrap;
          margin-top: 20px;
          color: #b8c5e8;
          font-size: 12px;
        }

        @media (max-width: 600px) {
          .docx-preview-page { padding: 14px; }
          .docx-preview-header { align-items: stretch; }
          .docx-preview-header button { flex: 1; }
          .docx-preview-paper { padding: 20px 15px; }
          .docx-preview-content { font-size: 15px; }
        }
      `}</style>

      <div className="docx-preview-container">
        <header className="docx-preview-header">
          <button
            type="button"
            className="docx-preview-back"
            onClick={onBack}
          >
            <ArrowLeft size={19} />
            Retour
          </button>

          <button
            type="button"
            className="docx-preview-publish"
            onClick={onPublish}
            disabled={!contentIsAvailable || !onPublish}
          >
            <CheckCircle2 size={19} />
            Valider et publier
          </button>
        </header>

        <section className="docx-preview-heading">
          <span className="docx-preview-eyebrow">
            APERÇU AVANT PUBLICATION
          </span>

          <h1>{title}</h1>

          <div className="docx-preview-meta">
            {subject}
            {fileName ? ` · ${fileName}` : ""}
          </div>
        </section>

        <section className="docx-preview-stats">
          <div className="docx-preview-stat">
            <BookOpen size={18} />
            {subject}
          </div>

          <div className="docx-preview-stat">
            <ImageIcon size={18} />
            {imageCount} image(s)
          </div>

          <div className="docx-preview-stat">
            <ClipboardList size={18} />
            {exerciseCount} exercice(s)
          </div>

          <div className="docx-preview-stat">
            <FileText size={18} />
            Document Word
          </div>
        </section>

        <section className="docx-preview-section">
          <h2 className="docx-preview-section-title">
            <BookOpen size={22} />
            Leçon
          </h2>

          <article className="docx-preview-paper">
            {contentIsAvailable ? (
              <div
                className="docx-preview-content"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <div className="docx-preview-empty">
                <FileText size={42} />
                <strong>Aucun contenu de leçon</strong>
              </div>
            )}
          </article>
        </section>

        <section className="docx-preview-section">
          <h2 className="docx-preview-section-title">
            <ClipboardList size={22} />
            Exercices ({exerciseCount})
          </h2>

          <article className="docx-preview-paper">
            {exerciseCount > 0 ? (
              exercises.map((exercise) => (
                <div className="docx-preview-exercise" key={exercise.id}>
                  <span className="docx-preview-exercise-type">
                    {exercise.type}
                  </span>

                  <h3>Exercice {exercise.id}</h3>

                  <div
                    className="docx-preview-content"
                    dangerouslySetInnerHTML={{
                      __html: exercise.html || "",
                    }}
                  />
                </div>
              ))
            ) : (
              <div className="docx-preview-empty">
                <ClipboardList size={42} />
                <strong>Aucun exercice dans ce document</strong>
                <span>
                  La leçon peut être publiée sans exercices.
                </span>
              </div>
            )}
          </article>
        </section>

        <section className="docx-preview-section">
          <h2 className="docx-preview-section-title">
            <CheckCircle2 size={22} />
            Correction (Espace Papa)
          </h2>

          <button
            type="button"
            className="docx-preview-toggle"
            onClick={() => setShowCorrection((value) => !value)}
          >
            {showCorrection ? (
              <>
                <EyeOff size={18} />
                Masquer la correction
              </>
            ) : (
              <>
                <Eye size={18} />
                Afficher la correction
              </>
            )}
          </button>

          {showCorrection && (
            <article className="docx-preview-paper">
              {hasCorrection ? (
                exercises.map((exercise) => (
                  <div
                    className="docx-preview-correction"
                    key={`correction-${exercise.id}`}
                  >
                    <h3>Correction {exercise.id}</h3>

                    <div
                      className="docx-preview-content"
                      dangerouslySetInnerHTML={{
                        __html: exercise.correctionHtml || "",
                      }}
                    />
                  </div>
                ))
              ) : correctionHtml.trim() ? (
                <div
                  className="docx-preview-content"
                  dangerouslySetInnerHTML={{
                    __html: correctionHtml,
                  }}
                />
              ) : (
                <div className="docx-preview-empty">
                  <CheckCircle2 size={42} />
                  <strong>Aucune correction trouvée</strong>
                  <span>
                    Ajoutez une partie CORRECTION dans le fichier Word.
                  </span>
                </div>
              )}
            </article>
          )}
        </section>

        <footer className="docx-preview-footer">
          <span>École Jennate · Aperçu du cours</span>
          <span>Vérifiez le contenu avant publication</span>
        </footer>
      </div>
    </main>
  );
}
