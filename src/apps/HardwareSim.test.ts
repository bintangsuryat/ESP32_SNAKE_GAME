import test from 'node:test';
import assert from 'node:assert/strict';
import { OLEDFramebuffer } from '../oled/Framebuffer';
import { ButtonDriver } from '../hardware/ButtonDriver';
import { SnakeEngine, SNAKE_COLS, SNAKE_ROWS } from './SnakeEngine';
import { MenuController } from './MenuController';
import { generateMainCpp, generatePlatformIoIni } from '../codegen/CppExporter';

test('OLEDFramebuffer draws pixels, rects, bitmaps, and respects inversion', () => {
  const fb = new OLEDFramebuffer();
  assert.equal(fb.buffer.length, 128 * 64);

  fb.setPixel(10, 12, 1);
  assert.equal(fb.getPixel(10, 12), 1);
  assert.equal(fb.getPixel(11, 12), 0);

  fb.drawRect(3, 17, 122, 46, 1);
  assert.equal(fb.getPixel(3, 17), 1);
  assert.equal(fb.getPixel(124, 62), 1);
  assert.equal(fb.getPixel(4, 18), 0);

  fb.inverted = true;
  assert.equal(fb.getPixel(4, 18), 1);
  assert.equal(fb.getPixel(3, 17), 0);
});

test('ButtonDriver enforces 35ms lockout debounce, fast-tap preservation, active-LOW levels, and 800ms long press', () => {
  const drv = new ButtonDriver(35, 800);
  assert.equal(drv.getPinVoltageLevel('BTN4'), 'HIGH');

  // Press at t=100ms triggers immediately on leading edge and locks out chatter for 35ms
  drv.setRawState('BTN4', true, 100);
  assert.equal(drv.getPinVoltageLevel('BTN4'), 'LOW');
  const events1 = drv.update(100);
  assert.equal(events1.length, 1);
  assert.equal(events1[0].type, 'SHORT_PRESS');
  assert.equal(events1[0].gpio, 26);

  // Contact bounce inside 35ms lockout window does not release or re-trigger
  drv.setRawState('BTN4', false, 110);
  assert.equal(drv.update(120).length, 0);
  drv.setRawState('BTN4', true, 125);
  assert.equal(drv.update(140).length, 0);

  // Hold progress starts at 250ms and reaches 1 at 800ms
  assert.equal(drv.getHoldProgress('BTN4', 300), 0);
  assert.ok(drv.getHoldProgress('BTN4', 600) > 0.2);

  // At 900ms (held 800ms), LONG_PRESS fires once
  const events2 = drv.update(900);
  assert.equal(events2.length, 1);
  assert.equal(events2[0].type, 'LONG_PRESS');
  assert.equal(drv.update(1000).length, 0);

  // Release after hold
  drv.setRawState('BTN4', false, 1050);
  const events3 = drv.update(1050);
  assert.equal(events3.length, 1);
  assert.equal(events3[0].type, 'RELEASE');
  assert.equal(drv.getPinVoltageLevel('BTN4'), 'HIGH');

  // Fast synthetic tap (<35ms between press and release) still registers cleanly after lockout
  drv.setRawState('BTN1', true, 1200);
  drv.setRawState('BTN1', false, 1205);
  const fastTap = drv.update(1205);
  assert.equal(fastTap.length, 1);
  assert.equal(fastTap[0].type, 'SHORT_PRESS');
  assert.equal(fastTap[0].button, 'BTN1');
});

test('SnakeEngine prevents 180-deg reversal, queues rapid turns, eats food, and handles SOLID vs WRAP walls', () => {
  const snake = new SnakeEngine({
    wallMode: 'SOLID',
    speedMode: 'NORM',
    initialHighScore: 0,
    rng: () => 0.5,
  });

  // Initial direction is RIGHT; LEFT (180-deg) must be rejected
  assert.equal(snake.queueDirection('LEFT'), false);
  // Rapid UP then LEFT turns in one tick should both queue cleanly
  assert.equal(snake.queueDirection('UP'), true);
  assert.equal(snake.queueDirection('LEFT'), true);

  snake.step();
  assert.equal(snake.direction, 'UP');
  snake.step();
  assert.equal(snake.direction, 'LEFT');

  // Test eating food and speed ramp
  snake.reset();
  const initialHz = snake.getTickHz();
  for (let i = 0; i < 5; i++) {
    const head = snake.snake[0];
    snake.food = { x: head.x + 1, y: head.y };
    snake.step();
  }
  assert.equal(snake.score, 5);
  assert.equal(snake.highScore, 5);
  assert.ok(snake.getTickHz() > initialHz);

  // Test SOLID wall collision -> DYING -> GAME_OVER
  snake.reset();
  snake.snake[0] = { x: SNAKE_COLS - 1, y: 5 };
  snake.direction = 'RIGHT';
  snake.step();
  assert.equal(snake.phase, 'DYING');
  for (let i = 0; i < 8; i++) {
    snake.update(100);
  }
  assert.equal(snake.phase, 'GAME_OVER');

  // Test WRAP wall teleportation
  snake.setWallMode('WRAP');
  snake.reset();
  snake.snake[0] = { x: SNAKE_COLS - 1, y: SNAKE_ROWS - 1 };
  snake.direction = 'RIGHT';
  snake.step();
  assert.equal(snake.phase, 'PLAYING');
  assert.equal(snake.snake[0].x, 0);
});

test('MenuController FSM transitions from BOOT_SPLASH -> MAIN_MENU -> APP_SNAKE -> MAIN_MENU on long press', () => {
  const fsm = new MenuController({ skipBoot: false });
  assert.equal(fsm.state, 'BOOT_SPLASH');

  // Advance past 1800ms boot splash in 100ms ticks
  let now = 0;
  for (let i = 0; i < 19; i++) {
    now += 100;
    fsm.update(100, now);
  }
  assert.equal(fsm.state, 'MAIN_MENU');

  // Navigate carousel right then back left
  fsm.buttons.setRawState('BTN2', true, 2000);
  fsm.update(40, 2040);
  assert.equal(fsm.selectedAppIndex, 1);
  fsm.buttons.setRawState('BTN2', false, 2060);
  fsm.update(40, 2100);

  fsm.buttons.setRawState('BTN1', true, 2120);
  fsm.update(40, 2160);
  assert.equal(fsm.selectedAppIndex, 0);
  fsm.buttons.setRawState('BTN1', false, 2180);
  fsm.update(40, 2220);

  // Launch SNAKE with BTN3 (OK)
  fsm.buttons.setRawState('BTN3', true, 2240);
  fsm.update(40, 2280);
  assert.equal(fsm.state, 'APP_SNAKE');
  fsm.buttons.setRawState('BTN3', false, 2300);
  fsm.update(40, 2340);

  // Hold BTN4 for 800ms to return to MAIN_MENU
  fsm.buttons.setRawState('BTN4', true, 2400);
  fsm.update(40, 2440);
  assert.equal(fsm.state, 'APP_SNAKE');
  fsm.update(50, 3250);
  assert.equal(fsm.state, 'MAIN_MENU');
});

test('CppExporter generates valid Arduino/PlatformIO code with pin definitions and PROGMEM arrays', () => {
  const cpp = generateMainCpp();
  const ini = generatePlatformIoIni();

  assert.ok(cpp.includes('#define OLED_SDA_PIN   21'));
  assert.ok(cpp.includes('#define OLED_SCL_PIN   22'));
  assert.ok(cpp.includes('#define BTN_LEFT       32'));
  assert.ok(cpp.includes('#define BTN_RIGHT      33'));
  assert.ok(cpp.includes('#define BTN_UP         25'));
  assert.ok(cpp.includes('#define BTN_DOWN       26'));
  assert.ok(cpp.includes('#define BUZZER_PIN     27'));
  assert.ok(cpp.includes('icon_snake_24x24[] PROGMEM'));
  assert.ok(ini.includes('adafruit/Adafruit SSD1306'));
});
