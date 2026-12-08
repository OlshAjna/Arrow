/* 魔力棒预览流程验证：peek 不改状态，useWand(preset) 按预览消除。 */
const fs = require("fs");
const core = require("./core/index.js");

const level = JSON.parse(
  fs.readFileSync("../assets/resources/levels/level-005.json", "utf8"),
);
const game = new core.GameCore(level);

let failures = 0;
function assert(cond, msg) {
  if (cond) {
    console.log(`  PASS: ${msg}`);
  } else {
    failures += 1;
    console.log(`  FAIL: ${msg}`);
  }
}

const wandsBefore = game.wands;
const aliveBefore = game.getArrows().filter((a) => a.alive).length;

// 1. peek 不消耗道具、不消除箭头
const peek = game.peekWandTargets();
assert(peek.length === 3, `peek 返回 3 个目标（实际 ${peek.length}）`);
assert(game.wands === wandsBefore, "peek 后魔力棒数量不变");
assert(
  game.getArrows().filter((a) => a.alive).length === aliveBefore,
  "peek 后存活箭头数不变",
);
assert(
  peek.every((id) => game.getArrow(id) && game.getArrow(id).alive),
  "peek 目标全部存活",
);
assert(new Set(peek).size === peek.length, "peek 目标无重复");

// 2. 按预览消除
const removed = game.useWand(peek);
assert(
  removed.length === 3 && removed.every((id) => peek.includes(id)),
  "useWand(preset) 消除的正是预览目标",
);
assert(game.wands === wandsBefore - 1, "useWand 消耗 1 个魔力棒");
assert(
  peek.every((id) => !game.getArrow(id).alive),
  "预览目标均已死亡",
);
assert(
  game.getArrows().filter((a) =>a.alive).length === aliveBefore - 3,
  "存活数恰好减少 3",
);

// 3. 预设目标已死时不空消耗
const deadPeek = game.useWand(peek);
assert(deadPeek.length === 0, "全死目标返回空列表");
assert(game.wands === wandsBefore - 1, "全死目标不消耗魔力棒");

// 4. 无预设随机消除仍然可用（关卡只配 1 个棒，手动补 1 个再测）
game.wands = 1;
const removed2 = game.useWand();
assert(removed2.length === 3, `无预设随机消除 3 个（实际 ${removed2.length}）`);
assert(game.wands === 0, "随机消除同样消耗 1 个魔力棒");

// 5. 用完后 peek 仍可工作（peek 不检查道具数），useWand 返回空
const peekAgain = game.peekWandTargets();
assert(peekAgain.length === 3, "道具用完后 peek 仍可预览");
game.wands = 0;
assert(game.useWand().length === 0, "道具为 0 时 useWand 返回空");

console.log(failures === 0 ? "\n全部断言通过" : `\n${failures} 条断言失败`);
process.exit(failures === 0 ? 0 : 1);
