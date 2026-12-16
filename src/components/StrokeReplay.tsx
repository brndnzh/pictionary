"use client";

import { useEffect, useRef, useState } from "react";
import { CANVAS_SIZE, paintInk, paintPaper } from "@/lib/paint";
import type { Stroke } from "@/lib/types";

export function StrokeReplay({ id }: { id: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch(`/api/drawings/${id}/strokes`)
      .then(async (response) => {
        if (!response.ok) throw new Error("no strokes");
        return (await response.json()) as Stroke[];
      })
      .then((data) => {
        if (!cancelled) setStrokes(data);
      })
      .catch(() => {
        if (!cancelled) setStrokes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [id, open]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !strokes?.length) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const ink = document.createElement("canvas");
    ink.width = CANVAS_SIZE;
    ink.height = CANVAS_SIZE;
    const inkCtx = ink.getContext("2d");
    if (!inkCtx) return;
    const total = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
    let shown = 0;
    const step = Math.max(1, Math.round(total / 90));
    let raf = 0;
    const tick = () => {
      shown = Math.min(total, shown + step);
      paintInk(inkCtx, sliceStrokes(strokes, shown));
      paintPaper(ctx);
      ctx.drawImage(ink, 0, 0);
      if (shown < total) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [strokes]);

  if (!open) {
    return (
      <button type="button" className="text-button" onClick={() => setOpen(true)}>
        Watch the lines
      </button>
    );
  }
  if (!strokes) return <p className="hint">Loading the lines…</p>;
  if (strokes.length === 0) return <p className="hint">No line replay for this drawing.</p>;
  return <canvas ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE} className="replay" aria-label="Replay of your drawing" />;
}

function sliceStrokes(strokes: Stroke[], count: number) {
  const out: Stroke[] = [];
  let left = count;
  for (const stroke of strokes) {
    if (left <= 0) break;
    const take = Math.min(stroke.points.length, left);
    out.push({ ...stroke, points: stroke.points.slice(0, take) });
    left -= take;
  }
  return out;
}
