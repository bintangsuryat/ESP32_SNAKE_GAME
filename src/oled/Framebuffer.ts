import { FONT_3X5, FONT_5X7 } from './FontBitmap';

export const OLED_WIDTH = 128;
export const OLED_HEIGHT = 64;

export type OledColorTheme = 'dual' | 'cyan' | 'white';

export interface OledThemeColors {
  topZone: string;
  bottomZone: string;
  topGlow: string;
  bottomGlow: string;
  offPixel: string;
}

export const OLED_THEME_PALETTES: Record<OledColorTheme, OledThemeColors> = {
  dual: {
    topZone: '#FFD43B',
    bottomZone: '#38BDF8',
    topGlow: 'rgba(255, 212, 59, 0.35)',
    bottomGlow: 'rgba(56, 189, 248, 0.35)',
    offPixel: '#070B12',
  },
  cyan: {
    topZone: '#38BDF8',
    bottomZone: '#38BDF8',
    topGlow: 'rgba(56, 189, 248, 0.35)',
    bottomGlow: 'rgba(56, 189, 248, 0.35)',
    offPixel: '#070B12',
  },
  white: {
    topZone: '#F1F5F9',
    bottomZone: '#F1F5F9',
    topGlow: 'rgba(241, 245, 249, 0.28)',
    bottomGlow: 'rgba(241, 245, 249, 0.28)',
    offPixel: '#07090D',
  },
};

export class OLEDFramebuffer {
  public readonly width = OLED_WIDTH;
  public readonly height = OLED_HEIGHT;
  public readonly buffer: Uint8Array;
  public inverted = false;

  constructor() {
    this.buffer = new Uint8Array(this.width * this.height);
  }

  public clear(color: 0 | 1 = 0): void {
    this.buffer.fill(color);
  }

  public setPixel(x: number, y: number, on: boolean | 0 | 1 = 1): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || xi >= this.width || yi < 0 || yi >= this.height) return;
    this.buffer[yi * this.width + xi] = on ? 1 : 0;
  }

  public getPixel(x: number, y: number): 0 | 1 {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || xi >= this.width || yi < 0 || yi >= this.height) return 0;
    const raw = this.buffer[yi * this.width + xi] ? 1 : 0;
    if (this.inverted) {
      return raw ? 0 : 1;
    }
    return raw;
  }

  public getRawPixel(x: number, y: number): 0 | 1 {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || xi >= this.width || yi < 0 || yi >= this.height) return 0;
    return this.buffer[yi * this.width + xi] ? 1 : 0;
  }

  public drawLine(x0: number, y0: number, x1: number, y1: number, on: boolean | 0 | 1 = 1): void {
    let ix0 = Math.floor(x0);
    let iy0 = Math.floor(y0);
    const ix1 = Math.floor(x1);
    const iy1 = Math.floor(y1);

    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;

    while (true) {
      this.setPixel(ix0, iy0, on);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  public drawFastHLine(x: number, y: number, w: number, on: boolean | 0 | 1 = 1): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const wi = Math.floor(w);
    for (let i = 0; i < wi; i++) {
      this.setPixel(xi + i, yi, on);
    }
  }

  public drawFastVLine(x: number, y: number, h: number, on: boolean | 0 | 1 = 1): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const hi = Math.floor(h);
    for (let i = 0; i < hi; i++) {
      this.setPixel(xi, yi + i, on);
    }
  }

  public drawRect(x: number, y: number, w: number, h: number, on: boolean | 0 | 1 = 1): void {
    if (w <= 0 || h <= 0) return;
    this.drawFastHLine(x, y, w, on);
    this.drawFastHLine(x, y + h - 1, w, on);
    this.drawFastVLine(x, y, h, on);
    this.drawFastVLine(x + w - 1, y, h, on);
  }

  public fillRect(x: number, y: number, w: number, h: number, on: boolean | 0 | 1 = 1): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const wi = Math.floor(w);
    const hi = Math.floor(h);
    for (let py = yi; py < yi + hi; py++) {
      for (let px = xi; px < xi + wi; px++) {
        this.setPixel(px, py, on);
      }
    }
  }

  public drawRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    on: boolean | 0 | 1 = 1
  ): void {
    if (w <= 0 || h <= 0) return;
    const radius = Math.min(Math.floor(r), Math.floor(w / 2), Math.floor(h / 2));
    if (radius <= 0) {
      this.drawRect(x, y, w, h, on);
      return;
    }

    this.drawFastHLine(x + radius, y, w - 2 * radius, on);
    this.drawFastHLine(x + radius, y + h - 1, w - 2 * radius, on);
    this.drawFastVLine(x, y + radius, h - 2 * radius, on);
    this.drawFastVLine(x + w - 1, y + radius, h - 2 * radius, on);

    this.drawCircleHelper(x + radius, y + radius, radius, 1, on);
    this.drawCircleHelper(x + w - radius - 1, y + radius, radius, 2, on);
    this.drawCircleHelper(x + w - radius - 1, y + h - radius - 1, radius, 4, on);
    this.drawCircleHelper(x + radius, y + h - radius - 1, radius, 8, on);
  }

  public fillRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    on: boolean | 0 | 1 = 1
  ): void {
    if (w <= 0 || h <= 0) return;
    const radius = Math.min(Math.floor(r), Math.floor(w / 2), Math.floor(h / 2));
    if (radius <= 0) {
      this.fillRect(x, y, w, h, on);
      return;
    }

    this.fillRect(x + radius, y, w - 2 * radius, h, on);
    this.fillCircleHelper(x + w - radius - 1, y + radius, radius, 1, h - 2 * radius - 1, on);
    this.fillCircleHelper(x + radius, y + radius, radius, 2, h - 2 * radius - 1, on);
  }

  private drawCircleHelper(
    x0: number,
    y0: number,
    r: number,
    cornerName: number,
    on: boolean | 0 | 1
  ): void {
    let f = 1 - r;
    let ddF_x = 1;
    let ddF_y = -2 * r;
    let x = 0;
    let y = r;

    while (x < y) {
      if (f >= 0) {
        y--;
        ddF_y += 2;
        f += ddF_y;
      }
      x++;
      ddF_x += 2;
      f += ddF_x;
      if (cornerName & 0x4) {
        this.setPixel(x0 + x, y0 + y, on);
        this.setPixel(x0 + y, y0 + x, on);
      }
      if (cornerName & 0x2) {
        this.setPixel(x0 + x, y0 - y, on);
        this.setPixel(x0 + y, y0 - x, on);
      }
      if (cornerName & 0x8) {
        this.setPixel(x0 - y, y0 + x, on);
        this.setPixel(x0 - x, y0 + y, on);
      }
      if (cornerName & 0x1) {
        this.setPixel(x0 - y, y0 - x, on);
        this.setPixel(x0 - x, y0 - y, on);
      }
    }
  }

  private fillCircleHelper(
    x0: number,
    y0: number,
    r: number,
    corners: number,
    delta: number,
    on: boolean | 0 | 1
  ): void {
    let f = 1 - r;
    let ddF_x = 1;
    let ddF_y = -2 * r;
    let x = 0;
    let y = r;
    let px = x;
    let py = y;
    const d = delta + 1;

    while (x < y) {
      if (f >= 0) {
        y--;
        ddF_y += 2;
        f += ddF_y;
      }
      x++;
      ddF_x += 2;
      f += ddF_x;
      if (x < y + 1) {
        if (corners & 1) this.drawFastVLine(x0 + x, y0 - y, 2 * y + d, on);
        if (corners & 2) this.drawFastVLine(x0 - x, y0 - y, 2 * y + d, on);
      }
      if (y !== py) {
        if (corners & 1) this.drawFastVLine(x0 + py, y0 - px, 2 * px + d, on);
        if (corners & 2) this.drawFastVLine(x0 - py, y0 - px, 2 * px + d, on);
        py = y;
      }
      px = x;
    }
  }

  public drawBitmap(
    x: number,
    y: number,
    bitmap: Uint8Array,
    w: number,
    h: number,
    on: boolean | 0 | 1 = 1
  ): void {
    const byteWidth = Math.ceil(w / 8);
    let b = 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (i & 7) {
          b <<= 1;
        } else {
          b = bitmap[j * byteWidth + (i >> 3)];
        }
        if (b & 0x80) {
          this.setPixel(x + i, y + j, on);
        }
      }
    }
  }

  public drawChar5x7(
    x: number,
    y: number,
    char: string,
    on: boolean | 0 | 1 = 1,
    scale = 1
  ): void {
    const cols = FONT_5X7[char] ?? FONT_5X7[' '];
    for (let col = 0; col < 5; col++) {
      const bits = cols[col];
      for (let row = 0; row < 7; row++) {
        if ((bits >> row) & 1) {
          if (scale === 1) {
            this.setPixel(x + col, y + row, on);
          } else {
            this.fillRect(x + col * scale, y + row * scale, scale, scale, on);
          }
        }
      }
    }
  }

  public drawText(
    x: number,
    y: number,
    text: string,
    on: boolean | 0 | 1 = 1,
    scale = 1
  ): void {
    let cursorX = Math.floor(x);
    const step = 6 * scale;
    for (const ch of text) {
      this.drawChar5x7(cursorX, y, ch, on, scale);
      cursorX += step;
    }
  }

  public measureTextWidth(text: string, scale = 1): number {
    if (text.length === 0) return 0;
    return (text.length * 6 - 1) * scale;
  }

  public drawTextCentered(
    centerX: number,
    y: number,
    text: string,
    on: boolean | 0 | 1 = 1,
    scale = 1
  ): void {
    const width = this.measureTextWidth(text, scale);
    this.drawText(Math.round(centerX - width / 2), y, text, on, scale);
  }

  public drawChar3x5(x: number, y: number, char: string, on: boolean | 0 | 1 = 1): void {
    const upper = char.toUpperCase();
    const cols = FONT_3X5[upper] ?? FONT_3X5[' '];
    for (let col = 0; col < 3; col++) {
      const bits = cols[col];
      for (let row = 0; row < 5; row++) {
        if ((bits >> row) & 1) {
          this.setPixel(x + col, y + row, on);
        }
      }
    }
  }

  public drawText3x5(x: number, y: number, text: string, on: boolean | 0 | 1 = 1): void {
    let cursorX = Math.floor(x);
    for (const ch of text) {
      this.drawChar3x5(cursorX, y, ch, on);
      cursorX += 4;
    }
  }
}
