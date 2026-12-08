/* 存档管理：默认值、坏档兜底、normalize 类型回退、设置与进度写入、克隆隔离。 */
const { describe, it, expect } = require("./harness");
const { memoryStorage } = require("./helpers");
const { StorageManager } = require("../storage/StorageManager.js");
const SAVE_KEY = StorageManager.SAVE_KEY;

describe("首次运行与坏档兜底", () => {
  it("无存档时返回默认数据", () => {
    const manager = new StorageManager(memoryStorage());
    const data = manager.data;
    expect(data.progress.maxUnlockedOrder).toBe(1);
    expect(data.settings.musicEnabled).toBe(true);
    expect(data.settings.soundEnabled).toBe(true);
    expect(data.settings.vibrationEnabled).toBe(false);
  });

  it("JSON 解析失败时静默回退默认档", () => {
    const adapter = memoryStorage({ [SAVE_KEY]: "{损坏的 JSON" });
    const manager = new StorageManager(adapter);
    expect(manager.data.progress.maxUnlockedOrder).toBe(1);
  });

  it("结构缺失/类型错误逐字段回退", () => {
    const bad = {
      progress: { maxUnlockedOrder: "abc", levels: null },
      settings: { musicEnabled: "yes", vibrationEnabled: 1 },
    };
    const adapter = memoryStorage({ [SAVE_KEY]: JSON.stringify(bad) });
    const manager = new StorageManager(adapter);
    const data = manager.data;
    expect(data.progress.maxUnlockedOrder).toBe(1);
    expect(data.settings.musicEnabled).toBe(true);
    expect(data.settings.vibrationEnabled).toBe(false);
  });
});

describe("normalize 保留合法数据", () => {
  it("合法解锁进度与设置被保留", () => {
    const saved = {
      schemaVersion: 1,
      updatedAt: 12345,
      progress: {
        maxUnlockedOrder: 4,
        levels: {
          "shape-frame-01": {
            levelId: "shape-frame-01",
            status: "completed",
            stars: 9,
            completedAt: 888,
          },
        },
      },
      settings: { musicEnabled: false, soundEnabled: false, vibrationEnabled: true },
    };
    const adapter = memoryStorage({ [SAVE_KEY]: JSON.stringify(saved) });
    const manager = new StorageManager(adapter);
    const data = manager.data;
    expect(data.progress.maxUnlockedOrder).toBe(4);
    expect(data.settings.musicEnabled).toBe(false);
    expect(data.settings.vibrationEnabled).toBe(true);
    // 星级被夹到 0..3
    expect(data.progress.levels["shape-frame-01"].stars).toBe(3);
  });
});

describe("写入流程", () => {
  it("updateSettings 合并并持久化", () => {
    const adapter = memoryStorage();
    const manager = new StorageManager(adapter);
    manager.updateSettings({ soundEnabled: false });
    const reloaded = new StorageManager(adapter);
    expect(reloaded.data.settings.soundEnabled).toBe(false);
    expect(reloaded.data.settings.musicEnabled).toBe(true);
  });

  it("recordLevelCompletion 写入通关记录", () => {
    const manager = new StorageManager(memoryStorage());
    const record = manager.recordLevelCompletion("shape-star-03", 2, 999);
    expect(record.status).toBe("completed");
    expect(record.stars).toBe(2);
    expect(manager.getLevelProgress("shape-star-03").completedAt).toBe(999);
  });

  it("setMaxUnlockedOrder 单调不减", () => {
    const manager = new StorageManager(memoryStorage());
    manager.setMaxUnlockedOrder(5);
    manager.setMaxUnlockedOrder(2);
    expect(manager.getMaxUnlockedOrder()).toBe(5);
  });

  it("data 返回克隆，外部修改不影响内部", () => {
    const manager = new StorageManager(memoryStorage());
    const data = manager.data;
    data.progress.maxUnlockedOrder = 99;
    expect(manager.getMaxUnlockedOrder()).toBe(1);
  });
});
