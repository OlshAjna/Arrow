// 生成两关新手教学：01 基础点击消除（全黑）；02 红爆破 + 蓝反向。
// 写盘前逐关做 validateLevel + 无重叠 + 可解验证。
const fs = require("fs");
const path = require("path");
const core = require("./core/index.js");
const { checkOverlap } = require("./gen3.js");

const W = 720;
const H = 960;

/** 由「尾→头」的格子序列 + 飞行方向生成箭头配置。 */
function makeArrow(id, dir, cellsTailToHead, layer, type) {
  const points = cellsTailToHead.map(([i, j]) => ({
    x: Math.round((i + 0.5) * 40),
    y: Math.round((j + 0.5) * 40),
  }));
  const head = points[points.length - 1];
  const config = {
    id,
    x: head.x,
    y: head.y,
    dir,
    layer,
    points,
  };
  if (type) config.type = type;
  return config;
}

function buildLevel(spec) {
  return {
    id: spec.id,
    name: spec.name,
    width: W,
    height: H,
    lives: 5,
    hints: 2,
    erasers: 0,
    wands: 0,
    intro: spec.intro,
    walls: [],
    arrows: spec.arrows,
  };
}

// ---------- 教学一：基础消除，6 支全黑，朝向各自畅通的边缘 ----------
const levelOne = buildLevel({
  id: "tutorial-basic-01",
  name: "第一关 · 教学",
  intro: {
    title: "欢迎来到益智箭",
    message:
      "点击任意箭头，它会沿箭头朝向飞出棋盘。路径被挡住时会弹回并扣除一颗心。清空全部箭头即可通关。",
  },
  arrows: [
    makeArrow("a001", "up", [[9, 7], [8, 7], [8, 5]], 200),
    makeArrow("a002", "up", [[10, 8], [10, 7]], 240),
    // 左向：末段保持水平，避免箭头尖与身体垂直
    makeArrow("a003", "left", [[5, 10], [5, 9], [4, 9]], 280),
    // 右向：末段保持水平
    makeArrow("a004", "right", [[13, 11], [13, 10], [14, 10]], 320),
    makeArrow("a005", "down", [[9, 15], [8, 15], [8, 16]], 360),
    makeArrow("a006", "down", [[10, 16], [10, 17]], 400),
  ],
});

// ---------- 教学二：红爆破 + 蓝反向，9 支 ----------
const levelTwo = buildLevel({
  id: "tutorial-special-02",
  name: "第二关 · 教学",
  intro: {
    title: "认识特殊箭头",
    message:
      "红色是爆破箭头，点击可清除整条路径上的箭头；蓝色是反向箭头，它会朝外观相反的方向飞出。",
  },
  arrows: [
    // 红色爆破，朝右，末段保持水平；路径上有两支可炸的普通箭头
    makeArrow("a001", "right", [[5, 13], [5, 12], [6, 12]], 200, "bomb"),
    makeArrow("a002", "right", [[9, 12], [10, 12], [11, 12]], 240),
    makeArrow("a003", "right", [[13, 12], [14, 12]], 280),
    // 蓝色反向：直箭头，外观朝下（尖在最下），实际向上飞出
    makeArrow("a004", "down", [[8, 5], [8, 6]], 320, "reverse"),
    // 其余普通箭头，分布在不同朝向
    makeArrow("a005", "up", [[3, 7], [3, 6]], 360),
    makeArrow("a006", "left", [[5, 8], [4, 8]], 400),
    makeArrow("a007", "right", [[14, 6], [15, 6]], 440),
    makeArrow("a008", "down", [[12, 16], [12, 17]], 480),
    makeArrow("a009", "down", [[6, 17], [6, 18]], 520),
  ],
});

// ---------- 验证并写盘 ----------
const targets = [
  [levelOne, "level-001.json"],
  [levelTwo, "level-002.json"],
];

for (const [level, file] of targets) {
  core.validateLevel(level);
  const overlap = checkOverlap(level);
  if (overlap.length > 0) {
    console.error(`${file} 存在重叠：${overlap.join(", ")}`);
    process.exit(1);
  }
  const game = new core.GameCore(level);
  let steps = 0;
  let won = false;
  while (game.status === "playing" && steps < 200) {
    steps += 1;
    let acted = false;
    for (const arrow of game.getArrows()) {
      if (!arrow.alive || !arrow.movable) continue;
      const move = game.checkMove(arrow.id);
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
  won = game.status === "won";
  if (!won) {
    console.error(`${file} 不可解，剩余 ${game.remainingMovable}`);
    process.exit(1);
  }
  const out = path.join(
    __dirname,
    "..",
    "assets",
    "resources",
    "levels",
    file,
  );
  fs.writeFileSync(out, JSON.stringify(level, null, 2), "utf8");
  console.log(`write ${file} arrows=${level.arrows.length} 重叠=0 可解=${won}`);
}
