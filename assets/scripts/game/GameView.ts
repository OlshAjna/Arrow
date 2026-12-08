import {
  _decorator,
  Color,
  Component,
  EventTouch,
  Graphics,
  Label,
  Layers,
  Node,
  profiler,
  ResolutionPolicy,
  UITransform,
  Vec3,
  view,
} from "cc";
import {
  DIR_VECTORS,
  GameCore,
  hitTestArrow,
  polylineLength,
  slicePolyline,
  worldArrowGeometry,
  type ArrowBase,
  type Direction,
  type Vec2,
} from "../core";
import { GameManager } from "../app/GameManager";
import type { DialogButton } from "../ui/CommonDialog";
import type { SettingsData } from "../storage/SaveData";
import { soundManager } from "../utils/SoundManager";

const { ccclass } = _decorator;

const DESIGN_W = 800;
const DESIGN_H = 1200;
const BOARD_LEFT = -360;
const BOARD_TOP = 500;
const BOARD_BOTTOM = -460;
const BOARD_WIDTH = 720;
const BOARD_HEIGHT = BOARD_TOP - BOARD_BOTTOM;

/** 顶部：返回 / 重置 两个小按钮的矩形（y 为底边） */
const BACK_BTN = { x: -362, y: 552, w: 100, h: 42 };
const RESET_BTN = { x: 262, y: 552, w: 100, h: 42 };

/** 底部：三个道具圆钮 */
const ITEM_Y = -528;
const ITEM_R = 40;
const ITEM_HIT_R = 50;
const BADGE_R = 15;
const ITEM_XS = [-124, 0, 124];

/** 箭头线宽与箭头尺寸（贴近参考图的“粗黑折线 + 实心大箭头”） */
const LINE_W = 10;
const HEAD_LEN = 14;
const HEAD_HALF = 9;
const HINT_DURATION = 3.4;
const BLAST_DURATION = 0.45;
/** 魔力棒：目标高亮停留时长，到时再真正消除 */
const WAND_PREVIEW_TIME = 0.35;

const PAPER = new Color(255, 255, 255, 255);
const BORDER = new Color(232, 232, 238, 255);
const MUTED = new Color(140, 146, 156, 255);
const INK = new Color(43, 48, 66, 255);
const RED = new Color(229, 57, 53, 255);
const BLUE = new Color(41, 121, 255, 255);
const GRAY = new Color(154, 160, 172, 255);
const ACCENT = new Color(240, 148, 66, 255);
const ICON_BLUE = new Color(61, 125, 240, 255);
const ICON_DISABLED = new Color(204, 208, 216, 255);
const BADGE = new Color(246, 164, 72, 255);
const HEART = new Color(226, 58, 58, 255);
const HEART_EMPTY = new Color(226, 190, 194, 255);

/** 普通箭头统一黑色 */
const BLACK = new Color(12, 12, 12, 255);

/** 背景点阵：浅蓝色、较透明 */
const DOT_BG = new Color(150, 195, 245, 72);

/** 魔力棒目标高亮：金色 */
const WAND_GOLD = new Color(255, 176, 60, 255);

/** 橡皮擦选中态内圈：浅蓝半透明 */
const ERASER_GLOW = new Color(61, 125, 240, 46);

/** 按钮按压态填充：浅灰蓝 */
const PRESS_FILL = new Color(232, 236, 244, 255);

/** __uiManager 全局桥接的最小类型 */
interface UiBridge {
  showDialog: (title: string, desc: string, buttons: DialogButton[]) => void;
  exitGame: () => void;
  storageManager: { data: { settings: SettingsData } };
}

interface BlastMark {
  x: number;
  y: number;
  elapsed: number;
}

/** 飞出中的箭头（纯表现，不再拦截点击） */
interface ExitAnim {
  id: string;
  color: Color;
  dir: Direction;
  moveDirection: Direction;
  points: readonly Vec2[] | null;
  x: number;
  y: number;
  bend: number;
  distance: number;
  elapsed: number;
  duration: number;
}

/** 受阻弹回（纯表现，同时短暂锁定棋盘点击） */
interface NudgeAnim {
  id: string;
  moveDirection: Direction;
  distance: number;
  elapsed: number;
  duration: number;
}

@ccclass("GameView")
export class GameView extends Component {
  private manager!: GameManager;
  private game!: GameCore;
  private bgNode!: Node;
  private bgG!: Graphics;
  private board!: Node;
  private g!: Graphics;
  private uiRoot!: Node;

  private backLabel!: Label;
  private resetLabel!: Label;
  private levelLabel!: Label;
  private messageLabel!: Label;
  private itemLabels: Label[] = [];

  private hintId: string | null = null;
  private hintRemaining = 0;
  private eraserMode = false;
  private wandPreview: string[] = [];
  private wandPreviewTimer = 0;
  /** 预览时缓存目标尖点，消除后仍能在原位置画爆破圈 */
  private wandHeads: Record<string, Vec2> = {};
  private overlayVisible = false;
  private loading = false;
  private blasts: BlastMark[] = [];
  private exits: ExitAnim[] = [];
  private nudge: NudgeAnim | null = null;
  private nudgeLock = 0;
  private toast = "";
  /** 自绘按钮按压态：'back' | 'reset' | 'item0..2' | null */
  private pressed: string | null = null;
  private dirty = true;

  onLoad(): void {
    view.setDesignResolutionSize(
      DESIGN_W,
      DESIGN_H,
      ResolutionPolicy.FIXED_WIDTH,
    );
    profiler.hideStats();

    const canvasUi =
      this.node.getComponent(UITransform) ??
      this.node.addComponent(UITransform);
    canvasUi.setContentSize(DESIGN_W, DESIGN_H);

    // 静态背景层：纸张、边框、点阵只画一次，不参与每帧重绘
    this.bgNode = new Node("Background");
    this.bgNode.layer = Layers.Enum.UI_2D;
    this.bgNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.node.addChild(this.bgNode);
    this.bgNode.setPosition(0, 0, 0);
    this.bgG = this.bgNode.addComponent(Graphics);
    this.drawStaticBackground();

    this.board = new Node("Board");
    this.board.layer = Layers.Enum.UI_2D;
    this.board.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.node.addChild(this.board);
    this.board.setPosition(0, 0, 0);
    this.g = this.board.addComponent(Graphics);

    this.uiRoot = new Node("UI");
    this.uiRoot.layer = Layers.Enum.UI_2D;
    this.uiRoot.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.node.addChild(this.uiRoot);

    this.createLabels();
    this.node.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
    this.node.on(Node.EventType.TOUCH_END, this.onTouch, this);
    this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    (globalThis as unknown as Record<string, unknown>).__gameView = this;
  }

  /** 静态背景：全程不变，仅在 onLoad 绘制一次。 */
  private drawStaticBackground(): void {
    const g = this.bgG;
    g.clear();

    g.fillColor = PAPER;
    g.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    g.fill();

    g.strokeColor = BORDER;
    g.lineWidth = 1;
    g.rect(BOARD_LEFT, BOARD_BOTTOM, BOARD_WIDTH, BOARD_HEIGHT);
    g.stroke();

    this.drawDotGrid(g);
  }

  /** 棋盘背景点阵：浅蓝色、较透明。 */
  private drawDotGrid(g: Graphics): void {
    g.fillColor = DOT_BG;
    for (let i = 0; i < 18; i++) {
      for (let j = 0; j < 24; j++) {
        const x = BOARD_LEFT + (i + 0.5) * 40;
        const y = BOARD_BOTTOM + (j + 0.5) * 40;
        g.circle(x, y, 3);
        g.fill();
      }
    }
  }

  public async startGame(levelId?: string): Promise<void> {
    this.loading = true;
    this.messageLabel.string = "正在加载关卡...";
    try {
      this.manager = await GameManager.create();
      this.game = levelId
        ? await this.manager.loadLevel(levelId)
        : await this.manager.loadLevel();
      this.hintId = null;
      this.hintRemaining = 0;
      this.eraserMode = false;
      this.wandPreview = [];
      this.wandPreviewTimer = 0;
      this.wandHeads = {};
      this.overlayVisible = false;
      this.blasts = [];
      this.exits = [];
      this.nudge = null;
      this.nudgeLock = 0;
      this.toast = "";
      (globalThis as unknown as Record<string, unknown>).__game = this.game;
      this.updateLabels();
      this.dirty = true;
      this.render();
      // 开局教学引导（可缺省）：弹窗说明玩法或特殊箭头
      this.maybeShowIntro();
      // 背景音乐开关：开启则播放程序化循环旋律
      if (this.getSettings()?.musicEnabled) {
        soundManager.startMusic();
      } else {
        soundManager.stopMusic();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "关卡加载失败";
      this.messageLabel.string = msg;
      this.dirty = true;
      this.render();
      this.showLoadErrorDialog(msg, levelId);
    } finally {
      this.loading = false;
    }
  }

  /** 开局引导：关卡配置了 intro 时弹窗说明，单键「开始」关闭后即可操作。 */
  private maybeShowIntro(): void {
    const intro = this.game.levelInfo.intro;
    if (!intro) return;
    const ui = this.getUiManager();
    if (!ui) return;

    ui.showDialog(intro.title, intro.message, [
      {
        text: "开始",
        primary: true,
        onClick: () => {
          // 关闭弹窗即开始，无需额外动作
        },
      },
    ]);
  }

  /** 加载失败兜底：弹窗提供「重试 / 返回选关」，避免用户卡死在错误页 */
  private showLoadErrorDialog(msg: string, levelId?: string): void {
    const ui = this.getUiManager();
    if (!ui) return;
    const buttons: DialogButton[] = [
      {
        text: "重试",
        primary: true,
        onClick: () => {
          void this.startGame(levelId);
        },
      },
      {
        text: "返回选关",
        onClick: () => {
          soundManager.stopMusic();
          ui.exitGame();
        },
      },
    ];
    ui.showDialog("关卡加载失败", msg, buttons);
  }

  private getUiManager(): UiBridge | null {
    const ui = (globalThis as unknown as Record<string, unknown>).__uiManager;
    return (ui as UiBridge) ?? null;
  }

  private getSettings(): SettingsData | null {
    return this.getUiManager()?.storageManager.data.settings ?? null;
  }

  update(dt: number): void {
    if (this.hintRemaining > 0) {
      this.hintRemaining -= dt;
      if (this.hintRemaining <= 0) {
        this.hintId = null;
        this.dirty = true;
      }
    }
    if (this.wandPreviewTimer > 0) {
      this.wandPreviewTimer -= dt;
      if (this.wandPreviewTimer <= 0) {
        this.commitWand();
      }
      this.dirty = true;
    }
    if (this.blasts.length > 0) {
      for (const mark of this.blasts) mark.elapsed += dt;
      this.blasts = this.blasts.filter((mark) => mark.elapsed < BLAST_DURATION);
      this.dirty = true;
    }
    if (this.exits.length > 0) {
      for (const exit of this.exits) exit.elapsed += dt;
      this.exits = this.exits.filter((exit) => exit.elapsed < exit.duration);
      this.dirty = true;
    }
    if (this.nudge) {
      this.nudge.elapsed += dt;
      if (this.nudge.elapsed >= this.nudge.duration) this.nudge = null;
      this.dirty = true;
    }
    if (this.nudgeLock > 0) {
      this.nudgeLock = Math.max(0, this.nudgeLock - dt);
    }
    if (this.dirty) {
      this.dirty = false;
      this.render();
    }
  }

  private createLabels(): void {
    this.backLabel = this.makeLabel(
      "返回",
      "‹ 返回",
      -312,
      573,
      20,
      INK,
      BACK_BTN.w,
    );
    this.resetLabel = this.makeLabel(
      "重置",
      "重置",
      312,
      573,
      18,
      INK,
      RESET_BTN.w,
    );
    this.levelLabel = this.makeLabel("关卡", "", 0, 579, 17, INK, 320);
    this.messageLabel = this.makeLabel("消息", "", 0, -476, 13, MUTED, 700);

    for (let i = 0; i < ITEM_XS.length; i += 1) {
      const label = this.makeLabel(
        `ItemCount_${i}`,
        "0",
        ITEM_XS[i] + 25,
        ITEM_Y + 25,
        13,
        PAPER,
        30,
      );
      this.itemLabels.push(label);
    }
  }

  private makeLabel(
    name: string,
    text: string,
    x: number,
    y: number,
    size: number,
    color: Color,
    width: number,
  ): Label {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    this.uiRoot.addChild(node);
    node.setPosition(x, y, 0);
    const transform = node.addComponent(UITransform);
    transform.setContentSize(width, size + 12);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = size;
    label.lineHeight = size + 6;
    label.color = color;
    label.useSystemFont = true;
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.overflow = Label.Overflow.SHRINK;
    return label;
  }

  private updateLabels(): void {
    if (!this.game) return;

    this.levelLabel.string = `第 ${this.manager.currentLevel.order} 关 · 剩余 ${this.game.remainingMovable}/${this.game.totalMovable}`;
    this.itemLabels[0].string = `${this.game.erasers}`;
    this.itemLabels[1].string = `${this.game.wands}`;
    this.itemLabels[2].string = `${this.game.hints}`;
    this.messageLabel.string = this.toast || this.game.message;

    const done = this.game.status !== "playing";
    if (done && !this.overlayVisible) {
      this.overlayVisible = true;
      this.hintId = null;
      this.eraserMode = false;
      this.wandPreview = [];
      this.wandPreviewTimer = 0;
      soundManager.stopMusic();
      if (this.game.status === "won") {
        if (this.getSettings()?.soundEnabled) soundManager.playWin();
      } else if (this.getSettings()?.soundEnabled) {
        soundManager.playBlocked();
      }
      this.showResultDialog();
    }
  }

  private showResultDialog(): void {
    const uiManager = this.getUiManager();
    if (!uiManager) return;

    const isWin = this.game.status === "won";
    const nextId = isWin ? this.manager.nextLevelId : null;
    const buttons: DialogButton[] = [];

    if (nextId) {
      buttons.push({
        text: "下一关",
        primary: true,
        onClick: () => {
          void this.startGame(nextId);
        },
      });
    }
    buttons.push({
      text: "再来一次",
      primary: nextId === null,
      onClick: () => {
        this.resetGame();
      },
    });
    buttons.push({
      text: "返回选关",
      onClick: () => {
        uiManager.exitGame();
      },
    });

    uiManager.showDialog(
      isWin ? "清屏成功" : "挑战失败",
      this.game.message,
      buttons,
    );
  }

  // ========== 输入 ==========

  /** 按下瞬间：记录按压目标做视觉反馈，并提前解锁音频。 */
  private onTouchStart(event: EventTouch): void {
    soundManager.unlock();
    if (this.loading || !this.game || this.overlayVisible) return;

    const local = this.toLocalFromEvent(event);
    if (!local) return;
    const key = this.hitButtonKey(local.x, local.y);
    if (key !== null) {
      this.pressed = key;
      this.dirty = true;
    }
  }

  private onTouchCancel(): void {
    if (this.pressed !== null) {
      this.pressed = null;
      this.dirty = true;
    }
  }

  /** 命中的自绘按钮键名；棋盘区域不响应按压态。 */
  private hitButtonKey(x: number, y: number): string | null {
    if (this.inRect(x, y, BACK_BTN)) return "back";
    if (this.inRect(x, y, RESET_BTN)) return "reset";
    for (let i = 0; i < ITEM_XS.length; i += 1) {
      if (this.hitCircle(x, y, ITEM_XS[i])) return `item${i}`;
    }
    return null;
  }

  private toLocalFromEvent(event: EventTouch): Vec2 | null {
    const ui = this.node.getComponent(UITransform);
    if (!ui) return null;
    const location = event.getUILocation();
    const local = ui.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
    return { x: local.x, y: local.y };
  }

  private onTouch(event: EventTouch): void {
    if (this.loading || !this.game) return;
    if (this.overlayVisible) return;
    // 抬手即清除按压态（含所有提前 return 的分支）
    this.pressed = null;
    // 任意触摸都先解锁音频（浏览器自动播放策略）
    soundManager.unlock();
    const soundOn = this.getSettings()?.soundEnabled;

    const ui = this.node.getComponent(UITransform);
    if (!ui) return;
    const location = event.getUILocation();
    const local = ui.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));

    if (this.inRect(local.x, local.y, BACK_BTN)) {
      if (soundOn) soundManager.playClick();
      this.exitToLevelSelect();
      return;
    }
    if (this.inRect(local.x, local.y, RESET_BTN)) {
      if (soundOn) soundManager.playClick();
      this.resetGame();
      return;
    }

    if (this.hitCircle(local.x, local.y, ITEM_XS[0])) {
      this.toggleEraserMode();
      return;
    }
    if (this.hitCircle(local.x, local.y, ITEM_XS[1])) {
      this.startWandPreview();
      return;
    }
    if (this.hitCircle(local.x, local.y, ITEM_XS[2])) {
      this.useHint();
      return;
    }

    const bx = local.x - BOARD_LEFT;
    const by = BOARD_TOP - local.y;
    const inBoard =
      bx >= 0 && bx <= BOARD_WIDTH && by >= 0 && by <= BOARD_HEIGHT;

    // 碰撞（被挡）后的短暂锁定：仅拦截棋盘上的点击，按钮不受影响
    if (this.nudgeLock > 0) {
      if (inBoard) {
        this.toast = "箭头被挡住了，等一下再点";
        this.dirty = true;
        this.updateLabels();
      }
      return;
    }

    let target: ArrowBase | undefined;
    if (inBoard) {
      const arrows = [...this.game.getArrows()]
        .filter((a) => a.alive)
        .sort((a, b) => b.layer - a.layer || a.id.localeCompare(b.id));
      const point: Vec2 = { x: bx, y: by };
      target = arrows.find((a) => hitTestArrow(point, a));
    }

    // 橡皮擦模式：点任意箭头 → 涂成爆破箭头；点空白或按钮 → 退出
    if (this.eraserMode) {
      if (!target) {
        this.eraserMode = false;
        this.toast = "已退出橡皮擦";
        this.dirty = true;
        this.updateLabels();
        return;
      }
      const ok = this.manager.useEraser(target.id);
      this.eraserMode = false;
      this.toast = ok ? "箭头已变成爆破箭头（红色）" : this.game.message;
      if (ok && soundOn) soundManager.playClick();
      this.dirty = true;
      this.updateLabels();
      return;
    }

    if (!target) return;

    this.toast = "";
    this.game.message = "";
    // 点击即判定、立即清除；飞出动画只是表现，不拦截后续点击
    const result = this.manager.checkMove(target.id);

    if (result.kind === "bomb") {
      this.applyBlast(result.targets ?? []);
      this.manager.commitClear(target.id);
      this.startExit(target, result.distance);
      if (soundOn) soundManager.playBomb();
    } else if (result.kind === "clear") {
      this.manager.commitClear(target.id);
      this.startExit(target, result.distance);
      if (soundOn) soundManager.playClear();
    } else if (result.kind === "blocked" || result.kind === "fixed") {
      this.manager.registerBlocked(target.id, {
        type: result.kind === "fixed" ? "fixed" : "blocked",
        blockerId: result.hit?.targetId,
      });
      this.startNudge(target);
      if (soundOn) soundManager.playBlocked();
      if (this.getSettings()?.vibrationEnabled) soundManager.vibrate();
    }

    // 玩家一旦对棋盘做出操作，之前的高亮立即失效
    this.hintId = null;
    this.hintRemaining = 0;
    this.syncHint();
    this.dirty = true;
    this.updateLabels();
  }

  private toggleEraserMode(): void {
    if (this.game.erasers <= 0) {
      this.toast = "橡皮擦已用完";
      this.eraserMode = false;
      this.dirty = true;
      this.updateLabels();
      return;
    }
    this.eraserMode = !this.eraserMode;
    this.toast = this.eraserMode
      ? "橡皮擦：点击一支箭头，把它变成爆破箭头"
      : "";
    if (this.getSettings()?.soundEnabled) soundManager.playClick();
    this.dirty = true;
    this.updateLabels();
  }

  /** 第一步：随机选出 3 个目标并金色高亮，不立即消除 */
  private startWandPreview(): void {
    if (this.game.wands <= 0) {
      this.toast = "魔力棒已用完";
      this.dirty = true;
      this.updateLabels();
      return;
    }
    // 已有预览在进行：忽略连点，不重复触发
    if (this.wandPreviewTimer > 0) return;
    if (this.getSettings()?.soundEnabled) soundManager.playClick();

    const ids = this.manager.peekWandTargets();
    if (ids.length === 0) {
      this.toast = this.game.message;
      this.dirty = true;
      this.updateLabels();
      return;
    }
    this.wandPreview = ids;
    this.wandPreviewTimer = WAND_PREVIEW_TIME;
    this.wandHeads = {};
    for (const id of ids) {
      const arrow = this.game.getArrow(id);
      if (arrow) {
        const head = arrow.headPoint;
        this.wandHeads[id] = { x: head.x, y: head.y };
      }
    }
    this.eraserMode = false;
    this.toast = "魔力棒锁定目标...";
    this.dirty = true;
    this.updateLabels();
  }

  /** 第二步：高亮结束，按预览目标真正消除并补爆破标记 */
  private commitWand(): void {
    const preset = this.wandPreview;
    this.wandPreview = [];
    this.wandPreviewTimer = 0;

    const removed = this.manager.useWand(preset);
    for (const id of removed) {
      // 箭头此时已被移除，用预览时缓存的尖点坐标画爆破圈
      const head = this.findHeadPoint(id);
      if (head) this.blasts.push({ x: head.x, y: head.y, elapsed: 0 });
    }
    this.toast =
      removed.length > 0
        ? `魔力棒消除了 ${removed.length} 支箭头`
        : this.game.message;
    this.syncHint();
    this.dirty = true;
    this.updateLabels();
  }

  /** 被移除的箭头已无法从核心取坐标，用预览时缓存的尖点画爆破圈。 */
  private findHeadPoint(id: string): Vec2 | null {
    const arrow = this.game.getArrow(id);
    if (arrow) return arrow.headPoint;
    return this.wandHeads[id] ?? null;
  }

  private applyBlast(targetIds: readonly string[]): void {
    for (const id of targetIds) {
      const arrow = this.game.getArrow(id);
      if (arrow && arrow.alive) {
        const head = arrow.headPoint;
        this.blasts.push({ x: head.x, y: head.y, elapsed: 0 });
      }
    }
    this.manager.applyBlast(targetIds);
  }

  private exitToLevelSelect(): void {
    soundManager.stopMusic();
    const uiManager = this.getUiManager();
    if (uiManager) uiManager.exitGame();
  }

  private useHint(): void {
    if (!this.game) return;
    if (this.game.hints <= 0) {
      this.toast = "提示已用完";
      this.dirty = true;
      this.updateLabels();
      return;
    }
    // 每次点击先清掉旧提示，再换一支箭头，屏幕上同时只有一处高亮
    const previous = this.hintId;
    this.hintId = null;
    const id = this.manager.useHint(previous);
    if (id) {
      this.hintId = id;
      this.hintRemaining = HINT_DURATION;
      this.toast = "";
      if (this.getSettings()?.soundEnabled) soundManager.playClick();
    }
    this.eraserMode = false;
    this.dirty = true;
    this.updateLabels();
  }

  private syncHint(): void {
    if (!this.hintId) return;
    const arrow = this.game.getArrow(this.hintId);
    if (!arrow || !arrow.alive) {
      this.hintId = null;
      this.hintRemaining = 0;
    }
  }

  private resetGame(): void {
    if (!this.game) return;
    this.manager.reset();
    this.hintId = null;
    this.hintRemaining = 0;
    this.eraserMode = false;
    this.wandPreview = [];
    this.wandPreviewTimer = 0;
    this.wandHeads = {};
    this.overlayVisible = false;
    this.blasts = [];
    this.exits = [];
    this.nudge = null;
    this.nudgeLock = 0;
    this.toast = "";
    this.dirty = true;
    this.updateLabels();
    if (this.getSettings()?.musicEnabled) soundManager.startMusic();
  }

  /** 记录一支正在飞出的箭头（纯表现；清除已在点击时立即提交） */
  private startExit(arrow: ArrowBase, distance: number): void {
    this.exits.push({
      id: arrow.id,
      color: this.arrowColor(arrow),
      dir: arrow.dir,
      moveDirection: arrow.moveDirection,
      points: arrow.points
        ? arrow.points.map((p) => ({ x: p.x, y: p.y }))
        : null,
      x: arrow.x,
      y: arrow.y,
      bend: arrow.bend,
      distance,
      elapsed: 0,
      duration: 0.5,
    });
  }

  /** 碰撞：弹回表现 + 短暂锁定棋盘点击 */
  private startNudge(arrow: ArrowBase): void {
    this.nudge = {
      id: arrow.id,
      moveDirection: arrow.moveDirection,
      distance: 14,
      elapsed: 0,
      duration: 0.42,
    };
    this.nudgeLock = 0.42;
  }

  // ========== 绘制 ==========

  private render(): void {
    const g = this.g;
    // 静态背景（纸张/边框/点阵）在独立层一次画好，这里只画动态内容
    g.clear();

    this.drawHeaderButtons(g);
    if (!this.game) return;
    this.drawHearts(g);
    this.drawArrows(g);
    this.drawExits(g);
    this.drawBlasts(g);
    this.drawItems(g);
  }

  private drawHeaderButtons(g: Graphics): void {
    const headerRects: Array<{ rect: typeof BACK_BTN; key: string }> = [
      { rect: BACK_BTN, key: "back" },
      { rect: RESET_BTN, key: "reset" },
    ];
    g.strokeColor = new Color(214, 218, 226, 255);
    g.lineWidth = 1.5;
    g.lineJoin = Graphics.LineJoin.ROUND;
    for (const { rect, key } of headerRects) {
      // 按压态：先填浅灰蓝底，再描边
      if (this.pressed === key) {
        g.fillColor = PRESS_FILL;
        g.roundRect(rect.x, rect.y, rect.w, rect.h, 21);
        g.fill();
      }
      g.roundRect(rect.x, rect.y, rect.w, rect.h, 21);
      g.stroke();
    }
    // 顶部与底部工具条分隔线
    g.strokeColor = BORDER;
    g.lineWidth = 1;
    g.moveTo(-DESIGN_W / 2, BOARD_BOTTOM + 2);
    g.lineTo(DESIGN_W / 2, BOARD_BOTTOM + 2);
    g.stroke();
  }

  /** 矢量心形生命条：剩余生命填充实心红，失去的只描浅红边。 */
  private drawHearts(g: Graphics): void {
    const spacing = 48;
    const firstCx = -spacing;
    for (let i = 0; i < this.game.maxLife; i += 1) {
      this.drawHeart(g, firstCx + i * spacing, 552, i < this.game.lives);
    }
  }

  /** 单个心形：经典参数方程，避免依赖字符字体。
   *  顶部区域使用节点局部坐标（与 BACK_BTN 等同一坐标系），不再走棋盘 toLocal。 */
  private drawHeart(
    g: Graphics,
    cx: number,
    cy: number,
    filled: boolean,
  ): void {
    const scale = 1.18;
    const segments = 48;
    const localPoints: Vec2[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const t = (i / segments) * Math.PI * 2;
      const px = 16 * Math.pow(Math.sin(t), 3);
      const py =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);
      // 局部坐标 y 轴向上，与参数方程一致，直接使用
      localPoints.push({ x: cx + px * scale, y: cy + py * scale });
    }

    g.moveTo(localPoints[0].x, localPoints[0].y);
    for (let i = 1; i < localPoints.length; i += 1) {
      g.lineTo(localPoints[i].x, localPoints[i].y);
    }
    g.close();

    if (filled) {
      g.fillColor = HEART;
      g.fill();
    } else {
      g.strokeColor = HEART_EMPTY;
      g.lineWidth = 2.5;
      g.lineJoin = Graphics.LineJoin.ROUND;
      g.stroke();
    }
  }

  private drawItems(g: Graphics): void {
    const counts = [this.game.erasers, this.game.wands, this.game.hints];

    for (let i = 0; i < ITEM_XS.length; i += 1) {
      const cx = ITEM_XS[i];
      const enabled = counts[i] > 0;

      const isPressed = this.pressed === `item${i}`;
      g.fillColor = isPressed ? PRESS_FILL : PAPER;
      g.circle(cx, ITEM_Y, ITEM_R);
      g.fill();

      const active = i === 0 && this.eraserMode;
      // 橡皮擦选中态：先铺浅蓝半透明内圈，再描蓝色粗环
      if (active) {
        g.fillColor = ERASER_GLOW;
        g.circle(cx, ITEM_Y, ITEM_R - 2);
        g.fill();
      }
      // 魔力棒预览进行中：按钮圆环变金色
      const wandBusy = i === 1 && this.wandPreviewTimer > 0;
      g.strokeColor = active
        ? BLUE
        : wandBusy
          ? WAND_GOLD
          : new Color(226, 230, 236, 255);
      g.lineWidth = active || wandBusy ? 3.5 : 2;
      g.circle(cx, ITEM_Y, ITEM_R);
      g.stroke();

      if (i === 0) this.drawEraserIcon(g, cx, ITEM_Y, enabled);
      else if (i === 1) this.drawWandIcon(g, cx, ITEM_Y, enabled);
      else this.drawBulbIcon(g, cx, ITEM_Y, enabled);

      g.fillColor = enabled ? BADGE : ICON_DISABLED;
      g.circle(cx + 26, ITEM_Y + 26, BADGE_R);
      g.fill();
      g.strokeColor = PAPER;
      g.lineWidth = 2;
      g.circle(cx + 26, ITEM_Y + 26, BADGE_R);
      g.stroke();
    }
  }

  private iconColor(enabled: boolean): Color {
    return enabled ? ICON_BLUE : ICON_DISABLED;
  }

  /** 橡皮擦：斜置的橡皮块 + 白色橡皮头 + 下方擦拭线 */
  private drawEraserIcon(
    g: Graphics,
    cx: number,
    cy: number,
    enabled: boolean,
  ): void {
    const color = this.iconColor(enabled);
    const angle = (-34 * Math.PI) / 180;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const vx = -uy;
    const vy = ux;
    const at = (along: number, side: number): Vec2 => ({
      x: cx + ux * along + vx * side,
      y: cy + uy * along + vy * side,
    });

    const body: Vec2[] = [at(-16, -8.5), at(9, -8.5), at(9, 8.5), at(-16, 8.5)];
    g.fillColor = color;
    this.fillPolygon(g, body);

    const cap: Vec2[] = [at(9, -8.5), at(16, -8.5), at(16, 8.5), at(9, 8.5)];
    g.fillColor = new Color(255, 255, 255, 220);
    this.fillPolygon(g, cap);
    g.strokeColor = color;
    g.lineWidth = 1.6;
    const capOutline: Vec2[] = [
      at(9, -8.5),
      at(16, -8.5),
      at(16, 8.5),
      at(9, 8.5),
    ];
    this.strokePolygon(g, capOutline);

    g.strokeColor = color;
    g.lineWidth = 2.5;
    g.lineCap = Graphics.LineCap.ROUND;
    g.moveTo(cx - 15, cy - 17);
    g.lineTo(cx + 15, cy - 17);
    g.stroke();
  }

  /** 魔力棒：斜握的棒子 + 星形 + 两点火花 */
  private drawWandIcon(
    g: Graphics,
    cx: number,
    cy: number,
    enabled: boolean,
  ): void {
    const color = this.iconColor(enabled);

    g.strokeColor = color;
    g.lineWidth = 5.5;
    g.lineCap = Graphics.LineCap.ROUND;
    g.moveTo(cx - 13, cy + 14);
    g.lineTo(cx + 3, cy - 3);
    g.stroke();

    this.fillStar(g, cx + 9, cy - 9, 11.5, 4.8, color);

    g.strokeColor = color;
    g.lineWidth = 2;
    this.cross(g, cx - 15, cy - 9, 4);
    this.cross(g, cx + 14, cy + 9, 3);
  }

  /** 灯泡：灯球 + 灯座 + 三根光线 */
  private drawBulbIcon(
    g: Graphics,
    cx: number,
    cy: number,
    enabled: boolean,
  ): void {
    const color = this.iconColor(enabled);

    g.fillColor = color;
    g.circle(cx, cy + 3, 12);
    g.fill();

    g.roundRect(cx - 6, cy - 16, 12, 8, 2);
    g.fill();

    g.fillColor = PAPER;
    g.circle(cx - 4, cy + 7, 3.6);
    g.fill();

    g.strokeColor = color;
    g.lineWidth = 2.4;
    g.lineCap = Graphics.LineCap.ROUND;
    g.moveTo(cx, cy + 18);
    g.lineTo(cx, cy + 22);
    g.stroke();
    g.moveTo(cx - 19, cy + 2);
    g.lineTo(cx - 15.5, cy + 2);
    g.stroke();
    g.moveTo(cx + 19, cy + 2);
    g.lineTo(cx + 15.5, cy + 2);
    g.stroke();
  }

  private fillStar(
    g: Graphics,
    cx: number,
    cy: number,
    outer: number,
    inner: number,
    color: Color,
  ): void {
    const points: Vec2[] = [];
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      points.push({
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      });
    }
    g.fillColor = color;
    this.fillPolygon(g, points);
  }

  private cross(g: Graphics, cx: number, cy: number, size: number): void {
    g.moveTo(cx - size, cy);
    g.lineTo(cx + size, cy);
    g.stroke();
    g.moveTo(cx, cy - size);
    g.lineTo(cx, cy + size);
    g.stroke();
  }

  private fillPolygon(g: Graphics, points: readonly Vec2[]): void {
    if (points.length < 3) return;
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      g.lineTo(points[i].x, points[i].y);
    }
    g.close();
    g.fill();
  }

  private strokePolygon(g: Graphics, points: readonly Vec2[]): void {
    if (points.length < 2) return;
    g.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      g.lineTo(points[i].x, points[i].y);
    }
    g.close();
    g.stroke();
  }

  // ---------- 箭头 ----------

  private drawArrows(g: Graphics): void {
    const arrows = [...this.game.getArrows()]
      .filter((a) => a.alive)
      .sort((a, b) => a.layer - b.layer || a.id.localeCompare(b.id));

    for (const arrow of arrows) {
      const offset = this.nudge?.id === arrow.id ? this.nudgeOffset() : 0;
      this.drawStaticArrow(g, arrow, offset);
    }
  }

  /** 受阻箭头：前进-后退一下的弹回偏移 */
  private nudgeOffset(): number {
    if (!this.nudge) return 0;
    const t = Math.max(
      0,
      Math.min(1, this.nudge.elapsed / this.nudge.duration),
    );
    const forward = t < 0.5;
    const k = forward ? t / 0.5 : (1 - t) / 0.5;
    return this.nudge.distance * Math.max(0, Math.min(1, k));
  }

  private arrowColor(arrow: ArrowBase): Color {
    if (arrow.id === this.hintId) return ACCENT;
    // 魔力棒预览目标：金色高亮（优先级高于自身类型色）
    if (this.wandPreview.includes(arrow.id)) return WAND_GOLD;
    switch (arrow.type) {
      case "fixed":
        return GRAY;
      case "reverse":
        return BLUE;
      case "bomb":
        return RED;
      default:
        // 普通箭头全部黑色
        return BLACK;
    }
  }

  private drawStaticArrow(g: Graphics, arrow: ArrowBase, offset = 0): void {
    const shift = (p: Vec2): Vec2 => {
      if (offset === 0) return p;
      const dir = DIR_VECTORS[arrow.moveDirection];
      return { x: p.x + dir.x * offset, y: p.y + dir.y * offset };
    };
    const color = this.arrowColor(arrow);
    const emphasized =
      arrow.id === this.hintId || this.wandPreview.includes(arrow.id);
    const width = emphasized ? LINE_W + 1.5 : LINE_W;

    if (arrow.points && arrow.points.length >= 2) {
      const shifted = arrow.points.map(shift);
      const tip = shifted[shifted.length - 1];
      const base = this.headBase(tip, shifted[shifted.length - 2]);
      // 线段只画到箭头底边，绝不越过箭头尖
      const line = [...shifted.slice(0, shifted.length - 1), base];
      this.strokePath(g, line, color, width);
      this.drawHead(g, tip, arrow.dir, color);
      return;
    }

    const geometry = worldArrowGeometry(arrow);
    const tip = shift(geometry.head[1]);
    const d = DIR_VECTORS[arrow.moveDirection];
    const base = { x: tip.x - d.x * HEAD_LEN, y: tip.y - d.y * HEAD_LEN };
    const shaft = [...geometry.shaft.map(shift), base];
    this.strokePath(g, shaft, color, width);
    this.drawHead(g, tip, arrow.dir, color);
  }

  /** 取线段末端，沿最后一段方向回退 HEAD_LEN，作为箭头底边（线段在此停止） */
  private headBase(tip: Vec2, prev: Vec2): Vec2 {
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return { x: tip.x, y: tip.y };
    const k = HEAD_LEN / len;
    return { x: tip.x - dx * k, y: tip.y - dy * k };
  }

  private strokePath(
    g: Graphics,
    points: readonly Vec2[],
    color: Color = INK,
    width: number = LINE_W,
  ): void {
    if (points.length < 2) return;
    g.lineWidth = width;
    g.strokeColor = color;
    g.lineCap = Graphics.LineCap.ROUND;
    g.lineJoin = Graphics.LineJoin.ROUND;
    const p0 = this.toLocal(points[0]);
    g.moveTo(p0.x, p0.y);
    for (let i = 1; i < points.length; i += 1) {
      const p = this.toLocal(points[i]);
      g.lineTo(p.x, p.y);
    }
    g.stroke();
  }

  /** 实心三角箭头：从尖端沿指向方向回退 HEAD_LEN 作为底边 */
  private drawHead(
    g: Graphics,
    head: Vec2,
    direction: Direction,
    color: Color = INK,
  ): void {
    const d = DIR_VECTORS[direction];
    const tip = this.toLocal(head);
    const dx = d.x;
    const dy = -d.y;
    const px = -dy;
    const py = dx;
    const baseX = tip.x - dx * HEAD_LEN;
    const baseY = tip.y - dy * HEAD_LEN;
    g.fillColor = color;
    g.moveTo(tip.x, tip.y);
    g.lineTo(baseX + px * HEAD_HALF, baseY + py * HEAD_HALF);
    g.lineTo(baseX - px * HEAD_HALF, baseY - py * HEAD_HALF);
    g.close();
    g.fill();
  }

  /** 正在飞出的箭头：折线沿自身路径滑动，短箭头整体平移 */
  private drawExits(g: Graphics): void {
    for (const exit of this.exits) {
      this.drawExit(g, exit);
    }
  }

  private drawExit(g: Graphics, exit: ExitAnim): void {
    const color = exit.color;
    const t = Math.max(0, Math.min(1, exit.elapsed / exit.duration));
    const progress = easeInOutCubic(t);

    if (exit.points && exit.points.length >= 2) {
      const total = polylineLength(exit.points);
      const dir = DIR_VECTORS[exit.moveDirection];
      const head0 = exit.points[exit.points.length - 1];
      const tailTravel = (total + exit.distance) * progress;
      const headTravel = tailTravel + total;
      const far = {
        x: head0.x + dir.x * (exit.distance + total + 20),
        y: head0.y + dir.y * (exit.distance + total + 20),
      };
      const virtual = [...exit.points, far];
      const rope = slicePolyline(virtual, tailTravel, headTravel);
      if (rope.length < 2) return;
      const tip = rope[rope.length - 1];
      const base = this.headBase(tip, rope[rope.length - 2]);
      const line = [...rope.slice(0, rope.length - 1), base];
      this.strokePath(g, line, color, LINE_W);
      this.drawHead(g, tip, exit.dir, color);
      return;
    }

    // 短箭头：整体沿移动方向滑出
    const offset = progress * exit.distance;
    const d = DIR_VECTORS[exit.moveDirection];
    const shift = (p: Vec2): Vec2 => ({
      x: p.x + d.x * offset,
      y: p.y + d.y * offset,
    });
    const geometry = worldArrowGeometry({
      x: exit.x,
      y: exit.y,
      dir: exit.dir,
      bend: exit.bend,
    });
    const tip = shift(geometry.head[1]);
    const base = { x: tip.x - d.x * HEAD_LEN, y: tip.y - d.y * HEAD_LEN };
    const shaft = [...geometry.shaft.map(shift), base];
    this.strokePath(g, shaft, color, LINE_W);
    this.drawHead(g, tip, exit.dir, color);
  }

  private drawBlasts(g: Graphics): void {
    for (const mark of this.blasts) {
      const p = this.toLocal(mark);
      const t = Math.min(1, mark.elapsed / BLAST_DURATION);
      const alpha = Math.round(230 * (1 - t));
      g.strokeColor = new Color(RED.r, RED.g, RED.b, alpha);
      g.lineWidth = 3.4 * (1 - t) + 0.6;
      g.circle(p.x, p.y, 8 + 34 * t);
      g.stroke();
    }
  }

  private toLocal(p: Vec2): Vec2 {
    return { x: p.x - 360, y: BOARD_TOP - p.y };
  }

  private inRect(
    x: number,
    y: number,
    rect: { x: number; y: number; w: number; h: number },
  ): boolean {
    return (
      x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
    );
  }

  private hitCircle(x: number, y: number, cx: number): boolean {
    return Math.hypot(x - cx, y - ITEM_Y) <= ITEM_HIT_R;
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
