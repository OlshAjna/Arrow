const fs = require("fs");
const path = require("path");

const DX = 40;
const DY = 40;
const X0 = 40;
const X1 = 680;
const Y0 = 40;
const Y1 = 920;
const W = 720;
const H = 960;

const OUT = path.resolve(__dirname, "../assets/resources/levels");

function mulberry32(seed) {
  let a = seed;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 形状掩码（棋盘坐标，y 向下） ----------
function rectFrame(x, y) {
  const inOuter = x >= 100 && x <= 620 && y >= 90 && y <= 870;
  const inInner = x >= 184 && x <= 536 && y >= 174 && y <= 786;
  return inOuter && !inInner;
}

function heart(x, y) {
  const u = (x - 360) / 250;
  const v = (455 - y) / 250;
  const a = u * u + v * v - 1;
  return a * a * a - u * u * v * v * v <= 0;
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const hit =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

const starPoly = (() => {
  const pts = [];
  const cx = 360;
  const cy = 470;
  const outer = 306;
  const inner = 132;
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outer : inner;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return pts;
})();

function star(x, y) {
  return pointInPolygon(x, y, starPoly);
}

function tree(x, y) {
  const crown = pointInPolygon(x, y, [
    [360, 96],
    [96, 700],
    [624, 700],
  ]);
  const trunk = x >= 318 && x <= 402 && y >= 676 && y <= 884;
  return crown || trunk;
}

function fish(x, y) {
  const bx = (x - 350) / 232;
  const by = (y - 480) / 142;
  const body = bx * bx + by * by <= 1;
  const tail = pointInPolygon(x, y, [
    [130, 414],
    [130, 546],
    [34, 480],
  ]);
  return body || tail;
}

function flower(x, y) {
  const petals = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    petals.push([360 + Math.cos(angle) * 162, 470 + Math.sin(angle) * 162]);
  }
  const inPetal = petals.some(([px, py]) => {
    const dx = x - px;
    const dy = y - py;
    return dx * dx + dy * dy <= 88 * 88;
  });
  const dx = x - 360;
  const dy = y - 470;
  return inPetal || dx * dx + dy * dy <= 74 * 74;
}

// ---------- 覆盖采样 ----------
function rowsOf(mask) {
  const rows = [];
  const nY = Math.floor((Y1 - Y0) / DY) + 1;
  const nX = Math.floor((X1 - X0) / DX) + 1;
  for (let r = 0; r < nY; r += 1) {
    const y = Y0 + r * DY;
    const runs = [];
    let start = -1;
    for (let c = 0; c < nX; c += 1) {
      const x = X0 + c * DX;
      const ok = mask(x, y);
      if (ok && start < 0) start = c;
      if (!ok && start >= 0) {
        runs.push({ a: start, b: c - 1 });
        start = -1;
      }
    }
    if (start >= 0) runs.push({ a: start, b: nX - 1 });
    rows.push({ r, y, runs });
  }
  return rows;
}

function buildLevel(mask, seed) {
  const rand = mulberry32(seed);
  const arrows = [];
  let counter = 0;
  const rows = rowsOf(mask);

  for (const row of rows) {
    const rightward = row.r % 2 === 0;
    for (const run of row.runs) {
      const total = run.b - run.a + 1;
      if (total < 2) continue;

      const segs = [];
      let cur = run.a;
      while (cur <= run.b) {
        let len = 2 + (rand() < 0.5 ? 0 : 1);
        const left = run.b - cur + 1;
        if (left - len === 1) len += 1;
        if (left - len < 0) len = left;
        segs.push({ a: cur, b: cur + len - 1 });
        cur += len;
      }

      // 每隔几行，把最外侧那一段换成朝内的爆破箭头
      const bombIndex =
        row.r % 6 === 3 && segs.length >= 2
          ? rightward
            ? segs.length - 1
            : 0
          : -1;

      segs.forEach((seg, i) => {
        const xLeft = X0 + seg.a * DX;
        const xRight = X0 + seg.b * DX;
        const isBomb = i === bombIndex;
        counter += 1;
        const id = `a${String(counter).padStart(3, "0")}`;

        if (isBomb) {
          // 朝内（与所在行方向相反），一次炸掉整行
          if (rightward) {
            arrows.push({
              id,
              x: xLeft,
              y: row.y,
              dir: "left",
              type: "bomb",
              layer: row.r + 1,
              points: [
                { x: xRight, y: row.y },
                { x: xLeft, y: row.y },
              ],
            });
          } else {
            arrows.push({
              id,
              x: xRight,
              y: row.y,
              dir: "right",
              type: "bomb",
              layer: row.r + 1,
              points: [
                { x: xLeft, y: row.y },
                { x: xRight, y: row.y },
              ],
            });
          }
          return;
        }

        if (rightward) {
          arrows.push({
            id,
            x: xRight,
            y: row.y,
            dir: "right",
            layer: row.r + 1,
            points: [
              { x: xLeft, y: row.y },
              { x: xRight, y: row.y },
            ],
          });
        } else {
          arrows.push({
            id,
            x: xLeft,
            y: row.y,
            dir: "left",
            layer: row.r + 1,
            points: [
              { x: xRight, y: row.y },
              { x: xLeft, y: row.y },
            ],
          });
        }
      });
    }
  }

  return arrows;
}

const LEVELS = [
  { file: "level-001", id: "shape-frame-01", name: "第一关 · 方框", mask: rectFrame, seed: 11, hints: 2, erasers: 0, wands: 0 },
  { file: "level-002", id: "shape-heart-02", name: "第二关 · 心形", mask: heart, seed: 22, hints: 2, erasers: 1, wands: 0 },
  { file: "level-003", id: "shape-star-03", name: "第三关 · 星形", mask: star, seed: 33, hints: 2, erasers: 1, wands: 1 },
  { file: "level-004", id: "shape-tree-04", name: "第四关 · 小树", mask: tree, seed: 44, hints: 2, erasers: 1, wands: 1 },
  { file: "level-005", id: "shape-fish-05", name: "第五关 · 小鱼", mask: fish, seed: 55, hints: 2, erasers: 1, wands: 1 },
  { file: "level-006", id: "shape-flower-06", name: "第六关 · 花朵", mask: flower, seed: 66, hints: 2, erasers: 1, wands: 1 },
];

const manifest = { version: 1, levels: [] };

for (const cfg of LEVELS) {
  const arrows = buildLevel(cfg.mask, cfg.seed);
  const level = {
    id: cfg.id,
    name: cfg.name,
    width: W,
    height: H,
    lives: 3,
    hints: cfg.hints,
    erasers: cfg.erasers,
    wands: cfg.wands,
    walls: [],
    arrows,
  };
  fs.writeFileSync(path.join(OUT, `${cfg.file}.json`), JSON.stringify(level, null, 2), "utf8");
  manifest.levels.push({
    levelId: cfg.id,
    order: manifest.levels.length + 1,
    name: cfg.name,
    resource: `levels/${cfg.file}`,
  });
  console.log(`${cfg.file}: ${arrows.length} arrows`);
}

fs.writeFileSync(path.join(OUT, "level-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log("manifest written with", manifest.levels.length, "levels");
