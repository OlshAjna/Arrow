/* 对局核心：固定/反向、提交清除、爆破结算、扣命与失败、重置、快照。 */
const { describe, it, expect } = require("./harness");
const { core, arrow, makeLevel } = require("./helpers");

describe("固定与反向箭头", () => {
  it("固定箭头 checkMove 返回 fixed 且距离 0", () => {
    const level = makeLevel({
      arrows: [
        arrow("f", 100, 100, "up", { type: "fixed" }),
        arrow("m", 100, 800, "down"),
      ],
    });
    const game = new core.GameCore(level);
    const move = game.checkMove("f");
    expect(move.kind).toBe("fixed");
    expect(move.distance).toBe(0);
  });

  it("反向箭头实际移动方向与外观相反", () => {
    const level = makeLevel({
      arrows: [arrow("r", 100, 100, "up", { type: "reverse" })],
    });
    const game = new core.GameCore(level);
    const instance = game.getArrow("r");
    expect(instance.moveDirection).toBe("down");
    expect(game.checkMove("r").direction).toBe("down");
  });
});

describe("清除与胜利", () => {
  it("commitClear 删除箭头，最后一支清除后判 won", () => {
    const level = makeLevel({ arrows: [arrow("a", 100, 100, "up")] });
    const game = new core.GameCore(level);
    expect(game.commitClear("a")).toBe(true);
    expect(game.getArrow("a").alive).toBe(false);
    expect(game.status).toBe("won");
  });

  it("对已死亡箭头 commitClear 返回 false", () => {
    const level = makeLevel({
      arrows: [arrow("a", 100, 100, "up"), arrow("b", 100, 800, "down")],
    });
    const game = new core.GameCore(level);
    game.commitClear("a");
    expect(game.commitClear("a")).toBe(false);
  });
});

describe("爆破结算", () => {
  it("applyBlast 只移除存活目标并返回数量", () => {
    const level = makeLevel({
      arrows: [
        arrow("a", 100, 100, "up"),
        arrow("b", 100, 300, "up"),
        arrow("c", 100, 800, "down"),
      ],
    });
    const game = new core.GameCore(level);
    const cleared = game.applyBlast(["a", "b", "ghost"]);
    expect(cleared).toBe(2);
    expect(game.getArrow("a").alive).toBe(false);
    expect(game.getArrow("c").alive).toBe(true);
  });
});

describe("扣命与失败", () => {
  it("registerBlocked 扣 1 命，1 条命时直接 lost", () => {
    const level = makeLevel({
      lives: 1,
      arrows: [arrow("a", 100, 100, "right"), arrow("b", 500, 100, "left")],
    });
    const game = new core.GameCore(level);
    game.registerBlocked("a", { type: "blocked", blockerId: "b" });
    expect(game.lives).toBe(0);
    expect(game.status).toBe("lost");
  });

  it("非终局扣命后仍为 playing", () => {
    const level = makeLevel({
      arrows: [arrow("a", 100, 100, "right"), arrow("b", 500, 100, "left")],
    });
    const game = new core.GameCore(level);
    game.registerBlocked("a", { type: "fixed" });
    expect(game.lives).toBe(2);
    expect(game.status).toBe("playing");
  });

  it("游戏结束后 registerBlocked 不再生效", () => {
    const level = makeLevel({
      lives: 1,
      arrows: [arrow("a", 100, 100, "up")],
    });
    const game = new core.GameCore(level);
    game.commitClear("a");
    game.registerBlocked("a", { type: "blocked" });
    expect(game.lives).toBe(1);
  });
});

describe("重置与快照", () => {
  it("reset 恢复全部箭头、生命与道具", () => {
    const level = makeLevel({
      erasers: 2,
      arrows: [arrow("a", 100, 100, "up"), arrow("b", 100, 800, "down")],
    });
    const game = new core.GameCore(level);
    game.commitClear("a");
    game.registerBlocked("b", { type: "blocked" });
    game.reset();
    expect(game.getArrow("a").alive).toBe(true);
    expect(game.lives).toBe(3);
    expect(game.erasers).toBe(2);
    expect(game.status).toBe("playing");
  });

  it("snapshot 字段与当前状态一致", () => {
    const level = makeLevel({ arrows: [arrow("a", 100, 100, "up")] });
    const game = new core.GameCore(level);
    const snap = game.snapshot();
    expect(snap.status).toBe("playing");
    expect(snap.lives).toBe(3);
    expect(snap.remainingMovable).toBe(1);
    expect(snap.totalMovable).toBe(1);
  });
});
