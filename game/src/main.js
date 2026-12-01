// Emberwood: Survive the Long Night — boot, game loop and screen flow.
// One clear job: own the game state, run each frame, and wire input to the rules.

import { VIEW, SEED_DEFAULT } from './config.js';
import { makeRng } from './random.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld, updateMessages, isNight, nearestFire } from './world.js';
import { createPlayer, updatePlayer, swingAxe, gatherNear, eatBerry, eatMeal } from './player.js';
import { createWolves, spawnWolfPack, updateWolves, nearestWolf } from './wolves.js';
import { buildCampfire, buildShelter, lightTorch, cookMeal, feedFire } from './crafting.js';
import { createCamera, drawGame } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : SEED_DEFAULT;

const input = createInput(canvas);
const audio = createAudio();
const camera = createCamera();
const rng = makeRng(seed + 99);

let game;
if (shotName) {
  // Screenshot mode: stage a deterministic scene and render one frame.
  game = stageShot(shotName, seed);
  game.camera = camera;
  game.bestDays = 3;
  resizeCanvasForShot();
  camera.follow(game.player.x, game.player.y);
  drawGame(ctx, canvas, game);
  document.title = `Emberwood — shot ${shotName}`;
} else {
  game = newGame(seed);
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  requestAnimationFrame(frame);
}

function newGame(gameSeed) {
  const world = createWorld(gameSeed);
  const player = createPlayer(world);
  return {
    world,
    player,
    wolves: createWolves(),
    particles: [],
    floats: [],
    screen: 'title',
    time: 0,
    bestDays: readBestDays(),
    camera,
    nightSpawned: false,
    lastDay: 1,
  };
}

function readBestDays() {
  try {
    return Number.parseInt(window.localStorage.getItem('emberwood-best-days') || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestDays(days) {
  try {
    window.localStorage.setItem('emberwood-best-days', String(days));
  } catch {
    // Storage may be unavailable; the run still counts.
  }
}

function resizeCanvas() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  camera.resize(width, height);
}

function resizeCanvasForShot() {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  camera.resize(VIEW.width, VIEW.height);
}

let lastNow = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  game.time += dt;
  step(dt);
  camera.follow(game.player.x, game.player.y);
  drawGame(ctx, canvas, game);
  updateParticles(dt);
  input.endFrame();
  requestAnimationFrame(frame);
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 160 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floats) f.life -= dt;
  game.floats = game.floats.filter((f) => f.life > 0);
}

function step(dt) {
  const { world, player } = game;
  if (game.screen === 'title') {
    // The forest idles behind the title: slow morning drift.
    world.time += dt * 0.25;
    if (input.anyKey || input.consumeClick()) {
      audio.ensure();
      game.screen = 'play';
      world.messages.push({ text: 'Gather wood and stone — build a campfire before dark!', life: 6 });
    }
    return;
  }
  if (game.screen === 'paused') {
    if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) game.screen = 'play';
    return;
  }
  if (game.screen === 'over') {
    if (input.wasPressed('r') || input.wasPressed('R') || input.consumeClick()) {
      game = newGame((seed + Math.floor(Math.random() * 100000)) | 0);
      game.camera = camera;
    }
    return;
  }

  // --- playing ---
  audio.ensure();
  if (input.wasPressed('p') || input.wasPressed('P') || input.wasPressed('Escape')) {
    game.screen = 'paused';
    return;
  }
  if (input.wasPressed('m') || input.wasPressed('M')) {
    const muted = audio.toggleMute();
    world.messages.push({ text: muted ? 'Sound muted.' : 'Sound on.', life: 2 });
  }

  const transition = updateWorld(world, dt, rng);
  if (transition === 'dawn') {
    audio.play('dawn');
    world.messages.push({ text: `Dawn of day ${world.day} — you survived the night!`, life: 5 });
    game.nightSpawned = false;
    if (world.day > game.bestDays) {
      game.bestDays = world.day;
      saveBestDays(world.day);
    }
  } else if (transition === 'night') {
    audio.play('night');
    world.messages.push({ text: 'Night falls — the grey wolves are hunting.', life: 5 });
  }
  updateMessages(world, dt);

  // Spawn the night's wolves once, at dusk.
  if (isNight(world) && !game.nightSpawned) {
    game.nightSpawned = true;
    const count = spawnWolfPack(game.wolves, player, world.day, rng);
    world.messages.push({ text: `${count} ${count === 1 ? 'wolf' : 'wolves'} slip out of the treeline…`, life: 5 });
  }

  updatePlayer(player, world, input, dt, camera);
  updateWolves(game.wolves, player, world, dt, game.floats, game.particles, (name) => audio.play(name));

  // Mouse: click swings the axe (chop, mine, fight).
  if (input.consumeClick()) {
    audio.ensure();
    swingAxe(player, world, game.wolves, game.particles, game.floats, (name) => audio.play(name));
  }
  // E gathers berries, mushrooms and herbs.
  if (input.wasPressed('e') || input.wasPressed('E')) {
    const got = gatherNear(player, world, game.floats, (name) => audio.play(name));
    if (got === 'none') world.messages.push({ text: 'Nothing to gather within reach — look for berries, mushrooms and herbs.', life: 3 });
  }
  // Build / craft keys. Building aims at the mouse position.
  if (input.wasPressed('1')) {
    const target = camera.screenToWorld(input.mouseX, input.mouseY);
    buildCampfire(player, world, target.x, target.y, game.floats, (name) => audio.play(name));
  }
  if (input.wasPressed('2')) {
    const target = camera.screenToWorld(input.mouseX, input.mouseY);
    buildShelter(player, world, target.x, target.y, game.floats, (name) => audio.play(name));
  }
  if (input.wasPressed('3')) lightTorch(player, world, game.floats, (name) => audio.play(name));
  if (input.wasPressed('4')) cookMeal(player, world, game.floats, (name) => audio.play(name));
  if (input.wasPressed('q') || input.wasPressed('Q')) {
    if (!eatBerry(player, world, game.floats, (name) => audio.play(name))) {
      world.messages.push({ text: 'No berries to eat — gather some first (E).', life: 3 });
    }
  }
  if (input.wasPressed('f') || input.wasPressed('F')) {
    if (!eatMeal(player, world, game.floats, (name) => audio.play(name))) {
      world.messages.push({ text: 'No cooked meal — cook one at a campfire (4).', life: 3 });
    }
  }
  if (input.wasPressed('g') || input.wasPressed('G')) {
    feedFire(player, world, game.floats, (name) => audio.play(name));
  }

  // Fire crackle follows the nearest fire.
  const near = nearestFire(world, player.x, player.y);
  audio.setFireDistance(near ? near.distance : 9999);

  // A wolf that gets close growls a warning even before it attacks.
  const close = nearestWolf(game.wolves, player.x, player.y);
  if (close && close.distance < 260 && isNight(world) && Math.random() < dt * 0.25) audio.play('growl');

  if (player.dead) {
    game.screen = 'over';
    audio.play('gameover');
    if (world.day > game.bestDays) {
      game.bestDays = world.day;
      saveBestDays(world.day);
    }
  }
}

// Expose a tiny debug handle for play-testing (read-only state snapshot).
window.__emberwood = {
  state: () => ({
    screen: game.screen,
    day: game.world.day,
    time: game.world.time,
    player: {
      x: Math.round(game.player.x),
      y: Math.round(game.player.y),
      health: Math.round(game.player.health),
      hunger: Math.round(game.player.hunger),
      warmth: Math.round(game.player.warmth),
      inv: { ...game.player.inv },
      dead: game.player.dead,
    },
    wolves: game.wolves.length,
    fires: game.world.fires.length,
    shelters: game.world.shelters.length,
    stats: { ...game.world.stats },
  }),
};
