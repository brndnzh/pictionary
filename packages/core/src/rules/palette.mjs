export const PIXEL = 32;
export const PIXEL_COUNT = PIXEL * PIXEL;

export const PALETTE = [
  "#f3ead7",
  "#1a120c",
  "#d23b2f",
  "#e07a1f",
  "#f2c14e",
  "#3d8f4a",
  "#2a6fdb",
  "#7a4cc4",
  "#f2a3c7",
  "#8a5a32",
  "#f7f7f2",
  "#5c6b7a",
];

const RGB = PALETTE.map((hex) => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
]);

export function sanitizeCells(input) {
  if (!Array.isArray(input) || input.length !== PIXEL_COUNT) return null;
  const cells = [];
  for (const value of input) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n >= PALETTE.length) return null;
    cells.push(n);
  }
  return cells;
}

export function inkCount(cells) {
  let ink = 0;
  for (const cell of cells) if (cell > 0) ink += 1;
  return ink;
}

/** Channel-major RGB, length 3 * 32 * 32. Same picture as the index grid. */
export function toRgbTensor(cells) {
  const tensor = new Uint8Array(3 * PIXEL_COUNT);
  for (let i = 0; i < PIXEL_COUNT; i += 1) {
    const [r, g, b] = RGB[cells[i]] ?? RGB[0];
    tensor[i] = r;
    tensor[PIXEL_COUNT + i] = g;
    tensor[2 * PIXEL_COUNT + i] = b;
  }
  return tensor;
}

export function paintCell(cells, x, y) {
  return RGB[cells[y * PIXEL + x]] ?? RGB[0];
}
