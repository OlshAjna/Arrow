/* 碰撞与射线：rayAABB slab 算法、castRay 阻挡、爆破遇墙不穿越。 */
const { describe, it, expect } = require("./harness");
const { core, arrow, makeLevel } = require("./helpers");

describe("rayAABB 射线与包围盒", () => {
  const box = { x: 100, y: 90, width: 50, height: 20 };

  it("水平射线从左侧命中，返回入射距离", () => {
    const t = core.rayAABB({ x: 10, y: 100 }, { x: 1, y: 0 }, box);
    expect(t).toBeCloseTo(90);
  });

  it("射线偏离盒子，返回 null", () => {
    const t = core.rayAABB({ x: 10, y: 200 }, { x: 1, y: 0 }, box);
    expect(t).toBeNull();
  });

  it("起点在盒内，返回 0", () => {
    const t = core.rayAABB({ x: 120, y: 100 }, { x: 1, y: 0 }, box);
    expect(t).toBeCloseTo(0);
  });

  it("竖直射线命中盒子顶边", () => {
    const t = core.rayAABB({ x: 125, y: 10 }, { x: 0, y: 1 }, box);
    expect(t).toBeCloseTo(80);
  });

  it("射线背向盒子，返回 null", () => {
    // 盒子在右侧，射线却朝左 → 不相交
    const t = core.rayAABB({ x: 50, y: 100 }, { x: -1, y: 0 }, box);
    expect(t).toBeNull();
  });
});

describe("checkMove 阻挡判定", () => {
  it("路径被另一支箭头挡住 → blocked，距离等于到其包围盒", () => {
    const level = makeLevel({
      arrows: [
        arrow("a", 100, 200, "right"),
        arrow("b", 400, 200, "left"),
      ],
    });
    const game = new core.GameCore(level);
    const move = game.checkMove("a");
    expect(move.kind).toBe("blocked");
    expect(move.hit.targetKind).toBe("arrow");
    expect(move.hit.targetId).toBe("b");
    // 距离等于从 A 箭尖到 B 真实包围盒左缘
    expect(move.distance).toBeCloseTo(game.getArrow("b").bounds.x - 100);
  });

  it("无阻挡路径 → clear", () => {
    const level = makeLevel({ arrows: [arrow("a", 100, 200, "up")] });
    const game = new core.GameCore(level);
    expect(game.checkMove("a").kind).toBe("clear");
  });

  it("墙体优先作为阻挡物", () => {
    const level = makeLevel({
      arrows: [arrow("a", 100, 900, "right")],
      walls: [
        { id: "w1", x: 300, y: 880, width: 30, height: 80 },
      ],
    });
    const game = new core.GameCore(level);
    const move = game.checkMove("a");
    expect(move.kind).toBe("blocked");
    expect(move.hit.targetKind).toBe("wall");
    expect(move.distance).toBeCloseTo(200);
  });

  it("折线箭头自身末段不会自撞", () => {
    const level = makeLevel({
      arrows: [
        arrow("a", 100, 100, "right", {
          points: [
            { x: 100, y: 300 },
            { x: 100, y: 100 },
            { x: 300, y: 100 },
          ],
        }),
      ],
    });
    const game = new core.GameCore(level);
    expect(game.checkMove("a").kind).toBe("clear");
  });
});

describe("爆破箭头遇墙", () => {
  function build() {
    const level = makeLevel({
      arrows: [
        arrow("bomb", 100, 500, "right", { type: "bomb" }),
        arrow("before", 200, 500, "left"),
        arrow("after", 500, 500, "left"),
      ],
      walls: [
        { id: "w1", x: 300, y: 480, width: 30, height: 40 },
      ],
    });
    return new core.GameCore(level);
  }

  it("墙前目标被收集，墙后目标不穿越", () => {
    const game = build();
    const move = game.checkMove("bomb");
    expect(move.kind).toBe("bomb");
    expect(move.targets).toContain("before");
    expect(move.targets.includes("after")).toBeFalsy();
  });
});
