const fs = require("fs");
const core = require("./core/index.js");

function solve(level) {
  const game = new core.GameCore(level);
  let steps = 0;
  while (game.status === "playing" && steps < 500) {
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

const files = fs
  .readdirSync("../assets/resources/levels")
  .filter((f) => f.startsWith("level-0") && f.endsWith(".json"))
  .sort();

const WANT = {
  "level-001.json": { bomb: 1, reverse: 0, fixed: 0 },
  "level-002.json": { bomb: 1, reverse: 1, fixed: 0 },
  "level-003.json": { bomb: 1, reverse: 1, fixed: 0 },
  "level-004.json": { bomb: 2, reverse: 2, fixed: 1 },
  "level-005.json": { bomb: 2, reverse: 2, fixed: 1 },
  "level-006.json": { bomb: 2, reverse: 2, fixed: 1 },
};

for (const file of files) {
  const level = JSON.parse(
    fs.readFileSync(`../assets/resources/levels/${file}`, "utf8"),
  );
  if (!solve(level)) {
    console.log(`${file}: 初始不可解，跳过`);
    continue;
  }
  const want = WANT[file];
  const count = { bomb: 0, reverse: 0, fixed: 0 };
  // 候选：优先挑离边缘较远(更靠内)的普通箭头
  const normal = level.arrows
    .filter((a) => !a.type || a.type === "normal")
    .sort((a, b) => b.layer - a.layer);

  for (const arrow of normal) {
    for (const type of ["bomb", "reverse", "fixed"]) {
      if (count[type] >= want[type]) continue;
      if (arrow.type === type) continue;
      const orig = arrow.type || "normal";
      arrow.type = type;
      if (solve(level)) {
        count[type] += 1;
        break; // 保留该转换
      }
      arrow.type = orig;
    }
  }
  fs.writeFileSync(
    `../assets/resources/levels/${file}`,
    JSON.stringify(level, null, 2),
    "utf8",
  );
  console.log(
    `${file}: 最终 炸${count.bomb}/反${count.reverse}/固${count.fixed} 可解=${solve(level)}`,
  );
}
