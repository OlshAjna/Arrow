const fs = require("fs");
const file = process.argv[2] || "level-002.json";
const cell = Number(process.argv[3] || 30);
const level = JSON.parse(
  fs.readFileSync(`../assets/resources/levels/${file}`, "utf8"),
);
const cols = Math.ceil(level.width / cell);
const rows = Math.ceil(level.height / cell);
const grid = Array.from({ length: rows }, () => new Array(cols).fill("."));
const chars = { up: "^", right: ">", down: "v", left: "<" };
for (const a of level.arrows) {
  // 用折线中点作为占位，便于看清形状
  const pts = a.points || [];
  const mid = pts.length
    ? pts[Math.floor(pts.length / 2)]
    : { x: a.x, y: a.y };
  const c = Math.min(cols - 1, Math.floor(mid.x / cell));
  const r = Math.min(rows - 1, Math.floor(mid.y / cell));
  grid[r][c] = a.type === "bomb" ? "B" : chars[a.dir];
}
for (const row of grid) console.log(row.join(""));
