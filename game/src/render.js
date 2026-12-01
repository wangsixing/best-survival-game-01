// Emberwood rendering: the forest, the forager, the wolves, light and the HUD.
// One clear job: everything the player sees, drawn on one canvas.

import { WORLD, PLAYER, FIRE, RECIPES } from './config.js';
import { clamp, lerp, distance } from './random.js';
import { daylight, cycleFraction, isNight, timeLabel, nearestFire } from './world.js';
import { recipeCostText } from './crafting.js';

export function createCamera() {
  const camera = { x: 0, y: 0, width: 1280, height: 720 };
  camera.resize = (w, h) => {
    camera.width = w;
    camera.height = h;
  };
  camera.follow = (px, py) => {
    camera.x = clamp(px - camera.width / 2, 0, Math.max(0, WORLD.width - camera.width));
    camera.y = clamp(py - camera.height / 2, 0, Math.max(0, WORLD.height - camera.height));
  };
  camera.screenToWorld = (sx, sy) => ({ x: sx + camera.x, y: sy + camera.y });
  return camera;
}

// ---------- world ----------

function drawGround(ctx, world, camera) {
  const g = ctx.createLinearGradient(0, 0, 0, camera.height);
  g.addColorStop(0, '#557f38');
  g.addColorStop(1, '#466e30');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, camera.width, camera.height);
  // Mossy patches.
  ctx.fillStyle = 'rgba(60, 100, 40, 0.35)';
  for (let i = 0; i < 40; i += 1) {
    const x = ((i * 397) % WORLD.width) - camera.x;
    const y = ((i * 251) % WORLD.height) - camera.y;
    if (x < -160 || y < -160 || x > camera.width + 160 || y > camera.height + 160) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 90 + (i % 5) * 22, 55 + (i % 3) * 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The clearing: worn dirt where the forager camps.
  const c = world.clearing;
  ctx.fillStyle = '#8a6b45';
  ctx.beginPath();
  ctx.ellipse(c.x - camera.x, c.y - camera.y, c.r, c.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 95, 60, 0.5)';
  ctx.beginPath();
  ctx.ellipse(c.x - camera.x, c.y - camera.y, c.r * 0.6, c.r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // The pond: still, cold water with a pale shore.
  const p = world.pond;
  ctx.fillStyle = '#c9b489';
  ctx.beginPath();
  ctx.ellipse(p.x - camera.x, p.y - camera.y, p.rx + 14, p.ry + 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f6d8e';
  ctx.beginPath();
  ctx.ellipse(p.x - camera.x, p.y - camera.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(p.x - camera.x - 40, p.y - camera.y - 30, p.rx * 0.45, p.ry * 0.3, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawTuftsAndFlowers(ctx, world, camera) {
  for (const tuft of world.grass) {
    const x = tuft.x - camera.x;
    const y = tuft.y - camera.y;
    if (x < -10 || y < -10 || x > camera.width + 10 || y > camera.height + 10) continue;
    ctx.strokeStyle = tuft.shade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tuft.lean * 8, y - 9);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 4 + tuft.lean * 8, y - 7);
    ctx.stroke();
  }
  for (const flower of world.flowers) {
    const x = flower.x - camera.x;
    const y = flower.y - camera.y;
    if (x < -8 || y < -8 || x > camera.width + 8 || y > camera.height + 8) continue;
    ctx.fillStyle = flower.color;
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7e9a0';
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTree(ctx, tree, camera, time) {
  const x = tree.x - camera.x;
  const y = tree.y - camera.y;
  if (x < -90 || y < -140 || x > camera.width + 90 || y > camera.height + 90) return;
  const s = tree.size;
  if (tree.fallen) {
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(x - 26 * s, y - 6, 52 * s, 12);
    ctx.fillStyle = '#a87c4a';
    ctx.beginPath();
    ctx.arc(x - 26 * s, y, 7, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const sway = Math.sin(time * 0.9 + tree.sway) * 2.5;
  ctx.fillStyle = '#5d3f22';
  ctx.fillRect(x - 5 * s, y - 6, 10 * s, 16);
  ctx.fillStyle = tree.shade;
  const tiers = [
    { w: 62, h: 52, top: -96 },
    { w: 50, h: 46, top: -70 },
    { w: 36, h: 40, top: -46 },
  ];
  for (const tier of tiers) {
    ctx.beginPath();
    ctx.moveTo(x + sway + tier.w * s / 2, y + tier.top * s + tier.h * s);
    ctx.lineTo(x + sway, y + tier.top * s);
    ctx.lineTo(x + sway - tier.w * s / 2, y + tier.top * s + tier.h * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.moveTo(x + sway, y - 96 * s);
  ctx.lineTo(x + sway + 20 * s, y - 52 * s);
  ctx.lineTo(x + sway, y - 58 * s);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, rock, camera) {
  const x = rock.x - camera.x;
  const y = rock.y - camera.y;
  if (x < -60 || y < -60 || x > camera.width + 60 || y > camera.height + 60) return;
  const s = rock.size;
  ctx.fillStyle = rock.depleted ? '#7d838a' : '#8d949b';
  ctx.beginPath();
  ctx.moveTo(x - 22 * s, y + 8);
  ctx.lineTo(x - 14 * s, y - 14 * s);
  ctx.lineTo(x + 8 * s, y - 18 * s);
  ctx.lineTo(x + 22 * s, y + 2);
  ctx.lineTo(x + 12 * s, y + 12);
  ctx.lineTo(x - 10 * s, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y - 14 * s);
  ctx.lineTo(x + 8 * s, y - 18 * s);
  ctx.lineTo(x + 2 * s, y - 4 * s);
  ctx.lineTo(x - 10 * s, y - 2);
  ctx.closePath();
  ctx.fill();
  if (!rock.depleted) {
    ctx.fillStyle = '#e8e2c8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⛏', x, y - 24 * s);
  }
}

function drawBush(ctx, bush, camera, time) {
  const x = bush.x - camera.x;
  const y = bush.y - camera.y;
  if (x < -50 || y < -50 || x > camera.width + 50 || y > camera.height + 50) return;
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.arc(x - 12, y, 16, 0, Math.PI * 2);
  ctx.arc(x + 12, y - 4, 16, 0, Math.PI * 2);
  ctx.arc(x, y - 12, 17, 0, Math.PI * 2);
  ctx.fill();
  if (bush.berries > 0) {
    const twinkle = 0.7 + 0.3 * Math.sin(time * 3 + bush.x);
    ctx.fillStyle = `rgba(255, 90, 110, ${twinkle})`;
    for (let i = 0; i < bush.berries; i += 1) {
      const bx = x - 12 + i * 11;
      const by = y - 8 + (i % 2) * 10;
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSmallPickups(ctx, world, camera) {
  for (const mushroom of world.mushrooms) {
    if (mushroom.taken) continue;
    const x = mushroom.x - camera.x;
    const y = mushroom.y - camera.y;
    if (x < -20 || y < -20 || x > camera.width + 20 || y > camera.height + 20) continue;
    ctx.fillStyle = '#e8e2d0';
    ctx.fillRect(x - 2, y - 8, 4, 10);
    ctx.fillStyle = '#d95f6e';
    ctx.beginPath();
    ctx.arc(x, y - 8, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 3, y - 12, 1.8, 0, Math.PI * 2);
    ctx.arc(x + 3, y - 10, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const herb of world.herbs) {
    if (herb.taken) continue;
    const x = herb.x - camera.x;
    const y = herb.y - camera.y;
    if (x < -20 || y < -20 || x > camera.width + 20 || y > camera.height + 20) continue;
    ctx.strokeStyle = '#7ec850';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + i * 7, y - 14 - Math.abs(i) * -2);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9f29a';
    ctx.beginPath();
    ctx.arc(x, y - 15, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFire(ctx, fire, camera, time) {
  const x = fire.x - camera.x;
  const y = fire.y - camera.y;
  if (x < -260 || y < -260 || x > camera.width + 260 || y > camera.height + 260) return;
  ctx.fillStyle = '#7a7d84';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 8, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 6);
  ctx.lineTo(x + 16, y - 6);
  ctx.moveTo(x - 16, y - 6);
  ctx.lineTo(x + 16, y + 6);
  ctx.stroke();
  const flick = 0.75 + 0.25 * Math.sin(time * 11 + fire.flicker * 20) + 0.1 * Math.sin(time * 23);
  const flameH = 34 * flick;
  const grad = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 46 * flick);
  grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
  grad.addColorStop(0.5, 'rgba(255, 140, 40, 0.75)');
  grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y - 10, 46 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a2e';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 2);
  ctx.quadraticCurveTo(x - 8, y - flameH, x, y - flameH - 8);
  ctx.quadraticCurveTo(x + 8, y - flameH, x + 13, y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(x - 7, y + 2);
  ctx.quadraticCurveTo(x - 4, y - flameH * 0.6, x, y - flameH * 0.7);
  ctx.quadraticCurveTo(x + 4, y - flameH * 0.6, x + 7, y + 2);
  ctx.closePath();
  ctx.fill();
}

function drawShelter(ctx, shelter, camera) {
  const x = shelter.x - camera.x;
  const y = shelter.y - camera.y;
  if (x < -120 || y < -120 || x > camera.width + 120 || y > camera.height + 120) return;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 62, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.moveTo(x - 58, y + 12);
  ctx.lineTo(x - 52, y - 42);
  ctx.lineTo(x + 52, y - 42);
  ctx.lineTo(x + 58, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5d4122';
  ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 22, y + 10);
    ctx.lineTo(x + i * 18, y - 40);
    ctx.stroke();
  }
  ctx.fillStyle = '#4d7a35';
  ctx.beginPath();
  ctx.moveTo(x - 58, y + 12);
  ctx.lineTo(x - 52, y - 42);
  ctx.lineTo(x + 52, y - 42);
  ctx.lineTo(x + 58, y + 12);
  ctx.closePath();
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#3a2c18';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 34, 10, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, wolf, camera, night) {
  const x = wolf.x - camera.x;
  const y = wolf.y - camera.y;
  if (x < -80 || y < -80 || x > camera.width + 80 || y > camera.height + 80) return;
  const bob = Math.sin(wolf.walkCycle) * 2;
  const dir = Math.cos(wolf.facing) >= 0 ? 1 : -1;
  // At night a hunting wolf gets a faint red ring so the threat reads in the dark.
  if (night && wolf.state === 'hunt') {
    ctx.strokeStyle = 'rgba(255, 70, 55, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 34, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 26, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = night ? '#83838e' : '#6e6e78';
  ctx.beginPath();
  ctx.ellipse(x, y + bob * 0.4, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#5c5c66';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x - dir * 24, y - 2 + bob * 0.4);
  ctx.quadraticCurveTo(x - dir * 38, y - 10, x - dir * 34, y - 20 + bob);
  ctx.stroke();
  // Head with snout and ears.
  const hx = x + dir * 26;
  const hy = y - 6 + bob * 0.4;
  ctx.fillStyle = '#6e6e78';
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 6);
  ctx.lineTo(hx - 4, hy - 18);
  ctx.lineTo(hx + 2, hy - 8);
  ctx.moveTo(hx + 6, hy - 8);
  ctx.lineTo(hx + 10, hy - 18);
  ctx.lineTo(hx + 14, hy - 6);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx + 4, hy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#565660';
  ctx.beginPath();
  ctx.ellipse(hx + dir * 12, hy + 2, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: pale amber, glowing at night.
  ctx.fillStyle = night ? '#ffd94d' : '#e8c860';
  ctx.beginPath();
  ctx.arc(hx + dir * 4, hy - 3, 2.6, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(255, 217, 77, 0.4)';
    ctx.beginPath();
    ctx.arc(hx + dir * 4, hy - 3, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  // Legs.
  ctx.strokeStyle = '#5c5c66';
  ctx.lineWidth = 4;
  const legSwing = Math.sin(wolf.walkCycle * 2) * 5;
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 8);
  ctx.lineTo(x - 14 + legSwing, y + 16);
  ctx.moveTo(x + 14, y + 8);
  ctx.lineTo(x + 14 - legSwing, y + 16);
  ctx.stroke();
  if (wolf.hp < 100) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 20, y - 34, 40, 5);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x - 20, y - 34, 40 * (wolf.hp / 100), 5);
  }
  if (wolf.state === 'hunt') {
    ctx.fillStyle = '#ff5a4d';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 40);
  }
}

function drawPlayer(ctx, player, camera, time) {
  const x = player.x - camera.x;
  const y = player.y - camera.y;
  const bob = player.moving ? Math.sin(player.walkCycle) * 2.5 : Math.sin(time * 2) * 1;
  const hurtFlash = player.hurtTimer > 0 && Math.floor(time * 12) % 2 === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 15, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  const legSwing = player.moving ? Math.sin(player.walkCycle) * 6 : 0;
  ctx.strokeStyle = '#4a3520';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 6);
  ctx.lineTo(x - 5 + legSwing, y + 15);
  ctx.moveTo(x + 5, y + 6);
  ctx.lineTo(x + 5 - legSwing, y + 15);
  ctx.stroke();
  // Cloak.
  ctx.fillStyle = hurtFlash ? '#a33' : '#3f6b3a';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 12);
  ctx.quadraticCurveTo(x - 15, y - 8, x - 8, y - 12);
  ctx.lineTo(x + 8, y - 12);
  ctx.quadraticCurveTo(x + 15, y - 8, x + 13, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#33582f';
  ctx.fillRect(x - 13, y + 8, 26, 4);
  // Hood and face.
  ctx.fillStyle = hurtFlash ? '#a33' : '#355c30';
  ctx.beginPath();
  ctx.arc(x, y - 16, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(x + Math.cos(player.facing) * 3, y - 15, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath();
  ctx.arc(x + Math.cos(player.facing) * 5, y - 17, 2, 0, Math.PI * 2);
  ctx.fill();
  // Axe, raised while swinging.
  const swing = player.swingTimer > 0 ? 1 - player.swingTimer / 0.42 : 0;
  const axeAngle = player.facing + (swing > 0 ? -1.1 + swing * 2.2 : -0.5);
  const ax = x + Math.cos(axeAngle) * 20;
  const ay = y - 4 + Math.sin(axeAngle) * 12;
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(player.facing) * 8, y - 2);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.arc(ax, ay, 6, 0, Math.PI * 2);
  ctx.fill();
  // Lantern glow in the off hand.
  const lx = x - Math.cos(player.facing) * 12;
  const ly = y + 2;
  ctx.fillStyle = '#8a6b3f';
  ctx.fillRect(lx - 3, ly - 6, 6, 9);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(lx, ly - 1, 3.5, 0, Math.PI * 2);
  ctx.fill();
  if (player.torchLit) {
    ctx.strokeStyle = '#ff9a2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 6);
    ctx.lineTo(lx, ly - 16);
    ctx.stroke();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath();
    ctx.arc(lx, ly - 19, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, particles, floats, camera) {
  for (const p of particles) {
    const x = p.x - camera.x;
    const y = p.y - camera.y;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x, y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px sans-serif';
  for (const f of floats) {
    const x = f.x - camera.x;
    const y = f.y - camera.y - (1.4 - f.life) * 30;
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, x, y);
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}

// ---------- light, weather, sky ----------

function drawLighting(ctx, canvas, game, camera) {
  const { world, player } = game;
  const light = daylight(world);
  const night = isNight(world);
  // Sky tint: warm dusk, cold night.
  const f = cycleFraction(world);
  let tint = null;
  if (night) tint = `rgba(8, 12, 38, ${0.55})`;
  else if (f > 0.6 && f < 0.72) tint = `rgba(255, 120, 40, ${0.10 * (1 - Math.abs(f - 0.66) / 0.06)})`;
  else if (f < 0.08) tint = `rgba(255, 150, 80, ${0.08 * (1 - f / 0.08)})`;
  if (tint) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (light > 0.85 && world.rain < 0.3) return; // bright day needs no darkness
  const off = drawLighting.offscreen || (drawLighting.offscreen = document.createElement('canvas'));
  off.width = canvas.width;
  off.height = canvas.height;
  const octx = off.getContext('2d');
  const darkness = night ? 0.82 : lerp(0.55, 0, (light - 0.1) / 0.75);
  octx.clearRect(0, 0, off.width, off.height);
  octx.fillStyle = `rgba(6, 10, 30, ${clamp(darkness, 0, 0.82)})`;
  octx.fillRect(0, 0, off.width, off.height);
  octx.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, radius) => {
    const x = wx - camera.x;
    const y = wy - camera.y;
    const g = octx.createRadialGradient(x, y, 10, x, y, radius);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(x, y, radius, 0, Math.PI * 2);
    octx.fill();
  };
  punch(player.x, player.y, player.torchLit ? 260 : 150);
  for (const fire of world.fires) punch(fire.x, fire.y, FIRE.lightRadius);
  octx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, 0, 0);
  // Moon and stars at night.
  if (night) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i += 1) {
      const sx = ((i * 173) % canvas.width);
      const sy = ((i * 97) % Math.floor(canvas.height * 0.5));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 0.7 + i));
      ctx.globalAlpha = tw * 0.7;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    const mx = canvas.width - 120;
    const my = 90;
    ctx.fillStyle = '#f5f0d8';
    ctx.beginPath();
    ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,190,150,0.6)';
    ctx.beginPath();
    ctx.arc(mx - 8, my - 4, 6, 0, Math.PI * 2);
    ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rain streaks.
  if (world.rain > 0.05) {
    ctx.strokeStyle = `rgba(180, 200, 230, ${0.35 * world.rain})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < Math.floor(90 * world.rain); i += 1) {
      const rx = ((i * 137 + game.time * 340) % (canvas.width + 40)) - 20;
      const ry = ((i * 211 + game.time * 520) % (canvas.height + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }
  }
  // Dawn fog drifting low.
  if (world.fog > 0.05) {
    ctx.fillStyle = `rgba(220, 225, 235, ${0.16 * world.fog})`;
    for (let i = 0; i < 5; i += 1) {
      const fy = canvas.height * (0.55 + i * 0.1);
      const fx = ((game.time * 12 * (i + 1)) % (canvas.width + 400)) - 200;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 320, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------- HUD ----------

function bar(ctx, x, y, w, h, fraction, fill, label, valueText) {
  ctx.fillStyle = 'rgba(10, 14, 10, 0.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(fraction, 0, 1)), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 6, y + h / 2 + 4);
}

const INV_SLOTS = [
  { key: 'wood', label: 'Wood', color: '#a87c4a' },
  { key: 'stone', label: 'Stone', color: '#9aa3ab' },
  { key: 'berry', label: 'Berries', color: '#ff5a6e' },
  { key: 'herb', label: 'Herbs', color: '#7ec850' },
  { key: 'mushroom', label: 'Shrooms', color: '#d95f6e' },
  { key: 'meat', label: 'Meat', color: '#c0392b' },
  { key: 'meal', label: 'Meals', color: '#f2d16b' },
  { key: 'torch', label: 'Torches', color: '#ffb347' },
];

function drawHUD(ctx, canvas, game) {
  const { world, player } = game;
  const pad = 14;
  // Top-left survival panel.
  ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
  ctx.beginPath();
  ctx.roundRect(pad - 6, pad - 6, 268, 128, 10);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERWOOD', pad, pad + 12);
  const low = player.health < 30 || player.hunger < 20 || player.warmth < 20;
  ctx.fillStyle = low ? '#ff8a7a' : '#cfe3b8';
  ctx.font = '11px sans-serif';
  ctx.fillText(low ? '⚠ You are in danger — get to a fire!' : 'Survive the Long Night', pad, pad + 28);
  bar(ctx, pad, pad + 36, 256, 18, player.health / PLAYER.maxHealth, '#d94f3d', '♥ HEALTH', `${Math.ceil(player.health)}`);
  bar(ctx, pad, pad + 58, 256, 18, player.hunger / PLAYER.maxHunger, '#e8912d', '🍖 HUNGER', `${Math.ceil(player.hunger)}`);
  bar(ctx, pad, pad + 80, 256, 18, player.warmth / PLAYER.maxWarmth, '#e85d3d', '🔥 WARMTH', `${Math.ceil(player.warmth)}`);
  bar(ctx, pad, pad + 102, 256, 14, player.stamina / PLAYER.maxStamina, '#7fb069', '⚡ STAMINA', `${Math.ceil(player.stamina)}`);

  // Top-centre day dial.
  const cx = canvas.width / 2;
  ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
  ctx.beginPath();
  ctx.roundRect(cx - 130, pad - 6, 260, 66, 10);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${world.day} — ${timeLabel(world).toUpperCase()}`, cx, pad + 15);
  ctx.strokeStyle = 'rgba(245,240,230,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, pad + 38, 15, Math.PI, 0);
  ctx.stroke();
  const f = cycleFraction(world);
  const ang = Math.PI + f * Math.PI;
  const sunX = cx + Math.cos(ang) * 15;
  const sunY = pad + 38 - Math.sin(ang) * 15;
  ctx.fillStyle = isNight(world) ? '#f5f0d8' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfe3b8';
  ctx.font = '11px sans-serif';
  const phaseHint = isNight(world)
    ? '🌙 Wolves hunt at night'
    : f < 0.08
      ? '🌅 A new day begins'
      : f > 0.6
        ? '🌇 Night is coming — get to your fire'
        : '☀️ Gather before dark';
  ctx.fillText(phaseHint, cx, pad + 58);

  // Messages under the dial.
  ctx.font = '12px sans-serif';
  world.messages.forEach((message, i) => {
    ctx.globalAlpha = Math.min(1, message.life);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(message.text, cx, pad + 84 + i * 18);
  });
  ctx.globalAlpha = 1;

  // Bottom inventory bar.
  const slotW = 62;
  const slotH = 52;
  const totalW = INV_SLOTS.length * slotW + (INV_SLOTS.length - 1) * 6;
  let sx = (canvas.width - totalW) / 2;
  const sy = canvas.height - slotH - 12;
  ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
  ctx.beginPath();
  ctx.roundRect(sx - 8, sy - 22, totalW + 16, slotH + 30, 10);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY — E gather · Click chop / fight · Q eat berry · F eat meal · G feed fire', sx, sy - 8);
  INV_SLOTS.forEach((slot) => {
    ctx.fillStyle = 'rgba(245,240,230,0.12)';
    ctx.beginPath();
    ctx.roundRect(sx, sy, slotW, slotH, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,240,230,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = slot.color;
    ctx.beginPath();
    ctx.arc(sx + slotW / 2, sy + 15, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inv[slot.key] || 0), sx + slotW / 2, sy + 38);
    ctx.fillStyle = '#d8d2c4';
    ctx.font = '10px sans-serif';
    ctx.fillText(slot.label, sx + slotW / 2, sy + 48);
    sx += slotW + 6;
  });

  // Bottom-right build menu.
  const bx = canvas.width - 250;
  const by = canvas.height - 196;
  ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
  ctx.beginPath();
  ctx.roundRect(bx - 8, by - 8, 244, 122, 10);
  ctx.fill();
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD & CRAFT  (aim, then press)', bx, by + 8);
  ctx.font = '12px sans-serif';
  const entries = [
    ['1', RECIPES.campfire, 'Campfire'],
    ['2', RECIPES.shelter, 'Shelter'],
    ['3', RECIPES.torch, 'Torch (60s light)'],
    ['4', RECIPES.meal, 'Cook meal (at fire)'],
  ];
  entries.forEach(([key, recipe, label], i) => {
    const cost = recipeCostText(recipe);
    const afford = (() => {
      for (const [item, count] of Object.entries(recipe)) {
        if (item === 'name' || item === 'key') continue;
        if ((player.inv[item] || 0) < count) return false;
      }
      return true;
    })();
    ctx.fillStyle = afford ? '#ffe9b0' : 'rgba(245,240,230,0.45)';
    ctx.fillText(`[${key}] ${label} — ${cost}`, bx, by + 28 + i * 20);
  });

  // Hurt vignette.
  if (player.hurtTimer > 0) {
    const g = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.35,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.75,
    );
    g.addColorStop(0, 'rgba(200,30,20,0)');
    g.addColorStop(1, `rgba(200,30,20,${0.45 * (player.hurtTimer / 0.6)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

// ---------- screens ----------

function overlay(ctx, canvas, alpha) {
  ctx.fillStyle = `rgba(8, 12, 8, ${alpha})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

export function drawTitle(ctx, canvas, game) {
  overlay(ctx, canvas, 0.62);
  const cx = canvas.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERWOOD', cx, 170);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Survive the Long Night', cx, 208);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#d8d2c4';
  const lines = [
    'You are Wren, a lone forager in the pinewood. Chop wood, crack stone, pick berries —',
    'then build a campfire and a shelter before dark. When the moon rises, the grey wolves hunt.',
    'Eat to stay strong. Stay warm to stay alive. How many dawns can you see?',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 252 + i * 22));
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('WASD / Arrows — move    ·    Mouse — aim    ·    Click — chop & fight', cx, 340);
  ctx.fillText('E — gather    ·    1 campfire    2 shelter    3 torch    4 cook    ·    Q eat berry    F eat meal    G feed fire', cx, 364);
  ctx.fillText('Shift — sprint    ·    P — pause    ·    M — mute', cx, 388);
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('— Click or press Enter to begin —', cx, 448);
  ctx.globalAlpha = 1;
  if (game.bestDays > 0) {
    ctx.fillStyle = '#cfe3b8';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Best run so far: ${game.bestDays} day${game.bestDays === 1 ? '' : 's'} survived`, cx, 486);
  }
}

export function drawPaused(ctx, canvas) {
  overlay(ctx, canvas, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('Paused', canvas.width / 2, canvas.height / 2 - 10);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#d8d2c4';
  ctx.fillText('Press P to carry on — the wolves wait for no one.', canvas.width / 2, canvas.height / 2 + 26);
}

export function drawGameOver(ctx, canvas, game) {
  overlay(ctx, canvas, 0.72);
  const cx = canvas.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('The Emberwood claims another', cx, 190);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(`Wren survived ${game.world.day} day${game.world.day === 1 ? '' : 's'} in the pinewood.`, cx, 232);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#d8d2c4';
  const stats = game.world.stats;
  const lines = [
    `Resources gathered: ${stats.gathered}    ·    Things built: ${stats.built}`,
    `Wolves driven off: ${stats.wolvesDrivenOff}    ·    Trees felled: ${stats.treesFelled}    ·    Meals cooked: ${stats.mealsCooked}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 276 + i * 26));
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('— Press R to try again —', cx, 360);
  ctx.globalAlpha = 1;
}

// ---------- main draw ----------

export function drawGame(ctx, canvas, game) {
  const { world, player, wolves, particles, floats, camera } = game;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  drawGround(ctx, world, camera);
  drawTuftsAndFlowers(ctx, world, camera);
  drawSmallPickups(ctx, world, camera);
  for (const tree of world.trees) drawTree(ctx, tree, camera, game.time);
  for (const rock of world.rocks) drawRock(ctx, rock, camera);
  for (const bush of world.bushes) drawBush(ctx, bush, camera, game.time);
  for (const shelter of world.shelters) drawShelter(ctx, shelter, camera);
  for (const fire of world.fires) drawFire(ctx, fire, camera, game.time);
  // Depth sort: wolves and player by y so nearer figures overlap farther ones.
  const figures = [
    ...wolves.filter((w) => w.hp > 0).map((w) => ({ y: w.y, draw: () => drawWolf(ctx, w, camera, isNight(world)) })),
    { y: player.y, draw: () => drawPlayer(ctx, player, camera, game.time) },
  ].sort((a, b) => a.y - b.y);
  for (const figure of figures) figure.draw();
  drawParticles(ctx, particles, floats, camera);
  ctx.restore();
  drawLighting(ctx, canvas, game, camera);
  drawHUD(ctx, canvas, game);
  if (game.screen === 'title') drawTitle(ctx, canvas, game);
  else if (game.screen === 'paused') drawPaused(ctx, canvas);
  else if (game.screen === 'over') drawGameOver(ctx, canvas, game);
  // Screen-reader status line.
  const status = document.getElementById('status');
  if (status) {
    status.textContent = `Emberwood day ${world.day}, ${timeLabel(world)}. Health ${Math.ceil(player.health)}, hunger ${Math.ceil(player.hunger)}, warmth ${Math.ceil(player.warmth)}. Wood ${player.inv.wood}, stone ${player.inv.stone}, berries ${player.inv.berry}.`;
  }
}
