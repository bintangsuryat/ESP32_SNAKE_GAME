export type ButtonId = 'BTN1' | 'BTN2' | 'BTN3' | 'BTN4';

export interface ButtonPinInfo {
  id: ButtonId;
  gpio: number;
  menuRole: string;
  snakeRole: string;
  wireColor: string;
}

export const BUTTON_PINS: Record<ButtonId, ButtonPinInfo> = {
  BTN1: {
    id: 'BTN1',
    gpio: 32,
    menuRole: 'PREV',
    snakeRole: 'LEFT',
    wireColor: '#F59E0B',
  },
  BTN2: {
    id: 'BTN2',
    gpio: 33,
    menuRole: 'NEXT',
    snakeRole: 'RIGHT',
    wireColor: '#38BDF8',
  },
  BTN3: {
    id: 'BTN3',
    gpio: 25,
    menuRole: 'OK',
    snakeRole: 'UP',
    wireColor: '#10B981',
  },
  BTN4: {
    id: 'BTN4',
    gpio: 26,
    menuRole: 'BACK',
    snakeRole: 'DOWN',
    wireColor: '#F43F5E',
  },
};

export type ButtonEventType = 'SHORT_PRESS' | 'LONG_PRESS' | 'RELEASE';

export interface ButtonEvent {
  button: ButtonId;
  gpio: number;
  type: ButtonEventType;
  timestamp: number;
  durationMs: number;
}

export interface ButtonChannelState {
  id: ButtonId;
  gpio: number;
  rawPressed: boolean;
  debouncedPressed: boolean;
  lockoutUntil: number;
  pressedAt: number;
  longTriggered: boolean;
  pendingQuickTap: boolean;
}

export const DEBOUNCE_MS = 35;
export const LONG_PRESS_MS = 800;
export const HOLD_INDICATOR_DELAY_MS = 250;

export class ButtonDriver {
  private channels: Record<ButtonId, ButtonChannelState>;
  private readonly debounceMs: number;
  private readonly longPressMs: number;

  constructor(debounceMs = DEBOUNCE_MS, longPressMs = LONG_PRESS_MS) {
    this.debounceMs = debounceMs;
    this.longPressMs = longPressMs;
    this.channels = {
      BTN1: this.createChannel('BTN1', BUTTON_PINS.BTN1.gpio),
      BTN2: this.createChannel('BTN2', BUTTON_PINS.BTN2.gpio),
      BTN3: this.createChannel('BTN3', BUTTON_PINS.BTN3.gpio),
      BTN4: this.createChannel('BTN4', BUTTON_PINS.BTN4.gpio),
    };
  }

  private createChannel(id: ButtonId, gpio: number): ButtonChannelState {
    return {
      id,
      gpio,
      rawPressed: false,
      debouncedPressed: false,
      lockoutUntil: 0,
      pressedAt: 0,
      longTriggered: false,
      pendingQuickTap: false,
    };
  }

  public setRawState(button: ButtonId, pressed: boolean, nowMs: number): void {
    const ch = this.channels[button];
    if (ch.rawPressed === pressed) return;
    ch.rawPressed = pressed;

    // Preserve fast taps (< 35ms) that arrive when channel is ready
    if (pressed && !ch.debouncedPressed && nowMs >= ch.lockoutUntil) {
      ch.pendingQuickTap = true;
    }
  }

  public releaseAll(nowMs: number): void {
    (Object.keys(this.channels) as ButtonId[]).forEach((id) => {
      const ch = this.channels[id];
      ch.rawPressed = false;
      ch.pendingQuickTap = false;
      if (ch.debouncedPressed && nowMs >= ch.lockoutUntil) {
        ch.debouncedPressed = false;
        ch.longTriggered = false;
      }
    });
  }

  public update(nowMs: number): ButtonEvent[] {
    const events: ButtonEvent[] = [];

    (Object.keys(this.channels) as ButtonId[]).forEach((id) => {
      const ch = this.channels[id];
      const wantsPress = ch.rawPressed || ch.pendingQuickTap;

      // Leading-edge 35ms lockout debounce:
      // Responds immediately on clean press, locks out contact chatter for 35ms.
      if (!ch.debouncedPressed && wantsPress && nowMs >= ch.lockoutUntil) {
        ch.debouncedPressed = true;
        ch.pendingQuickTap = false;
        ch.pressedAt = nowMs;
        ch.lockoutUntil = nowMs + this.debounceMs;
        ch.longTriggered = false;
        events.push({
          button: ch.id,
          gpio: ch.gpio,
          type: 'SHORT_PRESS',
          timestamp: nowMs,
          durationMs: 0,
        });
      } else if (ch.debouncedPressed && !ch.rawPressed && nowMs >= ch.lockoutUntil) {
        ch.debouncedPressed = false;
        ch.lockoutUntil = nowMs + this.debounceMs;
        const duration = Math.max(0, nowMs - ch.pressedAt);
        events.push({
          button: ch.id,
          gpio: ch.gpio,
          type: 'RELEASE',
          timestamp: nowMs,
          durationMs: duration,
        });
        ch.longTriggered = false;
      }

      if (ch.debouncedPressed && ch.rawPressed && !ch.longTriggered) {
        const heldMs = nowMs - ch.pressedAt;
        if (heldMs >= this.longPressMs) {
          ch.longTriggered = true;
          events.push({
            button: ch.id,
            gpio: ch.gpio,
            type: 'LONG_PRESS',
            timestamp: nowMs,
            durationMs: heldMs,
          });
        }
      }
    });

    return events;
  }

  public isPressed(button: ButtonId): boolean {
    return this.channels[button].debouncedPressed;
  }

  public isRawPressed(button: ButtonId): boolean {
    return this.channels[button].rawPressed || this.channels[button].debouncedPressed;
  }

  public getPinVoltageLevel(button: ButtonId): 'LOW' | 'HIGH' {
    return this.channels[button].debouncedPressed || this.channels[button].rawPressed
      ? 'LOW'
      : 'HIGH';
  }

  public getHoldDurationMs(button: ButtonId, nowMs: number): number {
    const ch = this.channels[button];
    if (!ch.debouncedPressed || !ch.rawPressed) return 0;
    return Math.max(0, nowMs - ch.pressedAt);
  }

  public getHoldProgress(button: ButtonId, nowMs: number): number {
    const ch = this.channels[button];
    if (!ch.debouncedPressed || !ch.rawPressed || ch.longTriggered) return 0;
    const heldMs = nowMs - ch.pressedAt;
    if (heldMs < HOLD_INDICATOR_DELAY_MS) return 0;
    const span = this.longPressMs - HOLD_INDICATOR_DELAY_MS;
    if (span <= 0) return 1;
    return Math.min(1, Math.max(0, (heldMs - HOLD_INDICATOR_DELAY_MS) / span));
  }

  public getAllStates(): Record<ButtonId, ButtonChannelState> {
    return {
      BTN1: { ...this.channels.BTN1 },
      BTN2: { ...this.channels.BTN2 },
      BTN3: { ...this.channels.BTN3 },
      BTN4: { ...this.channels.BTN4 },
    };
  }
}
