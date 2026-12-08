import { _decorator, Color, Component, Graphics, Label, Node } from "cc";
import { UIManager } from "../app/UIManager";
import { GameManager } from "../app/GameManager";
import {
  bindPressFeedback,
  createLabelNode,
  drawRoundRect,
  ensureTransform,
} from "./UiKit";

const { ccclass } = _decorator;

const DESIGN_W = 800;
const DESIGN_H = 1200;
const INK = new Color(20, 20, 20, 255);
const MUTED = new Color(160, 160, 160, 255);
const PAPER = new Color(255, 255, 255, 255);
const RED = new Color(214, 64, 64, 255);
const LINE = new Color(226, 226, 226, 255);

const COLS = 3;
const CELL = 180;
const GAP = 26;
const START_Y = 260;

@ccclass("LevelSelectPage")
export class LevelSelectPage extends Component {
  private g!: Graphics;
  private levelContainer!: Node;
  private refreshToken = 0;
  private progressLabel!: Label;

  onLoad(): void {
    ensureTransform(this.node, DESIGN_W, DESIGN_H);
    this.g = this.node.addComponent(Graphics);
    this.drawBackground();
    this.createHeader();
    this.progressLabel = createLabelNode(
      this.node,
      "Progress",
      "",
      20,
      MUTED,
      400,
      32,
      0,
      400,
    );
    this.levelContainer = new Node("LevelContainer");
    this.levelContainer.layer = this.node.layer;
    this.node.addChild(this.levelContainer);
    this.levelContainer.setPosition(0, 0, 0);
  }

  /**
   * 每次进入页面时刷新。
   * 用 token 防止「快速来回切页」时两次异步刷新互相覆盖，出现重复格子。
   */
  public async refresh(): Promise<void> {
    const token = (this.refreshToken += 1);
    const manager = await GameManager.create();
    if (token !== this.refreshToken) {
      return;
    }

    this.levelContainer.removeAllChildren();

    const levels = manager.allLevels;
    const cols = Math.min(COLS, Math.max(1, levels.length));
    const startX = -((cols - 1) * (CELL + GAP)) / 2;

    levels.forEach((level, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      this.createLevelCell(
        level.levelId,
        level.order,
        startX + col * (CELL + GAP),
        START_Y - row * (CELL + GAP),
        manager.isLevelUnlocked(level.levelId),
        manager.getLevelStars(level.levelId),
      );
    });

    const cleared = levels.filter(
      (level) => manager.getLevelStars(level.levelId) > 0,
    ).length;
    this.progressLabel.string = `已通关 ${cleared} / ${levels.length}`;
  }

  private drawBackground(): void {
    const g = this.g;
    g.clear();
    g.fillColor = PAPER;
    g.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    g.fill();
  }

  private createHeader(): void {
    createLabelNode(this.node, "Title", "选择关卡", 42, INK, 400, 56, 0, 480);

    const back = new Node("BackBtn");
    back.layer = this.node.layer;
    this.node.addChild(back);
    back.setPosition(-330, 480, 0);
    drawRoundRect(back, 120, 48, 12, null, INK, 2);
    createLabelNode(back, "Text", "← 返回", 20, INK, 120, 48, 0, 0);
    bindPressFeedback(back);
    back.on(
      Node.EventType.TOUCH_END,
      () => {
        UIManager.instance.showHome();
      },
      this,
    );
  }

  private createLevelCell(
    levelId: string,
    order: number,
    x: number,
    y: number,
    unlocked: boolean,
    stars: number,
  ): void {
    const cell = new Node(`Level_${levelId}`);
    cell.layer = this.node.layer;
    this.levelContainer.addChild(cell);
    // 位置只在格子节点上设置一次，绝不能再被子节点 setPosition 覆盖
    cell.setPosition(x, y, 0);

    drawRoundRect(
      cell,
      CELL,
      CELL,
      18,
      unlocked ? PAPER : new Color(248, 248, 248, 255),
      unlocked ? INK : LINE,
      2,
    );

    createLabelNode(
      cell,
      "Order",
      `${order}`,
      unlocked ? 44 : 40,
      unlocked ? INK : MUTED,
      CELL,
      56,
      0,
      32,
    );

    if (unlocked) {
      const starText = "★".repeat(stars) + "☆".repeat(3 - stars);
      createLabelNode(
        cell,
        "Stars",
        starText,
        22,
        stars > 0 ? RED : MUTED,
        CELL - 20,
        30,
        0,
        -44,
      );
      bindPressFeedback(cell, 0.9);
      cell.on(
        Node.EventType.TOUCH_END,
        () => {
          void UIManager.instance.enterGame(levelId);
        },
        this,
      );
    } else {
      createLabelNode(
        cell,
        "Locked",
        "未解锁",
        20,
        MUTED,
        CELL - 20,
        30,
        0,
        -44,
      );
    }
  }
}
