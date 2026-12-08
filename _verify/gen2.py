# -*- coding: utf-8 -*-
"""生成不重叠、带拐角、长度不一的箭头关卡（每支箭头独占自己的格子）"""
import json
import math
import os
import random

ROOT = r"E:\凡\Brain-Boosting Arrow\NewProject\assets\resources\levels"
OUT = r"E:\凡\Brain-Boosting Arrow\NewProject\_verify\preview"
os.makedirs(OUT, exist_ok=True)

W, H = 720, 960
CELL = 40
COLS = W // CELL
ROWS = H // CELL
HEAD_LEN = 20  # 渲染时箭头头部长，头指向的格子必须保留为空

DIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}
PERP = {"up": "right", "right": "down", "down": "left", "left": "up"}


def center(i, j):
    return (i + 0.5) * CELL, (j + 0.5) * CELL


def norm(i, j):
    cx, cy = center(i, j)
    return (cx - W / 2) / (W / 2), (cy - H / 2) / (H / 2)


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
    inside = [[False] * COLS for _ in range(ROWS)]
    for j in range(ROWS):
        for i in range(COLS):
            u, v = norm(i, j)
            if predicate(u, v):
                inside[j][i] = True

    occupied = [[False] * COLS for _ in range(ROWS)]  # 箭头身体占用
    reserved = [[False] * COLS for _ in range(ROWS)]  # 箭头头部指向的格子(保留为空)

    def in_bounds(i, j):
        return 0 <= i < COLS and 0 <= j < ROWS

    def free(i, j):
        return in_bounds(i, j) and inside[j][i] and not occupied[j][i]

    rng = random.Random(11 + idx)
    order = [(i, j) for j in range(ROWS) for i in range(COLS) if inside[j][i]]
    rng.shuffle(order)

    arrows = []

    def nearest_dir(i, j):
        cx, _ = center(i, j)
        _, cy = center(i, j)
        left, right, top, bottom = cx, W - cx, cy, H - cy
        best = min(left, right, top, bottom)
        if best == left:
            return "left"
        if best == right:
            return "right"
        if best == top:
            return "up"
        return "down"

    for (i, j) in order:
        if occupied[j][i] or reserved[j][i]:
            continue
        d = nearest_dir(i, j)
        di, dj = DIRS[d]
        if rng.random() < 0.5:
            # 直线箭头：尾在 2~3 格外，头在本格
            L = rng.choice([2, 2, 3])
            cells = [(i - di * k, j - dj * k) for k in range(L + 1)]
            tail = cells[-1]
            if not free(*tail):
                continue
            if not (free(*cells[0]) and (not occupied[tail[1]][tail[0]])):
                continue
            if not all(free(ci, cj) for ci, cj in cells[1:]):
                continue
            # 头部指向格保留为空
            hd = (i + di, j + dj)
            if in_bounds(*hd) and (occupied[hd[1]][hd[0]] or reserved[hd[1]][hd[0]]):
                continue
            for (ci, cj) in cells:
                occupied[cj][ci] = True
            if in_bounds(*hd):
                reserved[hd[1]][hd[0]] = True
            tip = center(i, j)
            tailx, taily = center(*tail)
            arrows.append(
                {
                    "id": "a%03d" % (len(arrows) + 1),
                    "x": tip[0],
                    "y": tip[1],
                    "dir": d,
                    "layer": 500 - int(min(tip[0], W - tip[0], tip[1], H - tip[1])),
                    "points": [{"x": tailx, "y": taily}, {"x": tip[0], "y": tip[1]}],
                }
            )
        else:
            # L 型拐角：头在本格，拐点在朝外一格，尾垂直回折 1~2 格
            p = PERP[d]
            pi, pj = DIRS[p]
            corner = (i - di, j - dj)
            if not free(*corner):
                continue
            M = rng.choice([1, 2])
            tail = (corner[0] - pi * M, corner[1] - pj * M)
            if not free(*tail):
                continue
            hd = (i + di, j + dj)
            if in_bounds(*hd) and (occupied[hd[1]][hd[0]] or reserved[hd[1]][hd[0]]):
                continue
            occupied[j][i] = True
            occupied[corner[1]][corner[0]] = True
            occupied[tail[1]][tail[0]] = True
            if in_bounds(*hd):
                reserved[hd[1]][hd[0]] = True
            tip = center(i, j)
            cx0, cy0 = center(*corner)
            tx, ty = center(*tail)
            arrows.append(
                {
                    "id": "a%03d" % (len(arrows) + 1),
                    "x": tip[0],
                    "y": tip[1],
                    "dir": d,
                    "layer": 500 - int(min(tip[0], W - tip[0], tip[1], H - tip[1])),
                    "points": [
                        {"x": tx, "y": ty},
                        {"x": cx0, "y": cy0},
                        {"x": tip[0], "y": tip[1]},
                    ],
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
