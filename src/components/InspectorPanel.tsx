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
      className="flex flex-col w-full h-full bg-[#101622] border-t lg:border-t-0 lg:border-l border-slate-800 min-h-0"
    >
      {/* Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Inspector Tabs"
        className="grid grid-cols-4 border-b border-slate-800 bg-[#0D121C] shrink-0"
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
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-medium whitespace-nowrap transition-colors border-b-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 ${
                active
                  ? 'border-sky-400 text-sky-300 bg-[#141C2B]'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#121927]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto lab-scroll">
        {activeTab === 'controls' && (
          <div className="p-4 space-y-5">
            {/* OLED Color Theme */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">OLED Phosphor Theme</h2>
                <span className="text-[11px] font-mono text-slate-400">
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
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'border-sky-500/70 bg-sky-500/10 text-sky-200'
                          : 'border-slate-800 bg-[#0D121C] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className={`w-2.5 h-4 rounded-[2px] shrink-0 ${opt.swatch}`} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Display Optics & Scale */}
            <section className="space-y-3 pt-4 border-t border-slate-800/80">
              <h2 className="text-xs font-semibold text-slate-200">Display Optics & Scale</h2>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={pixelGrid}
                  onClick={onTogglePixelGrid}
                  className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                    pixelGrid
                      ? 'border-sky-500/60 bg-sky-500/10 text-sky-200'
                      : 'border-slate-800 bg-[#0D121C] text-slate-400 hover:text-slate-200'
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
                  className={`flex items-center justify-between px-3 py-2 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                    crtGlow
                      ? 'border-sky-500/60 bg-sky-500/10 text-sky-200'
                      : 'border-slate-800 bg-[#0D121C] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>OLED Glow</span>
                  <span className="font-mono text-[11px]">{crtGlow ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="display-scale-slider" className="text-slate-300 font-medium">
                    Workbench Scale
                  </label>
                  <span className="font-mono tabular-nums text-sky-300">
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
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </section>

            {/* Hardware Actions */}
            <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
              <h2 className="text-xs font-semibold text-slate-200">Hardware Controls</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                    settings.soundEnabled
                      ? 'border-slate-700 bg-[#151D2C] text-slate-200 hover:border-slate-600'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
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
                  className="flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-slate-700 bg-[#151D2C] hover:bg-[#1B2538] text-slate-200 text-xs font-medium cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                  <span>Reset ESP32</span>
                </button>
              </div>
            </section>

            {/* Clickable & Holdable Keyboard Mapping Legend */}
            <section className="space-y-2.5 pt-4 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">
                  Button & Keyboard Legend
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  {firmwareState}
                </span>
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
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/15 text-slate-100'
                          : 'border-slate-800 bg-[#0D121C] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pin.wireColor }}
                        />
                        <span className="font-mono text-xs font-semibold">
                          {btnId}
                        </span>
                        <span className="text-xs text-slate-400 truncate">
                          {pin.menuRole} / {pin.snakeRole}
                        </span>
                      </div>
                      <kbd className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 font-mono text-[11px] text-slate-200 whitespace-nowrap shrink-0">
                        {keyHint}
                      </kbd>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onQuickExitMenu}
                  disabled={firmwareState === 'MAIN_MENU' || firmwareState === 'BOOT_SPLASH'}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-md border border-slate-800 bg-[#0D121C] text-slate-300 hover:border-slate-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer text-xs transition-colors"
                >
                  <span>Return to Main Menu immediately</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 font-mono text-[11px] text-slate-200">
                    Esc
                  </kbd>
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'serial' && (
          <div className="flex flex-col h-full min-h-[340px]">
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-[#0D121C] shrink-0">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                <span>UART0</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">115200 baud</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleVerboseI2c}
                  className={`px-2 py-1 rounded text-[11px] font-mono border cursor-pointer transition-colors ${
                    verboseI2c
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-slate-800 bg-[#121927] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Verbose I2C
                </button>
                <button
                  type="button"
                  onClick={onClearSerial}
                  aria-label="Clear Serial Monitor"
                  className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono border border-slate-800 bg-[#121927] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div
              data-testid="serial-monitor-output"
              className="flex-1 p-3 overflow-y-auto lab-scroll bg-[#080B11] font-mono text-[11.5px] leading-relaxed space-y-1"
            >
              {serialLogs.length === 0 ? (
                <div className="text-slate-500 italic">
                  Serial buffer cleared. Waiting for ESP32 UART output...
                </div>
              ) : (
                serialLogs.map((entry) => {
                  const catColor =
                    entry.category === 'BOOT'
                      ? 'text-emerald-400'
                      : entry.category === 'BTN'
                        ? 'text-amber-300'
                        : entry.category === 'FSM'
                          ? 'text-sky-400'
                          : entry.category === 'SNAKE'
                            ? 'text-cyan-300'
                            : entry.category === 'I2C'
                              ? 'text-slate-500'
                              : 'text-violet-300';

                  const sec = (entry.timeMs / 1000).toFixed(2).padStart(6, ' ');

                  return (
                    <div key={entry.id} className="flex items-start gap-2 break-words">
                      <span className="text-slate-600 tabular-nums shrink-0">{sec}s</span>
                      <span className={`${catColor} font-semibold shrink-0`}>
                        [{entry.category}]
                      </span>
                      <span className="text-slate-300 min-w-0">{entry.message}</span>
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
              <span className="font-semibold text-slate-200">Live GPIO & Bus Matrix</span>
              <span className="font-mono text-slate-400">3.3V Logic</span>
            </div>

            <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0A0E16]">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F1521] text-slate-400 text-[11px]">
                    <th className="py-2 px-2.5 font-medium">Pin</th>
                    <th className="py-2 px-2 font-medium">Signal</th>
                    <th className="py-2 px-2 font-medium">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {pinRows.map((row) => {
                    let stateText = row.isLow ? 'LOW 0V' : 'HIGH 3.3V';
                    let stateClass = row.isLow
                      ? 'text-rose-400 font-semibold'
                      : 'text-emerald-400';

                    if (row.isBus) {
                      stateText = row.isLow ? 'TX ACTIVE' : 'IDLE HIGH';
                      stateClass = row.isLow ? 'text-sky-300 font-semibold' : 'text-slate-400';
                    } else if (row.isPwm) {
                      stateText = row.isLow ? 'PWM TONE' : 'LOW 0V';
                      stateClass = row.isLow ? 'text-violet-300 font-semibold' : 'text-slate-400';
                    }

                    return (
                      <tr key={row.gpio} className="hover:bg-slate-900/50">
                        <td className="py-2 px-2.5 text-slate-200 whitespace-nowrap">
                          <div>{row.gpio}</div>
                          <div className="text-[10px] text-slate-500">{row.mode}</div>
                        </td>
                        <td className="py-2 px-2 text-slate-300">
                          <div className="font-semibold text-slate-200">{row.peripheral}</div>
                          <div className="text-[10px] text-slate-500 font-sans">{row.role}</div>
                        </td>
                        <td className={`py-2 px-2 tabular-nums whitespace-nowrap ${stateClass}`}>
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
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-[#0D121C] shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#080B11] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCppFile('main.cpp')}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                    cppFile === 'main.cpp'
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  main.cpp
                </button>
                <button
                  type="button"
                  onClick={() => setCppFile('platformio.ini')}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                    cppFile === 'platformio.ini'
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  platformio.ini
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border border-slate-700 bg-[#151D2C] hover:bg-[#1B2538] text-slate-200 cursor-pointer"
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
                  className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            <pre className="flex-1 p-3 overflow-auto lab-scroll bg-[#080B11] font-mono text-[11px] leading-relaxed text-slate-300">
              <code>{activeCode}</code>
            </pre>
          </div>
        )}
      </div>
    </aside>
  );
};
