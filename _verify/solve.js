const fs = require("fs");
const core = require("./core/index.js");

function solve(level) {
  const game = new core.GameCore(level);
  let steps = 0;
  while (game.status === "playing" && steps < 400) {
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
  return {
    status: game.status,
    remaining: game.getArrows().filter((a) => a.alive && a.movable).length,
    stuck: game
      .getArrows()
      .filter((a) => a.alive && a.movable)
      .map((a) => a.id),
  };
}

const files = fs
  .readdirSync("../assets/resources/levels")
  .filter((f) => f.startsWith("level-0") && f.endsWith(".json"))
  .sort();

for (const file of files) {
  const level = JSON.parse(
    fs.readFileSync(`../assets/resources/levels/${file}`, "utf8"),
  );
  try {
    core.validateLevel(level);
  } catch (e) {
    console.log(`${file}: 校验失败 -> ${e.message}`);
    continue;
  }
  const res = solve(level);
  const bomb = level.arrows.filter((a) => a.type === "bomb").length;
  const fixed = level.arrows.filter((a) => a.type === "fixed").length;
  const reverse = level.arrows.filter((a) => a.type === "reverse").length;
  console.log(
    `${file}: 箭头${level.arrows.length}(炸${bomb}/固${fixed}/反${reverse}) 解法=${res.status} 剩余=${res.remaining} ${res.stuck.length ? "卡住=" + res.stuck.slice(0, 6).join(",") : ""}`,
  );
}
