// Emberwood world: generation, day/night, weather, resources and buildings.
// One clear job: the living forest the player survives in.

import { WORLD, DAY_LENGTH, DAY_FRACTION, DAWN_FRACTION, DUSK_FRACTION, FIRE } from './config.js';
import { makeRng, range, rangeInt, pick, clamp, smooth, distance } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_MUSHROOM = 'mushroom';
export const KIND_HERB = 'herb';

const TREE_SHADES = ['#2d6b34', '#357a3a', '#265c2e', '#3d8a42'];
const GRASS_SHADES = ['#4d7a35', '#557f38', '#466e30', '#5d8a3c'];

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    time: 0,
    day: 1,
    rain: 0,
    rainTarget: 0,
    fog: 0,
    trees: [],
    rocks: [],
    bushes: [],
    mushrooms: [],
    herbs: [],
    flowers: [],
    grass: [],
    fires: [],
    shelters: [],
    pond: { x: WORLD.width * 0.68, y: WORLD.height * 0.3, rx: 230, ry: 150 },
    clearing: { x: WORLD.width / 2, y: WORLD.height / 2, r: 170 },
    messages: [],
    stats: { gathered: 0, built: 0, wolvesDrivenOff: 0, treesFelled: 0, mealsCooked: 0 },
  };

  const clearOf = (x, y, margin) => {
    if (distance(x, y, world.clearing.x, world.clearing.y) < world.clearing.r + margin) return false;
    const px = (x - world.pond.x) / (world.pond.rx + margin);
    const py = (y - world.pond.y) / (world.pond.ry + margin);
    if (px * px + py * py < 1) return false;
    return true;
  };
  const scatter = (x, y) => {
    if (x < 50 || y < 50 || x > WORLD.width - 50 || y > WORLD.height - 50) return false;
    return clearOf(x, y, 26);
  };

  for (let i = 0; i < WORLD.treeCount; i += 1) {
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    if (!scatter(x, y)) continue;
    world.trees.push({
      kind: KIND_TREE, x, y,
      size: range(rng, 0.8, 1.35),
      shade: pick(rng, TREE_SHADES),
      hitsLeft: 3,
      fallen: false,
      sway: range(rng, 0, Math.PI * 2),
    });
  }
  for (let i = 0; i < WORLD.rockCount; i += 1) {
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    if (!scatter(x, y)) continue;
    world.rocks.push({
      kind: KIND_ROCK, x, y,
      size: range(rng, 0.7, 1.5),
      hitsLeft: 4,
      depleted: false,
    });
  }
  for (let i = 0; i < WORLD.bushCount; i += 1) {
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (!scatter(x, y)) continue;
    world.bushes.push({
      kind: KIND_BUSH, x, y,
      berries: rangeInt(rng, 2, 4),
      regrow: 0,
    });
  }
  for (let i = 0; i < WORLD.mushroomCount; i += 1) {
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (!scatter(x, y)) continue;
    world.mushrooms.push({ kind: KIND_MUSHROOM, x, y, taken: false });
  }
  for (let i = 0; i < WORLD.herbCount; i += 1) {
    const x = range(rng, 60, WORLD.width - 60);
    const y = range(rng, 60, WORLD.height - 60);
    if (!scatter(x, y)) continue;
    world.herbs.push({ kind: KIND_HERB, x, y, taken: false });
  }
  for (let i = 0; i < WORLD.flowerCount; i += 1) {
    world.flowers.push({
      x: range(rng, 30, WORLD.width - 30),
      y: range(rng, 30, WORLD.height - 30),
      color: pick(rng, ['#e8a0b4', '#f2d16b', '#c9a7e8', '#f5f0e6']),
    });
  }
  for (let i = 0; i < WORLD.grassTuftCount; i += 1) {
    world.grass.push({
      x: range(rng, 20, WORLD.width - 20),
      y: range(rng, 20, WORLD.height - 20),
      shade: pick(rng, GRASS_SHADES),
      lean: range(rng, -0.4, 0.4),
    });
  }
  return world;
}

/** Fraction of the current cycle that has passed, 0..1. */
export function cycleFraction(world) {
  return (world.time % DAY_LENGTH) / DAY_LENGTH;
}

/** 0 = deep night, 1 = full day. Smooth dawn/dusk ramps. */
export function daylight(world) {
  const f = cycleFraction(world);
  if (f < DAWN_FRACTION) return smooth(f / DAWN_FRACTION) * 0.9 + 0.1;
  if (f < DAY_FRACTION - DUSK_FRACTION) return 1;
  if (f < DAY_FRACTION) return 1 - smooth((f - (DAY_FRACTION - DUSK_FRACTION)) / DUSK_FRACTION) * 0.9;
  return 0.1;
}

export function isNight(world) {
  return cycleFraction(world) >= DAY_FRACTION;
}

export function timeLabel(world) {
  const f = cycleFraction(world);
  if (f < DAWN_FRACTION) return 'Dawn';
  if (f < 0.28) return 'Morning';
  if (f < 0.5) return 'Midday';
  if (f < DAY_FRACTION - DUSK_FRACTION) return 'Afternoon';
  if (f < DAY_FRACTION) return 'Dusk';
  if (f < 0.86) return 'Night';
  return 'Deep Night';
}

/** Advance the clock, weather and regrowth. Returns 'dawn' | 'night' | null on transitions. */
export function updateWorld(world, dt, rng) {
  const beforeNight = isNight(world);
  const beforeDay = world.day;
  world.time += dt;
  world.day = Math.floor(world.time / DAY_LENGTH) + 1;
  // Weather: rain comes and goes in slow fronts, more likely from day 2.
  if (rng() < dt * 0.02) {
    world.rainTarget = world.day >= 2 && rng() < 0.55 ? range(rng, 0.35, 0.8) : 0;
  }
  world.rain += (world.rainTarget - world.rain) * Math.min(1, dt * 0.25);
  const f = cycleFraction(world);
  const fogTarget = f < DAWN_FRACTION + 0.06 ? 0.5 : 0;
  world.fog += (fogTarget - world.fog) * Math.min(1, dt * 0.2);
  // Berry bushes regrow one berry every ~25 s.
  for (const bush of world.bushes) {
    if (bush.berries < 4) {
      bush.regrow += dt;
      if (bush.regrow > 25) {
        bush.berries += 1;
        bush.regrow = 0;
      }
    }
  }
  // Campfires burn down; a spent fire leaves cold stones.
  for (const fire of world.fires) {
    fire.fuel -= dt;
    fire.flicker = rng();
  }
  world.fires = world.fires.filter((fire) => fire.fuel > 0);
  if (world.day !== beforeDay) return 'dawn';
  if (!beforeNight && isNight(world)) return 'night';
  return null;
}

/** Nearest lit fire to a point, or null. */
export function nearestFire(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const fire of world.fires) {
    const d = distance(x, y, fire.x, fire.y);
    if (d < bestDist) {
      bestDist = d;
      best = fire;
    }
  }
  return best === null ? null : { fire: best, distance: bestDist };
}

export function nearestShelter(world, x, y) {
  let bestDist = Infinity;
  for (const shelter of world.shelters) {
    bestDist = Math.min(bestDist, distance(x, y, shelter.x, shelter.y));
  }
  return bestDist;
}

/** Warmth gained per second from the nearest fire / shelter. */
export function warmthFromCamp(world, x, y) {
  const near = nearestFire(world, x, y);
  let warmth = 0;
  if (near && near.distance < FIRE.lightRadius) warmth += 14 * (1 - near.distance / FIRE.lightRadius);
  if (nearestShelter(world, x, y) < 120) warmth += 6;
  return warmth;
}

export function addMessage(world, text) {
  world.messages.unshift({ text, life: 5 });
  if (world.messages.length > 4) world.messages.pop();
}

export function updateMessages(world, dt) {
  for (const message of world.messages) message.life -= dt;
  world.messages = world.messages.filter((message) => message.life > 0);
}

/** Collision: trees and rocks are solid circles; fires and shelters block lightly. */
export function collidesWithWorld(world, x, y, radius) {
  for (const tree of world.trees) {
    if (!tree.fallen && distance(x, y, tree.x, tree.y) < 14 * tree.size + radius) return true;
  }
  for (const rock of world.rocks) {
    if (!rock.depleted && distance(x, y, rock.x, rock.y) < 20 * rock.size + radius) return true;
  }
  for (const fire of world.fires) {
    if (distance(x, y, fire.x, fire.y) < 22 + radius) return true;
  }
  for (const shelter of world.shelters) {
    if (distance(x, y, shelter.x, shelter.y) < 46 + radius * 0.4) return true;
  }
  const px = (x - world.pond.x) / world.pond.rx;
  const py = (y - world.pond.y) / world.pond.ry;
  if (px * px + py * py < 0.92) return true; // the pond is too deep to wade
  return false;
}

export function clampToWorld(x, y, margin) {
  return {
    x: clamp(x, margin, WORLD.width - margin),
    y: clamp(y, margin, WORLD.height - margin),
  };
}
