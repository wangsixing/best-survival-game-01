// Grey wolves — the night threat of Emberwood.
// One clear job: wolf spawning, hunting, attacking and fleeing.

import { WOLF, WORLD } from './config.js';
import { clamp, distance, angleTo } from './random.js';
import { isNight, collidesWithWorld } from './world.js';
import { hurtPlayer, spawnBurst } from './player.js';

export function createWolves() {
  return [];
}

/** How many wolves the coming night should bring. */
export function wolvesForNight(day) {
  return Math.min(1 + Math.floor(day / 2), 4);
}

export function spawnWolfPack(wolves, player, day, rng) {
  const count = wolvesForNight(day);
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = 620 + rng() * 260;
    const x = clamp(player.x + Math.cos(angle) * radius, 60, WORLD.width - 60);
    const y = clamp(player.y + Math.sin(angle) * radius, 60, WORLD.height - 60);
    wolves.push({
      x, y,
      hp: WOLF.maxHealth,
      state: 'stalk',
      attackTimer: 0,
      fleeTimer: 0,
      growlTimer: 1 + rng() * 2,
      walkCycle: rng() * 6,
      facing: angleTo(x, y, player.x, player.y),
    });
  }
  return count;
}

export function updateWolves(wolves, player, world, dt, floats, particles, sfx) {
  const night = isNight(world);
  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    const d = distance(wolf.x, wolf.y, player.x, player.y);
    if (wolf.fleeTimer > 0) {
      wolf.fleeTimer -= dt;
      wolf.state = 'flee';
    } else if (!night && wolf.state !== 'flee') {
      // Wolves melt back into the treeline at dawn.
      wolf.state = 'flee';
      wolf.fleeTimer = 2.5;
    } else if (d < WOLF.senseRange && !player.dead) {
      wolf.state = 'hunt';
    } else {
      wolf.state = 'stalk';
    }

    let speed = 0;
    let moveAngle = wolf.facing;
    if (wolf.state === 'hunt') {
      speed = night ? WOLF.nightSpeed : WOLF.speed;
      moveAngle = angleTo(wolf.x, wolf.y, player.x, player.y);
      wolf.facing = moveAngle;
      if (d < WOLF.attackRange + 14) {
        speed = 0;
        if (wolf.attackTimer <= 0) {
          wolf.attackTimer = WOLF.attackCooldown;
          hurtPlayer(player, world, WOLF.damage);
          spawnBurst(particles, player.x, player.y, '#c0392b', 8);
          floats.push({ x: player.x, y: player.y - 34, text: `-${WOLF.damage} HP — wolf bite!`, life: 1.2, color: '#ff6b5e' });
          sfx('hurt');
          sfx('growl');
        }
      }
    } else if (wolf.state === 'flee') {
      speed = WOLF.speed * 1.35;
      moveAngle = angleTo(player.x, player.y, wolf.x, wolf.y);
      wolf.facing = moveAngle;
    } else {
      // Stalking: slow circle at the edge of the dark, waiting for night.
      speed = 42;
      moveAngle = wolf.facing + Math.sin(world.time * 0.3 + wolf.walkCycle) * 0.6;
      wolf.facing = angleTo(wolf.x, wolf.y, player.x, player.y);
    }
    if (wolf.attackTimer > 0) wolf.attackTimer -= dt;
    if (wolf.growlTimer > 0) {
      wolf.growlTimer -= dt;
    } else if (d < 420 && night) {
      sfx('growl');
      wolf.growlTimer = 6 + Math.random() * 6;
    }
    if (speed > 0) {
      const nextX = wolf.x + Math.cos(moveAngle) * speed * dt;
      const nextY = wolf.y + Math.sin(moveAngle) * speed * dt;
      if (!collidesWithWorld(world, nextX, wolf.y, WOLF.radius)) wolf.x = nextX;
      if (!collidesWithWorld(world, wolf.x, nextY, WOLF.radius)) wolf.y = nextY;
      wolf.walkCycle += dt * (speed / 18);
    }
    wolf.x = clamp(wolf.x, 30, WORLD.width - 30);
    wolf.y = clamp(wolf.y, 30, WORLD.height - 30);
  }
  // Remove the dead and the fled.
  for (let i = wolves.length - 1; i >= 0; i -= 1) {
    const wolf = wolves[i];
    const d = distance(wolf.x, wolf.y, player.x, player.y);
    if (wolf.hp <= 0 || (wolf.state === 'flee' && d > 900)) {
      wolves.splice(i, 1);
    }
  }
}

/** Nearest live wolf to a point, or null. */
export function nearestWolf(wolves, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    const d = distance(x, y, wolf.x, wolf.y);
    if (d < bestDist) {
      bestDist = d;
      best = wolf;
    }
  }
  return best === null ? null : { wolf: best, distance: bestDist };
}
