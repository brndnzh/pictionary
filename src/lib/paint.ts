import type { Stroke } from "./types";

export const CANVAS_SIZE = 700;
export const PAPER = "#f4efe4";
export const GRID = "#e4d9c6";
export const GRID_STEP = 28;

export const INK_COLORS = [
  { id: "ink", value: "#1c2430", label: "Ink" },
  { id: "red", value: "#d23b2f", label: "Red" },
  { id: "orange", value: "#e07a1f", label: "Orange" },
  { id: "yellow", value: "#e2b000", label: "Yellow" },
  { id: "green", value: "#2f8f4e", label: "Green" },
  { id: "teal", value: "#1f8a84", label: "Teal" },
  { id: "blue", value: "#2a4fd6", label: "Blue" },
  { id: "purple", value: "#6d3bd1", label: "Purple" },
  { id: "pink", value: "#d4538b", label: "Pink" },
  { id: "brown", value: "#8a5a32", label: "Brown" },
] as const;

export function paintPaper(ctx: CanvasRenderingContext2D, size = CANVAS_SIZE) {
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  for (let line = GRID_STEP; line < size; line += GRID_STEP) {
    ctx.beginPath();
    ctx.moveTo(line + 0.5, 0);
    ctx.lineTo(line + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, line + 0.5);
    ctx.lineTo(size, line + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function trace(ctx: CanvasRenderingContext2D, points: Stroke["points"], smooth: boolean) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.01, points[0].y);
  } else if (!smooth) {
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  } else {
    for (let index = 1; index < points.length - 1; index += 1) {
      const next = points[index + 1];
      const current = points[index];
      ctx.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (stroke.tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = stroke.size;
    trace(ctx, stroke.points, false);
  } else if (stroke.tool === "brush") {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = stroke.color;
    ctx.globalAlpha = 0.18;
    for (const point of stroke.points) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stroke.tool === "pencil") {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = stroke.size;
    trace(ctx, stroke.points, false);
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(1, stroke.size * 0.7);
    trace(
      ctx,
      stroke.points.map((point) => ({ x: point.x + 0.7, y: point.y - 0.45 })),
      false,
    );
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.color;
    ctx.globalAlpha = 1;
    ctx.lineWidth = stroke.size;
    trace(ctx, stroke.points, true);
  }
  ctx.restore();
}

export function paintInk(ctx: CanvasRenderingContext2D, strokes: Stroke[], size = CANVAS_SIZE) {
  ctx.clearRect(0, 0, size, size);
  for (const stroke of strokes) drawStroke(ctx, stroke);
}

export function toolSize(tool: Stroke["tool"]) {
  if (tool === "pencil") return 2.4;
  if (tool === "pen") return 5;
  if (tool === "brush") return 18;
  return 24;
}
