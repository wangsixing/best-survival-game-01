// Crafting and building in Emberwood: campfires, shelters, torches, meals.
// One clear job: turn gathered resources into things that keep you alive.

import { RECIPES, FIRE } from './config.js';
import { hasItems, takeItems } from './player.js';
import { nearestFire, addMessage } from './world.js';
import { distance } from './random.js';

export const BUILD_KEYS = { campfire: '1', shelter: '2', torch: '3', meal: '4' };

/** Human-readable cost, e.g. "5 wood + 3 stone". */
export function recipeCostText(recipe) {
  return Object.entries(recipe)
    .filter(([item]) => item !== 'name' && item !== 'key')
    .map(([item, count]) => `${count} ${item}`)
    .join(' + ');
}

export function canAfford(player, recipeName) {
  const recipe = RECIPES[recipeName];
  const cost = {};
  for (const [item, count] of Object.entries(recipe)) {
    if (item !== 'name' && item !== 'key') cost[item] = count;
  }
  return hasItems(player, cost);
}

function payFor(player, recipeName) {
  const recipe = RECIPES[recipeName];
  const cost = {};
  for (const [item, count] of Object.entries(recipe)) {
    if (item !== 'name' && item !== 'key') cost[item] = count;
  }
  takeItems(player, cost);
}

/** Place a campfire at the mouse position (must be near the player). Returns true on success. */
export function buildCampfire(player, world, x, y, floats, sfx) {
  if (!canAfford(player, 'campfire')) {
    addMessage(world, 'Need 5 wood + 3 stone for a campfire.');
    sfx('denied');
    return false;
  }
  if (distance(player.x, player.y, x, y) > 190) {
    addMessage(world, 'Too far — build close to where you stand.');
    sfx('denied');
    return false;
  }
  payFor(player, 'campfire');
  world.fires.push({ x, y, fuel: FIRE.fuelSeconds, flicker: Math.random() });
  world.stats.built += 1;
  floats.push({ x, y: y - 30, text: 'Campfire built! Warmth + light', life: 1.6, color: '#ffb347' });
  addMessage(world, 'Campfire lit — press G near it to feed it wood.');
  sfx('build');
  return true;
}

export function buildShelter(player, world, x, y, floats, sfx) {
  if (!canAfford(player, 'shelter')) {
    addMessage(world, 'Need 8 wood + 2 stone for a lean-to shelter.');
    sfx('denied');
    return false;
  }
  if (distance(player.x, player.y, x, y) > 190) {
    addMessage(world, 'Too far — build close to where you stand.');
    sfx('denied');
    return false;
  }
  payFor(player, 'shelter');
  world.shelters.push({ x, y });
  world.stats.built += 1;
  floats.push({ x, y: y - 40, text: 'Shelter built! Warmth + safety', life: 1.6, color: '#a8d88a' });
  addMessage(world, 'Lean-to raised — rest near it at night to stay warm.');
  sfx('build');
  return true;
}

/** Light a pine torch from the pouch: a bright personal light for 60 seconds. */
export function lightTorch(player, world, floats, sfx) {
  if (player.torchLit) {
    addMessage(world, 'Your torch is already burning.');
    return false;
  }
  if (!canAfford(player, 'torch')) {
    addMessage(world, 'Need 2 wood + 1 pine herb for a torch.');
    sfx('denied');
    return false;
  }
  payFor(player, 'torch');
  player.torchLit = true;
  player.torchTime = 60;
  floats.push({ x: player.x, y: player.y - 34, text: 'Torch lit — 60s of light', life: 1.4, color: '#ffd27a' });
  sfx('craft');
  return true;
}

/** Cook a meal — needs a lit campfire nearby and meat + berries (or mushrooms). */
export function cookMeal(player, world, floats, sfx) {
  const near = nearestFire(world, player.x, player.y);
  if (!near || near.distance > 190) {
    addMessage(world, 'Cooking needs a lit campfire nearby.');
    sfx('denied');
    return false;
  }
  const hasMeat = (player.inv.meat || 0) >= 1;
  const hasBerries = (player.inv.berry || 0) >= 2;
  const hasMushrooms = (player.inv.mushroom || 0) >= 2;
  if (!hasMeat && !hasMushrooms) {
    addMessage(world, 'Need 1 meat or 2 mushrooms + 2 berries to cook.');
    sfx('denied');
    return false;
  }
  if (!hasBerries) {
    addMessage(world, 'Need 2 berries to cook a meal.');
    sfx('denied');
    return false;
  }
  if (hasMeat) player.inv.meat -= 1;
  else player.inv.mushroom -= 2;
  player.inv.berry -= 2;
  player.inv.meal = (player.inv.meal || 0) + 1;
  world.stats.mealsCooked += 1;
  floats.push({ x: player.x, y: player.y - 34, text: 'Cooked meal! Press F to eat', life: 1.6, color: '#f2d16b' });
  sfx('craft');
  return true;
}

/** Feed a nearby campfire one wood to keep it burning longer. */
export function feedFire(player, world, floats, sfx) {
  const near = nearestFire(world, player.x, player.y);
  if (!near || near.distance > 130) return false;
  if ((player.inv.wood || 0) < 1) {
    addMessage(world, 'No wood left to feed the fire.');
    sfx('denied');
    return false;
  }
  player.inv.wood -= 1;
  near.fire.fuel = Math.min(180, near.fire.fuel + FIRE.feedWoodSeconds);
  floats.push({ x: near.fire.x, y: near.fire.y - 34, text: 'Fire fed +45s', life: 1.2, color: '#ffb347' });
  sfx('chop');
  return true;
}
