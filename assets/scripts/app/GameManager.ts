import type { MoveCheck } from '../core/types';
import type { BlockedReason } from '../core/game-core';
import type { GameCore } from '../core/game-core';
import { CocosLocalStorage } from '../storage/CocosLocalStorage';
import { StorageManager } from '../storage/StorageManager';
import { LevelManager, type LevelSummary } from '../managers/LevelManager';
import { CocosJsonResourceLoader } from '../utils/JsonResourceLoader';


/**
 * 对局应用层入口。它连接关卡、纯逻辑核心和存档，但不负责节点绘制。
 */
export class GameManager {
    private static active: GameManager | null = null;
    private static initPromise: Promise<GameManager> | null = null;

    private nextId: string | null = null;

    private constructor(private readonly levels: LevelManager) {}

    public static async create(): Promise<GameManager> {
        if (GameManager.active !== null) {
            return GameManager.active;
        }
        // 用 Promise 做单例锁：并发调用（选关页刷新 + 进入对局）不会重复初始化出多份存档
        if (GameManager.initPromise !== null) {
            return GameManager.initPromise;
        }

        GameManager.initPromise = (async () => {
            const storage = new StorageManager(new CocosLocalStorage());
            const levels = new LevelManager(storage, new CocosJsonResourceLoader());
            await levels.initialize();
            GameManager.active = new GameManager(levels);
            return GameManager.active;
        })();

        try {
            return await GameManager.initPromise;
        } catch (error) {
            GameManager.initPromise = null;
            throw error;
        }
    }

    public static get instance(): GameManager {
        if (GameManager.active === null) {
            throw new Error('GameManager 尚未创建');
        }
        return GameManager.active;
    }

    public async loadLevel(levelId?: string): Promise<GameCore> {
        const game = await this.levels.loadLevel(levelId);
        this.nextId = this.levels.nextLevelId;
        game.message = this.levels.currentLevel.order === 1
            ? '点击一条黑线，让它沿箭头方向离开棋盘。'
            : `第 ${this.levels.currentLevel.order} 关：寻找当前畅通的出口。`;
        return game;
    }

    public get game(): GameCore {
        return this.levels.game;
    }

    public get nextLevelId(): string | null {
        return this.nextId;
    }

    public get currentLevel(): LevelSummary {
        return this.levels.currentLevel;
    }

    public get unlockedLevels(): readonly LevelSummary[] {
        return this.levels.unlockedLevels;
    }

    public get allLevels(): readonly LevelSummary[] {
        return this.levels.allLevels;
    }

    public isLevelUnlocked(levelId: string): boolean {
        return this.levels.isLevelUnlocked(levelId);
    }

    public getLevelStars(levelId: string): number {
        return this.levels.getLevelProgress(levelId)?.stars ?? 0;
    }

    public checkMove(arrowId: string): MoveCheck {
        return this.game.checkMove(arrowId);
    }

    public commitClear(arrowId: string): boolean {
        const wasPlaying = this.game.status === 'playing';
        const cleared = this.game.commitClear(arrowId);
        if (cleared && wasPlaying && this.game.status === 'won') {
            const stars = this.calculateStars();
            this.nextId = this.levels.completeCurrentLevel(stars);
            this.game.message = `${this.game.message} 获得 ${stars} 星`;
        }
        return cleared;
    }

    public registerBlocked(arrowId: string, reason: BlockedReason): void {
        this.game.registerBlocked(arrowId, reason);
    }

    public useHint(previousId: string | null = null): string | null {
        return this.game.useHint(previousId);
    }

    /** 爆破结算：把路径上的箭头一并清除，返回清除数量。 */
    public applyBlast(targetIds: readonly string[]): number {
        return this.game.applyBlast(targetIds);
    }

    /** 橡皮擦：把指定箭头涂成爆破箭头。 */
    public useEraser(arrowId: string): boolean {
        return this.game.useEraser(arrowId);
    }

    /** 魔力棒预览：返回随机三支目标 id，不消耗道具、不修改状态。 */
    public peekWandTargets(): string[] {
        return this.game.peekWandTargets();
    }

    /** 魔力棒：消除三支箭头；传入预设 id 时按预览结果消除。 */
    public useWand(presetIds?: readonly string[]): string[] {
        return this.game.useWand(presetIds);
    }

    public reset(): void {
        this.levels.resetCurrentLevel();
        this.game.message = '关卡已重置';
    }

    public async loadNextLevel(): Promise<GameCore | null> {
        if (this.nextId === null) {
            return null;
        }
        return this.loadLevel(this.nextId);
    }

    private calculateStars(): number {
        if (this.game.lives >= this.game.maxLife) {
            return 3;
        }
        return this.game.lives > 0 ? 2 : 1;
    }
}
