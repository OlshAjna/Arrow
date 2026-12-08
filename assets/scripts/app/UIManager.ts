import {
  _decorator,
  Color,
  Component,
  Graphics,
  Node,
  Layers,
  UITransform,
  UIOpacity,
  tween,
  view,
  ResolutionPolicy,
  profiler,
} from "cc";
import { HomePage } from "../ui/HomePage";
import { LevelSelectPage } from "../ui/LevelSelectPage";
import { SettingsPage } from "../ui/SettingsPage";
import { CommonDialog, type DialogButton } from "../ui/CommonDialog";
import { GameView } from "../game/GameView";
import { GameManager } from "./GameManager";
import { StorageManager } from "../storage/StorageManager";
import { CocosLocalStorage } from "../storage/CocosLocalStorage";

const { ccclass } = _decorator;
const DESIGN_W = 800;
const DESIGN_H = 1200;

@ccclass("UIManager")
export class UIManager extends Component {
  private static _instance: UIManager | null = null;
  public static get instance(): UIManager {
    return UIManager._instance!;
  }

  private uiRoot!: Node;
  private homePage!: HomePage;
  private levelSelectPage!: LevelSelectPage;
  private settingsPage!: SettingsPage;
  private dialog!: CommonDialog;
  private gameViewNode: Node | null = null;
  private gameView: GameView | null = null;
  private storage!: StorageManager;

  // 页面淡入淡出过渡层
  private fadeNode!: Node;
  private fadeOpacity!: UIOpacity;
  private fading = false;

  onLoad(): void {
    // 全局隐藏左下角性能统计面板（之前注释掉了，导致首页也在跑 FPS 面板）
    profiler.hideStats();
    UIManager._instance = this;
    // 新增：挂载到全局，供GameView调用，解除循环依赖
    (globalThis as unknown as Record<string, unknown>).__uiManager = this;
    view.setDesignResolutionSize(
      DESIGN_W,
      DESIGN_H,
      ResolutionPolicy.FIXED_WIDTH,
    );

    // 初始化存档
    this.storage = new StorageManager(new CocosLocalStorage());

    // 创建UI根节点
    this.uiRoot = new Node("UIRoot");
    this.uiRoot.layer = Layers.Enum.UI_2D;
    const uiTransform = this.uiRoot.addComponent(UITransform);
    uiTransform.setContentSize(DESIGN_W, DESIGN_H);
    this.node.addChild(this.uiRoot);
    this.uiRoot.setPosition(0, 0, 0);

    // 创建所有页面
    this.createPages();
    // 默认显示首页
    this.showHome();
  }

  private createPages(): void {
    // 首页
    const homeNode = new Node("HomePage");
    homeNode.layer = Layers.Enum.UI_2D;
    homeNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(homeNode);
    this.homePage = homeNode.addComponent(HomePage);
    homeNode.active = false;

    // 新增：监听首页两个按钮的跳转事件
    homeNode.on(
      "goLevelSelect",
      () => {
        this.showLevelSelect();
      },
      this,
    );
    homeNode.on(
      "goSettings",
      () => {
        this.showSettings();
      },
      this,
    );

    // 关卡选择页
    const levelNode = new Node("LevelSelectPage");
    levelNode.layer = Layers.Enum.UI_2D;
    levelNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(levelNode);
    this.levelSelectPage = levelNode.addComponent(LevelSelectPage);
    levelNode.active = false;

    // 设置页
    const settingsNode = new Node("SettingsPage");
    settingsNode.layer = Layers.Enum.UI_2D;
    settingsNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(settingsNode);
    this.settingsPage = settingsNode.addComponent(SettingsPage);
    settingsNode.active = false;

    // 通用弹窗（全局唯一）
    const dialogNode = new Node("CommonDialog");
    dialogNode.layer = Layers.Enum.UI_2D;
    dialogNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(dialogNode);
    this.dialog = dialogNode.addComponent(CommonDialog);
    dialogNode.active = false;

    // 页面过渡层：白色全屏矩形 + UIOpacity，空闲时禁用节点避免吞触摸
    this.fadeNode = new Node("FadeLayer");
    this.fadeNode.layer = Layers.Enum.UI_2D;
    this.fadeNode.addComponent(UITransform).setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(this.fadeNode);
    const fadeG = this.fadeNode.addComponent(Graphics);
    fadeG.fillColor = new Color(255, 255, 255, 255);
    fadeG.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    fadeG.fill();
    this.fadeOpacity = this.fadeNode.addComponent(UIOpacity);
    this.fadeOpacity.opacity = 0;
    this.fadeNode.active = false;
  }

  // ========== 页面跳转方法 ==========
  public showHome(): void {
    this.navigate(() => {
      this.hideAllPages();
      this.homePage.node.active = true;
      this.destroyGameView();
    });
  }

  public showLevelSelect(): void {
    this.navigate(() => {
      this.hideAllPages();
      this.levelSelectPage.node.active = true;
      this.levelSelectPage.refresh().catch((error: unknown) => {
        console.error("[UIManager] 关卡列表刷新失败：", error);
      });
      this.destroyGameView();
    });
  }

  public showSettings(): void {
    this.navigate(() => {
      this.hideAllPages();
      this.settingsPage.refresh();
      this.settingsPage.node.active = true;
    });
  }

  public enterGame(levelId: string): void {
    this.navigate(() => {
      this.hideAllPages();
      this.createGameView();
      if (this.gameView) {
        void this.gameView.startGame(levelId);
      }
    });
  }

  /**
   * 页面过渡：先淡到白色，切换内容，再淡入。
   * 动画开始前把过渡层提到最前（对局页是运行时后建的，否则会盖住它）。
   */
  private navigate(action: () => void): void {
    if (this.fading) return;
    this.fading = true;
    this.fadeNode.setSiblingIndex(this.uiRoot.children.length - 1);
    this.fadeNode.active = true;
    this.fadeOpacity.opacity = 0;

    tween(this.fadeOpacity)
      .to(0.13, { opacity: 255 }, { easing: "quadOut" })
      .call(() => {
        action();
      })
      .to(0.17, { opacity: 0 }, { easing: "quadIn" })
      .call(() => {
        this.fadeNode.active = false;
        this.fading = false;
      })
      .start();
  }

  public exitGame(): void {
    this.destroyGameView();
    this.showLevelSelect();
  }

  // ========== 弹窗方法 ==========
  public showDialog(
    title: string,
    desc: string,
    buttons: DialogButton[],
  ): void {
    // 对局页是运行时动态创建的，会排在弹窗之后把它盖住；
    // 每次弹窗前把弹窗节点提到最上层，保证一定可见。
    this.dialog.node.setSiblingIndex(this.uiRoot.children.length - 1);
    this.dialog.show(title, desc, buttons);
  }

  public hideDialog(): void {
    this.dialog.hide();
  }

  // ========== 内部方法 ==========
  private hideAllPages(): void {
    this.homePage.node.active = false;
    this.levelSelectPage.node.active = false;
    this.settingsPage.node.active = false;
    this.hideDialog();
  }

  private createGameView(): void {
    if (this.gameViewNode) return;
    this.gameViewNode = new Node("GameView");
    this.gameViewNode.layer = Layers.Enum.UI_2D;
    this.gameViewNode
      .addComponent(UITransform)
      .setContentSize(DESIGN_W, DESIGN_H);
    this.uiRoot.addChild(this.gameViewNode);
    this.gameView = this.gameViewNode.addComponent(GameView);
  }

  private destroyGameView(): void {
    if (this.gameViewNode) {
      this.gameViewNode.destroy();
      this.gameViewNode = null;
      this.gameView = null;
    }
  }

  public get storageManager(): StorageManager {
    return this.storage;
  }
}
