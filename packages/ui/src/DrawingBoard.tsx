"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PALETTE, PIXEL } from "@pictionary/core/rules/palette";

export type DrawingBoardHandle = {
  exportCells: () => number[];
  clear: () => void;
};

const TOOLS = ["pencil", "pen", "brush", "eraser"] as const;
type Tool = (typeof TOOLS)[number];
type Cell = { x: number; y: number };

const UNDO_LIMIT = 40;

function put(cells: Uint8Array, x: number, y: number, ink: number) {
  if (x < 0 || y < 0 || x >= PIXEL || y >= PIXEL) return;
  cells[y * PIXEL + x] = ink;
}

/** Pencil 1px, pen 2px, brush and eraser a round 5px tip. */
function stamp(cells: Uint8Array, x: number, y: number, tool: Tool, color: number) {
  if (tool === "pencil") {
    put(cells, x, y, color);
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
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      if (dx * dx + dy * dy > 5) continue;
      put(cells, x + dx, y + dy, ink);
    }
  }
}

/** Every cell on the straight line between two cells, so a fast drag doesn't leave gaps. */
function lineCells(from: Cell, to: Cell) {
  const out: Cell[] = [];
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = -Math.abs(to.y - y);
  const sx = x < to.x ? 1 : -1;
  const sy = y < to.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === to.x && y === to.y) return out;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

export const DrawingBoard = forwardRef<DrawingBoardHandle>(function DrawingBoard(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cells = useRef<Uint8Array>(new Uint8Array(PIXEL * PIXEL));
  const history = useRef<Uint8Array[]>([]);
  const toolRef = useRef<Tool>("pen");
  const colorRef = useRef(1);
  const last = useRef<Cell | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(1);
  const [canUndo, setCanUndo] = useState(false);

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

  function remember() {
    history.current.push(cells.current.slice());
    if (history.current.length > UNDO_LIMIT) history.current.shift();
    setCanUndo(true);
  }

  function undo() {
    const previous = history.current.pop();
    if (!previous) return;
    cells.current = previous;
    setCanUndo(history.current.length > 0);
    redraw();
  }

  function clear() {
    if (cells.current.some((cell) => cell > 0)) remember();
    cells.current.fill(0);
    redraw();
  }

  useEffect(() => {
    redraw();
  }, []);

  useImperativeHandle(ref, () => ({
    exportCells: () => Array.from(cells.current),
    clear: () => {
      history.current = [];
      setCanUndo(false);
      cells.current.fill(0);
      redraw();
    },
  }));

  function cellAt(event: React.PointerEvent<HTMLCanvasElement>): Cell {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * PIXEL);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * PIXEL);
    return { x: Math.max(0, Math.min(PIXEL - 1, x)), y: Math.max(0, Math.min(PIXEL - 1, y)) };
  }

  function paintTo(next: Cell) {
    const from = last.current ?? next;
    for (const cell of lineCells(from, next)) {
      stamp(cells.current, cell.x, cell.y, toolRef.current, colorRef.current);
    }
    last.current = next;
    redraw();
  }

  function stop() {
    last.current = null;
  }

  return (
    <div className="studio">
      <canvas
        ref={canvasRef}
        width={512}
        height={512}
        className={`pixel-board tool-${tool}`}
        onPointerDown={(event) => {
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            /* injected events have no capture */
          }
          remember();
          last.current = null;
          paintTo(cellAt(event));
        }}
        onPointerMove={(event) => {
          if (!last.current) return;
          paintTo(cellAt(event));
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
      />
      <div className="tools">
        <div className="tool-row">
          {TOOLS.map((item) => (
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
          <button type="button" className="tool" disabled={!canUndo} onClick={undo}>
            undo
          </button>
          <button type="button" className="tool" onClick={clear}>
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
              aria-label={`Color ${index + 1}`}
              onClick={() => {
                colorRef.current = index + 1;
                setColor(index + 1);
                if (toolRef.current === "eraser") {
                  toolRef.current = "pen";
                  setTool("pen");
                }
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
