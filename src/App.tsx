import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Code2,
  Cpu,
  Gamepad2,
  Info,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Settings,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FirmwareSettings,
  FirmwareState,
  MenuController,
  SerialLogEntry,
} from './apps/MenuController';
import { HardwareWorkbenchStage } from './components/HardwareWorkbenchStage';
import { InspectorPanel, InspectorTab } from './components/InspectorPanel';
import { ButtonId } from './hardware/ButtonDriver';

const INITIAL_PRESSED: Record<ButtonId, boolean> = {
  BTN1: false,
  BTN2: false,
  BTN3: false,
  BTN4: false,
};

function mapKeyToButton(key: string): ButtonId | null {
  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'BTN1';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'BTN2';
    case 'ArrowUp':
    case 'w':
    case 'W':
    case 'Enter':
      return 'BTN3';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'BTN4';
    default:
      return null;
  }
}

export default function App() {
  const skipBoot =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const controllerRef = useRef<MenuController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new MenuController({ skipBoot });
  }
  const ctrl = controllerRef.current;

  const [firmwareState, setFirmwareState] = useState<FirmwareState>(ctrl.state);
  const [settings, setSettings] = useState<FirmwareSettings>(ctrl.settings);
  const [pixelGrid, setPixelGrid] = useState<boolean>(true);
  const [crtGlow, setCrtGlow] = useState<boolean>(true);
  const [displayScale, setDisplayScale] = useState<number>(4.0);
  const [verboseI2c, setVerboseI2c] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>('controls');
  const [serialLogs, setSerialLogs] = useState<SerialLogEntry[]>([]);
  const [pressedButtons, setPressedButtons] = useState<Record<ButtonId, boolean>>(
    INITIAL_PRESSED
  );
  const [btn4HoldProgress, setBtn4HoldProgress] = useState<number>(0);
  const [i2cActive, setI2cActive] = useState<boolean>(false);
  const [buzzerPulse, setBuzzerPulse] = useState<boolean>(false);
  const [renderVersion, setRenderVersion] = useState<number>(0);

  const i2cTimeoutRef = useRef<number | null>(null);
  const buzzerTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    document.body.dataset.state = firmwareState.toLowerCase();
  }, [firmwareState]);

  useEffect(() => {
    ctrl.setObserver({
      onStateChange: (next) => {
        setFirmwareState(next);
      },
      onSettingsChange: (nextSettings) => {
        setSettings(nextSettings);
      },
      onSerialLog: (entry) => {
        setSerialLogs((prev) => {
          const next = [...prev, entry];
          return next.length > 250 ? next.slice(next.length - 250) : next;
        });
      },
      onI2cActivity: () => {
        setI2cActive(true);
        if (i2cTimeoutRef.current !== null) {
          window.clearTimeout(i2cTimeoutRef.current);
        }
        i2cTimeoutRef.current = window.setTimeout(() => {
          setI2cActive(false);
        }, 90);
      },
    });

    ctrl.audio.setPulseListener((_freq, durMs) => {
      setBuzzerPulse(true);
      if (buzzerTimeoutRef.current !== null) {
        window.clearTimeout(buzzerTimeoutRef.current);
      }
      buzzerTimeoutRef.current = window.setTimeout(() => {
        setBuzzerPulse(false);
      }, Math.max(80, Math.min(durMs, 400)));
    });

    setSerialLogs((prev) =>
      prev.length === 0 ? ctrl.getInitialLogs() : prev
    );

    return () => {
      if (i2cTimeoutRef.current !== null) window.clearTimeout(i2cTimeoutRef.current);
      if (buzzerTimeoutRef.current !== null) window.clearTimeout(buzzerTimeoutRef.current);
    };
  }, [ctrl]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let fpsCounter = 0;
    let fpsTimer = 0;

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      fpsCounter += 1;
      fpsTimer += dt;
      if (fpsTimer >= 500) {
        ctrl.setFpsEstimate((fpsCounter * 1000) / fpsTimer);
        fpsCounter = 0;
        fpsTimer = 0;
      }

      ctrl.update(dt, now);

      const holdProg = ctrl.buttons.getHoldProgress('BTN4', now);
      setBtn4HoldProgress((prev) =>
        Math.abs(prev - holdProg) > 0.01 || (holdProg === 0 && prev !== 0) ? holdProg : prev
      );

      setPressedButtons((prev) => {
        const b1 = ctrl.buttons.isRawPressed('BTN1');
        const b2 = ctrl.buttons.isRawPressed('BTN2');
        const b3 = ctrl.buttons.isRawPressed('BTN3');
        const b4 = ctrl.buttons.isRawPressed('BTN4');
        if (
          prev.BTN1 === b1 &&
          prev.BTN2 === b2 &&
          prev.BTN3 === b3 &&
          prev.BTN4 === b4
        ) {
          return prev;
        }
        return { BTN1: b1, BTN2: b2, BTN3: b3, BTN4: b4 };
      });

      setRenderVersion((v) => (v + 1) & 0x7fffffff);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [ctrl]);

  const handleButtonDown = useCallback(
    (btn: ButtonId) => {
      ctrl.audio.unlock();
      ctrl.buttons.setRawState(btn, true, performance.now());
    },
    [ctrl]
  );

  const handleButtonUp = useCallback(
    (btn: ButtonId) => {
      ctrl.buttons.setRawState(btn, false, performance.now());
    },
    [ctrl]
  );

  const handleResetEsp32 = useCallback(() => {
    ctrl.audio.unlock();
    ctrl.resetEsp32(performance.now(), false);
  }, [ctrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (target.getAttribute('type') !== 'range') return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        ctrl.audio.unlock();
        ctrl.triggerQuickMenuExit();
        return;
      }

      const btn = mapKeyToButton(e.key);
      if (btn) {
        e.preventDefault();
        if (!e.repeat) {
          handleButtonDown(btn);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const btn = mapKeyToButton(e.key);
      if (btn) {
        e.preventDefault();
        handleButtonUp(btn);
      }
    };

    const onBlur = () => {
      ctrl.buttons.releaseAll(performance.now());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [ctrl, handleButtonDown, handleButtonUp]);

  const jumpToApp = (appIndex: number) => {
    ctrl.audio.unlock();
    ctrl.launchApp(appIndex);
  };

  const sramUsedKb = 248 + (firmwareState === 'APP_SNAKE' ? 14 : 4);
  const sramPercent = Math.round((sramUsedKb / 520) * 100);
  const i2cLoadPercent = i2cActive ? 78 : 38;

  const railItems: {
    id: string;
    label: string;
    active: boolean;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'menu',
      label: 'Main Menu OS',
      active: firmwareState === 'MAIN_MENU' || firmwareState === 'BOOT_SPLASH',
      icon: <Layers className="w-4 h-4" />,
      onClick: () => {
        ctrl.audio.unlock();
        ctrl.triggerQuickMenuExit();
      },
    },
    {
      id: 'snake',
      label: 'Launch Snake Game',
      active: firmwareState === 'APP_SNAKE',
      icon: <Gamepad2 className="w-4 h-4" />,
      onClick: () => jumpToApp(0),
    },
    {
      id: 'gpio',
      label: 'Launch GPIO Monitor',
      active: firmwareState === 'APP_GPIO_MON',
      icon: <Activity className="w-4 h-4" />,
      onClick: () => jumpToApp(1),
    },
    {
      id: 'settings',
      label: 'Launch Device Settings',
      active: firmwareState === 'APP_SETTINGS',
      icon: <Settings className="w-4 h-4" />,
      onClick: () => jumpToApp(2),
    },
    {
      id: 'about',
      label: 'System Info & Pinout',
      active: firmwareState === 'APP_ABOUT',
      icon: <Info className="w-4 h-4" />,
      onClick: () => jumpToApp(3),
    },
  ];

  const topViews: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'controls', label: 'Workbench', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'serial', label: 'Serial Logs', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'pinout', label: 'GPIO Matrix', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'cpp', label: 'Firmware C++', icon: <Code2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0B0C0F] text-[#F0EFEE]">
      {/* Haulix-inspired Narrow Left Icon Rail */}
      <nav
        aria-label="Hardware OS Quick Launcher"
        className="hidden md:flex flex-col items-center justify-between w-14 py-3 border-r border-white/[0.06] bg-[#0D0E12] shrink-0"
      >
        <div className="flex flex-col items-center gap-2">
          {railItems.map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              onClick={item.onClick}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                item.active
                  ? 'bg-[#F0EFEE] text-[#0B0C0F]'
                  : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              {item.icon}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            title={settings.soundEnabled ? 'Mute Piezo' : 'Unmute Piezo'}
            aria-label={settings.soundEnabled ? 'Mute Piezo' : 'Unmute Piezo'}
            onClick={() => ctrl.applyExternalSettings({ soundEnabled: !settings.soundEnabled })}
            className="w-9 h-9 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center justify-center cursor-pointer transition-colors"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#E5A93B]" />
            )}
          </button>
          <button
            type="button"
            title="Reset ESP32"
            aria-label="Reset ESP32 via Rail"
            onClick={handleResetEsp32}
            className="w-9 h-9 rounded-full text-zinc-400 hover:text-[#D4E94B] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Main Command Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar (Haulix-inspired) */}
        <header className="px-3 sm:px-5 pt-3 pb-2.5 border-b border-white/[0.06] bg-[#0D0E12] shrink-0">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            {/* Top-left Bean Electronics Logo + Unit ID */}
            <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
              <div className="flex items-center bg-white/95 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-lg border border-white/10 shrink-0">
                <img
                  src="/assets/logo_bean_electronics_94ab9704.png"
                  alt="Bean Electronics Lab Logo"
                  referrerPolicy="no-referrer"
                  className="h-4 sm:h-6 w-auto object-contain block"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-xs sm:text-base font-bold tracking-tight text-[#F0EFEE] whitespace-nowrap sm:truncate">
                    <span className="sm:hidden">ESP32 Lab</span>
                    <span className="hidden sm:inline">ESP32-SSD1306</span>
                  </h1>
                  <span className="hidden lg:inline text-xs font-mono text-zinc-500 whitespace-nowrap">
                    I2C 0x3C · {firmwareState}
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-zinc-500 truncate">
                  ESP-WROOM-32 DevKit V1 · 128×64 Monochrome OLED
                </p>
              </div>
            </div>

            {/* Right Action Buttons (including Haulix lime-volt primary CTA) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  ctrl.applyExternalSettings({ soundEnabled: !settings.soundEnabled })
                }
                aria-label={settings.soundEnabled ? 'Mute Piezo Buzzer' : 'Unmute Piezo Buzzer'}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-white/[0.08] bg-[#17181E] hover:bg-[#1E2028] text-xs font-medium text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-[#E5A93B]" />
                )}
                <span className="hidden sm:inline">
                  {settings.soundEnabled ? 'Sound On' : 'Muted'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                aria-expanded={inspectorOpen}
                aria-label={inspectorOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border border-white/[0.08] bg-[#17181E] hover:bg-[#1E2028] text-xs font-medium text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                {inspectorOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5 text-zinc-300" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5 text-[#D4E94B]" />
                )}
                <span className="hidden sm:inline">Inspector</span>
              </button>

              <button
                type="button"
                onClick={handleResetEsp32}
                aria-label="Reset ESP32"
                className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[#D4E94B] hover:bg-[#dff261] text-[#0B0C0F] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="sm:hidden">Reset</span>
                <span className="hidden sm:inline">Reset ESP32</span>
              </button>
            </div>
          </div>

          {/* Haulix-style Horizontal Sub-navigation Strip */}
          <div className="hidden sm:flex items-center gap-5 mt-2.5 border-t border-white/[0.05] pt-2">
            {topViews.map((item) => {
              const isSelected = inspectorOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setInspectorOpen(true);
                    setActiveTab(item.id);
                  }}
                  className={`flex items-center gap-1.5 pb-1 text-xs font-medium border-b-2 transition-colors duration-75 cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'border-[#F0EFEE] text-[#F0EFEE]'
                      : 'border-transparent text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main 2-Card Split Content */}
        <main className="flex-1 min-h-0 p-2.5 sm:p-4 flex flex-col lg:flex-row gap-3.5 overflow-y-auto lg:overflow-hidden bg-[#0B0C0F]">
          {/* Left Stage Card (Hardware Workbench) */}
          <section
            aria-label="Interactive ESP32 Hardware Stage"
            className="flex-1 min-w-0 min-h-[340px] sm:min-h-[430px] lg:min-h-0 flex flex-col rounded-2xl border border-white/[0.07] bg-[#131419] overflow-hidden"
          >
            {/* Card Top Telemetry Strip (Haulix Cargo Layout style) */}
            <div className="px-4 py-3 border-b border-white/[0.06] bg-[#15161C] flex flex-wrap items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold text-[#F0EFEE]">Hardware Workbench</h2>
                <span className="text-xs font-mono text-zinc-400">· {firmwareState}</span>
              </div>

              <div className="hidden md:flex items-center gap-6">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-zinc-200">
                      {sramUsedKb} <span className="text-zinc-500">/ 520 KB</span>
                    </div>
                    <div className="text-[10px] text-zinc-500">SRAM Heap Usage</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-zinc-300">
                      {sramPercent}%
                    </span>
                    <div className="w-16 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E5A93B] transition-all duration-300"
                        style={{ width: `${sramPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div>
                    <div className="text-xs font-mono tabular-nums text-zinc-200">
                      400 <span className="text-zinc-500">kHz I2C</span>
                    </div>
                    <div className="text-[10px] text-zinc-500">SSD1306 Bus Load</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-zinc-300">
                      {i2cLoadPercent}%
                    </span>
                    <div className="w-16 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                        style={{ width: `${i2cLoadPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive SVG Hardware Canvas Area */}
            <div className="workbench-dot-grid flex-1 min-h-0 flex flex-col">
              <HardwareWorkbenchStage
                framebuffer={ctrl.fb}
                theme={settings.theme}
                pixelGrid={pixelGrid}
                crtGlow={crtGlow}
                displayScale={displayScale}
                renderVersion={renderVersion}
                pressedButtons={pressedButtons}
                btn4HoldProgress={btn4HoldProgress}
                i2cActive={i2cActive}
                buzzerPulse={buzzerPulse}
                onButtonPointerDown={handleButtonDown}
                onButtonPointerUp={handleButtonUp}
                onResetEsp32={handleResetEsp32}
                onChangeDisplayScale={setDisplayScale}
              />
            </div>
          </section>

          {/* Right Panel Card (Telemetry, Controls & Firmware) */}
          {inspectorOpen && (
            <div className="w-full lg:w-[390px] xl:w-[430px] shrink-0 h-[440px] lg:h-full min-h-0">
              <InspectorPanel
                activeTab={activeTab}
                onTabChange={setActiveTab}
                firmwareState={firmwareState}
                settings={settings}
                pixelGrid={pixelGrid}
                crtGlow={crtGlow}
                displayScale={displayScale}
                verboseI2c={verboseI2c}
                serialLogs={serialLogs}
                pressedButtons={pressedButtons}
                i2cActive={i2cActive}
                buzzerPulse={buzzerPulse}
                onUpdateSettings={(patch) => ctrl.applyExternalSettings(patch)}
                onTogglePixelGrid={() => setPixelGrid((v) => !v)}
                onToggleCrtGlow={() => setCrtGlow((v) => !v)}
                onChangeDisplayScale={setDisplayScale}
                onToggleVerboseI2c={() => {
                  const next = !verboseI2c;
                  setVerboseI2c(next);
                  ctrl.setVerboseI2c(next);
                }}
                onClearSerial={() => setSerialLogs([])}
                onResetEsp32={handleResetEsp32}
                onButtonPointerDown={handleButtonDown}
                onButtonPointerUp={handleButtonUp}
                onQuickExitMenu={() => {
                  ctrl.audio.unlock();
                  ctrl.triggerQuickMenuExit();
                }}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
