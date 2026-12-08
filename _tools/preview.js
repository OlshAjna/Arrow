const fs = require("fs");
const path = require("path");

const DIR = path.resolve(__dirname, "../assets/resources/levels");
const COLS = 72;
const ROWS = 48;
const W = 720;
const H = 960;

for (const file of ["level-001", "level-002", "level-003", "level-004", "level-005", "level-006"]) {
  const level = JSON.parse(fs.readFileSync(path.join(DIR, `${file}.json`), "utf8"));
  const canvas = Array.from({ length: ROWS }, () => Array(COLS).fill(" "));
  const put = (x, y, ch) => {
    const c = Math.round((x / W) * (COLS - 1));
    const r = Math.round((y / H) * (ROWS - 1));
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) canvas[r][c] = ch;
  };

  for (const arrow of level.arrows) {
    const pts = arrow.points || [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const steps = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 12));
      for (let s = 0; s <= steps; s += 1) {
        put(a.x + ((b.x - a.x) * s) / steps, a.y + ((b.y - a.y) * s) / steps, "#");
      }
    }
    const tip = pts[pts.length - 1] || { x: arrow.x, y: arrow.y };
    put(tip.x, tip.y, arrow.type === "bomb" ? "B" : ">");
  }

  console.log(`\n=== ${file} (${level.arrows.length} arrows) ===`);
  console.log(canvas.map((row) => row.join("")).join("\n"));
}
