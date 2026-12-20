import React, { useEffect, useRef } from 'react';
import {
  OLED_HEIGHT,
  OLED_THEME_PALETTES,
  OLED_WIDTH,
  OLEDFramebuffer,
  OledColorTheme,
} from '../oled/Framebuffer';

interface OledCanvasViewportProps {
  framebuffer: OLEDFramebuffer;
  theme: OledColorTheme;
  pixelGrid: boolean;
  crtGlow: boolean;
  renderVersion: number;
}

const INTERNAL_SCALE = 4; // 512 x 256 internal buffer for crisp 1px pixel gap

export const OledCanvasViewport: React.FC<OledCanvasViewportProps> = ({
  framebuffer,
  theme,
  pixelGrid,
  crtGlow,
  renderVersion,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = OLED_THEME_PALETTES[theme];
    const w = OLED_WIDTH * INTERNAL_SCALE;
    const h = OLED_HEIGHT * INTERNAL_SCALE;

    ctx.fillStyle = palette.offPixel;
    ctx.fillRect(0, 0, w, h);

    const cellDrawSize = pixelGrid ? INTERNAL_SCALE - 1 : INTERNAL_SCALE;

    // Draw off-grid subtle matrix dots when pixelGrid is enabled
    if (pixelGrid) {
      ctx.fillStyle = '#0D131F';
      for (let y = 0; y < OLED_HEIGHT; y++) {
        for (let x = 0; x < OLED_WIDTH; x++) {
          if (framebuffer.getPixel(x, y) === 0) {
            ctx.fillRect(
              x * INTERNAL_SCALE,
              y * INTERNAL_SCALE,
              cellDrawSize,
              cellDrawSize
            );
          }
        }
      }
    }

    // Draw lit pixels in top zone (y = 0..15) and bottom zone (y = 16..63)
    ctx.fillStyle = palette.topZone;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        if (framebuffer.getPixel(x, y) === 1) {
          ctx.fillRect(
            x * INTERNAL_SCALE,
            y * INTERNAL_SCALE,
            cellDrawSize,
            cellDrawSize
          );
        }
      }
    }

    ctx.fillStyle = palette.bottomZone;
    for (let y = 16; y < OLED_HEIGHT; y++) {
      for (let x = 0; x < OLED_WIDTH; x++) {
        if (framebuffer.getPixel(x, y) === 1) {
          ctx.fillRect(
            x * INTERNAL_SCALE,
            y * INTERNAL_SCALE,
            cellDrawSize,
            cellDrawSize
          );
        }
      }
    }
  }, [framebuffer, theme, pixelGrid, renderVersion]);

  const palette = OLED_THEME_PALETTES[theme];

  return (
    <div className="relative w-full h-full overflow-hidden rounded-[3px] bg-[#05080E]">
      <canvas
        ref={canvasRef}
        width={OLED_WIDTH * INTERNAL_SCALE}
        height={OLED_HEIGHT * INTERNAL_SCALE}
        data-testid="oled-canvas"
        aria-label="SSD1306 128 by 64 monochrome OLED display"
        className="oled-pixel-canvas w-full h-full block"
        style={{
          filter: crtGlow
            ? `drop-shadow(0 0 6px ${palette.bottomGlow})`
            : undefined,
        }}
      />
      {/* Subtle diagonal glass reflection inside OLED lens (no HTML text) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(125deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.015) 36%, rgba(255,255,255,0) 37%)',
        }}
      />
    </div>
  );
};
