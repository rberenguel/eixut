// Hell-themed room catalog & doorway geometry helpers

export const DIRS = ["north", "east", "south", "west"];

export const DIR_DELTA = {
  north: { dx: 0, dy: -1 },
  east: { dx: 1, dy: 0 },
  south: { dx: 0, dy: 1 },
  west: { dx: -1, dy: 0 },
};

export const OPPOSITE_DIR = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
};

// Relative shapes assuming the player enters from SOUTH (moving NORTH).
// Each shape lists which relative directions have doorways (always includes south = entry).
export const SHAPES = {
  deadend: ["south"],
  straight: ["south", "north"],
  left: ["south", "west"],
  right: ["south", "east"],
  tee: ["south", "west", "east"],
  tee_left: ["south", "north", "west"],
  tee_right: ["south", "north", "east"],
  cross: ["south", "north", "east", "west"],
};

/**
 * Rotate a shape defined for entering from SOUTH (moving NORTH)
 * so that its entry door matches `enterFromDir`.
 */
export function rotateShapeForEntry(shapeName, enterFromDir) {
  const baseDirs = SHAPES[shapeName] || SHAPES.deadend;
  const southIdx = 2;
  const targetIdx = DIRS.indexOf(enterFromDir);
  const shift = (targetIdx - southIdx + 4) % 4;

  const doors = { north: false, east: false, south: false, west: false };
  for (const d of baseDirs) {
    const idx = DIRS.indexOf(d);
    const rotated = DIRS[(idx + shift) % 4];
    doors[rotated] = true;
  }
  return doors;
}

export const ROOM_TEMPLATES = [
  // --- COMBAT CORRIDORS & CHASMS ---
  {
    id: "crypt_corridor",
    name: "SCORCHED PASSAGE",
    category: "combat",
    icon: "⚔",
    shape: "straight",
    baseEnemies: 2,
    rewardText: "Direct path deeper",
    theme: "crypt",
    accentColor: "#998888",
    weight: 14,
    maxPerRun: 99,
  },
  {
    id: "stone_bend_l",
    name: "BRIMSTONE BEND",
    category: "combat",
    icon: "⚔",
    shape: "left",
    baseEnemies: 2,
    rewardText: "Flanking turn · +1 Die chance",
    theme: "crypt",
    accentColor: "#998888",
    weight: 10,
    maxPerRun: 99,
  },
  {
    id: "stone_bend_r",
    name: "CHARRED TURN",
    category: "combat",
    icon: "⚔",
    shape: "right",
    baseEnemies: 2,
    rewardText: "Flanking turn · +1 Die chance",
    theme: "crypt",
    accentColor: "#998888",
    weight: 10,
    maxPerRun: 99,
  },
  {
    id: "cloister_t",
    name: "BONE CROSSING",
    category: "combat",
    icon: "⚔",
    shape: "tee",
    baseEnemies: 2,
    rewardText: "2 new exits · +1 Die",
    grantsDie: true,
    theme: "cloister",
    accentColor: "#aa8877",
    weight: 11,
    maxPerRun: 99,
  },
  {
    id: "nave_tl",
    name: "CINDER GORGE",
    category: "combat",
    icon: "⚔",
    shape: "tee_left",
    baseEnemies: 3,
    rewardText: "2 new exits · +1 Die",
    grantsDie: true,
    theme: "cloister",
    accentColor: "#aa8877",
    weight: 10,
    maxPerRun: 99,
  },
  {
    id: "nave_tr",
    name: "SULFUR RIFT",
    category: "combat",
    icon: "⚔",
    shape: "tee_right",
    baseEnemies: 3,
    rewardText: "2 new exits · +1 Die",
    grantsDie: true,
    theme: "cloister",
    accentColor: "#aa8877",
    weight: 10,
    maxPerRun: 99,
  },
  {
    id: "ossuary_cross",
    name: "SLAUGHTER PIT",
    category: "gauntlet",
    icon: "☠",
    shape: "cross",
    baseEnemies: 4,
    rewardText: "3 exits · Blessing + Die",
    grantsDie: true,
    theme: "ossuary",
    accentColor: "#cc3344",
    weight: 8,
    maxPerRun: 4,
  },

  // --- HAZARD ROOMS ---
  {
    id: "furnace_hall",
    name: "SMELTING HALL",
    category: "hazard",
    icon: "🔥",
    shape: "straight",
    baseEnemies: 2,
    rewardText: "Fire grates burn all · +1 Die",
    grantsDie: true,
    theme: "furnace",
    accentColor: "#ff6622",
    weight: 8,
    maxPerRun: 5,
  },
  {
    id: "spike_junction",
    name: "SCORCHING CRUCIBLE",
    category: "hazard",
    icon: "🔥",
    shape: "tee",
    baseEnemies: 3,
    rewardText: "Fire grates · 2 exits",
    theme: "furnace",
    accentColor: "#ff6622",
    weight: 6,
    maxPerRun: 4,
  },

  // --- SEAL CHAMBERS (Boss Throne Unlock Mechanisms) ---
  {
    id: "bell_tower",
    name: "PYRE OF CHAINS",
    category: "seal",
    icon: "◈",
    shape: "deadend",
    baseEnemies: 2,
    rewardText: "THRONE SEAL · Dead-end",
    theme: "seal",
    accentColor: "#ff2244",
    weight: 7,
    maxPerRun: 4,
  },
  {
    id: "seal_observatory",
    name: "ALTAR OF OATHS",
    category: "seal",
    icon: "◈",
    shape: "straight",
    baseEnemies: 3,
    rewardText: "THRONE SEAL · 1 exit",
    theme: "seal",
    accentColor: "#ff2244",
    weight: 6,
    maxPerRun: 3,
  },
  {
    id: "seal_vault",
    name: "BOUND VAULT",
    category: "seal",
    icon: "◈",
    shape: "left",
    baseEnemies: 3,
    rewardText: "THRONE SEAL · L-turn",
    theme: "seal",
    accentColor: "#ff2244",
    weight: 5,
    maxPerRun: 3,
  },

  // --- HIGH-REWARD DEAD ENDS & SPECIAL CHAMBERS ---
  {
    id: "armory",
    name: "IRON CHARNEL",
    category: "armory",
    icon: "⚒",
    shape: "deadend",
    baseEnemies: 1,
    rewardText: "Weapon Pedestal · Dead-end",
    theme: "armory",
    accentColor: "#ffaa33",
    weight: 9,
    maxPerRun: 4,
  },
  {
    id: "war_room",
    name: "BLADE OSSUARY",
    category: "armory",
    icon: "⚒",
    shape: "right",
    baseEnemies: 2,
    rewardText: "Weapon Pedestal · L-turn",
    theme: "armory",
    accentColor: "#ffaa33",
    weight: 5,
    maxPerRun: 2,
  },
  {
    id: "forge",
    name: "HELLFORGE",
    category: "forge",
    icon: "✦",
    shape: "deadend",
    baseEnemies: 1,
    rewardText: "Choose a Blessing · Dead-end",
    theme: "forge",
    accentColor: "#cc66ff",
    weight: 9,
    maxPerRun: 4,
  },
  {
    id: "chapel",
    name: "STILL SPRING",
    category: "chapel",
    icon: "♥",
    shape: "deadend",
    baseEnemies: 0,
    rewardText: "Restores Health · Safe",
    theme: "chapel",
    accentColor: "#44dd88",
    weight: 7,
    maxPerRun: 3,
  },
  {
    id: "dice_parlor",
    name: "FATE'S CLEFT",
    category: "chapel",
    icon: "🎲",
    shape: "left",
    baseEnemies: 1,
    rewardText: "+2 Reroll Dice · L-turn",
    grantsDiceCount: 2,
    theme: "chapel",
    accentColor: "#44ddaa",
    weight: 5,
    maxPerRun: 2,
  },
];
