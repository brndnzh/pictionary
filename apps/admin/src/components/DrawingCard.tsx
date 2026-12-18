import type { EditorDrawing } from "@pictionary/core/editor";
import type { ReactNode } from "react";

export function DrawingCard({ drawing, children }: { drawing: EditorDrawing; children?: ReactNode }) {
  const review = drawing.review;
  return (
    <article className={drawing.status === "pool" ? "card" : "card held"}>
      <img src={`/api/image/drawing/${drawing.id}`} alt="" />
      <div className="card-body">
        <p>
          <strong>{drawing.house ? "pictionary.io (house)" : drawing.username}</strong> · No. {drawing.dayNumber} {drawing.word}
        </p>
        <p className="muted">
          {drawing.status === "pool" ? "in pool" : `held: ${drawing.reason ?? "no reason"}`} · {drawing.correctCount}/
          {drawing.shownCount} named · +{drawing.ratingGood} −{drawing.ratingBad} · score {drawing.score}
          {drawing.reports ? ` · ${drawing.reports} reports` : ""}
        </p>
        {review ? (
          <p className="muted small">
            {review.ocrText ? `ocr "${review.ocrText}" ` : ""}
            {review.nsfw
              ? review.nsfw.map((item) => `${item.className} ${item.probability.toFixed(2)}`).join(", ")
              : ""}
            {review.error ? ` error: ${review.error}` : ""}
          </p>
        ) : null}
        {children ? <div className="actions">{children}</div> : null}
      </div>
    </article>
  );
}
