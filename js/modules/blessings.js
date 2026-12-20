import { state } from "./state.js";

export const BLESSINGS = [
  {
    id: "keen_edge",
    name: "KEEN EDGE",
    shortName: "KEEN",
    icon: "⚔",
    color: "#ff5566",
    badge: "+35% DAMAGE",
    description: "All weapon strikes deal 35% more damage.",
  },
  {
    id: "blood_rush",
    name: "BLOOD RUSH",
    shortName: "RUSH",
    icon: "⚡",
    color: "#33ddff",
    badge: "STAMINA FLOW",
    description: "Kills restore +30 extra stamina and stamina regens 30% faster.",
  },
  {
    id: "mirror_ward",
    name: "MIRROR WARD",
    shortName: "WARD",
    icon: "🛡",
    color: "#44eeaa",
    badge: "PARRY MASTERY",
    description: "Shield lasts 40% longer and reflected projectiles deal 2× damage.",
  },
  {
    id: "ghost_step",
    name: "GHOST STEP",
    shortName: "GHOST",
    icon: "💨",
    color: "#aa88ff",
    badge: "PHASE DASH",
    description: "Longer dash i-frames and dashing through enemies deals 7 damage.",
  },
  {
    id: "vampiric",
    name: "CRIMSON TITHE",
    shortName: "TITHE",
    icon: "♥",
    color: "#ff3355",
    badge: "LIFE LEECH",
    description: "Every 5 kills restores 1 heart (up to 5 max).",
  },
  {
    id: "swift_charge",
    name: "SWIFT CHARGE",
    shortName: "SWIFT",
    icon: "✦",
    color: "#ff77dd",
    badge: "FAST HEAVY",
    description: "Heavy attacks charge 35% faster and cost 15 less stamina.",
  },
];

export function hasBlessing(id) {
  return state.activeBlessings.some((b) => b.id === id);
}

export function addBlessing(blessing) {
  if (!hasBlessing(blessing.id)) {
    state.activeBlessings.push(blessing);
  }
}

export function getBlessingOptions(count = 2, rng = Math.random) {
  const pool = BLESSINGS.filter((b) => !hasBlessing(b.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
