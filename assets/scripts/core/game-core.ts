import { createArrow, type ArrowBase } from './arrows';
import { castRay, rayAABB } from './collision';
import { arrowBounds, LONG_LINE_HALF_WIDTH } from './geometry';
import { DIR_VECTORS, distanceToBoardEdge } from './math';
import { validateLevel } from './level-validation';
import type {
  ArrowConfig,
  GameSnapshot,
  GameStatus,
  LevelConfig,
  MoveCheck,
  WallConfig,
} from './types';

export interface BlockedReason {
  type: 'blocked' | 'fixed';
  blockerId?: string;
}

/**
 * 纯逻辑对局核心：不依赖渲染、输入、Cocos 或 DOM。
 * 表现层只通过 checkMove → 播动画 → commitClear / registerBlocked 驱动它。
 */
export class GameCore {
  private readonly level: LevelConfig;
  private readonly initialArrowConfigs: ArrowConfig[];
  private readonly initialWalls: WallConfig[];
  private arrows: ArrowBase[];
  private readonly walls: WallConfig[];
  private readonly maxLives: number;
  private readonly initialHints: number;
  private readonly initialErasers: number;
  private readonly initialWands: number;

  status: GameStatus = 'playing';
  lives: number;
  hints: number;
  /** 橡皮擦：把一个箭头涂成爆破箭头。 */
  erasers: number;
  /** 魔力棒：随机消除三个箭头。 */
  wands: number;
  message = '';

  constructor(level: LevelConfig) {
    validateLevel(level);
    this.level = {
      ...level,
      arrows: level.arrows.map((a) => ({ ...a })),
      walls: (level.walls ?? []).map((w) => ({ ...w })),
    };
    this.initialArrowConfigs = this.level.arrows.map((a) => ({ ...a }));
    this.initialWalls = this.level.walls.map((w) => ({ ...w }));
    this.maxLives = level.lives;
    this.initialHints = level.hints;
    this.initialErasers = level.erasers ?? 0;
    this.initialWands = level.wands ?? 0;
    this.lives = level.lives;
    this.hints = level.hints;
    this.erasers = this.initialErasers;
    this.wands = this.initialWands;
    this.walls = this.level.walls;
    this.arrows = this.initialArrowConfigs.map(createArrow);
  }

  get levelInfo(): Readonly<LevelConfig> {
    return this.level;
  }

  get maxLife(): number {
    return this.maxLives;
  }

  getArrows(): readonly ArrowBase[] {
    return this.arrows;
  }

  getWalls(): readonly WallConfig[] {
    return this.walls;
  }

  getArrow(id: string): ArrowBase | undefined {
    return this.arrows.find((a) => a.id === id);
  }

  get remainingMovable(): number {
    return this.arrows.filter((a) => a.alive && a.movable).length;
  }

  get totalMovable(): number {
    return this.initialArrowConfigs.filter((a) => (a.type ?? 'normal') !== 'fixed').length;
  }

  /**
   * 射线判定：只读，不改变任何状态。
   * 表现层拿到结果后再决定播“滑出”还是“退回”动画。
   */
  checkMove(id: string): MoveCheck {
    if (this.status !== 'playing') throw new Error('GAME_NOT_PLAYING');
    const arrow = this.getArrow(id);
    if (!arrow || !arrow.alive) throw new Error('ARROW_NOT_FOUND');

    if (!arrow.movable) {
      return { kind: 'fixed', arrowId: id, direction: arrow.moveDirection, distance: 0 };
    }

    const direction = arrow.moveDirection;
    const origin = arrow.headPoint;
    const maxDistance = distanceToBoardEdge(
      origin,
      arrow.moveVector,
      this.level.width,
      this.level.height,
    );

    // 爆破箭头：不看第一段是否被挡，而是把整条路径上的箭头一次性清掉
    if (arrow.type === 'bomb') {
      return {
        kind: 'bomb',
        arrowId: id,
        direction,
        distance: maxDistance + 80,
        targets: this.collectBlastTargets(arrow),
      };
    }

    const hit = castRay(
      origin,
      direction,
      this.level.width,
      this.level.height,
      this.walls,
      this.arrows,
      arrow.id,
    );

    if (hit) {
      return {
        kind: 'blocked',
        arrowId: id,
        direction,
        distance: hit.distance,
        hit,
      };
    }

    return {
      kind: 'clear',
      arrowId: id,
      direction,
      distance: maxDistance + 80,
    };
  }

  /** 动画结束后调用：从棋盘删除箭头，并检查胜利。 */
  commitClear(id: string): boolean {
    if (this.status !== 'playing') return false;
    const arrow = this.getArrow(id);
    if (!arrow || !arrow.alive) return false;
    arrow.alive = false;

    if (this.remainingMovable === 0) {
      this.status = 'won';
      this.message = '全部可移动箭头已清空，通关！';
    } else {
      this.message = `已消除 ${id}`;
    }
    return true;
  }

  /**
   * 爆破结算：把路径上的箭头一起移除。
   * 爆破箭头自己不在 targets 里，由随后的 commitClear 收尾并判定胜利。
   */
  applyBlast(targetIds: readonly string[]): number {
    if (this.status !== 'playing') return 0;
    let cleared = 0;
    for (const id of targetIds) {
      const arrow = this.getArrow(id);
      if (arrow && arrow.alive) {
        arrow.alive = false;
        cleared += 1;
      }
    }
    if (cleared > 0) {
      this.message = `爆破清除 ${cleared} 支箭头`;
    }
    return cleared;
  }

  /** 收集爆破范围内的箭头：从尖端沿移动方向，直到出界或被墙体挡住。 */
  private collectBlastTargets(arrow: ArrowBase): string[] {
    const origin = arrow.headPoint;
    const vector = arrow.moveVector;
    let limit = distanceToBoardEdge(
      origin,
      vector,
      this.level.width,
      this.level.height,
    );

    for (const wall of this.walls) {
      const distance = rayAABB(origin, vector, wall);
      if (distance !== null && distance >= 0 && distance <= limit) {
        limit = distance;
      }
    }

    const targets: string[] = [];
    for (const other of this.arrows) {
      if (!other.alive || other.id === arrow.id) continue;

      if (other.points && other.points.length >= 2) {
        for (let i = 0; i < other.points.length - 1; i += 1) {
          const a = other.points[i];
          const b = other.points[i + 1];
          const segment: { x: number; y: number; width: number; height: number } = {
            x: Math.min(a.x, b.x) - LONG_LINE_HALF_WIDTH,
            y: Math.min(a.y, b.y) - LONG_LINE_HALF_WIDTH,
            width: Math.abs(a.x - b.x) + LONG_LINE_HALF_WIDTH * 2,
            height: Math.abs(a.y - b.y) + LONG_LINE_HALF_WIDTH * 2,
          };
          const distance = rayAABB(origin, vector, segment);
          if (distance !== null && distance >= 0 && distance <= limit) {
            targets.push(other.id);
            break;
          }
        }
        continue;
      }

      const distance = rayAABB(origin, vector, arrowBounds(other));
      if (distance !== null && distance >= 0 && distance <= limit) {
        targets.push(other.id);
      }
    }
    return targets;
  }

  /** 退回动画结束后调用：扣生命；固定箭头也走这里。 */
  registerBlocked(id: string, reason: BlockedReason): void {
    if (this.status !== 'playing') return;
    this.lives = Math.max(0, this.lives - 1);

    if (reason.type === 'fixed') {
      this.message = '固定箭头不可移动，生命 -1';
    } else if (reason.blockerId === id) {
      this.message = '线条自身的折返挡住了出口，生命 -1';
    } else if (reason.blockerId) {
      this.message = `路径被 ${reason.blockerId} 挡住，生命 -1`;
    } else {
      this.message = '路径被挡住，生命 -1';
    }

    if (this.lives <= 0) {
      this.status = 'lost';
      this.message = '生命耗尽，挑战失败';
    }
  }

  /**
   * 提示：找一支当前可清除的箭头。
   * previousId 用于「连点提示」场景：优先换成另一支箭头，避免一直指着同一个。
   * 找不到时不消耗次数，避免玩家在死局里被“骗走”道具。
   */
  useHint(previousId: string | null = null): string | null {
    if (this.status !== 'playing') return null;
    if (this.hints <= 0) {
      this.message = '提示道具已用完';
      return null;
    }

    const candidates = this.arrows
      .filter((a) => a.alive && a.movable)
      .sort((a, b) => b.layer - a.layer || a.id.localeCompare(b.id));

    const pick = (pool: ArrowBase[]): ArrowBase | undefined => {
      if (pool.length === 0) return undefined;
      const others = pool.filter((a) => a.id !== previousId);
      return others.length > 0 ? others[0] : pool[0];
    };

    const clearables = candidates.filter(
      (a) => a.type !== 'bomb' && this.checkMove(a.id).kind === 'clear',
    );
    const bombs = candidates.filter((a) => a.type === 'bomb');
    const chosen = pick(clearables) ?? pick(bombs);

    if (!chosen) {
      this.message = '当前没有可直接消除的箭头，试试重置';
      return null;
    }

    this.hints -= 1;
    this.message = chosen.type === 'bomb'
      ? `提示：${chosen.id} 可爆破整条路径`
      : `提示：${chosen.id} 当前可以消除`;
    return chosen.id;
  }

  /**
   * 橡皮擦：把任意一支箭头改写成爆破箭头。
   * 固定箭头也能被涂改——会替换成可移动的爆破箭头实例。
   */
  useEraser(id: string): boolean {
    if (this.status !== 'playing') return false;
    if (this.erasers <= 0) {
      this.message = '橡皮擦已用完';
      return false;
    }
    const index = this.arrows.findIndex((a) => a.id === id);
    if (index < 0) return false;
    const arrow = this.arrows[index];
    if (!arrow.alive) return false;
    if (arrow.type === 'bomb') {
      this.message = '这本来就是爆破箭头';
      return false;
    }

    this.erasers -= 1;
    this.arrows[index] = createArrow({
      ...arrow.toConfig(),
      type: 'bomb',
    });
    this.message = `橡皮擦：${id} 变成了爆破箭头`;
    return true;
  }

  /**
   * 魔力棒预览：随机选三支箭头返回 id，不消耗道具、不修改状态。
   * 表现层先高亮这些目标，再调用 useWand(presetIds) 真正消除。
   */
  peekWandTargets(): string[] {
    if (this.status !== 'playing') return [];
    const alive = this.arrows.filter((a) => a.alive);
    const pool = [...alive];
    const picked: string[] = [];
    const count = Math.min(3, pool.length);
    for (let i = 0; i < count; i += 1) {
      const index = Math.floor(Math.random() * pool.length);
      picked.push(pool[index].id);
      pool.splice(index, 1);
    }
    return picked;
  }

  /**
   * 魔力棒：随机消除场上三支箭头。返回被移除的 id 列表（供表现层做特效）。
   * 传入 presetIds 时按预览结果消除（仅仍存活的会被移除）。
   */
  useWand(presetIds?: readonly string[]): string[] {
    if (this.status !== 'playing') return [];
    if (this.wands <= 0) {
      this.message = '魔力棒已用完';
      return [];
    }
    const alive = this.arrows.filter((a) => a.alive);
    if (alive.length === 0) {
      this.message = '场上已经没有箭头了';
      return [];
    }

    let picked: ArrowBase[];
    if (presetIds && presetIds.length > 0) {
      // 按预览目标消除：只取仍存活的，不足 3 支也不再补选
      picked = presetIds
        .map((id) => this.getArrow(id))
        .filter((a): a is ArrowBase => !!a && a.alive);
      if (picked.length === 0) {
        this.message = '目标箭头已被消除';
        return [];
      }
      this.wands -= 1;
    } else {
      const pool = [...alive];
      picked = [];
      const count = Math.min(3, pool.length);
      for (let i = 0; i < count; i += 1) {
        const index = Math.floor(Math.random() * pool.length);
        picked.push(pool[index]);
        pool.splice(index, 1);
      }
      this.wands -= 1;
    }
    for (const arrow of picked) arrow.alive = false;

    if (this.remainingMovable === 0) {
      this.status = 'won';
      this.message = '全部可移动箭头已清空，通关！';
    } else {
      this.message = `魔力棒消除了 ${picked.length} 支箭头`;
    }
    return picked.map((a) => a.id);
  }

  reset(): void {
    this.arrows = this.initialArrowConfigs.map(createArrow);
    this.lives = this.maxLives;
    this.hints = this.initialHints;
    this.erasers = this.initialErasers;
    this.wands = this.initialWands;
    this.status = 'playing';
    this.message = '关卡已重置';
  }

  snapshot(): GameSnapshot {
    return {
      status: this.status,
      lives: this.lives,
      maxLives: this.maxLives,
      hints: this.hints,
      erasers: this.erasers,
      wands: this.wands,
      remainingMovable: this.remainingMovable,
      totalMovable: this.totalMovable,
      message: this.message,
    };
  }
}
