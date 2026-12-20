import { state } from "./state.js";
import {
  PLAYER_MAX_ENERGY,
  ENERGY_COST_ATTACK,
  ENERGY_COST_SHIELD,
  ENERGY_COST_HARD_ATTACK,
} from "./constants.js";

let energyFlashTimeout = null;

export function updateUI() {
  const healthElement = document.getElementById("healthDisplay");
  const killsElement = document.getElementById("killsDisplay");
  const shotgunElement = document.getElementById("shotgunDisplay");

  healthElement.innerText =
    "HEALTH: " + "❤️".repeat(Math.max(0, state.playerHealth));
  killsElement.innerText = "KILLS: " + state.enemiesKilled;

  if (state.hasShotgun) {
    shotgunElement.innerText = "SHELLS: " + "💥".repeat(state.shotgunAmmo);
  } else {
    shotgunElement.innerText = "";
  }
}

export function updateEnergyBar() {
  const cooldownBar = document.getElementById("cooldownBar");
  if (!cooldownBar) return;

  const pct = (state.playerEnergy / PLAYER_MAX_ENERGY) * 100;
  cooldownBar.style.width = `${pct}%`;

  if (!cooldownBar.classList.contains("energy-flash")) {
    if (state.playerEnergy >= ENERGY_COST_HARD_ATTACK) {
      cooldownBar.style.backgroundColor = "#00ddff";
    } else if (state.playerEnergy >= ENERGY_COST_SHIELD) {
      cooldownBar.style.backgroundColor = "#00cc88";
    } else if (state.playerEnergy >= ENERGY_COST_ATTACK) {
      cooldownBar.style.backgroundColor = "#0099dd";
    } else {
      cooldownBar.style.backgroundColor = "#cc4422";
    }
  }
}

export function flashEnergyBar() {
  const container = document.getElementById("cooldownContainer");
  const bar = document.getElementById("cooldownBar");
  if (!container || !bar) return;

  container.classList.add("energy-denied");
  bar.classList.add("energy-flash");
  if (energyFlashTimeout) clearTimeout(energyFlashTimeout);
  energyFlashTimeout = setTimeout(() => {
    container.classList.remove("energy-denied");
    bar.classList.remove("energy-flash");
  }, 180);
}
