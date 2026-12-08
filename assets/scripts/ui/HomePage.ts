import { _decorator, Color, Component, Graphics, Node } from "cc";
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
const MUTED = new Color(120, 120, 120, 255);
const PAPER = new Color(255, 255, 255, 255);

@ccclass("HomePage")
export class HomePage extends Component {
  private g!: Graphics;

  onLoad(): void {
    ensureTransform(this.node, DESIGN_W, DESIGN_H);
    this.g = this.node.addComponent(Graphics);
    this.drawBackground();
    this.createTitle();
    this.createButtons();
  }

  private drawBackground(): void {
    const g = this.g;
    g.clear();
    g.fillColor = PAPER;
    g.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    g.fill();
  }

  private createTitle(): void {
    createLabelNode(this.node, "Title", "益智箭", 72, INK, 500, 100, 0, 260);
    createLabelNode(
      this.node,
      "Subtitle",
      "折线箭头解谜 · 点击箭头让它离开棋盘",
      22,
      MUTED,
      620,
      40,
      0,
      180,
    );
  }

  private createButtons(): void {
    this.createButton("开始游戏", 40, true, () => {
      this.node.emit("goLevelSelect");
    });
    this.createButton("设置", -60, false, () => {
      this.node.emit("goSettings");
    });
    createLabelNode(
      this.node,
      "Footer",
      "v1.0 · 微信小游戏版",
      16,
      MUTED,
      400,
      28,
      0,
      -520,
    );
  }

  private createButton(
    text: string,
    y: number,
    solid: boolean,
    onClick: () => void,
  ): void {
    const width = 320;
    const height = 76;
    const btnNode = new Node(`Btn_${text}`);
    btnNode.layer = this.node.layer;
    this.node.addChild(btnNode);
    btnNode.setPosition(0, y, 0);

    // 边框 / 底色在根节点，文字放到子节点，避免同一个节点上 Graphics 与 Label 冲突
    drawRoundRect(btnNode, width, height, 16, solid ? INK : null, INK, 2);
    createLabelNode(
      btnNode,
      "Text",
      text,
      26,
      solid ? PAPER : INK,
      width,
      height,
      0,
      0,
    );

    bindPressFeedback(btnNode);
    btnNode.on(
      Node.EventType.TOUCH_END,
      () => {
        onClick();
      },
      this,
    );
  }
}
