import {
  _decorator,
  Color,
  Component,
  Graphics,
  Label,
  Node,
  tween,
  Vec3,
} from "cc";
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
const MUTED = new Color(140, 140, 140, 255);
const PAPER = new Color(255, 255, 255, 255);
const LINE = new Color(226, 226, 226, 255);
const MASK = new Color(0, 0, 0, 110);

const BOX_W = 580;
const BOX_H = 390;

export interface DialogButton {
  text: string;
  /** 主按钮：实心深色；其余为描边样式。 */
  primary?: boolean;
  onClick: () => void;
}

@ccclass("CommonDialog")
export class CommonDialog extends Component {
  private box!: Node;
  private titleLabel!: Label;
  private descLabel!: Label;
  private buttonRow!: Node;

  onLoad(): void {
    ensureTransform(this.node, DESIGN_W, DESIGN_H);
    this.createMask();
    this.createDialog();
    this.node.active = false;
  }

  private createMask(): void {
    const g = this.node.addComponent(Graphics);
    g.fillColor = MASK;
    g.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    g.fill();
    // 弹窗期间吞掉触摸，避免点击穿透到下层对局棋盘
    this.node.on(Node.EventType.TOUCH_START, (event) => {
      event.propagationStopped = true;
    });
  }

  private createDialog(): void {
    this.box = new Node("DialogBox");
    this.box.layer = this.node.layer;
    this.node.addChild(this.box);
    this.box.setPosition(0, 0, 0);
    drawRoundRect(this.box, BOX_W, BOX_H, 20, PAPER, INK, 2);

    this.titleLabel = createLabelNode(
      this.box,
      "Title",
      "",
      34,
      INK,
      BOX_W - 60,
      48,
      0,
      120,
    );

    this.descLabel = createLabelNode(
      this.box,
      "Desc",
      "",
      18,
      MUTED,
      BOX_W - 90,
      96,
      0,
      34,
    );

    this.buttonRow = new Node("Buttons");
    this.buttonRow.layer = this.box.layer;
    this.box.addChild(this.buttonRow);
    this.buttonRow.setPosition(0, -110, 0);
  }

  /** buttons 支持 1~3 个，自动横向均分排列。 */
  public show(title: string, desc: string, buttons: DialogButton[]): void {
    this.titleLabel.string = title;
    this.descLabel.string = desc;
    this.rebuildButtons(buttons);

    this.node.active = true;
    this.box.setScale(0.9, 0.9, 1);
    tween(this.box)
      .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: "backOut" })
      .start();
  }

  public hide(): void {
    this.node.active = false;
  }

  private rebuildButtons(buttons: DialogButton[]): void {
    this.buttonRow.removeAllChildren();

    const list = buttons.slice(0, 3);
    const count = Math.max(1, list.length);
    const width = count === 1 ? 230 : count === 2 ? 200 : 170;
    const gap = 14;
    const total = count * width + (count - 1) * gap;
    const startX = -total / 2 + width / 2;

    list.forEach((item, index) => {
      const btn = new Node(`Btn_${index}`);
      btn.layer = this.buttonRow.layer;
      this.buttonRow.addChild(btn);
      btn.setPosition(startX + index * (width + gap), 0, 0);

      drawRoundRect(
        btn,
        width,
        62,
        12,
        item.primary ? INK : null,
        item.primary ? INK : LINE,
        2,
      );
      createLabelNode(
        btn,
        "Text",
        item.text,
        item.primary ? 22 : 20,
        item.primary ? PAPER : INK,
        width,
        62,
        0,
        0,
      );

      bindPressFeedback(btn);
      btn.on(
        Node.EventType.TOUCH_END,
        () => {
          this.hide();
          item.onClick();
        },
        this,
      );
    });
  }
}
