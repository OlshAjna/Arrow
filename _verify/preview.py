# -*- coding: utf-8 -*-
"""按 GameView 的绘制规则把关卡渲染成 PNG，用于本地目检"""
import json
import math
import os
from PIL import Image, ImageDraw

ROOT = r"E:\凡\Brain-Boosting Arrow\NewProject\assets\resources\levels"
OUT = r"E:\凡\Brain-Boosting Arrow\NewProject\_verify\preview"
os.makedirs(OUT, exist_ok=True)

LINE_W = 10
HEAD_LEN = 14
HEAD_HALF = 9

BLACK = (12, 12, 12)
GRAY = (154, 160, 172)
BLUE = (41, 121, 255)
RED = (229, 57, 53)
DOT_BG = (150, 195, 245, 72)

DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}


def color_of(arrow):
    t = arrow.get("type") or "normal"
    if t == "fixed":
        return GRAY
    if t == "reverse":
        return BLUE
    if t == "bomb":
        return RED
    return BLACK


def head_base(tip, prev):
    dx, dy = tip[0] - prev[0], tip[1] - prev[1]
    length = math.hypot(dx, dy)
    if length < 1:
        return tip
    k = HEAD_LEN / length
    return (tip[0] - dx * k, tip[1] - dy * k)


def draw_arrow(d, arrow):
    color = color_of(arrow)
    pts = arrow.get("points")
    if pts and len(pts) >= 2:
        xy = [(p["x"], p["y"]) for p in pts]
        tip = xy[-1]
        base = head_base(tip, xy[-2])
        line = xy[:-1] + [base]
        d.line(line, fill=color, width=LINE_W, joint="curve")
    else:
        tip = (arrow["x"], arrow["y"])
    dirv = DIRS[arrow["dir"]]
    base = (tip[0] - dirv[0] * HEAD_LEN, tip[1] - dirv[1] * HEAD_LEN)
    px, py = -dirv[1], dirv[0]
    tri = [
        tip,
        (base[0] + px * HEAD_HALF, base[1] + py * HEAD_HALF),
        (base[0] - px * HEAD_HALF, base[1] - py * HEAD_HALF),
    ]
    d.polygon(tri, fill=color)


for name in sorted(os.listdir(ROOT)):
    if not (name.startswith("level-0") and name.endswith(".json")):
        continue
    with open(os.path.join(ROOT, name), "r", encoding="utf-8") as f:
        level = json.load(f)
    w, h = level["width"], level["height"]
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, w - 1, h - 1], outline=(230, 230, 235))
    # 背景点阵（与 GameView 一致：40px 一格，浅蓝透明点）
    for i in range(18):
        for j in range(24):
            x = int((i + 0.5) * 40)
            y = int((j + 0.5) * 40)
            d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=DOT_BG)
    for arrow in sorted(level["arrows"], key=lambda a: (a.get("layer", 1), a["id"])):
        draw_arrow(d, arrow)
    out = os.path.join(OUT, name.replace(".json", ".png"))
    img.save(out)
    print("saved", out)
