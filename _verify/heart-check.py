# -*- coding: utf-8 -*-
"""单独目检矢量心形：与 GameView.drawHeart 同一条参数方程。"""
import math
import os
from PIL import Image, ImageDraw

OUT = r"E:\凡\Brain-Boosting Arrow\NewProject\_verify\preview\heart-check.png"
os.makedirs(os.path.dirname(OUT), exist_ok=True)

HEART = (226, 58, 58)
HEART_EMPTY = (226, 190, 194)


def heart_points(cx, cy, scale=1.18):
    pts = []
    for i in range(49):
        t = (i / 48) * math.pi * 2
        px = 16 * math.sin(t) ** 3
        py = (
            13 * math.cos(t)
            - 5 * math.cos(2 * t)
            - 2 * math.cos(3 * t)
            - math.cos(4 * t)
        )
        # PIL 为 y 向下，参数方程 y 向上 → 取反
        pts.append((cx + px * scale, cy - py * scale))
    return pts


img = Image.new("RGB", (300, 160), (255, 255, 255))
d = ImageDraw.Draw(img)

# 两实一空，模拟 3 条命用掉 1 条
centers = [(70, 80), (150, 80), (230, 80)]
for index, (cx, cy) in enumerate(centers):
    pts = heart_points(cx, cy)
    if index < 2:
        d.polygon(pts, fill=HEART)
    else:
        d.line(pts + [pts[0]], fill=HEART_EMPTY, width=3, joint="curve")

img.save(OUT)
print("saved", OUT)
