import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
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

  // Sync body dataset state for testing and clean state inspection
  useEffect(() => {
    document.body.dataset.state = firmwareState.toLowerCase();
  }, [firmwareState]);

  // Wire firmware observers & audio pulse feedback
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

    // Seed initial boot log entries from controller without duplicating IDs
    setSerialLogs((prev) =>
      prev.length === 0 ? ctrl.getInitialLogs() : prev
    );

    return () => {
      if (i2cTimeoutRef.current !== null) window.clearTimeout(i2cTimeoutRef.current);
      if (buzzerTimeoutRef.current !== null) window.clearTimeout(buzzerTimeoutRef.current);
    };
  }, [ctrl]);

  // Real-time firmware loop (60 Hz tick)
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

  // Keyboard listener (Arrows, WASD, Enter, Escape) + window blur key release hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard shortcuts when typing into an input/textarea if any exist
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

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0F17] text-slate-100">
      {/* Workbench Header */}
      <header className="h-12 px-3 sm:px-4 border-b border-slate-800 bg-[#0E131E] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="flex items-center bg-white/95 px-2 py-1 rounded-md border border-slate-700/60 shrink-0">
            <img
              src="/assets/aistudio/logo_bean_electronics_94ab9704.png"
              alt="Bean Electronics Lab Logo"
              referrerPolicy="no-referrer"
              className="h-5 sm:h-6 w-auto object-contain block"
            />
          </div>
          <span className="h-4 w-px bg-slate-800 hidden sm:block shrink-0" aria-hidden="true" />
          <h1 className="text-xs sm:text-sm font-semibold tracking-tight text-slate-100 truncate">
            <span className="sm:hidden">OLED Lab</span>
            <span className="hidden sm:inline">ESP32-SSD1306 Hardware Lab</span>
          </h1>
          <span className="hidden lg:inline text-xs font-mono text-slate-500 whitespace-nowrap">
            128×64 I2C 0x3C · 115200 baud · {firmwareState}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              ctrl.applyExternalSettings({ soundEnabled: !settings.soundEnabled })
            }
            aria-label={settings.soundEnabled ? 'Mute Piezo Buzzer' : 'Unmute Piezo Buzzer'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-800 bg-[#131A27] hover:border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline">
              {settings.soundEnabled ? 'Sound On' : 'Muted'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleResetEsp32}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-800 bg-[#131A27] hover:border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
            <span>Reset ESP32</span>
          </button>

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            aria-expanded={inspectorOpen}
            aria-label={inspectorOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-800 bg-[#131A27] hover:border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
          >
            {inspectorOpen ? (
              <PanelRightClose className="w-3.5 h-3.5 text-slate-300" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span className="hidden sm:inline">Inspector</span>
          </button>
        </div>
      </header>

      {/* Main Split Workbench: Left Stage (~68%) + Right Inspector (~32%) */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        <section
          aria-label="Interactive ESP32 Hardware Stage"
          className="workbench-dot-grid flex-1 min-w-0 min-h-[420px] lg:min-h-0 flex flex-col"
        >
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
          />
        </section>

        {inspectorOpen && (
          <div className="w-full lg:w-[390px] xl:w-[440px] shrink-0 h-[420px] lg:h-full min-h-0">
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
  );
}
