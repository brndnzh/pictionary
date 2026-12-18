import fs from "fs";
import path from "path";

let cached: string | null = null;

/** The checkout root, found by walking up to the package.json that declares workspaces. */
export function repoRoot() {
  if (cached) return cached;
  let dir = process.cwd();
  for (;;) {
    const manifest = path.join(dir, "package.json");
    if (fs.existsSync(manifest)) {
      try {
        if (JSON.parse(fs.readFileSync(manifest, "utf8")).workspaces) {
          cached = dir;
          return dir;
        }
      } catch {
        /* keep climbing */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  cached = process.cwd();
  return cached;
}

/** Both apps share one local save. PICTIONARY_DATA_DIR moves it. */
export function dataDir() {
  return process.env.PICTIONARY_DATA_DIR || path.join(repoRoot(), "data");
}
