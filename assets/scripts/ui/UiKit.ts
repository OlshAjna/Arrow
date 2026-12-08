import { Color, Graphics, Label, Node, UITransform } from "cc";

/**
 * 节点尺寸工具。已存在 UITransform 时复用，避免重复添加导致尺寸被覆盖。
 */
export function ensureTransform(
  node: Node,
  width: number,
  height: number,
): UITransform {
  const transform =
    node.getComponent(UITransform) ?? node.addComponent(UITransform);
  transform.setContentSize(width, height);
  transform.setAnchorPoint(0.5, 0.5);
  return transform;
}

/**
 * 创建文字节点。
 * 关键点：文字必须独立挂在「只有 Label 的节点」上。
 * Cocos 里同一个节点同时存在 Graphics 和 Label 时只有一个能正常渲染，
 * 这也是之前按钮、格子只有边框没有文字的根因。
 */
export function createLabelNode(
  parent: Node,
  name: string,
  text: string,
  fontSize: number,
  color: Color,
  width: number,
  height: number,
  x = 0,
  y = 0,
): Label {
  const node = new Node(name);
  node.layer = parent.layer;
  parent.addChild(node);
  node.setPosition(x, y, 0);
  ensureTransform(node, width, height);

  const label = node.addComponent(Label);
  label.string = text;
  label.fontSize = fontSize;
  label.lineHeight = Math.round(fontSize * 1.25);
  label.color = color;
  label.useSystemFont = true;
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.SHRINK;
  return label;
}

/**
 * 在指定节点上画圆角矩形（可填充 / 可描边）。
 */
export function drawRoundRect(
  node: Node,
  width: number,
  height: number,
  radius: number,
  fill: Color | null,
  stroke: Color | null,
  lineWidth = 2,
): Graphics {
  ensureTransform(node, width, height);
  const g = node.getComponent(Graphics) ?? node.addComponent(Graphics);
  g.clear();
  const x = -width / 2;
  const y = -height / 2;
  if (fill) {
    g.fillColor = fill;
    g.roundRect(x, y, width, height, radius);
    g.fill();
  }
  if (stroke) {
    g.strokeColor = stroke;
    g.lineWidth = lineWidth;
    g.roundRect(x, y, width, height, radius);
    g.stroke();
  }
  return g;
}

/**
 * 按压反馈：按下缩小，抬手恢复。让按钮点击有手感。
 */
export function bindPressFeedback(node: Node, scale = 0.92): void {
  if (!node.getComponent(UITransform)) {
    node.addComponent(UITransform);
  }
  const base = node.scale.clone();
  const press = (): void => {
    node.setScale(base.x * scale, base.y * scale, 1);
  };
  const restore = (): void => {
    node.setScale(base.x, base.y, 1);
  };
  node.on(Node.EventType.TOUCH_START, press);
  node.on(Node.EventType.TOUCH_END, restore);
  node.on(Node.EventType.TOUCH_CANCEL, restore);
}
