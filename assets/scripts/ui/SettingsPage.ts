import { _decorator, Color, Component, Graphics, Node } from "cc";
import { UIManager } from "../app/UIManager";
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
const LINE = new Color(230, 230, 230, 255);

type SettingsKey = "musicEnabled" | "soundEnabled" | "vibrationEnabled";

@ccclass("SettingsPage")
export class SettingsPage extends Component {
  private g!: Graphics;
  private list!: Node;

  onLoad(): void {
    ensureTransform(this.node, DESIGN_W, DESIGN_H);
    this.g = this.node.addComponent(Graphics);
    this.drawBackground();
    this.createHeader();

    this.list = new Node("List");
    this.list.layer = this.node.layer;
    this.node.addChild(this.list);
    this.list.setPosition(0, 0, 0);
  }

  public refresh(): void {
    this.list.removeAllChildren();

    const settings = UIManager.instance.storageManager.data.settings;
    const items: Array<{ key: SettingsKey; label: string; value: boolean }> = [
      { key: "musicEnabled", label: "背景音乐", value: settings.musicEnabled },
      { key: "soundEnabled", label: "音效", value: settings.soundEnabled },
      {
        key: "vibrationEnabled",
        label: "震动",
        value: settings.vibrationEnabled,
      },
    ];

    items.forEach((item, index) => {
      this.createSwitchItem(item.key, item.label, item.value, 200 - index * 120);
    });
  }

  private drawBackground(): void {
    const g = this.g;
    g.clear();
    g.fillColor = PAPER;
    g.rect(-DESIGN_W / 2, -DESIGN_H / 2, DESIGN_W, DESIGN_H);
    g.fill();
  }

  private createHeader(): void {
    createLabelNode(this.node, "Title", "设置", 42, INK, 300, 56, 0, 480);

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

  private createSwitchItem(
    key: SettingsKey,
    text: string,
    value: boolean,
    y: number,
  ): void {
    const row = new Node(`Row_${key}`);
    row.layer = this.node.layer;
    this.list.addChild(row);
    row.setPosition(0, y, 0);

    // 整行的分隔线
    const line = new Node("Line");
    line.layer = this.node.layer;
    row.addChild(line);
    line.setPosition(0, -58, 0);
    const lineG = line.addComponent(Graphics);
    lineG.strokeColor = LINE;
    lineG.lineWidth = 1;
    lineG.moveTo(-280, 0);
    lineG.lineTo(280, 0);
    lineG.stroke();

    createLabelNode(row, "Name", text, 26, INK, 240, 48, -160, 0);

    // 开关：底色/边框画在开关节点，文字放到子节点
    const sw = new Node("Switch");
    sw.layer = this.node.layer;
    row.addChild(sw);
    sw.setPosition(190, 0, 0);
    drawRoundRect(
      sw,
      120,
      56,
      28,
      value ? INK : PAPER,
      value ? INK : LINE,
      2,
    );
    createLabelNode(
      sw,
      "Text",
      value ? "开" : "关",
      22,
      value ? PAPER : MUTED,
      120,
      56,
      0,
      0,
    );

    bindPressFeedback(sw);
    sw.on(
      Node.EventType.TOUCH_END,
      () => {
        const patch = {} as Record<SettingsKey, boolean>;
        patch[key] = !value;
        UIManager.instance.storageManager.updateSettings(patch);
        this.refresh();
      },
      this,
    );
  }
}
