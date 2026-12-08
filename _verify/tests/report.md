# 益智箭 · 自动化测试执行报告

- 生成时间：2026-12-08T13:50:06.448Z
- 运行环境：Node v24.22.3
- 总计：**65** 条用例，通过 **65**，失败 **0**

| 测试套件 | 通过 | 失败 |
| --- | --- | --- |
| 八关端到端通关 | 8 | 0 |
| 失败路径 | 1 | 0 |
| 道具介入流程 | 1 | 0 |
| rayAABB 射线与包围盒 | 5 | 0 |
| checkMove 阻挡判定 | 4 | 0 |
| 爆破箭头遇墙 | 1 | 0 |
| 固定与反向箭头 | 2 | 0 |
| 清除与胜利 | 2 | 0 |
| 爆破结算 | 1 | 0 |
| 扣命与失败 | 3 | 0 |
| 重置与快照 | 2 | 0 |
| validateLevel 非法配置 | 9 | 0 |
| 真实关卡与清单 | 9 | 0 |
| 首次运行与坏档兜底 | 3 | 0 |
| normalize 保留合法数据 | 1 | 0 |
| 写入流程 | 4 | 0 |
| 提示道具 | 3 | 0 |
| 橡皮擦 | 4 | 0 |
| 魔力棒 | 2 | 0 |

## 八关端到端通关

- PASS 第 1 关通过公开 API 玩到 won
- PASS 第 2 关通过公开 API 玩到 won
- PASS 第 3 关通过公开 API 玩到 won
- PASS 第 4 关通过公开 API 玩到 won
- PASS 第 5 关通过公开 API 玩到 won
- PASS 第 6 关通过公开 API 玩到 won
- PASS 第 7 关通过公开 API 玩到 won
- PASS 第 8 关通过公开 API 玩到 won

## 失败路径

- PASS 双向对堵、1 条命时玩到 lost

## 道具介入流程

- PASS 先用提示/橡皮擦/魔力棒，再通关星星关

## rayAABB 射线与包围盒

- PASS 水平射线从左侧命中，返回入射距离
- PASS 射线偏离盒子，返回 null
- PASS 起点在盒内，返回 0
- PASS 竖直射线命中盒子顶边
- PASS 射线背向盒子，返回 null

## checkMove 阻挡判定

- PASS 路径被另一支箭头挡住 → blocked，距离等于到其包围盒
- PASS 无阻挡路径 → clear
- PASS 墙体优先作为阻挡物
- PASS 折线箭头自身末段不会自撞

## 爆破箭头遇墙

- PASS 墙前目标被收集，墙后目标不穿越

## 固定与反向箭头

- PASS 固定箭头 checkMove 返回 fixed 且距离 0
- PASS 反向箭头实际移动方向与外观相反

## 清除与胜利

- PASS commitClear 删除箭头，最后一支清除后判 won
- PASS 对已死亡箭头 commitClear 返回 false

## 爆破结算

- PASS applyBlast 只移除存活目标并返回数量

## 扣命与失败

- PASS registerBlocked 扣 1 命，1 条命时直接 lost
- PASS 非终局扣命后仍为 playing
- PASS 游戏结束后 registerBlocked 不再生效

## 重置与快照

- PASS reset 恢复全部箭头、生命与道具
- PASS snapshot 字段与当前状态一致

## validateLevel 非法配置

- PASS 缺少 id
- PASS width 非正数
- PASS lives 非正整数
- PASS hints 为负数
- PASS 箭头 id 重复
- PASS 锚点超出棋盘
- PASS 方向非法
- PASS 全部是固定箭头（无可移动）
- PASS 箭头锚点落在墙体内

## 真实关卡与清单

- PASS 清单包含 8 个关卡且顺序唯一
- PASS level-001 通过校验且 id 与清单一致
- PASS level-002 通过校验且 id 与清单一致
- PASS level-003 通过校验且 id 与清单一致
- PASS level-004 通过校验且 id 与清单一致
- PASS level-005 通过校验且 id 与清单一致
- PASS level-006 通过校验且 id 与清单一致
- PASS level-007 通过校验且 id 与清单一致
- PASS level-008 通过校验且 id 与清单一致

## 首次运行与坏档兜底

- PASS 无存档时返回默认数据
- PASS JSON 解析失败时静默回退默认档
- PASS 结构缺失/类型错误逐字段回退

## normalize 保留合法数据

- PASS 合法解锁进度与设置被保留

## 写入流程

- PASS updateSettings 合并并持久化
- PASS recordLevelCompletion 写入通关记录
- PASS setMaxUnlockedOrder 单调不减
- PASS data 返回克隆，外部修改不影响内部

## 提示道具

- PASS 返回可清除箭头并消耗一次
- PASS 连点提示优先换成另一支箭头
- PASS 无可清除箭头时返回 null 且不消耗

## 橡皮擦

- PASS 把普通箭头改成爆破箭头并消耗
- PASS 固定箭头也能被涂改，涂改后可移动
- PASS 对爆破箭头使用返回 false，不消耗
- PASS 数量为 0 时返回 false

## 魔力棒

- PASS 预览目标与实际消除目标一致
- PASS 场上不足 3 支时按实际数量返回
