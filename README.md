# ESP32 + 0.96" I2C OLED (SSD1306) Hardware Interface Simulator

An interactive, browser-based hardware lab workbench by **Bean Electronics** that simulates an **ESP32-WROOM-32 DevKit V1** connected to a **0.96" 128×64 I2C OLED (SSD1306)** display, **4 tactile push buttons**, and a **passive piezo buzzer**.

Test embedded firmware logic, navigate a pixel-accurate monochrome menu OS, play a classic Nokia 3310-style Snake game, monitor live GPIO/Serial telemetry, and export ready-to-flash PlatformIO / Arduino C++ code—all without physical hardware.

![ESP32 OLED Hardware Lab Simulator Demo](docs/simulator-demo.gif)

---

## Features

- **Interactive SVG Hardware Workbench**
  - Vector **ESP32-WROOM-32 DevKit V1** with labeled GPIO pins, `PWR` LED, `IO2` I2C activity LED, and clickable `EN` reset button.
  - **0.96" SSD1306 OLED Module** (`0x3C`) backed by a true 1-bit `128×64` framebuffer (`Uint8Array`) rendered onto an HTML5 `<canvas>` with `Dual Yellow/Cyan`, `Ice Cyan`, and `Pure White` themes, toggleable 1px pixel grid, and phosphor glow.
  - **4 Tactile Push Buttons (`INPUT_PULLUP`)** arranged in a D-Pad cluster with 35 ms debounce, active-LOW logic, visual cap depression, wire path highlighting, and an 800 ms long-press exit ring on `BTN4`.
  - **Passive Piezo Buzzer (`GPIO 27`)** powered by the Web Audio API for retro menu ticks, launch chimes, Snake eat beeps, and crash tones.
  - **Interactive Jumper Wires**: Hover or click any wire on the workbench to inspect its pinout and electrical role.
- **Built-in ESP32-OS Apps**
  - **BOOT_SPLASH**: Hardware initialization splash screen (`SSD1306 I2C 0x3C`).
  - **MAIN_MENU**: Smooth horizontally sliding icon carousel (`SNAKE`, `GPIO MON`, `SETTINGS`, `ABOUT`).
  - **SNAKE**: Nokia 3310-style Snake on a `30×11` pixel grid with `SOLID` or `WRAP` walls, speed ramping, 1-step turn buffering, and `localStorage` high-score saving.
  - **GPIO MON**: Live monochrome monitor showing GPIO 32/33/25/26 voltage states (`HIGH 3.3V` / `LOW 0V`), simulated heap, uptime, and FPS.
  - **SETTINGS**: On-device configuration for `WALL`, `THEME`, `SOUND`, `INVERT`, and `SPEED`.
  - **ABOUT**: Hardware pinout summary and firmware version screen.
- **Workbench Inspector Panel**
  - **Controls**: Switch OLED phosphor themes, toggle pixel grid/glow, adjust workbench scale, mute audio, reset the ESP32, or test buttons via the shortcut legend.
  - **Serial Monitor**: Live `115200 baud` UART output logging `[BOOT]`, `[BTN]`, `[FSM]`, `[SNAKE]`, and optional verbose `[I2C]` frames.
  - **Pinout & Logic**: Real-time table of GPIO pin modes and voltage levels.
  - **Export C++**: Copy or download complete `main.cpp` and `platformio.ini` firmware files with matching pin definitions and `PROGMEM` icon byte arrays.

---

## Hardware Pinout

| Signal | ESP32 Pin | Mode | Function |
| :--- | :--- | :--- | :--- |
| **OLED SDA** | `GPIO 21` | `I2C_SDA` | SSD1306 Data (`0x3C`) |
| **OLED SCL** | `GPIO 22` | `I2C_SCL` | SSD1306 Clock (`400 kHz`) |
| **BTN1** | `GPIO 32` | `INPUT_PULLUP` | Menu: `PREV` \| Snake: `LEFT` |
| **BTN2** | `GPIO 33` | `INPUT_PULLUP` | Menu: `NEXT` \| Snake: `RIGHT` |
| **BTN3** | `GPIO 25` | `INPUT_PULLUP` | Menu: `OK` \| Snake: `UP` |
| **BTN4** | `GPIO 26` | `INPUT_PULLUP` | Menu: `BACK` \| Snake: `DOWN` (Hold 800 ms to exit) |
| **Piezo +** | `GPIO 27` | `LEDC_PWM` | Passive Buzzer `tone()` output |

---

## Tutorial: How to Run & Use the Simulator

### 1. Prerequisites
Make sure you have **Node.js (v18 or newer)** and **npm** installed on your computer.

### 2. Installation & Starting Locally
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start the development server:**
   ```bash
   npm run dev
   ```
3. **Open in your browser:**
   Navigate to [http://localhost:3000](http://localhost:3000).

> **Tip:** Append `?autostart=1` to the URL (`http://localhost:3000/?autostart=1`) to skip the 1.8-second boot splash and open directly to `MAIN_MENU`.

### 3. Operating the Simulator
- **Using Your Keyboard:**
  - `ArrowLeft` / `A` → **BTN1** (`PREV` / `LEFT`)
  - `ArrowRight` / `D` → **BTN2** (`NEXT` / `RIGHT`)
  - `ArrowUp` / `W` / `Enter` → **BTN3** (`OK` / `UP`)
  - `ArrowDown` / `S` → **BTN4** (`BACK` / `DOWN`) — **hold for 800 ms** inside any app to return to the Main Menu
  - `Escape` → Instant shortcut back to the Main Menu
- **Using Mouse / Touch:**
  - Click or press-and-hold the 4 tactile push buttons in the D-pad cluster below the OLED screen (or use the interactive legend inside the **Controls** tab).
  - Click the **EN** button on the ESP32 board (or **Reset ESP32** in the header) to reboot the microcontroller.
  - Hover or click any colored jumper wire to view its electrical role in the bottom bar.

### 4. Exporting Firmware to a Real ESP32
1. Open the **Export C++** tab in the right-hand Inspector Panel.
2. Download or copy both **`main.cpp`** and **`platformio.ini`**.
3. Place them in a PlatformIO project folder and upload to your ESP32 DevKit V1 wired with the pinout table above:
   ```bash
   pio run --target upload
   pio device monitor -b 115200
   ```

### 5. Running Unit Tests & Build Check
To run the automated hardware/firmware unit tests and verify TypeScript compilation:
```bash
npx tsx --test src/apps/HardwareSim.test.ts
npm run lint
npm run build
```
