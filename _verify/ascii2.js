const fs = require("fs");
const file = process.argv[2] || "level-002.json";
const cell = Number(process.argv[3] || 24);
const level = JSON.parse(
  fs.readFileSync(`../assets/resources/levels/${file}`, "utf8"),
);
const cols = Math.ceil(level.width / cell);
const rows = Math.ceil(level.height / cell);
const grid = Array.from({ length: rows }, () => new Array(cols).fill("."));
const chars = { up: "^", right: ">", down: "v", left: "<" };

function stamp(x, y, ch) {
  const c = Math.min(cols - 1, Math.max(0, Math.floor(x / cell)));
  const r = Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
  if (grid[r][c] === "." || ch !== "#") grid[r][c] = ch;
}

for (const a of level.arrows) {
  const ch = a.type === "bomb" ? "B" : "#";
  const pts = a.points || [];
  if (pts.length >= 2) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p = pts[i];
      const q = pts[i + 1];
      const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / (cell / 2)));
      for (let s = 0; s <= steps; s += 1) {
        stamp(p.x + ((q.x - p.x) * s) / steps, p.y + ((q.y - p.y) * s) / steps, ch);
      }
    }
    const tip = pts[pts.length - 1];
    stamp(tip.x, tip.y, chars[a.dir]);
  } else {
    stamp(a.x, a.y, chars[a.dir]);
  }
}
for (const row of grid) console.log(row.join(""));
