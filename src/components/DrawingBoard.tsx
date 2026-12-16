"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { CANVAS_SIZE, INK_COLORS, paintInk, paintPaper, toolSize } from "@/lib/paint";
import type { Stroke, Tool } from "@/lib/types";

export type DrawingBoardHandle = {
  exportPng: () => string;
  exportStrokes: () => Stroke[];
};

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "pencil", label: "Pencil", hint: "Scratchy" },
  { id: "pen", label: "Pen", hint: "Clean" },
  { id: "brush", label: "Brush", hint: "Soft" },
  { id: "eraser", label: "Eraser", hint: "Lift ink" },
];

export const DrawingBoard = forwardRef<DrawingBoardHandle>(function DrawingBoard(_props, ref) {
  const gridRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const toolRef = useRef<Tool>("pen");
  const colorRef = useRef<string>(INK_COLORS[0].value);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>(INK_COLORS[0].value);
  const [inked, setInked] = useState(false);

  function redraw() {
    const canvas = inkRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const all = current.current ? [...strokes.current, current.current] : strokes.current;
    paintInk(ctx, all);
  }

  useEffect(() => {
    const grid = gridRef.current;
    const ctx = grid?.getContext("2d");
    if (ctx) paintPaper(ctx);
    redraw();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "z") {
        event.preventDefault();
        undo();
        return;
      }
      const next = { p: "pencil", n: "pen", b: "brush", e: "eraser" }[key] as Tool | undefined;
      if (next) {
        toolRef.current = next;
        setTool(next);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useImperativeHandle(ref, () => ({
    exportPng: () => {
      const out = document.createElement("canvas");
      out.width = CANVAS_SIZE;
      out.height = CANVAS_SIZE;
      const ctx = out.getContext("2d");
      if (!ctx || !gridRef.current || !inkRef.current) return "";
      ctx.drawImage(gridRef.current, 0, 0);
      ctx.drawImage(inkRef.current, 0, 0);
      return out.toDataURL("image/png");
    },
    exportStrokes: () =>
      strokes.current.map((stroke) => ({
        ...stroke,
        points: stroke.points.map((point) => ({ ...point })),
      })),
  }));

  function undo() {
    strokes.current.pop();
    current.current = null;
    setInked(strokes.current.length > 0);
    redraw();
  }

  function clear() {
    strokes.current = [];
    current.current = null;
    setInked(false);
    redraw();
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = inkRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  }

  function onDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* A synthetic pointer, or one the browser already released. */
    }
    current.current = {
      tool: toolRef.current,
      color: colorRef.current,
      size: toolSize(toolRef.current),
      points: [point(event)],
    };
    redraw();
  }

  function onMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!current.current) return;
    const next = point(event);
    const last = current.current.points[current.current.points.length - 1];
    const min = current.current.tool === "brush" ? 3 : 1.4;
    if (Math.hypot(next.x - last.x, next.y - last.y) < min) return;
    current.current.points.push(next);
    redraw();
  }

  function onUp() {
    if (!current.current) return;
    strokes.current.push(current.current);
    current.current = null;
    setInked(true);
    redraw();
  }

  return (
    <div className="studio">
      <div className="board" data-tool={tool}>
        <canvas ref={gridRef} width={CANVAS_SIZE} height={CANVAS_SIZE} className="grid-layer" aria-hidden />
        <canvas
          ref={inkRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="ink-layer"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(event) => event.preventDefault()}
          role="img"
          aria-label="Drawing canvas"
        />
      </div>
      <div className="tools">
        <div className="tool-row" role="toolbar" aria-label="Drawing tools">
          {TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tool === item.id ? "tool on" : "tool"}
              aria-pressed={tool === item.id}
              onClick={() => {
                toolRef.current = item.id;
                setTool(item.id);
              }}
            >
              <strong>{item.label}</strong>
              <span>{item.hint}</span>
            </button>
          ))}
          <button type="button" className="tool" onClick={undo} disabled={!inked}>
            <strong>Undo</strong>
            <span>Ctrl Z</span>
          </button>
          <button type="button" className="tool" onClick={clear} disabled={!inked}>
            <strong>Clear</strong>
            <span>Start over</span>
          </button>
        </div>
        <div className="swatches" role="radiogroup" aria-label="Ink color">
          {INK_COLORS.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              className={color === swatch.value ? "swatch on" : "swatch"}
              style={{ background: swatch.value }}
              aria-label={swatch.label}
              aria-checked={color === swatch.value}
              role="radio"
              onClick={() => {
                colorRef.current = swatch.value;
                setColor(swatch.value);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
