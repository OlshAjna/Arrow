/* 道具：提示连点与死局不消耗、橡皮擦（含固定箭头）、魔力棒预览一致性。 */
const { describe, it, expect } = require("./harness");
const { core, arrow, makeLevel } = require("./helpers");

describe("提示道具", () => {
  it("返回可清除箭头并消耗一次", () => {
    const level = makeLevel({
      hints: 3,
      arrows: [arrow("a", 100, 100, "up"), arrow("b", 100, 800, "down")],
    });
    const game = new core.GameCore(level);
    const id = game.useHint(null);
    expect(id).toBeTruthy();
    expect(game.hints).toBe(2);
  });

  it("连点提示优先换成另一支箭头", () => {
    const level = makeLevel({
      hints: 3,
      arrows: [
        arrow("a", 100, 100, "up"),
        arrow("b", 100, 800, "down"),
      ],
    });
    const game = new core.GameCore(level);
    const first = game.useHint(null);
    const second = game.useHint(first);
    expect(second).toBeTruthy();
    expect(second !== first).toBe(true);
  });

  it("无可清除箭头时返回 null 且不消耗", () => {
    const level = makeLevel({
      hints: 2,
      arrows: [
        arrow("a", 100, 100, "right"),
        arrow("b", 400, 100, "left"),
      ],
    });
    const game = new core.GameCore(level);
    expect(game.useHint(null)).toBeNull();
    expect(game.hints).toBe(2);
  });
});

describe("橡皮擦", () => {
  it("把普通箭头改成爆破箭头并消耗", () => {
    const level = makeLevel({
      erasers: 1,
      arrows: [arrow("a", 100, 100, "up"), arrow("b", 100, 800, "down")],
    });
    const game = new core.GameCore(level);
    expect(game.useEraser("a")).toBe(true);
    expect(game.getArrow("a").type).toBe("bomb");
    expect(game.erasers).toBe(0);
  });

  it("固定箭头也能被涂改，涂改后可移动", () => {
    const level = makeLevel({
      arrows: [
        arrow("f", 100, 100, "up", { type: "fixed" }),
        arrow("m", 100, 800, "down"),
      ],
    });
    const game = new core.GameCore(level);
    expect(game.useEraser("f")).toBe(true);
    const replaced = game.getArrow("f");
    expect(replaced.type).toBe("bomb");
    expect(replaced.movable).toBe(true);
  });

  it("对爆破箭头使用返回 false，不消耗", () => {
    const level = makeLevel({
      arrows: [
        arrow("bomb", 100, 100, "up", { type: "bomb" }),
        arrow("m", 100, 800, "down"),
      ],
    });
    const game = new core.GameCore(level);
    expect(game.useEraser("bomb")).toBe(false);
    expect(game.erasers).toBe(1);
  });

  it("数量为 0 时返回 false", () => {
    const level = makeLevel({
      erasers: 0,
      arrows: [arrow("a", 100, 100, "up")],
    });
    const game = new core.GameCore(level);
    expect(game.useEraser("a")).toBe(false);
  });
});

describe("魔力棒", () => {
  it("预览目标与实际消除目标一致", () => {
    const level = makeLevel({
      wands: 1,
      arrows: [
        arrow("a", 100, 100, "up"),
        arrow("b", 200, 300, "up"),
        arrow("c", 300, 500, "down"),
        arrow("d", 400, 700, "down"),
      ],
    });
    const game = new core.GameCore(level);
    const preview = game.peekWandTargets();
    const removed = game.useWand(preview);
    expect(removed.slice().sort()).toEqual(preview.slice().sort());
    expect(game.wands).toBe(0);
  });

  it("场上不足 3 支时按实际数量返回", () => {
    const level = makeLevel({
      wands: 1,
      arrows: [arrow("a", 100, 100, "up"), arrow("b", 100, 800, "down")],
    });
    const game = new core.GameCore(level);
    expect(game.peekWandTargets().length).toBe(2);
  });
});
