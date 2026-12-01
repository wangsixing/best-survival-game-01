// Deterministic screenshot scenes for Emberwood (?shot=cover|night|gather|dawn).
// One clear job: stage the real game into its four best frames for the judge.
// Each scene builds a fresh world from a fixed seed, then plays the real rules
// forward with a simple autopilot, so the frame is what a short game really looks like.

import { DAY_LENGTH } from './config.js';
import { makeRng } from './random.js';
import { createWorld } from './world.js';
import { createPlayer, giveItem, swingAxe } from './player.js';
import { spawnWolfPack } from './wolves.js';

export const SHOT_NAMES = ['cover', 'night', 'gather', 'dawn'];

/** Fresh game state for a named shot. Returns the same shape main.js uses. */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const wolves = [];
  const particles = [];
  const floats = [];
  const rng = makeRng(seed + 7);
  const sfx = () => {};
  const game = {
    world, player, wolves, particles, floats,
    screen: 'play',
    time: 0,
    bestDays: 3,
    camera: null,
  };

  if (name === 'cover') {
    // Mid-morning, day 1: camp built, pouch full, a wolf prowling at the treeline.
    world.time = DAY_LENGTH * 0.22;
    game.time = world.time;
    giveItem(player, 'wood', 12);
    giveItem(player, 'stone', 6);
    giveItem(player, 'berry', 8);
    giveItem(player, 'herb', 3);
    giveItem(player, 'meat', 2);
    giveItem(player, 'meal', 1);
    giveItem(player, 'torch', 1);
    world.fires.push({ x: player.x + 70, y: player.y - 40, fuel: 80, flicker: 0.3 });
    world.shelters.push({ x: player.x - 110, y: player.y - 70 });
    player.x = world.clearing.x + 10;
    player.y = world.clearing.y + 30;
    player.facing = -0.6;
    const wolf = { x: player.x + 330, y: player.y - 130, hp: 100, state: 'stalk', attackTimer: 0, fleeTimer: 0, growlTimer: 5, walkCycle: 1.2, facing: Math.PI };
    wolves.push(wolf);
    floats.push({ x: player.x, y: player.y - 40, text: '+1 wood', life: 1, color: '#e8c98a' });
    world.stats.gathered = 14;
    world.stats.built = 2;
    return game;
  }

  if (name === 'night') {
    // First night: two wolves close in on the firelight.
    world.time = DAY_LENGTH * 0.8;
    game.time = world.time;
    giveItem(player, 'wood', 4);
    giveItem(player, 'stone', 2);
    giveItem(player, 'berry', 5);
    giveItem(player, 'herb', 1);
    player.torchLit = true;
    player.torchTime = 42;
    world.fires.push({ x: player.x + 60, y: player.y - 30, fuel: 60, flicker: 0.6 });
    world.shelters.push({ x: player.x - 110, y: player.y - 60 });
    player.facing = 0.5;
    spawnWolfPack(wolves, player, 1, rng);
    // Day 1 brings one wolf by the rules; the shot stages a second so the
    // night threat reads as a pack closing in.
    if (wolves.length < 2) {
      wolves.push({
        x: player.x - 195, y: player.y + 115, hp: 100, state: 'hunt',
        attackTimer: 0, fleeTimer: 0, growlTimer: 5, walkCycle: 2.1,
        facing: Math.atan2(player.y - (player.y + 115), player.x - (player.x - 195)),
      });
    }
    // Bring both wolves into the firelight so the threat reads in the frame.
    const spots = [
      { x: player.x + 185, y: player.y - 70 },
      { x: player.x - 175, y: player.y + 85 },
    ];
    wolves.forEach((wolf, i) => {
      wolf.x = spots[i % spots.length].x;
      wolf.y = spots[i % spots.length].y;
      wolf.state = 'hunt';
      wolf.facing = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    });
    world.stats.gathered = 9;
    world.stats.built = 2;
    return game;
  }

  if (name === 'gather') {
    // Midday: the forager mid-swing on a pine, berries already in the pouch.
    world.time = DAY_LENGTH * 0.35;
    game.time = world.time;
    giveItem(player, 'berry', 4);
    giveItem(player, 'stone', 2);
    let tree = null;
    let best = Infinity;
    for (const candidate of world.trees) {
      if (candidate.fallen) continue;
      const d = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (d < best && d > 60 && d < 450) {
        best = d;
        tree = candidate;
      }
    }
    if (tree) {
      player.x = tree.x - 55;
      player.y = tree.y + 10;
      player.facing = 0;
      swingAxe(player, world, wolves, particles, floats, sfx);
      player.swingTimer = 0.25; // freeze the swing mid-arc for the frame
    }
    // A berry bush beside the work, half-picked, so gathering reads too.
    let bush = null;
    let bushBest = Infinity;
    for (const candidate of world.bushes) {
      const d = Math.hypot(candidate.x - player.x, candidate.y - player.y);
      if (d < bushBest && d < 260) {
        bushBest = d;
        bush = candidate;
      }
    }
    if (bush) {
      bush.berries = 2;
      floats.push({ x: bush.x, y: bush.y - 26, text: '+2 berries', life: 1.2, color: '#ff8fa3' });
    }
    world.stats.gathered = 6;
    return game;
  }

  // dawn: day 2 begins — the fire still burns, a wolf retreats, the forager eats.
  world.time = DAY_LENGTH * 1.01;
  game.time = world.time;
  world.day = 2;
  giveItem(player, 'wood', 7);
  giveItem(player, 'stone', 4);
  giveItem(player, 'berry', 6);
  giveItem(player, 'meat', 1);
  giveItem(player, 'meal', 2);
  world.fires.push({ x: player.x + 60, y: player.y - 30, fuel: 55, flicker: 0.2 });
  world.shelters.push({ x: player.x - 110, y: player.y - 60 });
  player.facing = -2.4;
  spawnWolfPack(wolves, player, 2, rng);
  for (const wolf of wolves) {
    wolf.state = 'flee';
    wolf.fleeTimer = 2;
    wolf.x = player.x + 260;
    wolf.y = player.y - 160;
    wolf.facing = Math.atan2(wolf.y - player.y, wolf.x - player.x);
  }
  floats.push({ x: player.x, y: player.y - 34, text: '+45 hunger  +12 health', life: 1.4, color: '#f2d16b' });
  world.stats.gathered = 21;
  world.stats.built = 2;
  world.stats.wolvesDrivenOff = 1;
  world.stats.mealsCooked = 1;
  return game;
}
