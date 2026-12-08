/* 测试公共夹具：关卡/箭头构造、内存存储、真实关卡读取、黑盒玩家。 */
const fs = require("fs");
const path = require("path");
const core = require("../core/index.js");

function arrow(id, x, y, dir, extra = {}) {
  return { id, x, y, dir, layer: 1, ...extra };
}

function makeLevel(overrides = {}) {
  return {
    id: "test-level",
    name: "测试关卡",
    width: 720,
    height: 960,
    lives: 3,
    hints: 2,
    erasers: 1,
    wands: 1,
    arrows: [],
    walls: [],
    ...overrides,
  };
}

/** 内存版 KeyValueStorage，替代 CocosLocalStorage（不依赖 cc）。 */
function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    _dump() {
      return Object.fromEntries(map);
    },
  };
}

function realLevel(number) {
  const file = path.join(
    __dirname,
    "..",
    "..",
    "assets",
    "resources",
    "levels",
    `level-00${number}.json`,
  );
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * 黑盒玩家：只通过 GameCore 公开 API 模拟真人操作。
 * 优先消除 clear/bomb；全部被挡时按 blocked/fixed 扣命后继续，直到终局。
 */
function playThrough(levelOrGame) {
  const game =
    levelOrGame instanceof core.GameCore
      ? levelOrGame
      : new core.GameCore(levelOrGame);
  let moves = 0;
  let blockedHits = 0;
  let guard = 0;

  while (game.status === "playing" && guard < 500) {
    guard += 1;
    let acted = false;

    for (const candidate of game.getArrows()) {
      if (!candidate.alive || !candidate.movable) continue;
      let move;
      try {
        move = game.checkMove(candidate.id);
      } catch {
        continue;
      }
      if (move.kind === "clear") {
        game.commitClear(candidate.id);
        acted = true;
        moves += 1;
        break;
      }
      if (move.kind === "bomb") {
        game.applyBlast(move.targets || []);
        game.commitClear(candidate.id);
        acted = true;
        moves += 1;
        break;
      }
    }

    if (acted) continue;

    const blocked = game
      .getArrows()
      .find((candidate) => {
        if (!candidate.alive || !candidate.movable) return false;
        try {
          return game.checkMove(candidate.id).kind === "blocked";
        } catch {
          return false;
        }
      });

    if (blocked) {
      const move = game.checkMove(blocked.id);
      game.registerBlocked(blocked.id, {
        type: "blocked",
        blockerId: move.hit ? move.hit.targetId : undefined,
      });
      blockedHits += 1;
    } else {
      const fixed = game.getArrows().find((candidate) => candidate.alive && !candidate.movable);
      if (fixed) {
        game.registerBlocked(fixed.id, { type: "fixed" });
        blockedHits += 1;
      } else {
        break;
      }
    }
  }

  return {
    status: game.status,
    moves,
    blockedHits,
    lives: game.lives,
    remaining: game.getArrows().filter((a) => a.alive && a.movable).length,
  };
}

module.exports = {
  core,
  arrow,
  makeLevel,
  memoryStorage,
  realLevel,
  playThrough,
};
