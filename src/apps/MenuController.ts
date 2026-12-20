import { ButtonDriver, ButtonEvent, ButtonId } from '../hardware/ButtonDriver';
import { PiezoAudio } from '../hardware/PiezoAudio';
import { OLEDFramebuffer, OledColorTheme } from '../oled/Framebuffer';
import {
  ICON_ABOUT,
  ICON_GPIO,
  ICON_SETTINGS,
  ICON_SNAKE,
  ICON_SOUND_OFF,
  ICON_SOUND_ON,
  MonoBitmap,
} from '../oled/IconsBitmap';
import { SnakeEngine, SpeedMode, WallMode } from './SnakeEngine';

export type FirmwareState =
  | 'BOOT_SPLASH'
  | 'MAIN_MENU'
  | 'APP_SNAKE'
  | 'APP_GPIO_MON'
  | 'APP_SETTINGS'
  | 'APP_ABOUT';

export interface FirmwareSettings {
  wallMode: WallMode;
  theme: OledColorTheme;
  soundEnabled: boolean;
  invertDisplay: boolean;
  speedMode: SpeedMode;
}

export interface MenuAppEntry {
  id: Exclude<FirmwareState, 'BOOT_SPLASH' | 'MAIN_MENU'>;
  label: string;
  icon: MonoBitmap;
}

export const MENU_APPS: readonly MenuAppEntry[] = [
  { id: 'APP_SNAKE', label: 'SNAKE', icon: ICON_SNAKE },
  { id: 'APP_GPIO_MON', label: 'GPIO MON', icon: ICON_GPIO },
  { id: 'APP_SETTINGS', label: 'SETTINGS', icon: ICON_SETTINGS },
  { id: 'APP_ABOUT', label: 'ABOUT', icon: ICON_ABOUT },
];

export type LogCategory = 'BOOT' | 'BTN' | 'FSM' | 'SNAKE' | 'I2C' | 'SYS';

export interface SerialLogEntry {
  id: number;
  timeMs: number;
  category: LogCategory;
  message: string;
}

export interface FirmwareObserver {
  onStateChange?: (next: FirmwareState, prev: FirmwareState) => void;
  onSettingsChange?: (settings: FirmwareSettings) => void;
  onSerialLog?: (entry: SerialLogEntry) => void;
  onI2cActivity?: () => void;
}

const BOOT_DURATION_MS = 1800;
const CAROUSEL_SLIDE_MS = 180;

export class MenuController {
  public state: FirmwareState = 'BOOT_SPLASH';
  public selectedAppIndex = 0;
  public settingsCursor = 0;
  public settings: FirmwareSettings = {
    wallMode: 'SOLID',
    theme: 'dual',
    soundEnabled: true,
    invertDisplay: false,
    speedMode: 'NORM',
  };

  public readonly snake: SnakeEngine;
  public readonly buttons: ButtonDriver;
  public readonly audio: PiezoAudio;
  public readonly fb: OLEDFramebuffer;

  private observer: FirmwareObserver;
  private bootElapsedMs = 0;
  private uptimeMs = 0;
  private slideAnimMs = 0;
  private slideFromOffset = 0; // -1..1 direction offset for smooth horizontal slide
  private logCounter = 0;
  private initialLogs: SerialLogEntry[] = [];
  private verboseI2cLogging = false;
  private fpsEstimate = 60;
  private i2cFrameTick = 0;

  constructor(options?: {
    buttons?: ButtonDriver;
    audio?: PiezoAudio;
    fb?: OLEDFramebuffer;
    observer?: FirmwareObserver;
    skipBoot?: boolean;
  }) {
    this.buttons = options?.buttons ?? new ButtonDriver();
    this.audio = options?.audio ?? new PiezoAudio();
    this.fb = options?.fb ?? new OLEDFramebuffer();
    this.observer = options?.observer ?? {};

    this.snake = new SnakeEngine({
      wallMode: this.settings.wallMode,
      speedMode: this.settings.speedMode,
      callbacks: {
        onEat: (stats) => {
          this.audio.playEat();
          this.log(
            'SNAKE',
            `Score: ${stats.score} | Speed: ${stats.tickHz.toFixed(1)} Hz`
          );
        },
        onCrash: (stats) => {
          this.audio.playCrash();
          this.log('SNAKE', `Collision! Final Score: ${stats.score}`);
        },
        onGameOver: (stats) => {
          this.log(
            'SNAKE',
            `Game Over | Score: ${stats.score} | Best: ${stats.highScore}`
          );
        },
      },
    });

    if (options?.skipBoot) {
      this.state = 'MAIN_MENU';
      this.bootElapsedMs = BOOT_DURATION_MS;
    }
    this.emitBootLogs();
  }

  public getInitialLogs(): SerialLogEntry[] {
    return [...this.initialLogs];
  }

  public setObserver(observer: FirmwareObserver): void {
    this.observer = observer;
  }

  public setVerboseI2c(enabled: boolean): void {
    this.verboseI2cLogging = enabled;
  }

  public setFpsEstimate(fps: number): void {
    this.fpsEstimate = Math.max(1, Math.round(fps));
  }

  public getUptimeSeconds(): number {
    return Math.floor(this.uptimeMs / 1000);
  }

  private log(category: LogCategory, message: string): void {
    this.logCounter += 1;
    const entry: SerialLogEntry = {
      id: this.logCounter,
      timeMs: Math.round(this.uptimeMs),
      category,
      message,
    };
    if (this.initialLogs.length < 16 && !this.observer.onSerialLog) {
      this.initialLogs.push(entry);
    }
    this.observer.onSerialLog?.(entry);
  }

  private emitBootLogs(): void {
    this.log('BOOT', 'ESP32-WROOM-32 rev3 | CPU 240MHz | Free Heap 256KB');
    this.log('BOOT', 'Wire.begin(SDA=21, SCL=22) @ 400kHz');
    this.log('BOOT', 'SSD1306 initialized at 0x3C (128x64)');
    this.log('BOOT', 'Buttons INPUT_PULLUP: GPIO32,33,25,26 | Piezo: GPIO27');
  }

  public resetEsp32(nowMs = 0, skipBoot = false): void {
    this.buttons.releaseAll(nowMs);
    this.uptimeMs = 0;
    this.bootElapsedMs = skipBoot ? BOOT_DURATION_MS : 0;
    this.slideAnimMs = 0;
    this.slideFromOffset = 0;
    this.settingsCursor = 0;
    this.emitBootLogs();
    this.audio.playBoot();
    this.transitionTo(skipBoot ? 'MAIN_MENU' : 'BOOT_SPLASH');
  }

  public applyExternalSettings(patch: Partial<FirmwareSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.fb.inverted = this.settings.invertDisplay;
    this.audio.setMuted(!this.settings.soundEnabled);
    this.snake.setWallMode(this.settings.wallMode);
    this.snake.setSpeedMode(this.settings.speedMode);
    this.observer.onSettingsChange?.({ ...this.settings });
  }

  private transitionTo(next: FirmwareState): void {
    const prev = this.state;
    if (prev === next) return;
    this.state = next;
    this.log('FSM', `${prev} -> ${next}`);
    this.observer.onStateChange?.(next, prev);
  }

  public triggerQuickMenuExit(): void {
    if (this.state !== 'MAIN_MENU') {
      if (this.state !== 'BOOT_SPLASH') {
        this.audio.playBack();
        this.log('BTN', 'ESC shortcut -> Returning to MAIN_MENU');
      }
      this.transitionTo('MAIN_MENU');
    }
  }

  public launchApp(appIndex: number): void {
    const safeIndex = Math.max(0, Math.min(appIndex, MENU_APPS.length - 1));
    this.selectedAppIndex = safeIndex;
    this.slideAnimMs = 0;
    this.slideFromOffset = 0;
    const chosen = MENU_APPS[safeIndex];
    this.audio.playLaunch();
    if (chosen.id === 'APP_SNAKE') {
      this.snake.setWallMode(this.settings.wallMode);
      this.snake.setSpeedMode(this.settings.speedMode);
      this.snake.reset();
    } else if (chosen.id === 'APP_SETTINGS') {
      this.settingsCursor = 0;
    }
    this.transitionTo(chosen.id);
  }

  public update(dtMs: number, nowMs: number): void {
    const clampedDt = Math.min(dtMs, 100);
    this.uptimeMs += clampedDt;

    const events = this.buttons.update(nowMs);
    for (const ev of events) {
      this.handleButtonEvent(ev);
    }

    if (this.state === 'BOOT_SPLASH') {
      this.bootElapsedMs += clampedDt;
      if (this.bootElapsedMs >= BOOT_DURATION_MS) {
        this.audio.playBoot();
        this.transitionTo('MAIN_MENU');
      }
    } else if (this.state === 'MAIN_MENU') {
      if (this.slideAnimMs > 0) {
        this.slideAnimMs = Math.max(0, this.slideAnimMs - clampedDt);
      }
    } else if (this.state === 'APP_SNAKE') {
      this.snake.update(clampedDt);
    }

    this.render(nowMs);

    // Periodic I2C display flush notification
    this.i2cFrameTick = (this.i2cFrameTick + 1) % 12;
    if (this.i2cFrameTick === 0) {
      this.observer.onI2cActivity?.();
      if (this.verboseI2cLogging) {
        this.log('I2C', `0x3C flush 1024B @ 400kHz (${this.state})`);
      }
    }
  }

  public handleButtonEvent(ev: ButtonEvent): void {
    if (ev.type === 'SHORT_PRESS') {
      this.log('BTN', `GPIO${ev.gpio} (${ev.button}) FALLING (SHORT)`);
      this.observer.onI2cActivity?.();
      this.dispatchShortPress(ev.button);
    } else if (ev.type === 'LONG_PRESS') {
      this.log('BTN', `GPIO${ev.gpio} (${ev.button}) LONG_PRESS (${Math.round(ev.durationMs)}ms)`);
      if (ev.button === 'BTN4' && this.state !== 'MAIN_MENU' && this.state !== 'BOOT_SPLASH') {
        this.audio.playBack();
        this.transitionTo('MAIN_MENU');
      }
    } else if (ev.type === 'RELEASE' && this.verboseI2cLogging) {
      this.log('BTN', `GPIO${ev.gpio} (${ev.button}) RISING (${Math.round(ev.durationMs)}ms)`);
    }
  }

  private dispatchShortPress(btn: ButtonId): void {
    if (this.state === 'BOOT_SPLASH') {
      // Allow skipping boot splash on OK
      if (btn === 'BTN3') {
        this.audio.playTick();
        this.transitionTo('MAIN_MENU');
      }
      return;
    }

    if (this.state === 'MAIN_MENU') {
      if (btn === 'BTN1') {
        this.selectedAppIndex = (this.selectedAppIndex - 1 + MENU_APPS.length) % MENU_APPS.length;
        this.slideFromOffset = -1;
        this.slideAnimMs = CAROUSEL_SLIDE_MS;
        this.audio.playTick();
      } else if (btn === 'BTN2') {
        this.selectedAppIndex = (this.selectedAppIndex + 1) % MENU_APPS.length;
        this.slideFromOffset = 1;
        this.slideAnimMs = CAROUSEL_SLIDE_MS;
        this.audio.playTick();
      } else if (btn === 'BTN3') {
        const chosen = MENU_APPS[this.selectedAppIndex];
        this.audio.playLaunch();
        if (chosen.id === 'APP_SNAKE') {
          this.snake.setWallMode(this.settings.wallMode);
          this.snake.setSpeedMode(this.settings.speedMode);
          this.snake.reset();
        }
        this.transitionTo(chosen.id);
      }
      return;
    }

    if (this.state === 'APP_SNAKE') {
      if (this.snake.phase === 'GAME_OVER') {
        if (btn === 'BTN3') {
          this.audio.playLaunch();
          this.snake.reset();
          this.log('SNAKE', 'Restarted game');
        }
        return;
      }

      if (btn === 'BTN1') this.snake.queueDirection('LEFT');
      else if (btn === 'BTN2') this.snake.queueDirection('RIGHT');
      else if (btn === 'BTN3') this.snake.queueDirection('UP');
      else if (btn === 'BTN4') this.snake.queueDirection('DOWN');
      return;
    }

    if (this.state === 'APP_SETTINGS') {
      if (btn === 'BTN1') {
        this.settingsCursor = (this.settingsCursor - 1 + 5) % 5;
        this.audio.playTick();
      } else if (btn === 'BTN2') {
        this.settingsCursor = (this.settingsCursor + 1) % 5;
        this.audio.playTick();
      } else if (btn === 'BTN3') {
        this.cycleSetting(this.settingsCursor);
        this.audio.playTick();
      } else if (btn === 'BTN4') {
        this.audio.playBack();
        this.transitionTo('MAIN_MENU');
      }
      return;
    }

    if (this.state === 'APP_GPIO_MON' || this.state === 'APP_ABOUT') {
      if (btn === 'BTN4') {
        this.audio.playBack();
        this.transitionTo('MAIN_MENU');
      }
    }
  }

  private cycleSetting(index: number): void {
    const next = { ...this.settings };
    if (index === 0) {
      next.wallMode = next.wallMode === 'SOLID' ? 'WRAP' : 'SOLID';
    } else if (index === 1) {
      const order: OledColorTheme[] = ['dual', 'cyan', 'white'];
      next.theme = order[(order.indexOf(next.theme) + 1) % order.length];
    } else if (index === 2) {
      next.soundEnabled = !next.soundEnabled;
    } else if (index === 3) {
      next.invertDisplay = !next.invertDisplay;
    } else if (index === 4) {
      next.speedMode = next.speedMode === 'NORM' ? 'FAST' : 'NORM';
    }
    this.applyExternalSettings(next);
    this.log(
      'SYS',
      `Setting updated -> WALL:${next.wallMode} THEME:${next.theme.toUpperCase()} SND:${next.soundEnabled ? 'ON' : 'OFF'} INV:${next.invertDisplay ? 'ON' : 'OFF'} SPD:${next.speedMode}`
    );
  }

  public render(nowMs: number): void {
    const holdProgress = this.buttons.getHoldProgress('BTN4', nowMs);

    if (this.state === 'BOOT_SPLASH') {
      this.renderBootSplash();
    } else if (this.state === 'MAIN_MENU') {
      this.renderMainMenu();
    } else if (this.state === 'APP_SNAKE') {
      this.snake.render(this.fb, holdProgress);
    } else if (this.state === 'APP_GPIO_MON') {
      this.renderGpioMonitor(holdProgress);
    } else if (this.state === 'APP_SETTINGS') {
      this.renderSettings(holdProgress);
    } else if (this.state === 'APP_ABOUT') {
      this.renderAbout(holdProgress);
    }
  }

  private renderBootSplash(): void {
    this.fb.clear(0);
    // Yellow zone header
    this.fb.drawTextCentered(64, 4, 'SSD1306 I2C 0x3C', 1, 1);
    this.fb.drawFastHLine(0, 15, 128, 1);

    // Cyan zone logo + progress bar
    this.fb.drawTextCentered(64, 21, 'ESP32-OS', 1, 2);
    this.fb.drawTextCentered(64, 39, 'SDK 240MHZ READY', 1, 1);

    const progress = Math.min(1, this.bootElapsedMs / BOOT_DURATION_MS);
    this.fb.drawRect(18, 50, 92, 8, 1);
    const fillW = Math.round(88 * progress);
    if (fillW > 0) {
      this.fb.fillRect(20, 52, fillW, 4, 1);
    }
  }

  private renderMainMenu(): void {
    this.fb.clear(0);

    // Header (y = 0..15)
    this.fb.drawText(3, 4, 'ESP32-OS', 1, 1);

    const soundIcon = this.settings.soundEnabled ? ICON_SOUND_ON : ICON_SOUND_OFF;
    this.fb.drawBitmap(79, 4, soundIcon.data, soundIcon.width, soundIcon.height, 1);

    const totalSec = this.getUptimeSeconds();
    const mm = String(Math.floor(totalSec / 60) % 100).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    this.fb.drawText(95, 4, `${mm}:${ss}`, 1, 1);
    this.fb.drawFastHLine(0, 15, 128, 1);

    // Smooth horizontal carousel interpolation
    const t = this.slideAnimMs / CAROUSEL_SLIDE_MS; // 1 -> 0
    const slideShiftPx = Math.round(this.slideFromOffset * t * 34);

    const prevIndex = (this.selectedAppIndex - 1 + MENU_APPS.length) % MENU_APPS.length;
    const currApp = MENU_APPS[this.selectedAppIndex];
    const nextIndex = (this.selectedAppIndex + 1) % MENU_APPS.length;

    // Peeking side icons (drawn first so center frame covers cleanly)
    const leftApp = MENU_APPS[prevIndex];
    const rightApp = MENU_APPS[nextIndex];
    this.fb.drawBitmap(12 + slideShiftPx, 20, leftApp.icon.data, 24, 24, 1);
    this.fb.drawBitmap(92 + slideShiftPx, 20, rightApp.icon.data, 24, 24, 1);
    // Subtle edge mask on side icons to make center icon stand out cleanly
    this.fb.fillRect(0, 17, 10, 30, 0);
    this.fb.fillRect(118, 17, 10, 30, 0);

    // Center active app with rounded inverted border highlight
    const centerBoxX = 48 + slideShiftPx;
    this.fb.fillRoundRect(centerBoxX, 17, 32, 30, 4, 0);
    this.fb.drawRoundRect(centerBoxX, 17, 32, 30, 4, 1);
    this.fb.drawRoundRect(centerBoxX + 1, 18, 30, 28, 3, 1);
    this.fb.drawBitmap(52 + slideShiftPx, 20, currApp.icon.data, 24, 24, 1);

    // App label with < APP > arrows
    this.fb.drawTextCentered(64, 50, `< ${currApp.label} >`, 1, 1);

    // 4 pagination dots at y = 60
    const dotsStartX = 52;
    for (let i = 0; i < MENU_APPS.length; i++) {
      const dx = dotsStartX + i * 7;
      if (i === this.selectedAppIndex) {
        this.fb.fillRect(dx, 59, 4, 3, 1);
      } else {
        this.fb.fillRect(dx + 1, 60, 2, 2, 1);
      }
    }
  }

  private renderHeaderWithHold(title: string, holdProgress: number): void {
    this.fb.drawText(2, 4, title, 1, 1);
    if (holdProgress > 0) {
      this.fb.drawText3x5(103, 1, 'EXIT', 1);
      this.fb.drawRect(103, 8, 22, 5, 1);
      const fillW = Math.round(20 * holdProgress);
      if (fillW > 0) this.fb.fillRect(104, 9, fillW, 3, 1);
    } else {
      this.fb.drawText3x5(102, 5, 'HOLD ▼', 1);
    }
    this.fb.drawFastHLine(0, 15, 128, 1);
  }

  private renderGpioMonitor(holdProgress: number): void {
    this.fb.clear(0);
    this.renderHeaderWithHold('GPIO MONITOR', holdProgress);

    const channels: { label: string; id: ButtonId }[] = [
      { label: 'IO32', id: 'BTN1' },
      { label: 'IO33', id: 'BTN2' },
      { label: 'IO25', id: 'BTN3' },
      { label: 'IO26', id: 'BTN4' },
    ];

    channels.forEach((ch, idx) => {
      const y = 18 + idx * 9;
      const isLow = this.buttons.getPinVoltageLevel(ch.id) === 'LOW';
      this.fb.drawText3x5(3, y + 1, ch.label, 1);
      // Signal bar
      this.fb.drawRect(22, y, 56, 7, 1);
      if (isLow) {
        this.fb.fillRect(24, y + 2, 52, 3, 1);
        this.fb.drawText3x5(82, y + 1, '0V  LOW', 1);
      } else {
        this.fb.fillRect(24, y + 2, 8, 3, 1);
        this.fb.drawText3x5(82, y + 1, '3.3V HI', 1);
      }
    });

    // Bottom telemetry line: simulated heap, uptime, FPS
    const heapKb = 248 + ((Math.floor(this.uptimeMs / 500) + this.snake.score) % 5);
    const upSec = this.getUptimeSeconds();
    this.fb.drawFastHLine(0, 54, 128, 1);
    this.fb.drawText3x5(3, 57, `HEAP:${heapKb}K UP:${upSec}S FPS:${this.fpsEstimate}`, 1);
  }

  private renderSettings(holdProgress: number): void {
    this.fb.clear(0);
    this.renderHeaderWithHold('SETTINGS', holdProgress);

    const rows = [
      { key: 'WALL', val: this.settings.wallMode },
      { key: 'THEME', val: this.settings.theme.toUpperCase() },
      { key: 'SOUND', val: this.settings.soundEnabled ? 'ON' : 'OFF' },
      { key: 'INVERT', val: this.settings.invertDisplay ? 'ON' : 'OFF' },
      { key: 'SPEED', val: this.settings.speedMode },
    ];

    rows.forEach((row, idx) => {
      const y = 18 + idx * 9;
      const selected = idx === this.settingsCursor;
      if (selected) {
        this.fb.drawRect(1, y - 1, 126, 9, 1);
      }
      const prefix = selected ? '>' : ' ';
      this.fb.drawText(4, y, `${prefix}${row.key.padEnd(7, ' ')}${row.val}`, 1, 1);
    });
  }

  private renderAbout(holdProgress: number): void {
    this.fb.clear(0);
    this.renderHeaderWithHold('ABOUT SYSTEM', holdProgress);

    this.fb.drawText(3, 19, 'ESP32-OS FW v1.4', 1, 1);
    this.fb.drawText3x5(3, 29, 'MCU: ESP32-WROOM-32 240MHZ', 1);
    this.fb.drawText3x5(3, 36, 'OLED: SSD1306 I2C 0X3C 128X64', 1);
    this.fb.drawText3x5(3, 43, 'I2C: SDA=GPIO21  SCL=GPIO22', 1);
    this.fb.drawText3x5(3, 50, 'BTN: 32,33,25,26  BZR: GPIO27', 1);
    this.fb.drawText3x5(3, 57, 'PRESS BACK TO RETURN TO MENU', 1);
  }
}
