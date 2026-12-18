import { createRequire } from "module";
import { PIXEL, paintCell } from "./palette.mjs";

const { PNG } = createRequire(import.meta.url)("pngjs");

export function renderGridPng(cells, scale = 8) {
  const width = PIXEL * scale;
  const height = PIXEL * scale;
  const png = new PNG({ width, height });
  for (let y = 0; y < PIXEL; y += 1) {
    for (let x = 0; x < PIXEL; x += 1) {
      const [r, g, b] = paintCell(cells, x, y);
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const index = ((y * scale + dy) * width + (x * scale + dx)) * 4;
          png.data[index] = r;
          png.data[index + 1] = g;
          png.data[index + 2] = b;
          png.data[index + 3] = 255;
        }
      }
    }
  }
  return PNG.sync.write(png);
}
