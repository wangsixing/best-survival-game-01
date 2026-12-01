// Emberwood: Survive the Long Night — tuning and shared constants.
// One clear job: every number the rest of the game balances on lives here.

export const WORLD = {
  width: 2600,
  height: 1900,
  treeCount: 150,
  rockCount: 42,
  bushCount: 26,
  mushroomCount: 22,
  herbCount: 20,
  flowerCount: 90,
  grassTuftCount: 420,
};

export const DAY_LENGTH = 150; // seconds per full day+night cycle
export const DAY_FRACTION = 0.72; // share of the cycle that is daylight
export const DAWN_FRACTION = 0.08; // dawn ramp at the start of the cycle
export const DUSK_FRACTION = 0.08; // dusk ramp at the end of daylight

export const PLAYER = {
  radius: 16,
  walkSpeed: 205,
  sprintSpeed: 305,
  sprintStaminaDrain: 22,
  staminaRegen: 16,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  maxStamina: 100,
  hungerDrainPerSecond: 0.42,
  warmthDrainNight: 2.4,
  warmthDrainRain: 1.1,
  warmthRestoreFire: 14,
  warmthRestoreShelter: 6,
  healthRegenPerSecond: 2.5,
  starveDamagePerSecond: 3,
  freezeDamagePerSecond: 2.5,
  swingRange: 86,
  swingArc: 1.15, // radians either side of the aim
  swingCooldown: 0.42,
  axeDamageWolf: 34,
  chopWoodPerHit: 1,
  treeHits: 3,
  rockHits: 4,
  gatherRange: 100,
};

export const WOLF = {
  radius: 15,
  speed: 148,
  nightSpeed: 168,
  maxHealth: 100,
  damage: 12,
  attackCooldown: 1.1,
  attackRange: 46,
  senseRange: 520,
  dropMeat: 2,
};

export const RECIPES = {
  campfire: { wood: 5, stone: 3, name: 'Campfire', key: '1' },
  shelter: { wood: 8, stone: 2, name: 'Lean-to Shelter', key: '2' },
  torch: { wood: 2, herb: 1, name: 'Pine Torch', key: '3' },
  meal: { meat: 1, berry: 2, name: 'Cooked Meal', key: '4' },
};

export const FIRE = {
  lightRadius: 240,
  fuelSeconds: 90,
  feedWoodSeconds: 45,
};

export const VIEW = {
  width: 1280,
  height: 720,
};

export const SEED_DEFAULT = 20261130;
