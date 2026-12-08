/* 黑盒端到端：六个真实关卡只用公开 API 通关；失败路径；道具介入后仍可通关。 */
const { describe, it, expect } = require("./harness");
const { core, arrow, makeLevel, realLevel, playThrough } = require("./helpers");

describe("八关端到端通关", () => {
  for (let n = 1; n <= 8; n += 1) {
    it(`第 ${n} 关通过公开 API 玩到 won`, () => {
      const result = playThrough(realLevel(n));
      expect(result.status).toBe("won");
      expect(result.remaining).toBe(0);
      expect(result.lives).toBeGreaterThan(0);
    });
  }
});

describe("失败路径", () => {
  it("双向对堵、1 条命时玩到 lost", () => {
    const level = makeLevel({
      lives: 1,
      arrows: [
        arrow("a", 100, 100, "right"),
        arrow("b", 400, 100, "left"),
      ],
    });
    const result = playThrough(level);
    expect(result.status).toBe("lost");
    expect(result.lives).toBe(0);
    expect(result.blockedHits).toBeGreaterThan(0);
  });
});

describe("道具介入流程", () => {
  it("先用提示/橡皮擦/魔力棒，再通关星星关", () => {
    const level = realLevel(5);
    const game = new core.GameCore(level);

    // 提示：拿到一支可处理箭头
    const hintId = game.useHint(null);
    expect(hintId).toBeTruthy();

    // 橡皮擦：把提示目标（若非爆破）涂成爆破箭头
    const target = game.getArrow(hintId);
    if (target.type !== "bomb") {
      expect(game.useEraser(hintId)).toBe(true);
    }

    // 魔力棒：按预览消除
    const preview = game.peekWandTargets();
    if (preview.length > 0) {
      game.useWand(preview);
    }

    const result = playThrough(game);
    expect(result.status).toBe("won");
    expect(result.remaining).toBe(0);
  });
});
