# -*- coding: utf-8 -*-
"""按形状生成关卡 JSON，并渲染预览 PNG 供目检"""
import json
import math
import os

ROOT = r"E:\凡\Brain-Boosting Arrow\NewProject\assets\resources\levels"
OUT = r"E:\凡\Brain-Boosting Arrow\NewProject\_verify\preview"
os.makedirs(OUT, exist_ok=True)

W, H = 720, 960
CELL = 40
COLS = W // CELL
ROWS = H // CELL
ARROW_LEN = 64

DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
DIR_CHARS = {"up": "^", "right": ">", "down": "v", "left": "<"}


def norm(i, j):
    cx = (i + 0.5) * CELL
    cy = (j + 0.5) * CELL
    return (cx - W / 2) / (W / 2), (cy - H / 2) / (H / 2), cx, cy


def in_star(u, v, points):
    inside = False
    n = len(points)
    j = n - 1
    for i in range(n):
        xi, yi = points[i]
        xj, yj = points[j]
        if ((yi > v) != (yj > v)) and (
            u < (xj - xi) * (v - yi) / (yj - yi + 1e-12) + xi
        ):
            inside = not inside
        j = i
    return inside


STAR = []
for k in range(10):
    r = 0.82 if k % 2 == 0 else 0.36
    a = -math.pi / 2 + k * math.pi / 5
    STAR.append((math.cos(a) * r, math.sin(a) * r))


def shape_frame(u, v):
    m = max(abs(u), abs(v) * 0.9)
    return 0.42 <= m <= 0.93


def shape_heart(u, v):
    x = u * 1.35
    y = -v * 1.35 + 0.15
    return (x * x + y * y - 0.75) ** 3 - x * x * y ** 3 * 0.6 - 0.05 <= 0


def shape_star(u, v):
    return in_star(u, v * 0.95, STAR)


def shape_tree(u, v):
    if abs(u) < 0.2 and 0.45 <= v <= 0.95:
        return True
    if -0.95 <= v <= 0.5:
        t = (v + 0.95) / 1.45
        return abs(u) <= 0.75 * t
    return False


def shape_fish(u, v):
    if ((u - 0.1) / 0.62) ** 2 + (v / 0.4) ** 2 <= 1:
        return True
    if u <= -0.5:
        t = (-0.5 - u) / 0.45
        return abs(v) <= 0.36 * t
    return False


def shape_flower(u, v):
    if u * u + v * v <= 0.07:
        return True
    for k in range(6):
        a = k * math.pi / 3
        cx, cy = math.cos(a) * 0.45, math.sin(a) * 0.45
        if (u - cx) ** 2 + (v - cy) ** 2 <= 0.13:
            return True
    return False


SHAPES = [
    ("shape-frame-01", "第一关 · 方框", shape_frame),
    ("shape-heart-02", "第二关 · 心形", shape_heart),
    ("shape-star-03", "第三关 · 星星", shape_star),
    ("shape-tree-04", "第四关 · 小树", shape_tree),
    ("shape-fish-05", "第五关 · 小鱼", shape_fish),
    ("shape-flower-06", "第六关 · 花朵", shape_flower),
]


def build(idx, level_id, name, predicate):
    arrows = []
    for j in range(ROWS):
        for i in range(COLS):
            if (i + j) % 2 != 0:
                continue
            u, v, cx, cy = norm(i, j)
            if not predicate(u, v):
                continue
            left, right = cx, W - cx
            top, bottom = cy, H - cy
            best = min(left, right, top, bottom)
            if best == left:
                direction = "left"
            elif best == right:
                direction = "right"
            elif best == top:
                direction = "up"
            else:
                direction = "down"
            d = DIRS[direction]
            tail = {"x": cx - d[0] * ARROW_LEN, "y": cy - d[1] * ARROW_LEN}
            arrows.append(
                {
                    "id": "a%03d" % (len(arrows) + 1),
                    "x": cx,
                    "y": cy,
                    "dir": direction,
                    "layer": int(best),
                    "points": [tail, {"x": cx, "y": cy}],
                }
            )
    return {
        "id": level_id,
        "name": name,
        "width": W,
        "height": H,
        "lives": 3,
        "hints": 2,
        "erasers": 0 if idx == 0 else 1,
        "wands": 0 if idx == 0 else 1,
        "walls": [],
        "arrows": arrows,
    }


for idx, (level_id, name, predicate) in enumerate(SHAPES):
    level = build(idx, level_id, name, predicate)
    path = os.path.join(ROOT, "level-%03d.json" % (idx + 1))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(level, f, ensure_ascii=False, indent=2)
    print("write", path, "arrows=", len(level["arrows"]))
