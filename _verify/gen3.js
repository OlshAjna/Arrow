// 生成多拐角、长度不定、且互不重叠的箭头关卡，并在写盘前用核心逻辑验证可解。
const fs = require("fs");
const core = require("./core/index.js");

const W = 720;
const H = 960;
const CELL = 40;
const COLS = W / CELL;
const ROWS = H / CELL;
const LINE_W = 7;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIR_LIST = ["up", "right", "down", "left"];
const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function solve(level) {
  const game = new core.GameCore(level);
  let steps = 0;
  while (game.status === "playing" && steps < 800) {
    steps += 1;
    let acted = false;
    for (const arrow of game.getArrows()) {
      if (!arrow.alive || !arrow.movable) continue;
      let move;
      try {
        move = game.checkMove(arrow.id);
      } catch (e) {
        continue;
      }
      if (move.kind === "bomb") {
        game.applyBlast(move.targets || []);
        game.commitClear(arrow.id);
        acted = true;
        break;
      }
      if (move.kind === "clear") {
        game.commitClear(arrow.id);
        acted = true;
        break;
      }
    }
    if (!acted) break;
  }
  return game.status === "won";
}

// ---------- 形状 ----------
function in_star(u, v, points) {
  let inside = false;
  let j = points.length - 1;
  for (let i = 0; i < points.length; j = i++) {
    const xi = points[i][0], yi = points[i][1];
    const xj = points[j][0], yj = points[j][1];
    if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}
const STAR = [];
for (let k = 0; k < 10; k++) {
  const r = k % 2 === 0 ? 0.82 : 0.36;
  const a = -Math.PI / 2 + (k * Math.PI) / 5;
  STAR.push([Math.cos(a) * r, Math.sin(a) * r]);
}
// 迷宫内部通道（竖线 / 横线）
const MAZE_V_LINES = [0.45, 0.0, -0.45];
const MAZE_H_LINES = [0.35, -0.1, -0.5];
const MAZE_HALF = 0.1;

// 迷宫关：格子的推荐走向。外框沿框走；竖线通道垂直走、横线通道水平走；交叉点皆可
function mazeTangent(i, j) {
  const cx = (i + 0.5) * CELL;
  const cy = (j + 0.5) * CELL;
  const u = (cx - W / 2) / (W / 2);
  const v = (cy - H / 2) / (H / 2);
  const m = Math.max(Math.abs(u), Math.abs(v));
  if (m >= 0.82) {
    // 外框四条边
    if (Math.abs(v) >= Math.abs(u)) return ["left", "right"];
    return ["up", "down"];
  }
  const inV = MAZE_V_LINES.some((vl) => Math.abs(u - vl) <= MAZE_HALF);
  const inH = MAZE_H_LINES.some((hl) => Math.abs(v - hl) <= MAZE_HALF);
  if (inV && inH) return ["up", "down", "left", "right"];
  if (inV) return ["up", "down"];
  if (inH) return ["left", "right"];
  return ["up", "down", "left", "right"];
}

const SHAPES = {
  "shape-frame-01": {
    // 照抄参考图排版：矩形迷宫 = 外框 + 内部纵横通道，箭头沿通道排列、多拐角
    bent: true,
    ring: true,
    maze: true,
    pred: (u, v) => {
      const m = Math.max(Math.abs(u), Math.abs(v));
      if (m >= 0.82 && m <= 1.0) return true;
      if (Math.abs(v) <= 0.72 && MAZE_V_LINES.some((vl) => Math.abs(u - vl) <= MAZE_HALF)) return true;
      if (Math.abs(u) <= 0.72 && MAZE_H_LINES.some((hl) => Math.abs(v - hl) <= MAZE_HALF)) return true;
      return false;
    },
  },
  "shape-heart-02": {
    bent: true,
    ring: false,
    pred: (u, v) => {
      const x = u * 1.35;
      const y = -v * 1.35 + 0.15;
      return Math.pow(x * x + y * y - 0.75, 3) - x * x * Math.pow(y, 3) * 0.6 - 0.05 <= 0;
    },
  },
  "shape-star-03": { bent: true, ring: false, pred: (u, v) => in_star(u, v * 0.95, STAR) },
  "shape-tree-04": {
    bent: true,
    ring: false,
    pred: (u, v) => {
      if (Math.abs(u) < 0.2 && v >= 0.45 && v <= 0.95) return true;
      if (v >= -0.95 && v <= 0.5) {
        const t = (v + 0.95) / 1.45;
        return Math.abs(u) <= 0.75 * t;
      }
      return false;
    },
  },
  "shape-fish-05": {
    bent: true,
    ring: false,
    pred: (u, v) => {
      if (Math.pow((u - 0.1) / 0.62, 2) + Math.pow(v / 0.4, 2) <= 1) return true;
      if (u <= -0.5) {
        const t = (-0.5 - u) / 0.45;
        return Math.abs(v) <= 0.36 * t;
      }
      return false;
    },
  },
  "shape-maze-06": {
    // 整版密排（迷宫式），按参考图铺满整个棋盘
    bent: true,
    ring: false,
    pred: (u, v) => Math.max(Math.abs(u), Math.abs(v)) <= 1.0,
  },
};
const NAMES = {
  "shape-frame-01": "第一关 · 方框",
  "shape-heart-02": "第二关 · 心形",
  "shape-star-03": "第三关 · 星星",
  "shape-tree-04": "第四关 · 小树",
  "shape-fish-05": "第五关 · 小鱼",
  "shape-maze-06": "第六关 · 迷宫",
};

function genLevel(idx, levelId, seed) {
  const { bent, ring, maze, pred: predicate } = SHAPES[levelId];
  // 沿“通道切向”拐弯的形状：迷宫用 mazeTangent，环用 ringTangent
  const tangent = ring || maze ? (maze ? mazeTangent : ringTangent) : null;
  const rng = mulberry32(seed);
  const inside = [];
  const occupied = [];
  const reserved = [];
  for (let j = 0; j < ROWS; j++) {
    inside.push([]);
    occupied.push([]);
    reserved.push([]);
    for (let i = 0; i < COLS; i++) {
      const u = ((i + 0.5) * CELL - W / 2) / (W / 2);
      const v = ((j + 0.5) * CELL - H / 2) / (H / 2);
      const hit = predicate(u, v);
      inside[j].push(hit);
      occupied[j].push(false);
      reserved[j].push(false);
    }
  }
  const inB = (i, j) => i >= 0 && i < COLS && j >= 0 && j < ROWS;
  const free = (i, j) => inB(i, j) && inside[j][i] && !occupied[j][i] && !reserved[j][i];

  // 环形关：格子的推荐走向（沿环带切向）。更接近上下边缘 → 水平走；更接近左右边缘 → 垂直走
  const ringTangent = (i, j) => {
    const u = Math.abs((i + 0.5) * CELL - W / 2) / (W / 2);
    const v = Math.abs((j + 0.5) * CELL - H / 2) / (H / 2);
    if (v >= u) return ["left", "right"];
    return ["up", "down"];
  };

  const order = [];
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      if (inside[j][i]) order.push([i, j]);
    }
  }
  for (let k = order.length - 1; k > 0; k--) {
    const m = Math.floor(rng() * (k + 1));
    const tmp = order[k];
    order[k] = order[m];
    order[m] = tmp;
  }

  const center = (i, j) => [(i + 0.5) * CELL, (j + 0.5) * CELL];

  const arrows = [];
  for (const [i, j] of order) {
    if (occupied[j][i] || reserved[j][i]) continue;
    // 头朝向最近的棋盘边缘
    const cx = (i + 0.5) * CELL;
    const cy = (j + 0.5) * CELL;
    let d = "left";
    let best = cx;
    if (W - cx < best) { best = W - cx; d = "right"; }
    if (cy < best) { best = cy; d = "up"; }
    if (H - cy < best) { best = H - cy; d = "down"; }
    const [di, dj] = DIRS[d];

    const first = [i - di, j - dj];
    if (!free(first[0], first[1])) continue;

    const cells = [[i, j], first];
    // 长度不定：最短 2 格（直线），更长的尽量带拐角
    const targetLen = tangent
      ? 2 + Math.floor(rng() * 3.6) // 迷宫/环：2..5 格
      : 2 + Math.floor(rng() * 4.6); // 2..6 格
    // 向后扩展必须沿“头方向的反向”走，否则会原地折返成退化线段
    let curDir = OPPOSITE[d];
    let bends = 0;
    while (cells.length < targetLen) {
      // —— 拐角决策：尽量减少直线箭头 ——
      let candidates = [];
      if (bent) {
        let wantBend = false;
        if (tangent) {
          // 迷宫/环：沿通道切向拐，转弯概率中等
          wantBend = rng() < 0.65;
        } else {
          // 至少 3 格的第一处拐点必弯；之后每一步大概率继续弯
          wantBend = (cells.length === 2 && targetLen >= 3) || rng() < 0.85;
        }
        if (wantBend) {
          if (tangent) {
            const cell = cells[cells.length - 1];
            candidates = tangent(cell[0], cell[1]).filter((t) => t !== OPPOSITE[curDir]);
            if (candidates.length === 0) candidates = [curDir];
          } else {
            const perp = rng() < 0.5 ? 1 : -1;
            const ix = DIR_LIST.indexOf(curDir);
            candidates = [DIR_LIST[(ix + perp + 4) % 4]];
          }
        }
      }
      if (candidates.length > 0) {
        const bentDir = candidates[Math.floor(rng() * candidates.length)];
        const [bi, bj] = DIRS[bentDir];
        const last = cells[cells.length - 1];
        const bn = [last[0] + bi, last[1] + bj];
        if (free(bn[0], bn[1])) {
          curDir = bentDir;
          bends += 1;
          cells.push(bn);
          continue;
        }
        // 拐角放不下则沿原方向延伸
      }
      const [si, sj] = DIRS[curDir];
      const last = cells[cells.length - 1];
      const nxt = [last[0] + si, last[1] + sj];
      if (!free(nxt[0], nxt[1])) break;
      cells.push(nxt);
    }

    // 头部指向的格子必须保留为空
    const hd = [i + di, j + dj];
    if (inB(hd[0], hd[1]) && (occupied[hd[1]][hd[0]] || reserved[hd[1]][hd[0]])) continue;

    for (const [ci, cj] of cells) occupied[cj][ci] = true;
    if (inB(hd[0], hd[1])) reserved[hd[1]][hd[0]] = true;

    const pts = cells
      .slice()
      .reverse()
      .map(([ci, cj]) => {
        const p = center(ci, cj);
        return { x: p[0], y: p[1] };
      });
    const tip = pts[pts.length - 1];
    arrows.push({
      id: "a%03d".replace("%03d", String(arrows.length + 1).padStart(3, "0")),
      x: Math.round(tip.x),
      y: Math.round(tip.y),
      dir: d,
      layer: 500 - Math.round(Math.min(tip.x, W - tip.x, tip.y, H - tip.y)),
      points: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
    });
  }

  return {
    id: levelId,
    name: NAMES[levelId],
    width: W,
    height: H,
    lives: 3,
    hints: 2,
    erasers: idx === 0 ? 0 : 1,
    wands: idx === 0 ? 0 : 1,
    walls: [],
    arrows,
  };
}

// ---------- 重叠检查（线段间最小距离） ----------
function segDist(a1, a2, b1, b2) {
  const d1 = a2[0] - a1[0], d2 = a2[1] - a1[1];
  const e1 = b2[0] - b1[0], e2 = b2[1] - b1[1];
  const dx = a1[0] - b1[0], dy = a1[1] - b1[1];
  const a = d1 * d1 + d2 * d2;
  const b = d1 * e1 + d2 * e2;
  const c = e1 * e1 + e2 * e2;
  const f = d1 * dx + d2 * dy;
  const g = e1 * dx + e2 * dy;
  let det = a * c - b * b;
  let s, t;
  if (Math.abs(det) < 1e-9) {
    s = 0; t = a > 1e-9 ? f / a : 0;
  } else {
    s = (b * g - c * f) / det;
    t = (a * g - b * f) / det;
  }
  s = Math.max(0, Math.min(1, s));
  t = Math.max(0, Math.min(1, t));
  const dx1 = dx + d1 * s - e1 * t;
  const dy1 = dy + d2 * s - e2 * t;
  return Math.hypot(dx1, dy1);
}

function checkOverlap(level) {
  const segs = [];
  for (const a of level.arrows) {
    const pts = a.points || [[a.x, a.y]];
    for (let k = 0; k < pts.length - 1; k++) {
      segs.push([[pts[k].x, pts[k].y], [pts[k + 1].x, pts[k + 1].y], a.id]);
    }
  }
  const bad = [];
  for (let i = 0; i < segs.length; i++) {
    for (let k = i + 1; k < segs.length; k++) {
      if (segs[i][2] === segs[k][2]) continue;
      const dist = segDist(segs[i][0], segs[i][1], segs[k][0], segs[k][1]);
      if (dist < 3) bad.push(`${segs[i][2]}-${segs[k][2]}@${dist.toFixed(1)}`);
    }
  }
  return bad;
}

const ids = Object.keys(SHAPES);

module.exports = { genLevel, checkOverlap, solve, SHAPES, NAMES };

if (require.main === module) {
for (let idx = 0; idx < ids.length; idx++) {
  const levelId = ids[idx];
  let level = null;
  let overlap = [];
  for (let seed = 1; seed <= 60; seed++) {
    const candidate = genLevel(idx, levelId, 1000 + idx * 97 + seed);
    let valid = true;
    try {
      core.validateLevel(candidate);
    } catch (e) {
      valid = false;
    }
    if (valid && candidate.arrows.length >= 12) {
      overlap = checkOverlap(candidate);
      if (overlap.length === 0 && solve(candidate)) {
        level = candidate;
        break;
      }
    }
  }
  if (!level) {
    console.log(`${levelId}: 60 次尝试仍未找到可解方案`);
    process.exit(1);
  }
  const path = `../assets/resources/levels/level-${String(idx + 1).padStart(3, "0")}.json`;
  fs.writeFileSync(path, JSON.stringify(level, null, 2), "utf8");
  console.log(`write ${path} arrows=${level.arrows.length} 重叠=${overlap.length}`);
}
}
