import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FirmwareSettings, FirmwareState, SerialLogEntry } from '../apps/MenuController';
import { generateMainCpp, generatePlatformIoIni } from '../codegen/CppExporter';
import { BUTTON_PINS, ButtonId } from '../hardware/ButtonDriver';
import { OledColorTheme } from '../oled/Framebuffer';

export type InspectorTab = 'controls' | 'serial' | 'pinout' | 'cpp';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  firmwareState: FirmwareState;
  settings: FirmwareSettings;
  pixelGrid: boolean;
  crtGlow: boolean;
  displayScale: number;
  verboseI2c: boolean;
  serialLogs: SerialLogEntry[];
  pressedButtons: Record<ButtonId, boolean>;
  i2cActive: boolean;
  buzzerPulse: boolean;
  onUpdateSettings: (patch: Partial<FirmwareSettings>) => void;
  onTogglePixelGrid: () => void;
  onToggleCrtGlow: () => void;
  onChangeDisplayScale: (scale: number) => void;
  onToggleVerboseI2c: () => void;
  onClearSerial: () => void;
  onResetEsp32: () => void;
  onButtonPointerDown: (btn: ButtonId) => void;
  onButtonPointerUp: (btn: ButtonId) => void;
  onQuickExitMenu: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onTabChange,
  firmwareState,
  settings,
  pixelGrid,
  crtGlow,
  displayScale,
  verboseI2c,
  serialLogs,
  pressedButtons,
  i2cActive,
  buzzerPulse,
  onUpdateSettings,
  onTogglePixelGrid,
  onToggleCrtGlow,
  onChangeDisplayScale,
  onToggleVerboseI2c,
  onClearSerial,
  onResetEsp32,
  onButtonPointerDown,
  onButtonPointerUp,
  onQuickExitMenu,
}) => {
  const serialEndRef = useRef<HTMLDivElement | null>(null);
  const [cppFile, setCppFile] = useState<'main.cpp' | 'platformio.ini'>('main.cpp');
  const [copied, setCopied] = useState(false);

  const mainCppSource = useMemo(() => generateMainCpp(), []);
  const platformIoSource = useMemo(() => generatePlatformIoIni(), []);
  const activeCode = cppFile === 'main.cpp' ? mainCppSource : platformIoSource;

  useEffect(() => {
    if (activeTab === 'serial' && serialEndRef.current) {
      serialEndRef.current.scrollIntoView({ block: 'end' });
    }
  }, [serialLogs, activeTab]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored in restricted contexts
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([activeCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cppFile;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'controls', label: 'Controls', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: 'serial', label: 'Serial', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'pinout', label: 'Pinout', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'cpp', label: 'Export C++', icon: <Code2 className="w-3.5 h-3.5" /> },
  ];

  const themeOptions: { id: OledColorTheme; label: string; swatch: string }[] = [
    { id: 'dual', label: 'Dual Y/C', swatch: 'bg-gradient-to-b from-[#FFD43B] to-[#38BDF8]' },
    { id: 'cyan', label: 'Ice Cyan', swatch: 'bg-[#38BDF8]' },
    { id: 'white', label: 'Pure White', swatch: 'bg-[#F1F5F9]' },
  ];

  const pinRows = [
    {
      gpio: 'GPIO 32',
      peripheral: 'BTN1',
      mode: 'INPUT_PULLUP',
      isLow: pressedButtons.BTN1,
      role: 'Menu PREV · Snake LEFT',
    },
    {
      gpio: 'GPIO 33',
      peripheral: 'BTN2',
      mode: 'INPUT_PULLUP',
      isLow: pressedButtons.BTN2,
      role: 'Menu NEXT · Snake RIGHT',
    },
    {
      gpio: 'GPIO 25',
      peripheral: 'BTN3',
      mode: 'INPUT_PULLUP',
      isLow: pressedButtons.BTN3,
      role: 'Menu OK · Snake UP',
    },
    {
      gpio: 'GPIO 26',
      peripheral: 'BTN4',
      mode: 'INPUT_PULLUP',
      isLow: pressedButtons.BTN4,
      role: 'Menu BACK · Snake DOWN (Hold 800ms)',
    },
    {
      gpio: 'GPIO 21',
      peripheral: 'OLED SDA',
      mode: 'I2C_SDA',
      isLow: i2cActive,
      role: 'SSD1306 Data (0x3C)',
      isBus: true,
    },
    {
      gpio: 'GPIO 22',
      peripheral: 'OLED SCL',
      mode: 'I2C_SCL',
      isLow: i2cActive,
      role: 'I2C Clock (400 kHz)',
      isBus: true,
    },
    {
      gpio: 'GPIO 27',
      peripheral: 'PIEZO',
      mode: 'LEDC_PWM',
      isLow: buzzerPulse,
      role: 'Passive Buzzer tone()',
      isPwm: true,
    },
  ];

  return (
    <aside
      aria-label="Hardware Inspector Panel"
      className="flex flex-col w-full h-full bg-[#131419] border border-white/[0.07] rounded-2xl overflow-hidden min-h-0"
    >
      {/* Haulix-inspired Panel Header + Segmented Tabs */}
      <div className="px-4 pt-3.5 pb-2.5 border-b border-white/[0.06] bg-[#14151B] shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F0EFEE] leading-tight">
              Telemetry &amp; Controls
            </h2>
            <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
              State: <span className="text-[#D4E94B]">{firmwareState}</span> · 115200 baud
            </p>
          </div>
          <button
            type="button"
            onClick={onResetEsp32}
            aria-label="Reboot Microcontroller"
            className="w-8 h-8 rounded-full bg-[#1D1F27] border border-white/[0.07] hover:border-white/[0.16] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Inspector Tabs"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0D0E12] border border-white/[0.05]"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors duration-75 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4E94B] ${
                  active
                    ? 'bg-[#252833] text-[#F0EFEE] border border-white/[0.08]'
                    : 'border border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto lab-scroll">
        {activeTab === 'controls' && (
          <div className="p-4 space-y-4">
            {/* OLED Color Theme Module */}
            <section className="p-3.5 rounded-xl bg-[#181A21] border border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">OLED Phosphor Theme</h3>
                <span className="text-[11px] font-mono text-zinc-400">
                  {settings.theme.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {themeOptions.map((opt) => {
                  const selected = settings.theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: opt.id })}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'border-[#D4E94B]/60 bg-[#D4E94B]/10 text-[#F0EFEE]'
                          : 'border-white/[0.06] bg-[#121318] text-zinc-300 hover:border-white/[0.14]'
                      }`}
                    >
                      <span className={`w-2.5 h-4 rounded-[2px] shrink-0 ${opt.swatch}`} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Display Optics & Scale Module */}
            <section className="p-3.5 rounded-xl bg-[#181A21] border border-white/[0.06] space-y-3">
              <h3 className="text-xs font-semibold text-zinc-200">Display Optics &amp; Scale</h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={pixelGrid}
                  onClick={onTogglePixelGrid}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    pixelGrid
                      ? 'border-[#E5A93B]/60 bg-[#E5A93B]/10 text-[#F0EFEE]'
                      : 'border-white/[0.06] bg-[#121318] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>Pixel Grid</span>
                  <span className="font-mono text-[11px]">{pixelGrid ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={crtGlow}
                  onClick={onToggleCrtGlow}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    crtGlow
                      ? 'border-[#E5A93B]/60 bg-[#E5A93B]/10 text-[#F0EFEE]'
                      : 'border-white/[0.06] bg-[#121318] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>OLED Glow</span>
                  <span className="font-mono text-[11px]">{crtGlow ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="display-scale-slider" className="text-zinc-300 font-medium">
                    Workbench Scale
                  </label>
                  <span className="font-mono tabular-nums text-[#D4E94B]">
                    {displayScale.toFixed(1)}x
                  </span>
                </div>
                <input
                  id="display-scale-slider"
                  type="range"
                  min={3.0}
                  max={5.0}
                  step={0.1}
                  value={displayScale}
                  onChange={(e) => onChangeDisplayScale(parseFloat(e.target.value))}
                  className="w-full accent-[#D4E94B] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    settings.soundEnabled
                      ? 'border-white/[0.08] bg-[#1F212A] text-zinc-200 hover:border-white/[0.16]'
                      : 'border-[#E5A93B]/40 bg-[#E5A93B]/10 text-[#E5A93B]'
                  }`}
                >
                  {settings.soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>{settings.soundEnabled ? 'Piezo Unmuted' : 'Piezo Muted'}</span>
                </button>

                <button
                  type="button"
                  onClick={onResetEsp32}
                  className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/[0.08] bg-[#1F212A] hover:bg-[#272A35] text-zinc-200 text-xs font-medium cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D4E94B]" />
                  <span>Reset ESP32</span>
                </button>
              </div>
            </section>

            {/* Interactive Hardware Input Legend */}
            <section className="p-3.5 rounded-xl bg-[#181A21] border border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Button &amp; Keyboard Mapping
                </h3>
                <span className="text-[11px] font-mono text-zinc-400">INPUT_PULLUP</span>
              </div>

              <div className="space-y-1.5">
                {(['BTN1', 'BTN2', 'BTN3', 'BTN4'] as ButtonId[]).map((btnId) => {
                  const pin = BUTTON_PINS[btnId];
                  const active = pressedButtons[btnId];
                  const keyHint =
                    btnId === 'BTN1'
                      ? '← / A'
                      : btnId === 'BTN2'
                        ? '→ / D'
                        : btnId === 'BTN3'
                          ? '↑ / W / Enter'
                          : '↓ / S (Hold)';

                  return (
                    <button
                      key={btnId}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                        onButtonPointerDown(btnId);
                      }}
                      onPointerUp={() => onButtonPointerUp(btnId)}
                      onPointerLeave={() => onButtonPointerUp(btnId)}
                      onPointerCancel={() => onButtonPointerUp(btnId)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D4E94B]/70 bg-[#D4E94B]/12 text-white'
                          : 'border-white/[0.06] bg-[#121318] text-zinc-300 hover:border-white/[0.14]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pin.wireColor }}
                        />
                        <span className="font-mono text-xs font-semibold">{btnId}</span>
                        <span className="text-xs text-zinc-400 truncate">
                          {pin.menuRole} / {pin.snakeRole}
                        </span>
                      </div>
                      <kbd className="px-1.5 py-0.5 rounded bg-[#1E2028] border border-white/[0.08] font-mono text-[11px] text-zinc-200 whitespace-nowrap shrink-0">
                        {keyHint}
                      </kbd>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onQuickExitMenu}
                  disabled={firmwareState === 'MAIN_MENU' || firmwareState === 'BOOT_SPLASH'}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-white/[0.06] bg-[#121318] text-zinc-300 hover:border-white/[0.14] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-xs transition-colors"
                >
                  <span>Return to Main Menu immediately</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#1E2028] border border-white/[0.08] font-mono text-[11px] text-zinc-200">
                    Esc
                  </kbd>
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'serial' && (
          <div className="flex flex-col h-full min-h-[340px]">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.06] bg-[#15161D] shrink-0">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                <span>UART0</span>
                <span aria-hidden="true">·</span>
                <span className="text-zinc-200">115200 baud</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleVerboseI2c}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono border cursor-pointer transition-colors ${
                    verboseI2c
                      ? 'border-[#D4E94B]/60 bg-[#D4E94B]/12 text-[#D4E94B]'
                      : 'border-white/[0.07] bg-[#1B1D25] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Verbose I2C
                </button>
                <button
                  type="button"
                  onClick={onClearSerial}
                  aria-label="Clear Serial Monitor"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono border border-white/[0.07] bg-[#1B1D25] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div
              data-testid="serial-monitor-output"
              className="flex-1 p-3.5 overflow-y-auto lab-scroll bg-[#0D0E12] font-mono text-[11.5px] leading-relaxed space-y-1"
            >
              {serialLogs.length === 0 ? (
                <div className="text-zinc-500 italic">
                  Serial buffer cleared. Waiting for ESP32 UART output...
                </div>
              ) : (
                serialLogs.map((entry) => {
                  const catColor =
                    entry.category === 'BOOT'
                      ? 'text-emerald-400'
                      : entry.category === 'BTN'
                        ? 'text-[#E5A93B]'
                        : entry.category === 'FSM'
                          ? 'text-[#D4E94B]'
                          : entry.category === 'SNAKE'
                            ? 'text-sky-300'
                            : entry.category === 'I2C'
                              ? 'text-zinc-500'
                              : 'text-violet-300';

                  const sec = (entry.timeMs / 1000).toFixed(2).padStart(6, ' ');

                  return (
                    <div key={entry.id} className="flex items-start gap-2 break-words">
                      <span className="text-zinc-600 tabular-nums shrink-0">{sec}s</span>
                      <span className={`${catColor} font-semibold shrink-0`}>
                        [{entry.category}]
                      </span>
                      <span className="text-zinc-300 min-w-0">{entry.message}</span>
                    </div>
                  );
                })
              )}
              <div ref={serialEndRef} />
            </div>
          </div>
        )}

        {activeTab === 'pinout' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200">Live GPIO &amp; Bus Matrix</span>
              <span className="font-mono text-zinc-400">3.3V Logic</span>
            </div>

            <div className="border border-white/[0.07] rounded-xl overflow-hidden bg-[#0F1015]">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-[#161820] text-zinc-400 text-[11px]">
                    <th className="py-2.5 px-3 font-medium">Pin</th>
                    <th className="py-2.5 px-2 font-medium">Signal</th>
                    <th className="py-2.5 px-3 font-medium text-right">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {pinRows.map((row) => {
                    let stateText = row.isLow ? 'LOW 0V' : 'HIGH 3.3V';
                    let stateClass = row.isLow
                      ? 'text-rose-400 font-semibold'
                      : 'text-emerald-400';

                    if (row.isBus) {
                      stateText = row.isLow ? 'TX ACTIVE' : 'IDLE HIGH';
                      stateClass = row.isLow ? 'text-[#D4E94B] font-semibold' : 'text-zinc-400';
                    } else if (row.isPwm) {
                      stateText = row.isLow ? 'PWM TONE' : 'LOW 0V';
                      stateClass = row.isLow ? 'text-violet-300 font-semibold' : 'text-zinc-400';
                    }

                    return (
                      <tr key={row.gpio} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 text-zinc-200 whitespace-nowrap">
                          <div>{row.gpio}</div>
                          <div className="text-[10px] text-zinc-500">{row.mode}</div>
                        </td>
                        <td className="py-2.5 px-2 text-zinc-300">
                          <div className="font-semibold text-zinc-100">{row.peripheral}</div>
                          <div className="text-[10px] text-zinc-500 font-sans">{row.role}</div>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right tabular-nums whitespace-nowrap ${stateClass}`}
                        >
                          {stateText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'cpp' && (
          <div className="flex flex-col h-full min-h-[340px]">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-white/[0.06] bg-[#15161D] shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0D0E12] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setCppFile('main.cpp')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono cursor-pointer transition-colors ${
                    cppFile === 'main.cpp'
                      ? 'bg-[#232630] text-[#F0EFEE]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  main.cpp
                </button>
                <button
                  type="button"
                  onClick={() => setCppFile('platformio.ini')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono cursor-pointer transition-colors ${
                    cppFile === 'platformio.ini'
                      ? 'bg-[#232630] text-[#F0EFEE]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  platformio.ini
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-white/[0.08] bg-[#1D1F27] hover:bg-[#252833] text-zinc-200 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCode}
                  aria-label={`Download ${cppFile}`}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#D4E94B] hover:bg-[#dff261] text-[#0B0C0F] cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            <pre className="flex-1 p-3.5 overflow-auto lab-scroll bg-[#0D0E12] font-mono text-[11px] leading-relaxed text-zinc-300">
              <code>{activeCode}</code>
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
};
