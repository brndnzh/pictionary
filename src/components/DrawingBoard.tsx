"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PALETTE, PIXEL } from "@/lib/palette.mjs";

export type DrawingBoardHandle = {
  exportCells: () => number[];
};

const SIZE = ["pencil", "pen", "brush", "eraser"] as const;
type Tool = (typeof SIZE)[number];

function put(cells: Uint8Array, x: number, y: number, ink: number) {
  if (x < 0 || y < 0 || x >= PIXEL || y >= PIXEL) return;
  cells[y * PIXEL + x] = ink;
}

function stamp(cells: Uint8Array, x: number, y: number, tool: Tool, color: number, step: number) {
  if (tool === "pencil") {
    if (step % 2 === 1) put(cells, x, y, color);
    return;
  }
  if (tool === "pen") {
    put(cells, x, y, color);
    put(cells, x + 1, y, color);
    put(cells, x, y + 1, color);
    put(cells, x + 1, y + 1, color);
    return;
  }
  const ink = tool === "eraser" ? 0 : color;
  const span = tool === "brush" ? 2 : 1;
  for (let dy = -span; dy <= span; dy += 1) {
    for (let dx = -span; dx <= span; dx += 1) {
      if (dx * dx + dy * dy > span * span + span) continue;
      put(cells, x + dx, y + dy, ink);
    }
  }
}

export const DrawingBoard = forwardRef<DrawingBoardHandle>(function DrawingBoard(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cells = useRef(new Uint8Array(PIXEL * PIXEL));
  const toolRef = useRef<Tool>("pen");
  const colorRef = useRef(1);
  const painting = useRef(false);
  const step = useRef(0);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(1);

  function redraw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = canvas.width / PIXEL;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < PIXEL; y += 1) {
      for (let x = 0; x < PIXEL; x += 1) {
        ctx.fillStyle = PALETTE[cells.current[y * PIXEL + x]] ?? PALETTE[0];
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }

  useEffect(() => {
    redraw();
  }, []);

  useImperativeHandle(ref, () => ({
    exportCells: () => Array.from(cells.current),
  }));

  function cellAt(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * PIXEL);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * PIXEL);
    return { x: Math.max(0, Math.min(PIXEL - 1, x)), y: Math.max(0, Math.min(PIXEL - 1, y)) };
  }

  function paint(event: React.PointerEvent<HTMLCanvasElement>) {
    const { x, y } = cellAt(event);
    step.current += 1;
    stamp(cells.current, x, y, toolRef.current, colorRef.current, step.current);
    redraw();
  }

  return (
    <div className="studio">
      <canvas
        ref={canvasRef}
        width={512}
        height={512}
        className="pixel-board"
        onPointerDown={(event) => {
          painting.current = true;
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            /* injected events have no capture */
          }
          paint(event);
        }}
        onPointerMove={(event) => {
          if (!painting.current) return;
          paint(event);
        }}
        onPointerUp={() => {
          painting.current = false;
        }}
        onPointerCancel={() => {
          painting.current = false;
        }}
      />
      <div className="tools">
        <div className="tool-row">
          {SIZE.map((item) => (
            <button
              key={item}
              type="button"
              className={tool === item ? "tool on" : "tool"}
              onClick={() => {
                toolRef.current = item;
                setTool(item);
              }}
            >
              <i className={`nib nib-${item}`} aria-hidden />
              {item}
            </button>
          ))}
          <button
            type="button"
            className="tool"
            onClick={() => {
              cells.current.fill(0);
              redraw();
            }}
          >
            clear
          </button>
        </div>
        <div className="swatches">
          {PALETTE.slice(1).map((hex, index) => (
            <button
              key={hex}
              type="button"
              className={color === index + 1 ? "swatch on" : "swatch"}
              style={{ background: hex }}
              aria-label={hex}
              onClick={() => {
                colorRef.current = index + 1;
                setColor(index + 1);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
