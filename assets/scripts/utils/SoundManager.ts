/*
 * 程序化音效：不依赖任何音频资源文件，用 WebAudio 即时合成。
 * 环境不支持 WebAudio 时全部方法静默降级，游戏照常运行。
 */

type AudioContextCtor = new () => AudioContext;

interface WxApi {
  createWebAudioContext?: () => AudioContext;
  vibrateShort?: (opts?: { type?: string }) => void;
}

function getAudioContextCtor(): AudioContextCtor | null {
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
    wx?: WxApi;
  };
  if (g.AudioContext) return g.AudioContext;
  if (g.webkitAudioContext) return g.webkitAudioContext;
  if (g.wx && typeof g.wx.createWebAudioContext === "function") {
    const wx = g.wx;
    return (() => wx.createWebAudioContext!()) as unknown as AudioContextCtor;
  }
  return null;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  /** 首次用户手势时调用，解除浏览器自动播放限制。 */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = getAudioContextCtor();
      if (Ctor) this.ctx = new Ctor();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  /** 单个音符：带快速起音与指数衰减的包络。 */
  private tone(
    freq: number,
    start: number,
    duration: number,
    type: OscillatorType,
    peak: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** 频率扫变音，用于爆破。 */
  private sweep(
    f0: number,
    f1: number,
    duration: number,
    type: OscillatorType,
    peak: number,
  ): void {
    if (!this.ctx) return;
    const start = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** 按钮/道具点击。 */
  playClick(): void {
    if (!this.ctx) return;
    this.tone(720, this.ctx.currentTime, 0.07, "square", 0.05);
  }

  /** 普通消除：两音上行。 */
  playClear(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(620, t, 0.08, "triangle", 0.08);
    this.tone(930, t + 0.07, 0.1, "triangle", 0.08);
  }

  /** 爆破：低频向下扫。 */
  playBomb(): void {
    if (!this.ctx) return;
    this.sweep(320, 60, 0.32, "sawtooth", 0.12);
  }

  /** 受阻：沉闷双音。 */
  playBlocked(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(170, t, 0.14, "square", 0.06);
    this.tone(120, t + 0.05, 0.14, "square", 0.05);
  }

  /** 通关：上行琶音。 */
  playWin(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, t + i * 0.11, 0.16, "triangle", 0.09);
    });
  }

  // —— 背景音乐：轻柔循环旋律，同样不依赖资源 ——

  /** 0 表示休止。 */
  private static readonly MELODY = [
    523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0,
    587.33, 0, 698.46, 0, 880, 0, 698.46, 0,
  ];

  startMusic(): void {
    this.unlock();
    if (!this.ctx || this.musicTimer !== null) return;
    this.musicStep = 0;
    const stepMs = 280;
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return;
      const f =
        SoundManager.MELODY[
          this.musicStep % SoundManager.MELODY.length
        ];
      if (f > 0) {
        this.tone(f, this.ctx.currentTime, 0.26, "sine", 0.045);
      }
      this.musicStep += 1;
    }, stepMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /** 震动：优先微信小游戏 API，其次浏览器 navigator.vibrate。 */
  vibrate(): void {
    const g = globalThis as unknown as {
      wx?: WxApi;
      navigator?: { vibrate?: (pattern: number) => boolean };
    };
    if (g.wx && typeof g.wx.vibrateShort === "function") {
      g.wx.vibrateShort({ type: "light" });
      return;
    }
    if (g.navigator && typeof g.navigator.vibrate === "function") {
      g.navigator.vibrate(30);
    }
  }
}

export const soundManager = new SoundManager();
