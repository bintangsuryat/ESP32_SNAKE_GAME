import { OLEDFramebuffer } from '../oled/Framebuffer';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type WallMode = 'SOLID' | 'WRAP';
export type SpeedMode = 'NORM' | 'FAST';
export type SnakePhase = 'PLAYING' | 'DYING' | 'GAME_OVER';

export interface GridPoint {
  x: number;
  y: number;
}

export interface SnakeStats {
  score: number;
  highScore: number;
  tickHz: number;
  phase: SnakePhase;
  newHighScore: boolean;
  foodsEaten: number;
}

export const SNAKE_COLS = 30;
export const SNAKE_ROWS = 11;
export const CELL_SIZE = 4;
export const FIELD_OFFSET_X = 4;
export const FIELD_OFFSET_Y = 18;
export const BORDER_X = 3;
export const BORDER_Y = 17;
export const BORDER_W = 122; // 3..124
export const BORDER_H = 46; // 17..62

const HIGH_SCORE_STORAGE_KEY = 'esp32_oled_snake_hi_v1';

export function loadStoredHighScore(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveStoredHighScore(score: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function isOpposite(a: Direction, b: Direction): boolean {
  return (
    (a === 'UP' && b === 'DOWN') ||
    (a === 'DOWN' && b === 'UP') ||
    (a === 'LEFT' && b === 'RIGHT') ||
    (a === 'RIGHT' && b === 'LEFT')
  );
}

export interface SnakeCallbacks {
  onEat?: (stats: SnakeStats) => void;
  onCrash?: (stats: SnakeStats) => void;
  onGameOver?: (stats: SnakeStats) => void;
}

export class SnakeEngine {
  public snake: GridPoint[] = [];
  public direction: Direction = 'RIGHT';
  private inputQueue: Direction[] = [];
  public food: GridPoint = { x: 20, y: 5 };
  public score = 0;
  public highScore = 0;
  public foodsEaten = 0;
  public phase: SnakePhase = 'PLAYING';
  public newHighScore = false;

  public wallMode: WallMode = 'SOLID';
  public speedMode: SpeedMode = 'NORM';

  private stepAccumulatorMs = 0;
  private dyingTimerMs = 0;
  private blinkTimerMs = 0;
  private foodBlinkOn = true;
  private rng: () => number;
  private callbacks: SnakeCallbacks;

  constructor(
    options?: {
      wallMode?: WallMode;
      speedMode?: SpeedMode;
      initialHighScore?: number;
      rng?: () => number;
      callbacks?: SnakeCallbacks;
    }
  ) {
    this.wallMode = options?.wallMode ?? 'SOLID';
    this.speedMode = options?.speedMode ?? 'NORM';
    this.highScore = options?.initialHighScore ?? loadStoredHighScore();
    this.rng = options?.rng ?? Math.random;
    this.callbacks = options?.callbacks ?? {};
    this.reset();
  }

  public setWallMode(mode: WallMode): void {
    this.wallMode = mode;
  }

  public setSpeedMode(mode: SpeedMode): void {
    this.speedMode = mode;
  }

  public setCallbacks(callbacks: SnakeCallbacks): void {
    this.callbacks = callbacks;
  }

  public reset(): void {
    this.snake = [
      { x: 9, y: 5 },
      { x: 8, y: 5 },
      { x: 7, y: 5 },
    ];
    this.direction = 'RIGHT';
    this.inputQueue = [];
    this.score = 0;
    this.foodsEaten = 0;
    this.phase = 'PLAYING';
    this.newHighScore = false;
    this.stepAccumulatorMs = 0;
    this.dyingTimerMs = 0;
    this.blinkTimerMs = 0;
    this.foodBlinkOn = true;
    this.spawnFood();
  }

  public getTickHz(): number {
    const base = this.speedMode === 'FAST' ? 8.5 : 6.0;
    const rampStep = this.speedMode === 'FAST' ? 1.0 : 0.8;
    const level = Math.floor(this.foodsEaten / 5);
    const maxHz = this.speedMode === 'FAST' ? 16.5 : 14.0;
    return Math.min(maxHz, Number((base + level * rampStep).toFixed(1)));
  }

  public getStepIntervalMs(): number {
    return 1000 / this.getTickHz();
  }

  public getStats(): SnakeStats {
    return {
      score: this.score,
      highScore: this.highScore,
      tickHz: this.getTickHz(),
      phase: this.phase,
      newHighScore: this.newHighScore,
      foodsEaten: this.foodsEaten,
    };
  }

  public queueDirection(nextDir: Direction): boolean {
    if (this.phase !== 'PLAYING') return false;
    const lastPlanned =
      this.inputQueue.length > 0 ? this.inputQueue[this.inputQueue.length - 1] : this.direction;
    if (nextDir === lastPlanned || isOpposite(nextDir, lastPlanned)) {
      return false;
    }
    if (this.inputQueue.length < 2) {
      this.inputQueue.push(nextDir);
      return true;
    }
    return false;
  }

  public spawnFood(): void {
    const occupied = new Set(this.snake.map((p) => `${p.x},${p.y}`));
    const freeCells: GridPoint[] = [];
    for (let y = 0; y < SNAKE_ROWS; y++) {
      for (let x = 0; x < SNAKE_COLS; x++) {
        if (!occupied.has(`${x},${y}`)) {
          freeCells.push({ x, y });
        }
      }
    }
    if (freeCells.length === 0) {
      this.food = { x: 0, y: 0 };
      return;
    }
    const idx = Math.floor(this.rng() * freeCells.length) % freeCells.length;
    this.food = freeCells[idx];
  }

  public update(dtMs: number): void {
    const clampedDt = Math.min(dtMs, 100);
    this.blinkTimerMs += clampedDt;
    if (this.blinkTimerMs >= 220) {
      this.blinkTimerMs %= 220;
      this.foodBlinkOn = !this.foodBlinkOn;
    }

    if (this.phase === 'DYING') {
      this.dyingTimerMs += clampedDt;
      if (this.dyingTimerMs >= 680) {
        this.phase = 'GAME_OVER';
        this.callbacks.onGameOver?.(this.getStats());
      }
      return;
    }

    if (this.phase !== 'PLAYING') return;

    this.stepAccumulatorMs += clampedDt;
    const stepMs = this.getStepIntervalMs();
    while (this.stepAccumulatorMs >= stepMs && this.phase === 'PLAYING') {
      this.stepAccumulatorMs -= stepMs;
      this.step();
    }
  }

  public step(): void {
    if (this.phase !== 'PLAYING') return;

    if (this.inputQueue.length > 0) {
      const next = this.inputQueue.shift()!;
      if (!isOpposite(next, this.direction)) {
        this.direction = next;
      }
    }

    const head = this.snake[0];
    let nx = head.x;
    let ny = head.y;
    if (this.direction === 'LEFT') nx -= 1;
    else if (this.direction === 'RIGHT') nx += 1;
    else if (this.direction === 'UP') ny -= 1;
    else if (this.direction === 'DOWN') ny += 1;

    if (this.wallMode === 'WRAP') {
      nx = (nx + SNAKE_COLS) % SNAKE_COLS;
      ny = (ny + SNAKE_ROWS) % SNAKE_ROWS;
    } else {
      if (nx < 0 || nx >= SNAKE_COLS || ny < 0 || ny >= SNAKE_ROWS) {
        this.triggerCrash();
        return;
      }
    }

    const willEat = nx === this.food.x && ny === this.food.y;
    // Tail cell vacates unless growing
    const bodyToCheck = willEat ? this.snake : this.snake.slice(0, this.snake.length - 1);
    const selfHit = bodyToCheck.some((seg) => seg.x === nx && seg.y === ny);
    if (selfHit) {
      this.triggerCrash();
      return;
    }

    const nextHead = { x: nx, y: ny };
    this.snake.unshift(nextHead);

    if (willEat) {
      this.foodsEaten += 1;
      this.score += 1;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        this.newHighScore = true;
        saveStoredHighScore(this.highScore);
      }
      this.spawnFood();
      this.callbacks.onEat?.(this.getStats());
    } else {
      this.snake.pop();
    }
  }

  private triggerCrash(): void {
    this.phase = 'DYING';
    this.dyingTimerMs = 0;
    this.callbacks.onCrash?.(this.getStats());
  }

  public render(fb: OLEDFramebuffer, holdProgress = 0): void {
    fb.clear(0);

    // Header (y = 0..15, yellow zone in Dual mode)
    const scrLabel = `SCR:${String(this.score).padStart(3, '0')}`;
    const hiLabel = `HI:${String(this.highScore).padStart(3, '0')}`;
    fb.drawText(2, 4, scrLabel, 1, 1);
    fb.drawText(50, 4, hiLabel, 1, 1);

    // Wall mode indicator badge: W or S
    fb.drawRect(91, 3, 9, 9, 1);
    fb.drawChar5x7(93, 4, this.wallMode === 'WRAP' ? 'W' : 'S', 1, 1);

    // Hold-to-exit indicator in top-right corner when BTN4 held >= 250ms
    if (holdProgress > 0) {
      fb.drawText3x5(103, 1, 'EXIT', 1);
      fb.drawRect(103, 8, 22, 5, 1);
      const fillW = Math.round(20 * holdProgress);
      if (fillW > 0) {
        fb.fillRect(104, 9, fillW, 3, 1);
      }
    } else {
      fb.drawText3x5(104, 5, `${this.getTickHz().toFixed(0)}HZ`, 1);
    }

    // Header divider at y = 15
    fb.drawFastHLine(0, 15, 128, 1);

    // Playfield 1px outer border at x = 3..124, y = 17..62
    fb.drawRect(BORDER_X, BORDER_Y, BORDER_W, BORDER_H, 1);

    if (this.phase === 'GAME_OVER') {
      this.renderGameOverOverlay(fb);
      return;
    }

    // Food pellet: blinking 3x3 cross/diamond
    const fx = FIELD_OFFSET_X + this.food.x * CELL_SIZE;
    const fy = FIELD_OFFSET_Y + this.food.y * CELL_SIZE;
    fb.setPixel(fx + 1, fy, 1);
    fb.setPixel(fx, fy + 1, 1);
    fb.setPixel(fx + 2, fy + 1, 1);
    fb.setPixel(fx + 1, fy + 2, 1);
    if (this.foodBlinkOn) {
      fb.setPixel(fx + 1, fy + 1, 1);
    }

    // Snake segments: flash during DYING phase
    const showSnake = this.phase === 'PLAYING' || Math.floor(this.dyingTimerMs / 110) % 2 === 0;
    if (showSnake) {
      for (let i = 0; i < this.snake.length; i++) {
        const seg = this.snake[i];
        const px = FIELD_OFFSET_X + seg.x * CELL_SIZE;
        const py = FIELD_OFFSET_Y + seg.y * CELL_SIZE;
        fb.fillRect(px, py, 3, 3, 1);

        // Distinctive head cutout for Nokia feel
        if (i === 0) {
          if (this.direction === 'RIGHT') fb.setPixel(px + 2, py + 1, 0);
          else if (this.direction === 'LEFT') fb.setPixel(px, py + 1, 0);
          else if (this.direction === 'UP') fb.setPixel(px + 1, py, 0);
          else if (this.direction === 'DOWN') fb.setPixel(px + 1, py + 2, 0);
        }
      }
    }
  }

  private renderGameOverOverlay(fb: OLEDFramebuffer): void {
    // Inner clean panel inside playfield border
    fb.fillRect(10, 20, 108, 40, 0);
    fb.drawRect(10, 20, 108, 40, 1);

    fb.drawTextCentered(64, 23, 'GAME OVER', 1, 1);
    if (this.newHighScore) {
      fb.fillRect(36, 32, 56, 7, 1);
      fb.drawTextCentered(64, 33, 'NEW HI!', 0, 1);
    } else {
      fb.drawTextCentered(64, 33, `SCORE: ${this.score}`, 1, 1);
    }

    fb.drawText3x5(16, 43, 'OK: RETRY', 1);
    fb.drawText3x5(66, 43, 'HOLD ▼: MENU', 1);
    fb.drawText3x5(30, 51, `BEST:${String(this.highScore).padStart(3, '0')} WALL:${this.wallMode}`, 1);
  }
}
