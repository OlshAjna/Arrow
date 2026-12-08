/* 关卡校验：非法配置必须抛错；六个真实关卡与清单一致且全部通过。 */
const fs = require("fs");
const path = require("path");
const { describe, it, expect } = require("./harness");
const { core, arrow, makeLevel, realLevel } = require("./helpers");

function expectValidationError(level, fragment) {
  let message = "";
  try {
    core.validateLevel(level);
  } catch (error) {
    message = error.message;
  }
  expect(message.includes(fragment)).toBe(true);
}

describe("validateLevel 非法配置", () => {
  it("缺少 id", () => {
    expectValidationError(makeLevel({ id: "", arrows: [arrow("a", 100, 100, "up")] }), "id 不能为空");
  });

  it("width 非正数", () => {
    expectValidationError(
      makeLevel({ width: 0, arrows: [arrow("a", 100, 100, "up")] }),
      "width",
    );
  });

  it("lives 非正整数", () => {
    expectValidationError(
      makeLevel({ lives: 0, arrows: [arrow("a", 100, 100, "up")] }),
      "lives",
    );
  });

  it("hints 为负数", () => {
    expectValidationError(
      makeLevel({ hints: -1, arrows: [arrow("a", 100, 100, "up")] }),
      "hints",
    );
  });

  it("箭头 id 重复", () => {
    expectValidationError(
      makeLevel({ arrows: [arrow("a", 100, 100, "up"), arrow("a", 100, 800, "down")] }),
      "重复 id",
    );
  });

  it("锚点超出棋盘", () => {
    expectValidationError(
      makeLevel({ arrows: [arrow("a", 800, 100, "up")] }),
      "超出棋盘",
    );
  });

  it("方向非法", () => {
    expectValidationError(
      makeLevel({ arrows: [arrow("a", 100, 100, "sideways")] }),
      "方向非法",
    );
  });

  it("全部是固定箭头（无可移动）", () => {
    expectValidationError(
      makeLevel({
        arrows: [
          arrow("a", 100, 100, "up", { type: "fixed" }),
          arrow("b", 100, 800, "down", { type: "fixed" }),
        ],
      }),
      "可移动箭头",
    );
  });

  it("箭头锚点落在墙体内", () => {
    expectValidationError(
      makeLevel({
        arrows: [
          arrow("a", 100, 100, "up"),
          arrow("b", 400, 400, "down"),
        ],
        walls: [{ id: "w1", x: 80, y: 80, width: 120, height: 120 }],
      }),
      "墙体",
    );
  });
});

describe("真实关卡与清单", () => {
  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "..", "assets", "resources", "levels", "level-manifest.json"),
      "utf8",
    ),
  );

  it("清单包含 8 个关卡且顺序唯一", () => {
    expect(manifest.levels.length).toBe(8);
    const orders = manifest.levels.map((item) => item.order);
    expect(new Set(orders).size).toBe(8);
  });

  for (let n = 1; n <= 8; n += 1) {
    it(`level-00${n} 通过校验且 id 与清单一致`, () => {
      const level = realLevel(n);
      core.validateLevel(level); // 不抛错即通过
      const summary = manifest.levels.find((item) => item.order === n);
      expect(level.id).toBe(summary.levelId);
      expect(summary.resource).toBe(`levels/level-00${n}`);
    });
  }
});
