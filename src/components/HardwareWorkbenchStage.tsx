import React, { useState } from 'react';
import { BUTTON_PINS, ButtonId } from '../hardware/ButtonDriver';
import { OLEDFramebuffer, OledColorTheme } from '../oled/Framebuffer';
import { OledCanvasViewport } from './OledCanvasViewport';

export interface WireSpec {
  id: string;
  label: string;
  fromPin: string;
  toPin: string;
  color: string;
  role: string;
  path: string;
  fromCoord: [number, number];
  toCoord: [number, number];
  buttonId?: ButtonId;
}

export const WORKBENCH_WIRES: WireSpec[] = [
  {
    id: 'VCC',
    label: '3.3V Power',
    fromPin: 'ESP32 3V3',
    toPin: 'OLED VCC',
    color: '#EF4444',
    role: '3.3V DC regulated supply rail to SSD1306 charge pump',
    path: 'M 42 104 L 22 104 L 22 24 L 548 24 L 548 48',
    fromCoord: [42, 104],
    toCoord: [548, 48],
  },
  {
    id: 'GND',
    label: 'Common Ground',
    fromPin: 'ESP32 GND',
    toPin: 'OLED GND',
    color: '#64748B',
    role: '0V common reference for OLED, tactile switches, and piezo buzzer',
    path: 'M 42 390 L 12 390 L 12 14 L 520 14 L 520 48',
    fromCoord: [42, 390],
    toCoord: [520, 48],
  },
  {
    id: 'SCL',
    label: 'I2C Clock',
    fromPin: 'ESP32 GPIO22',
    toPin: 'OLED SCL',
    color: '#EAB308',
    role: 'I2C Serial Clock (400 kHz Fast Mode) to SSD1306',
    path: 'M 218 170 L 266 170 L 266 30 L 576 30 L 576 48',
    fromCoord: [218, 170],
    toCoord: [576, 48],
  },
  {
    id: 'SDA',
    label: 'I2C Data',
    fromPin: 'ESP32 GPIO21',
    toPin: 'OLED SDA',
    color: '#06B6D4',
    role: 'I2C Bidirectional Data (0x3C slave address, 1024-byte framebuffer)',
    path: 'M 218 236 L 280 236 L 280 40 L 604 40 L 604 48',
    fromCoord: [218, 236],
    toCoord: [604, 48],
  },
  {
    id: 'BTN1',
    label: 'BTN1 (GPIO32)',
    fromPin: 'ESP32 GPIO32',
    toPin: 'D-Pad LEFT/PREV',
    color: '#F59E0B',
    role: 'INPUT_PULLUP active-LOW switch — Menu: PREV | Snake: LEFT',
    path: 'M 42 236 L 26 236 L 26 446 L 464 446',
    fromCoord: [42, 236],
    toCoord: [464, 446],
    buttonId: 'BTN1',
  },
  {
    id: 'BTN2',
    label: 'BTN2 (GPIO33)',
    fromPin: 'ESP32 GPIO33',
    toPin: 'D-Pad RIGHT/NEXT',
    color: '#38BDF8',
    role: 'INPUT_PULLUP active-LOW switch — Menu: NEXT | Snake: RIGHT',
    path: 'M 42 258 L 31 258 L 31 464 L 254 464 L 254 560 L 748 560 L 748 446 L 696 446',
    fromCoord: [42, 258],
    toCoord: [696, 446],
    buttonId: 'BTN2',
  },
  {
    id: 'BTN3',
    label: 'BTN3 (GPIO25)',
    fromPin: 'ESP32 GPIO25',
    toPin: 'D-Pad UP/OK',
    color: '#10B981',
    role: 'INPUT_PULLUP active-LOW switch — Menu: OK | Snake: UP',
    path: 'M 42 280 L 19 280 L 19 544 L 244 544 L 244 354 L 580 354 L 580 370',
    fromCoord: [42, 280],
    toCoord: [580, 370],
    buttonId: 'BTN3',
  },
  {
    id: 'BTN4',
    label: 'BTN4 (GPIO26)',
    fromPin: 'ESP32 GPIO26',
    toPin: 'D-Pad DOWN/BACK',
    color: '#F43F5E',
    role: 'INPUT_PULLUP active-LOW switch — Menu: BACK | Snake: DOWN (Hold 800ms: Exit)',
    path: 'M 42 302 L 24 302 L 24 532 L 580 532 L 580 522',
    fromCoord: [42, 302],
    toCoord: [580, 522],
    buttonId: 'BTN4',
  },
  {
    id: 'BUZZER',
    label: 'Piezo Buzzer (GPIO27)',
    fromPin: 'ESP32 GPIO27',
    toPin: 'Piezo +',
    color: '#A855F7',
    role: 'LEDC PWM / tone() output driving passive 5V/3.3V piezo transducer',
    path: 'M 42 324 L 236 324 L 236 414 L 264 414',
    fromCoord: [42, 324],
    toCoord: [264, 414],
  },
];

const LEFT_PINS = [
  '3V3',
  'EN',
  'VP',
  'VN',
  'IO34',
  'IO35',
  'IO32',
  'IO33',
  'IO25',
  'IO26',
  'IO27',
  'IO14',
  'IO12',
  'GND',
  'IO13',
];

const RIGHT_PINS = [
  'VIN',
  'GND',
  'IO23',
  'IO22',
  'TX0',
  'RX0',
  'IO21',
  'IO19',
  'IO18',
  'IO5',
  'IO17',
  'IO16',
  'IO4',
  'IO0',
  'IO2',
];

interface HardwareWorkbenchStageProps {
  framebuffer: OLEDFramebuffer;
  theme: OledColorTheme;
  pixelGrid: boolean;
  crtGlow: boolean;
  displayScale: number;
  renderVersion: number;
  pressedButtons: Record<ButtonId, boolean>;
  btn4HoldProgress: number;
  i2cActive: boolean;
  buzzerPulse: boolean;
  onButtonPointerDown: (btn: ButtonId) => void;
  onButtonPointerUp: (btn: ButtonId) => void;
  onResetEsp32: () => void;
  onChangeDisplayScale?: (next: number) => void;
}

export const HardwareWorkbenchStage: React.FC<HardwareWorkbenchStageProps> = ({
  framebuffer,
  theme,
  pixelGrid,
  crtGlow,
  displayScale,
  renderVersion,
  pressedButtons,
  btn4HoldProgress,
  i2cActive,
  buzzerPulse,
  onButtonPointerDown,
  onButtonPointerUp,
  onResetEsp32,
  onChangeDisplayScale,
}) => {
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);

  const activeWireId = hoveredWireId ?? selectedWireId;
  const inspectedWire =
    WORKBENCH_WIRES.find((w) => w.id === activeWireId) ?? null;

  // Map pressed buttons onto wire highlights
  const isWireActive = (wire: WireSpec): boolean => {
    if (wire.id === activeWireId) return true;
    if (wire.buttonId && pressedButtons[wire.buttonId]) return true;
    if ((wire.id === 'SDA' || wire.id === 'SCL') && i2cActive) return true;
    if (wire.id === 'BUZZER' && buzzerPulse) return true;
    return false;
  };

  // Scale factor around 1.0 when displayScale = 4 (range 3..5 -> 0.88..1.12)
  const stageScale = 0.88 + ((displayScale - 3) / 2) * 0.24;

  // D-Pad button SVG centers inside 880x580 viewBox
  const dpadButtons: {
    id: ButtonId;
    cx: number;
    cy: number;
    labelLine1: string;
    labelLine2: string;
    labelPos: 'left' | 'right' | 'top' | 'bottom';
  }[] = [
    {
      id: 'BTN3',
      cx: 580,
      cy: 392,
      labelLine1: 'BTN3 / GPIO25',
      labelLine2: 'OK | UP',
      labelPos: 'top',
    },
    {
      id: 'BTN1',
      cx: 486,
      cy: 446,
      labelLine1: 'BTN1 / GPIO32',
      labelLine2: 'PREV | LEFT',
      labelPos: 'left',
    },
    {
      id: 'BTN2',
      cx: 674,
      cy: 446,
      labelLine1: 'BTN2 / GPIO33',
      labelLine2: 'NEXT | RIGHT',
      labelPos: 'right',
    },
    {
      id: 'BTN4',
      cx: 580,
      cy: 500,
      labelLine1: 'BTN4 / GPIO26',
      labelLine2: 'BACK | DOWN',
      labelPos: 'bottom',
    },
  ];

  // Ring math for BTN4 hold indicator
  const ringRadius = 25;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - btn4HoldProgress);

  return (
    <div className="relative flex flex-col items-center justify-between w-full h-full min-h-0 px-3 py-3 lg:px-5 lg:py-4 select-none">
      {/* Main interactive hardware assembly container */}
      <div className="relative flex-1 w-full flex items-center justify-center min-h-0 overflow-hidden">
        <div
          className="relative w-full max-w-[920px] aspect-[880/580] transition-transform duration-150 ease-out"
          style={{
            transform: `scale(${stageScale})`,
            transformOrigin: 'center center',
          }}
        >
          <svg
            viewBox="0 0 880 580"
            className="w-full h-full block overflow-visible"
            role="img"
            aria-label="ESP32-WROOM-32 DevKit V1 wired to 0.96 inch I2C SSD1306 OLED, 4 tactile push buttons, and passive piezo buzzer"
          >
            <defs>
              <linearGradient id="rfShieldGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B8C1CC" />
                <stop offset="50%" stopColor="#8F9AA8" />
                <stop offset="100%" stopColor="#6D7785" />
              </linearGradient>
              <linearGradient id="oledPcbGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#12458E" />
                <stop offset="100%" stopColor="#0A2D61" />
              </linearGradient>
              <linearGradient id="espPcbGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1B212E" />
                <stop offset="100%" stopColor="#11161F" />
              </linearGradient>
              <filter id="ledGreenGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="ledBlueGlow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="wireGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* ================= 1. JUMPER WIRES (UNDERLAY + INTERACTIVE HITBOXES) ================= */}
            <g>
              {WORKBENCH_WIRES.map((wire) => {
                const active = isWireActive(wire);
                const dimmed = activeWireId !== null && activeWireId !== wire.id;
                return (
                  <g
                    key={wire.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredWireId(wire.id)}
                    onMouseLeave={() => setHoveredWireId(null)}
                    onClick={() =>
                      setSelectedWireId((prev) => (prev === wire.id ? null : wire.id))
                    }
                  >
                    {/* Wide invisible hit target for easy hover/click */}
                    <path
                      d={wire.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="14"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Shadow casing */}
                    <path
                      d={wire.path}
                      fill="none"
                      stroke="#05080E"
                      strokeWidth={active ? '6.5' : '5'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={dimmed ? 0.35 : 0.7}
                    />
                    {/* Colored insulation */}
                    <path
                      d={wire.path}
                      fill="none"
                      stroke={wire.color}
                      strokeWidth={active ? '3.5' : '2.4'}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={dimmed ? 0.28 : active ? 1 : 0.88}
                      filter={active ? 'url(#wireGlow)' : undefined}
                    />
                    {/* Signal pulse overlay when active */}
                    {active && (
                      <path
                        d={wire.path}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeDasharray="6 10"
                        strokeLinecap="round"
                        opacity="0.75"
                      />
                    )}
                    {/* Endpoint Dupont housings */}
                    <circle
                      cx={wire.fromCoord[0]}
                      cy={wire.fromCoord[1]}
                      r={active ? 4.5 : 3.2}
                      fill={wire.color}
                      stroke="#0B0F17"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={wire.toCoord[0]}
                      cy={wire.toCoord[1]}
                      r={active ? 4.5 : 3.2}
                      fill={wire.color}
                      stroke="#0B0F17"
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}
            </g>

            {/* ================= 2. ESP32-WROOM-32 DEVKIT V1 ================= */}
            <g transform="translate(38, 66)">
              {/* Board Substrate */}
              <rect
                x="0"
                y="0"
                width="184"
                height="376"
                rx="8"
                fill="url(#espPcbGrad)"
                stroke="#2C3547"
                strokeWidth="1.5"
              />
              {/* Corner mounting holes */}
              {[
                [10, 10],
                [174, 10],
                [10, 366],
                [174, 366],
              ].map(([mx, my], idx) => (
                <g key={idx}>
                  <circle cx={mx} cy={my} r="5" fill="#B4882E" />
                  <circle cx={mx} cy={my} r="2.7" fill="#0B0F17" />
                </g>
              ))}

              {/* PCB Meander Wi-Fi Antenna (Top Extension) */}
              <rect x="44" y="-12" width="96" height="22" rx="2" fill="#151B26" stroke="#2C3547" strokeWidth="1" />
              <path
                d="M 54 6 L 54 -6 L 64 -6 L 64 2 L 74 2 L 74 -6 L 84 -6 L 84 2 L 94 2 L 94 -6 L 106 -6 L 106 6"
                fill="none"
                stroke="#C59A3B"
                strokeWidth="2.2"
                strokeLinecap="square"
              />

              {/* Metal RF Shield (ESP-WROOM-32) */}
              <rect
                x="44"
                y="14"
                width="96"
                height="108"
                rx="3"
                fill="url(#rfShieldGrad)"
                stroke="#475569"
                strokeWidth="1"
              />
              <rect
                x="49"
                y="19"
                width="86"
                height="98"
                rx="2"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="0.8"
              />
              <text
                x="92"
                y="54"
                textAnchor="middle"
                fill="#1E293B"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                ESP-WROOM-32
              </text>
              <text
                x="92"
                y="68"
                textAnchor="middle"
                fill="#334155"
                fontSize="6.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                Wi-Fi + BLE MCU
              </text>
              <text
                x="92"
                y="84"
                textAnchor="middle"
                fill="#334155"
                fontSize="5.8"
                fontFamily="JetBrains Mono, monospace"
              >
                240MHz Dual-Core
              </text>
              <rect x="74" y="94" width="36" height="12" rx="1.5" fill="none" stroke="#334155" strokeWidth="0.8" />
              <text
                x="92"
                y="102.5"
                textAnchor="middle"
                fill="#334155"
                fontSize="6"
                fontFamily="JetBrains Mono, monospace"
              >
                FCC ID
              </text>

              {/* Silkscreen Title */}
              <text
                x="92"
                y="140"
                textAnchor="middle"
                fill="#CBD5E1"
                fontSize="7.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                ESP32 DEVKIT V1
              </text>

              {/* AMS1117 3.3V Regulator */}
              <rect x="64" y="156" width="24" height="30" rx="1.5" fill="#0A0D14" stroke="#475569" strokeWidth="0.8" />
              <rect x="69" y="150" width="14" height="6" fill="#94A3B8" />
              <text x="76" y="174" textAnchor="middle" fill="#94A3B8" fontSize="5" fontFamily="JetBrains Mono, monospace">
                AMS1117
              </text>

              {/* CP2102 USB-UART Bridge */}
              <rect x="98" y="210" width="26" height="26" rx="1.5" fill="#0A0D14" stroke="#475569" strokeWidth="0.8" />
              <text x="111" y="225" textAnchor="middle" fill="#94A3B8" fontSize="5" fontFamily="JetBrains Mono, monospace">
                CP2102
              </text>

              {/* PWR LED (Green, always lit) */}
              <g>
                <text x="64" y="256" fill="#94A3B8" fontSize="5.5" fontFamily="JetBrains Mono, monospace">
                  PWR
                </text>
                <rect x="66" y="260" width="7" height="4" rx="1" fill="#22C55E" filter="url(#ledGreenGlow)" />
              </g>

              {/* IO2 / I2C Activity LED (Blue, pulses on I2C activity) */}
              <g>
                <text x="106" y="256" fill="#94A3B8" fontSize="5.5" fontFamily="JetBrains Mono, monospace">
                  IO2
                </text>
                <rect
                  x="108"
                  y="260"
                  width="7"
                  height="4"
                  rx="1"
                  fill={i2cActive ? '#38BDF8' : '#1E3A5F'}
                  filter={i2cActive ? 'url(#ledBlueGlow)' : undefined}
                />
              </g>

              {/* EN (Reset) & BOOT Tactile SMD Buttons */}
              <g
                className="cursor-pointer"
                onClick={onResetEsp32}
                role="button"
                tabIndex={0}
                aria-label="Reset ESP32 EN Button"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onResetEsp32();
                  }
                }}
              >
                <rect x="44" y="302" width="24" height="18" rx="2" fill="#94A3B8" stroke="#475569" strokeWidth="1" />
                <circle cx="56" cy="311" r="4.5" fill="#1E293B" />
                <text x="56" y="329" textAnchor="middle" fill="#E2E8F0" fontSize="6" fontFamily="JetBrains Mono, monospace">
                  EN
                </text>
              </g>
              <g>
                <rect x="116" y="302" width="24" height="18" rx="2" fill="#94A3B8" stroke="#475569" strokeWidth="1" />
                <circle cx="128" cy="311" r="4.5" fill="#1E293B" />
                <text x="128" y="329" textAnchor="middle" fill="#E2E8F0" fontSize="6" fontFamily="JetBrains Mono, monospace">
                  BOOT
                </text>
              </g>

              {/* Micro-USB / USB-C Port */}
              <rect x="68" y="352" width="48" height="28" rx="3" fill="#94A3B8" stroke="#475569" strokeWidth="1.2" />
              <rect x="74" y="362" width="36" height="14" rx="2" fill="#334155" />
              <text x="92" y="347" textAnchor="middle" fill="#94A3B8" fontSize="5.5" fontFamily="JetBrains Mono, monospace">
                USB-UART
              </text>

              {/* Left 15-Pin Header */}
              {LEFT_PINS.map((pin, idx) => {
                const py = 38 + idx * 22;
                const isUsed = ['3V3', 'IO32', 'IO33', 'IO25', 'IO26', 'IO27', 'GND'].includes(pin);
                return (
                  <g key={`L-${pin}`}>
                    <rect x="-2" y={py - 6} width="12" height="12" rx="1.5" fill="#11141B" stroke="#2D3748" strokeWidth="0.7" />
                    <circle
                      cx="4"
                      cy={py}
                      r="3.2"
                      fill={isUsed ? '#D4A843' : '#856B2C'}
                      stroke="#0B0F17"
                      strokeWidth="0.8"
                    />
                    <text
                      x="14"
                      y={py + 2.5}
                      fill={isUsed ? '#F8FAFC' : '#64748B'}
                      fontSize="6.5"
                      fontWeight={isUsed ? '600' : '400'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pin}
                    </text>
                  </g>
                );
              })}

              {/* Right 15-Pin Header */}
              {RIGHT_PINS.map((pin, idx) => {
                const py = 38 + idx * 22;
                const isUsed = ['IO22', 'IO21'].includes(pin);
                return (
                  <g key={`R-${pin}`}>
                    <rect x="174" y={py - 6} width="12" height="12" rx="1.5" fill="#11141B" stroke="#2D3748" strokeWidth="0.7" />
                    <circle
                      cx="180"
                      cy={py}
                      r="3.2"
                      fill={isUsed ? '#D4A843' : '#856B2C'}
                      stroke="#0B0F17"
                      strokeWidth="0.8"
                    />
                    <text
                      x="170"
                      y={py + 2.5}
                      textAnchor="end"
                      fill={isUsed ? '#F8FAFC' : '#64748B'}
                      fontSize="6.5"
                      fontWeight={isUsed ? '600' : '400'}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pin}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* ================= 3. 0.96" I2C OLED SSD1306 MODULE ================= */}
            <g transform="translate(332, 34)">
              {/* Blue PCB Breakout */}
              <rect
                x="0"
                y="0"
                width="496"
                height="284"
                rx="10"
                fill="url(#oledPcbGrad)"
                stroke="#1E5EB8"
                strokeWidth="1.5"
              />
              {/* 4 Corner Mounting Holes */}
              {[
                [18, 18],
                [478, 18],
                [18, 266],
                [478, 266],
              ].map(([mx, my], idx) => (
                <g key={idx}>
                  <circle cx={mx} cy={my} r="8" fill="#D4A843" />
                  <circle cx={mx} cy={my} r="4.5" fill="#0B0F17" />
                </g>
              ))}

              {/* Top 4-Pin I2C Header (GND, VCC, SCL, SDA) */}
              {[
                { label: 'GND', x: 188, color: '#64748B' },
                { label: 'VCC', x: 216, color: '#EF4444' },
                { label: 'SCL', x: 244, color: '#EAB308' },
                { label: 'SDA', x: 272, color: '#06B6D4' },
              ].map((hdr) => (
                <g key={hdr.label}>
                  <rect x={hdr.x - 10} y="4" width="20" height="20" rx="2" fill="#0A101B" stroke="#1E293B" strokeWidth="1" />
                  <circle cx={hdr.x} cy="14" r="5" fill="#D4A843" />
                  <circle cx={hdr.x} cy="14" r="2.2" fill={hdr.color} />
                  <text
                    x={hdr.x}
                    y="33"
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="7.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {hdr.label}
                  </text>
                </g>
              ))}

              {/* Silkscreen Specs */}
              <text
                x="44"
                y="24"
                fill="#93C5FD"
                fontSize="8"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                0.96&quot; I2C OLED
              </text>
              <text
                x="452"
                y="24"
                textAnchor="end"
                fill="#93C5FD"
                fontSize="8"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                SSD1306 · 0x3C
              </text>

              {/* Black Glass Bezel Housing */}
              <rect
                x="18"
                y="40"
                width="460"
                height="232"
                rx="5"
                fill="#04060A"
                stroke="#1E293B"
                strokeWidth="1.5"
              />
              {/* Bottom Ribbon Flex Area */}
              <rect x="208" y="267" width="80" height="4" rx="1" fill="#78350F" opacity="0.55" />
            </g>

            {/* ================= 4. VIRTUAL PASSIVE PIEZO BUZZER (GPIO 27) ================= */}
            <g transform="translate(264, 366)">
              <rect
                x="0"
                y="0"
                width="86"
                height="86"
                rx="8"
                fill="#111827"
                stroke="#273244"
                strokeWidth="1.2"
              />
              <text
                x="43"
                y="14"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="7"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                PIEZO · IO27
              </text>
              {/* Acoustic pulse rings when playing sound */}
              {buzzerPulse && (
                <>
                  <circle
                    cx="43"
                    cy="48"
                    r="28"
                    fill="none"
                    stroke="#A855F7"
                    strokeWidth="1.6"
                    opacity="0.7"
                  />
                  <circle
                    cx="43"
                    cy="48"
                    r="34"
                    fill="none"
                    stroke="#A855F7"
                    strokeWidth="1"
                    opacity="0.4"
                  />
                </>
              )}
              {/* Black Piezo Housing */}
              <circle
                cx="43"
                cy="48"
                r="22"
                fill="#0A0D14"
                stroke={buzzerPulse ? '#C084FC' : '#334155'}
                strokeWidth="1.8"
              />
              <circle cx="43" cy="48" r="15" fill="none" stroke="#1E293B" strokeWidth="1" />
              <circle cx="43" cy="48" r="5" fill="#1F2937" stroke="#475569" strokeWidth="1" />
              <text x="15" y="47" fill="#A855F7" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                +
              </text>
              <circle cx="52" cy="44" r="2.2" fill="#A855F7" opacity={buzzerPulse ? 1 : 0.35} />
            </g>

            {/* ================= 5. 4 TACTILE PUSH BUTTONS (D-PAD CLUSTER) ================= */}
            <g>
              {/* Breakout PCB */}
              <rect
                x="374"
                y="344"
                width="412"
                height="202"
                rx="10"
                fill="#101A1F"
                stroke="#25363E"
                strokeWidth="1.5"
              />
              {/* 4 Corner Standoffs */}
              {[
                [388, 358],
                [772, 358],
                [388, 532],
                [772, 532],
              ].map(([mx, my], idx) => (
                <g key={idx}>
                  <circle cx={mx} cy={my} r="5.5" fill="#D4A843" />
                  <circle cx={mx} cy={my} r="2.8" fill="#0B0F17" />
                </g>
              ))}

              {/* Subtle cross silkscreen traces */}
              <line x1="486" y1="446" x2="674" y2="446" stroke="#1E313B" strokeWidth="2" />
              <line x1="580" y1="392" x2="580" y2="500" stroke="#1E313B" strokeWidth="2" />
              <text
                x="580"
                y="449"
                textAnchor="middle"
                fill="#64748B"
                fontSize="6.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                INPUT_PULLUP
              </text>

              {dpadButtons.map((btn) => {
                const pressed = pressedButtons[btn.id];
                const wireColor = BUTTON_PINS[btn.id].wireColor;
                const yShift = pressed ? 2.5 : 0;

                // Label coordinates
                let lx = btn.cx;
                let ly = btn.cy;
                let anchor: 'start' | 'middle' | 'end' = 'middle';
                if (btn.labelPos === 'top') {
                  lx = btn.cx + 34;
                  ly = btn.cy - 8;
                  anchor = 'start';
                } else if (btn.labelPos === 'bottom') {
                  lx = btn.cx + 34;
                  ly = btn.cy + 4;
                  anchor = 'start';
                } else if (btn.labelPos === 'left') {
                  lx = btn.cx - 30;
                  ly = btn.cy - 2;
                  anchor = 'end';
                } else if (btn.labelPos === 'right') {
                  lx = btn.cx + 30;
                  ly = btn.cy - 2;
                  anchor = 'start';
                }

                return (
                  <g key={btn.id}>
                    {/* Tactile switch metallic base */}
                    <rect
                      x={btn.cx - 22}
                      y={btn.cy - 22}
                      width="44"
                      height="44"
                      rx="5"
                      fill="#1E293B"
                      stroke={pressed ? wireColor : '#475569'}
                      strokeWidth="1.5"
                    />
                    {/* 4 Corner crimp pins */}
                    {[
                      [-16, -16],
                      [16, -16],
                      [-16, 16],
                      [16, 16],
                    ].map(([ox, oy], idx) => (
                      <circle
                        key={idx}
                        cx={btn.cx + ox}
                        cy={btn.cy + oy}
                        r="2.2"
                        fill="#94A3B8"
                      />
                    ))}

                    {/* Long-press ring progress indicator around BTN4 */}
                    {btn.id === 'BTN4' && btn4HoldProgress > 0 && (
                      <circle
                        cx={btn.cx}
                        cy={btn.cy}
                        r={ringRadius}
                        fill="none"
                        stroke="#F43F5E"
                        strokeWidth="3"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        strokeLinecap="round"
                        transform={`rotate(-90 ${btn.cx} ${btn.cy})`}
                      />
                    )}

                    {/* Depressible round tactile cap */}
                    <g transform={`translate(0, ${yShift})`}>
                      <circle
                        cx={btn.cx}
                        cy={btn.cy}
                        r="14"
                        fill={pressed ? wireColor : '#0B0F17'}
                        stroke={pressed ? '#FFFFFF' : wireColor}
                        strokeWidth="1.6"
                      />
                      <circle
                        cx={btn.cx}
                        cy={btn.cy}
                        r="9.5"
                        fill="none"
                        stroke={pressed ? '#0B0F17' : '#334155'}
                        strokeWidth="1"
                      />
                      <text
                        x={btn.cx}
                        y={btn.cy + 3}
                        textAnchor="middle"
                        fill={pressed ? '#0B0F17' : '#E2E8F0'}
                        fontSize="7"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {btn.id === 'BTN1'
                          ? '◀'
                          : btn.id === 'BTN2'
                            ? '▶'
                            : btn.id === 'BTN3'
                              ? '▲'
                              : '▼'}
                      </text>
                    </g>

                    {/* Dual contextual silkscreen labels */}
                    <text
                      x={lx}
                      y={ly}
                      textAnchor={anchor}
                      fill={pressed ? wireColor : '#CBD5E1'}
                      fontSize="7.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {btn.labelLine1}
                    </text>
                    <text
                      x={lx}
                      y={ly + 10}
                      textAnchor={anchor}
                      fill="#94A3B8"
                      fontSize="6.8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {btn.labelLine2}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* ================= OLED LIVE CANVAS OVERLAY (LOCKED TO SVG BEZEL) ================= */}
          {/* Inside OLED module (332,34): bezel is (18,40,460,232), active glass is (34,54,428,214) -> exact 2:1 (128:64) */}
          <div
            className="absolute"
            style={{
              left: `${(366 / 880) * 100}%`,
              top: `${(82 / 580) * 100}%`,
              width: `${(428 / 880) * 100}%`,
              height: `${(214 / 580) * 100}%`,
            }}
          >
            <OledCanvasViewport
              framebuffer={framebuffer}
              theme={theme}
              pixelGrid={pixelGrid}
              crtGlow={crtGlow}
              renderVersion={renderVersion}
            />
          </div>

          {/* ================= ACCESSIBLE POINTER / KEYBOARD OVERLAYS FOR 4 TACTILE BUTTONS ================= */}
          {dpadButtons.map((btn) => {
            const pressed = pressedButtons[btn.id];
            return (
              <button
                key={btn.id}
                type="button"
                data-testid={`hw-btn-${btn.id}`}
                aria-label={`${btn.labelLine1}: ${btn.labelLine2}`}
                aria-pressed={pressed}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  onButtonPointerDown(btn.id);
                }}
                onPointerUp={() => onButtonPointerUp(btn.id)}
                onPointerLeave={() => onButtonPointerUp(btn.id)}
                onPointerCancel={() => onButtonPointerUp(btn.id)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    if (!e.repeat) onButtonPointerDown(btn.id);
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onButtonPointerUp(btn.id);
                  }
                }}
                className="absolute rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 bg-transparent"
                style={{
                  left: `${((btn.cx - 24) / 880) * 100}%`,
                  top: `${((btn.cy - 24) / 580) * 100}%`,
                  width: `${(48 / 880) * 100}%`,
                  height: `${(48 / 580) * 100}%`,
                }}
              />
            );
          })}
        </div>

        {/* Haulix-style Floating Zoom Controls */}
        {onChangeDisplayScale && (
          <div className="hidden sm:flex flex-col gap-1.5 absolute right-3 top-1/2 -translate-y-1/2 z-10">
            <button
              type="button"
              aria-label="Zoom In Workbench"
              onClick={() =>
                onChangeDisplayScale(Math.min(5.0, Number((displayScale + 0.2).toFixed(1))))
              }
              className="w-8 h-8 rounded-full bg-[#1C1E26] border border-white/[0.08] text-zinc-200 hover:bg-[#252833] flex items-center justify-center text-sm font-semibold cursor-pointer transition-colors"
            >
              +
            </button>
            <button
              type="button"
              aria-label="Zoom Out Workbench"
              onClick={() =>
                onChangeDisplayScale(Math.max(3.0, Number((displayScale - 0.2).toFixed(1))))
              }
              className="w-8 h-8 rounded-full bg-[#1C1E26] border border-white/[0.08] text-zinc-200 hover:bg-[#252833] flex items-center justify-center text-sm font-semibold cursor-pointer transition-colors"
            >
              −
            </button>
          </div>
        )}
      </div>

      {/* Bottom Electrical Route Inspector Bar */}
      <div className="w-full mt-2 px-3.5 py-2.5 rounded-xl border border-white/[0.07] bg-[#17181E]/95 flex items-center justify-between gap-4 text-xs font-mono">
        {inspectedWire ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: inspectedWire.color }}
            />
            <span className="text-zinc-100 font-semibold whitespace-nowrap">
              {inspectedWire.fromPin} → {inspectedWire.toPin}
            </span>
            <span className="text-zinc-600" aria-hidden="true">
              ·
            </span>
            <span className="text-zinc-400 truncate">{inspectedWire.role}</span>
          </div>
        ) : (
          <div className="text-zinc-400 truncate">
            Hover or click any wire to inspect its pinout &amp; role.
          </div>
        )}
        <div className="text-zinc-500 whitespace-nowrap shrink-0 hidden sm:block">
          Hold BTN4 (S / ↓) 800ms or press Esc to exit app
        </div>
      </div>
    </div>
  );
};
