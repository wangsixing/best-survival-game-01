// The forager: movement, survival stats, gathering swings and eating.
// One clear job: everything about the player character.

import { PLAYER, WORLD, WOLF } from './config.js';
import { clamp, distance, angleTo } from './random.js';
import { collidesWithWorld, clampToWorld, nearestFire, warmthFromCamp, isNight, addMessage } from './world.js';

export function createPlayer(world) {
  return {
    x: world.clearing.x,
    y: world.clearing.y + 60,
    facing: -Math.PI / 2,
    moving: false,
    sprinting: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    stamina: PLAYER.maxStamina,
    torchTime: 0,
    torchLit: false,
    swingTimer: 0,
    swingAngle: 0,
    hurtTimer: 0,
    dead: false,
    inv: { wood: 0, stone: 0, berry: 0, herb: 0, meat: 0, meal: 0, torch: 0 },
    walkCycle: 0,
  };
}

export function inventoryCount(player) {
  return Object.values(player.inv).reduce((sum, n) => sum + n, 0);
}

export function giveItem(player, item, count) {
  player.inv[item] = (player.inv[item] || 0) + count;
}

export function hasItems(player, cost) {
  for (const [item, count] of Object.entries(cost)) {
    if ((player.inv[item] || 0) < count) return false;
  }
  return true;
}

export function takeItems(player, cost) {
  for (const [item, count] of Object.entries(cost)) {
    player.inv[item] -= count;
  }
}

/** Move the player, drain hunger/warmth, regen or take damage. */
export function updatePlayer(player, world, input, dt, camera) {
  if (player.dead) return;
  const move = input.moveVector();
  player.moving = move.x !== 0 || move.y !== 0;
  const wantSprint = (input.isDown('Shift') || input.isDown('shift')) && player.moving && player.stamina > 1;
  player.sprinting = wantSprint;
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (player.moving) {
    const nextX = player.x + move.x * speed * dt;
    const nextY = player.y + move.y * speed * dt;
    const clamped = clampToWorld(nextX, nextY, 24);
    if (!collidesWithWorld(world, clamped.x, player.y, PLAYER.radius)) player.x = clamped.x;
    if (!collidesWithWorld(world, player.x, clamped.y, PLAYER.radius)) player.y = clamped.y;
    player.facing = Math.atan2(move.y, move.x);
    player.walkCycle += dt * (wantSprint ? 13 : 9);
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintStaminaDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.maxStamina, player.stamina + PLAYER.staminaRegen * dt);
  }
  if (!wantSprint && player.stamina < PLAYER.maxStamina) {
    player.stamina = Math.min(PLAYER.maxStamina, player.stamina + PLAYER.staminaRegen * dt * 0.5);
  }

  // Aim follows the mouse so the axe swings where the player looks.
  const worldMouse = camera.screenToWorld(input.mouseX, input.mouseY);
  if (distance(player.x, player.y, worldMouse.x, worldMouse.y) > 30) {
    player.facing = angleTo(player.x, player.y, worldMouse.x, worldMouse.y);
  }

  if (player.swingTimer > 0) player.swingTimer -= dt;
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
  if (player.torchLit) {
    player.torchTime -= dt;
    if (player.torchTime <= 0) {
      player.torchLit = false;
      addMessage(world, 'Your torch burns out.');
    }
  }

  // Hunger always falls; warmth falls at night and in rain, returns by the fire.
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrainPerSecond * dt);
  let warmthDelta = warmthFromCamp(world, player.x, player.y);
  if (isNight(world)) warmthDelta -= PLAYER.warmthDrainNight;
  if (world.rain > 0.3) warmthDelta -= PLAYER.warmthDrainRain * world.rain;
  if (warmthDelta >= 0 && nearestFire(world, player.x, player.y)?.distance < 200) {
    warmthDelta += PLAYER.warmthRestoreFire * 0.4;
  }
  player.warmth = clamp(player.warmth + warmthDelta * dt, 0, PLAYER.maxWarmth);

  // Starving or freezing hurts; warm and fed by a fire, the forager recovers.
  const nearFire = nearestFire(world, player.x, player.y);
  if (player.hunger <= 0) player.health -= PLAYER.starveDamagePerSecond * dt;
  if (player.warmth <= 0) player.health -= PLAYER.freezeDamagePerSecond * dt;
  if (player.hunger > 50 && player.warmth > 50 && nearFire && nearFire.distance < 200) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.healthRegenPerSecond * dt);
  }
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
  }
}

export function hurtPlayer(player, world, amount) {
  if (player.dead || player.hurtTimer > 0) return;
  player.health = Math.max(0, player.health - amount);
  player.hurtTimer = 0.6;
  if (player.health <= 0) player.dead = true;
}

/** Swing the axe: chop trees, crack rocks, drive off wolves. Returns what happened. */
export function swingAxe(player, world, wolves, particles, floats, sfx) {
  if (player.swingTimer > 0 || player.dead) return 'none';
  player.swingTimer = PLAYER.swingCooldown;
  player.swingAngle = player.facing;
  const hitX = player.x + Math.cos(player.facing) * 52;
  const hitY = player.y + Math.sin(player.facing) * 52;
  let result = 'swing';

  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    const d = distance(hitX, hitY, wolf.x, wolf.y);
    const facingDiff = Math.abs(((Math.atan2(wolf.y - player.y, wolf.x - player.x) - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (d < PLAYER.swingRange && facingDiff < PLAYER.swingArc) {
      wolf.hp -= PLAYER.axeDamageWolf;
      wolf.fleeTimer = 1.2;
      wolf.x += Math.cos(player.facing) * 26;
      wolf.y += Math.sin(player.facing) * 26;
      spawnBurst(particles, wolf.x, wolf.y, '#c0392b', 10);
      floats.push({ x: wolf.x, y: wolf.y - 20, text: `-${PLAYER.axeDamageWolf}`, life: 0.9, color: '#ff6b5e' });
      sfx('chop');
      if (wolf.hp <= 0) {
        giveItem(player, 'meat', WOLF.dropMeat);
        world.stats.wolvesDrivenOff += 1;
        floats.push({ x: wolf.x, y: wolf.y - 40, text: `+${WOLF.dropMeat} meat`, life: 1.4, color: '#f2d16b' });
        sfx('wolfDie');
        result = 'wolfKill';
      } else {
        result = 'wolfHit';
      }
      return result;
    }
  }

  for (const tree of world.trees) {
    if (tree.fallen) continue;
    const d = distance(hitX, hitY, tree.x, tree.y);
    if (d < PLAYER.swingRange + 8) {
      tree.hitsLeft -= 1;
      giveItem(player, 'wood', PLAYER.chopWoodPerHit);
      world.stats.gathered += 1;
      spawnBurst(particles, tree.x, tree.y - 20, '#8a6b3f', 8);
      floats.push({ x: tree.x, y: tree.y - 44, text: '+1 wood', life: 1, color: '#e8c98a' });
      sfx('chop');
      if (tree.hitsLeft <= 0) {
        tree.fallen = true;
        giveItem(player, 'wood', 2);
        world.stats.treesFelled += 1;
        floats.push({ x: tree.x, y: tree.y - 64, text: '+2 wood — tree felled!', life: 1.5, color: '#e8c98a' });
        sfx('treeFall');
      }
      return 'chop';
    }
  }
  for (const rock of world.rocks) {
    if (rock.depleted) continue;
    const d = distance(hitX, hitY, rock.x, rock.y);
    if (d < PLAYER.swingRange + 8) {
      rock.hitsLeft -= 1;
      giveItem(player, 'stone', 1);
      world.stats.gathered += 1;
      spawnBurst(particles, rock.x, rock.y - 10, '#9aa3ab', 8);
      floats.push({ x: rock.x, y: rock.y - 30, text: '+1 stone', life: 1, color: '#cfd6db' });
      sfx('rock');
      if (rock.hitsLeft <= 0) rock.depleted = true;
      return 'mine';
    }
  }
  return result;
}

/** Pick up the nearest berries, mushrooms or herbs within reach. */
export function gatherNear(player, world, floats, sfx) {
  if (player.dead) return 'none';
  let best = null;
  let bestDist = PLAYER.gatherRange;
  let bestKind = '';
  const consider = (x, y, kind, available) => {
    if (!available) return;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = { x, y };
      bestKind = kind;
    }
  };
  for (const bush of world.bushes) consider(bush.x, bush.y, 'berry', bush.berries > 0);
  for (const mushroom of world.mushrooms) consider(mushroom.x, mushroom.y, 'mushroom', !mushroom.taken);
  for (const herb of world.herbs) consider(herb.x, herb.y, 'herb', !herb.taken);
  if (!best) return 'none';

  if (bestKind === 'berry') {
    const bush = world.bushes.find((b) => b.x === best.x && b.y === best.y);
    const take = Math.min(2, bush.berries);
    bush.berries -= take;
    bush.regrow = 0;
    giveItem(player, 'berry', take);
    floats.push({ x: best.x, y: best.y - 26, text: `+${take} berries`, life: 1.2, color: '#ff8fa3' });
  } else if (bestKind === 'mushroom') {
    const mushroom = world.mushrooms.find((m) => m.x === best.x && m.y === best.y);
    mushroom.taken = true;
    // Mushrooms go in the pouch as food; cooking them at a fire makes a meal.
    player.inv.mushroom = (player.inv.mushroom || 0) + 1;
    floats.push({ x: best.x, y: best.y - 26, text: '+1 mushroom', life: 1.2, color: '#e8b4d8' });
  } else {
    const herb = world.herbs.find((h) => h.x === best.x && h.y === best.y);
    herb.taken = true;
    giveItem(player, 'herb', 1);
    floats.push({ x: best.x, y: best.y - 26, text: '+1 pine herb', life: 1.2, color: '#a8d88a' });
  }
  world.stats.gathered += 1;
  sfx('pickup');
  return bestKind;
}

export function eatBerry(player, world, floats, sfx) {
  if (player.inv.berry <= 0) return false;
  player.inv.berry -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + 15);
  floats.push({ x: player.x, y: player.y - 30, text: '+15 hunger', life: 1.1, color: '#ff8fa3' });
  sfx('eat');
  return true;
}

export function eatMeal(player, world, floats, sfx) {
  if (player.inv.meal <= 0) return false;
  player.inv.meal -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + 45);
  player.health = Math.min(PLAYER.maxHealth, player.health + 12);
  floats.push({ x: player.x, y: player.y - 30, text: '+45 hunger  +12 health', life: 1.4, color: '#f2d16b' });
  sfx('eat');
  return true;
}

export function spawnBurst(particles, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 110;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}
