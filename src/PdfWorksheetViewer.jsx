
import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  ArrowLeft,
  Pencil,
  Type,
  Eraser,
  Check,
  LoaderCircle,
} from "lucide-react";
import "./PdfWorksheetViewer.css";

export default function PdfWorksheetViewer({
  url,
  pdfUrl,
  title = "Leçon",
  lessonId,
  onClose,
}) {
  const pdfSource = url || pdfUrl || null;

  const [pages, setPages] = useState([]);
  const [mode, setMode] = useState("pen");
  const [annotations, setAnnotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const pageRefs = useRef({});
  const drawingRef = useRef(null);
  const activeStrokeRef = useRef(null);

  const storageKey = `jennate-work-${String(lessonId ?? title)}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setAnnotations(saved ? JSON.parse(saved) : []);
    } catch (storageError) {
      console.warn("Impossible de charger les réponses", storageError);
      setAnnotations([]);
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(annotations));
    } catch (storageError) {
      console.warn("Impossible de sauvegarder les réponses", storageError);
    }
  }, [annotations, storageKey]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask;

    async function renderPdf() {
      setLoading(true);
      setError("");
      setPages([]);

      if (!pdfSource) {
        setError("Le lien du document PDF est introuvable.");
        setLoading(false);
        console.error("PDF URL manquante :", { url, pdfUrl, lessonId });
        return;
      }

      try {
        loadingTask = pdfjsLib.getDocument({
          url: pdfSource,
        });

        const pdf = await loadingTask.promise;
        const renderedPages = [];

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          if (cancelled) return;

          const page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });

          const availableWidth = Math.max(
            320,
            Math.min(window.innerWidth - 36, 1100)
          );

          const scale = availableWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d", { alpha: false });

          const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

          canvas.width = Math.floor(viewport.width * pixelRatio);
          canvas.height = Math.floor(viewport.height * pixelRatio);

          context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

          await page.render({
            canvasContext: context,
            viewport,
          }).promise;

          renderedPages.push({
            number: pageNumber,
            canvas,
            width: viewport.width,
            height: viewport.height,
          });
        }

        if (!cancelled) {
          setPages(renderedPages);
        }
      } catch (renderError) {
        console.error("PDF rendering error:", renderError);

        if (!cancelled) {
          setError("Impossible d’ouvrir ce document PDF.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    renderPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy();
      }
    };
  }, [pdfSource, url, pdfUrl]);

  const redrawPage = useCallback(
    (pageNumber) => {
      const canvas = pageRefs.current[pageNumber];
      const page = pages.find((item) => item.number === pageNumber);

      if (!canvas || !page) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const context = canvas.getContext("2d");

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = "#e53935";
      context.fillStyle = "#173b8f";

      annotations
        .filter((item) => item.page === pageNumber)
        .forEach((item) => {
          if (item.type === "stroke") {
            if (!item.points || item.points.length < 2) return;

            context.beginPath();
            context.lineWidth = 3.2 * ratio;

            context.moveTo(
              item.points[0].x * canvas.width,
              item.points[0].y * canvas.height
            );

            item.points.slice(1).forEach((point) => {
              context.lineTo(
                point.x * canvas.width,
                point.y * canvas.height
              );
            });

            context.stroke();
          } else if (item.type === "text") {
            context.font = `bold ${18 * ratio}px Arial`;
            context.fillText(
              item.text,
              item.x * canvas.width,
              item.y * canvas.height
            );
          }
        });
    },
    [annotations, pages]
  );

  useEffect(() => {
    pages.forEach((page) => {
      const overlay = pageRefs.current[page.number];
      if (!overlay) return;

      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.floor(page.width * ratio);
      const height = Math.floor(page.height * ratio);

      if (overlay.width !== width || overlay.height !== height) {
        overlay.width = width;
        overlay.height = height;
        overlay.style.width = `${page.width}px`;
        overlay.style.height = `${page.height}px`;
      }

      redrawPage(page.number);
    });
  }, [pages, redrawPage]);

  function getPoint(event, canvas) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  }

  function handlePointerDown(event, pageNumber) {
    if (mode === "text") {
      const point = getPoint(event, event.currentTarget);
      const text = window.prompt("Écris ta réponse :");

      if (text && text.trim()) {
        setAnnotations((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            type: "text",
            page: pageNumber,
            x: point.x,
            y: point.y,
            text: text.trim(),
          },
        ]);
      }

      return;
    }

    if (mode !== "pen") return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const point = getPoint(event, event.currentTarget);

    activeStrokeRef.current = {
      id: crypto.randomUUID(),
      type: "stroke",
      page: pageNumber,
      points: [point],
    };

    drawingRef.current = pageNumber;
  }

  function handlePointerMove(event) {
    if (drawingRef.current === null || !activeStrokeRef.current) return;

    const point = getPoint(event, event.currentTarget);
    activeStrokeRef.current.points.push(point);

    const canvas = event.currentTarget;
    const context = canvas.getContext("2d");
    const points = activeStrokeRef.current.points;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    context.strokeStyle = "#e53935";
    context.lineWidth = 3.2 * ratio;
    context.lineCap = "round";
    context.lineJoin = "round";

    context.beginPath();

    const previous = points[points.length - 2];

    context.moveTo(
      previous.x * canvas.width,
      previous.y * canvas.height
    );

    context.lineTo(
      point.x * canvas.width,
      point.y * canvas.height
    );

    context.stroke();
  }

  function finishStroke() {
    if (activeStrokeRef.current) {
      setAnnotations((current) => [
        ...current,
        activeStrokeRef.current,
      ]);
    }

    activeStrokeRef.current = null;
    drawingRef.current = null;
  }

  function clearAnswers() {
    if (window.confirm("Effacer toutes tes réponses dans cette leçon ?")) {
      setAnnotations([]);
    }
  }

  return (
    <section
      className="worksheet-fullscreen"
      aria-label={`Leçon ${title}`}
    >
      <header className="worksheet-toolbar">
        <button
          className="worksheet-back"
          onClick={onClose}
          type="button"
        >
          <ArrowLeft size={22} />
          Retour
        </button>

        <strong className="worksheet-title">{title}</strong>

        <div className="worksheet-tools">
          <button
            type="button"
            className={mode === "pen" ? "active" : ""}
            onClick={() => setMode("pen")}
            title="Dessiner"
          >
            <Pencil size={21} />
            <span>Crayon</span>
          </button>

          <button
            type="button"
            className={mode === "text" ? "active" : ""}
            onClick={() => setMode("text")}
            title="Écrire une réponse"
          >
            <Type size={21} />
            <span>Écrire</span>
          </button>

          <button
            type="button"
            onClick={clearAnswers}
            title="Effacer les réponses"
          >
            <Eraser size={21} />
            <span>Effacer</span>
          </button>

          <span className="worksheet-saved">
            <Check size={17} />
            Sauvegardé
          </span>
        </div>
      </header>

      <div className="worksheet-pages">
        {loading && (
          <div className="worksheet-message">
            <LoaderCircle className="worksheet-spinner" size={30} />
            Ouverture de la leçon…
          </div>
        )}

        {error && (
          <div className="worksheet-message worksheet-error">
            {error}
          </div>
        )}

        {!loading &&
          !error &&
          pages.map((page) => (
            <div
              className="worksheet-page"
              key={page.number}
              style={{
                width: page.width,
                height: page.height,
              }}
            >
              <div className="worksheet-pdf-canvas">
                <canvas
                  ref={(node) => {
                    if (node && page.canvas) {
                      node.width = page.canvas.width;
                      node.height = page.canvas.height;
                      node.style.width = `${page.width}px`;
                      node.style.height = `${page.height}px`;

                      const context = node.getContext("2d");
                      context.drawImage(page.canvas, 0, 0);
                    }
                  }}
                />
              </div>

              <canvas
                ref={(node) => {
                  if (node) {
                    pageRefs.current[page.number] = node;
                  } else {
                    delete pageRefs.current[page.number];
                  }
                }}
                className={`worksheet-answer-layer ${
                  mode === "pen" ? "pen-mode" : "text-mode"
                }`}
                onPointerDown={(event) =>
                  handlePointerDown(event, page.number)
                }
                onPointerMove={handlePointerMove}
                onPointerUp={finishStroke}
                onPointerCancel={finishStroke}
              />
            </div>
          ))}
      </div>
    </section>
  );
}
