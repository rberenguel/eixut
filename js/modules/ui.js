import { state } from "./state.js";
import {
  PLAYER_MAX_ENERGY,
  ENERGY_COST_ATTACK,
  ENERGY_COST_SHIELD,
  ENERGY_COST_HARD_ATTACK,
} from "./constants.js";
import { DIRS, DIR_DELTA } from "./roomCatalog.js";

let energyFlashTimeout = null;
let toastTimeout = null;

export function showToast(message, durationMs = 2000, borderColor = null) {
  const el = document.getElementById("toastBanner");
  if (!el) return;
  el.textContent = message;
  el.style.borderColor = borderColor || "rgba(255, 255, 255, 0.28)";
  el.classList.add("visible");
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    el.classList.remove("visible");
  }, durationMs);
}

export function updateUI() {
  const healthElement = document.getElementById("healthDisplay");
  const killsElement = document.getElementById("killsDisplay");
  const shotgunElement = document.getElementById("shotgunDisplay");
  const sealsElement = document.getElementById("sealsDisplay");
  const diceElement = document.getElementById("diceDisplay");
  const weaponElement = document.getElementById("weaponDisplay");
  const roomNameElement = document.getElementById("roomNameDisplay");
  const blessingsElement = document.getElementById("blessingsDisplay");

  if (healthElement) {
    healthElement.innerText = "❤️".repeat(Math.max(0, state.playerHealth));
  }
  if (killsElement) {
    killsElement.innerText = "KILLS: " + state.enemiesKilled;
  }
  if (sealsElement) {
    const unsealed = state.sealsBroken >= state.sealsRequired;
    sealsElement.innerText = unsealed
      ? `◈ UNSEALED`
      : `◈ ${state.sealsBroken}/${state.sealsRequired}`;
    sealsElement.classList.toggle("unsealed", unsealed);
  }
  if (diceElement) {
    diceElement.innerText = `🎲 ${state.rerollDice}`;
  }
  if (weaponElement) {
    weaponElement.innerText = (state.equippedWeapon || "sword").toUpperCase();
  }
  if (roomNameElement && state.map) {
    const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
    roomNameElement.innerText = room ? room.name : "";
  }
  if (shotgunElement) {
    shotgunElement.innerText = "";
  }
  if (blessingsElement) {
    blessingsElement.innerText = state.activeBlessings
      .map((b) => `✦ ${b.shortName}`)
      .join("  ");
  }

  updateMinimap();
}

export function updateBossHud(boss) {
  const hud = document.getElementById("bossHud");
  const fill = document.getElementById("bossHealthFill");
  const nameEl = document.getElementById("bossName");
  if (!hud || !fill) return;
  if (!boss || boss.health <= 0) {
    hud.style.display = "none";
    return;
  }
  hud.style.display = "block";
  if (nameEl) {
    nameEl.innerText =
      boss.phase >= 2
        ? "THE HOLLOW WARDEN · ENRAGED"
        : "THE HOLLOW WARDEN";
  }
  const pct = Math.max(0, (boss.health / boss.maxHealth) * 100);
  fill.style.width = `${pct}%`;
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

/**
 * Shared map grid renderer used by both the corner minimap and the Draft modal map.
 */
function renderMapGrid(gridEl, { targetCoords = null, previewCard = null } = {}) {
  if (!gridEl || !state.map) return;

  const { width, height } = state.map;
  gridEl.style.gridTemplateColumns = `repeat(${width}, auto)`;
  gridEl.innerHTML = "";

  // Precompute frontier empty cells reachable from existing drafted rooms
  const frontierSet = new Set();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = state.map.getRoom(x, y);
      if (!r || r.type === "sanctum") continue;
      for (const dir of DIRS) {
        if (state.map.getDoorStatus(x, y, dir) === "undrafted") {
          frontierSet.add(`${x + DIR_DELTA[dir].dx},${y + DIR_DELTA[dir].dy}`);
        }
      }
    }
  }

  const unsealed = state.sealsBroken >= state.sealsRequired;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = document.createElement("div");
      cell.className = "mm-cell";
      const room = state.map.getRoom(x, y);
      const isTarget =
        targetCoords && targetCoords.x === x && targetCoords.y === y;

      if (isTarget) {
        cell.classList.add("target");
        if (previewCard) {
          cell.textContent = previewCard.template.icon;
          cell.style.borderColor = previewCard.template.accentColor;
          for (const dir of DIRS) {
            if (previewCard.doors[dir]) {
              const notch = document.createElement("span");
              notch.className = "mm-door undrafted " + dir[0];
              cell.appendChild(notch);
            }
          }
        } else {
          cell.textContent = "?";
        }
      } else if (room) {
        cell.classList.add("drafted");
        if (room.cleared) cell.classList.add("cleared");
        if (room.type === "sanctum") {
          cell.classList.add("sanctum");
          if (unsealed) cell.classList.add("unsealed");
          cell.textContent = "👑";
        } else if (room.category === "seal") {
          cell.classList.add("seal");
          if (room.sealBroken) cell.classList.add("broken");
          cell.textContent = "◈";
        } else if (room.category === "armory") {
          cell.classList.add("armory");
          cell.textContent = "⚒";
        } else if (room.category === "forge") {
          cell.classList.add("forge");
          cell.textContent = "✦";
        } else if (room.category === "chapel") {
          cell.classList.add("chapel");
          cell.textContent = "♥";
        } else if (room.category === "hazard") {
          cell.classList.add("hazard");
          cell.textContent = "🔥";
        } else if (room.type === "entrance") {
          cell.textContent = "▲";
        }

        if (room.type !== "sanctum") {
          for (const dir of DIRS) {
            const status = state.map.getDoorStatus(x, y, dir);
            if (status !== "none") {
              const notch = document.createElement("span");
              notch.className = `mm-door ${dir[0]}${status === "undrafted" ? " undrafted" : ""}`;
              cell.appendChild(notch);
            }
          }
        }
      } else if (frontierSet.has(`${x},${y}`)) {
        cell.classList.add("frontier");
      }

      if (state.currentRoom.x === x && state.currentRoom.y === y) {
        cell.classList.add("current");
      }

      gridEl.appendChild(cell);
    }
  }
}

/**
 * Render the live minimap in the top-right corner.
 */
export function updateMinimap() {
  const container = document.getElementById("minimapContainer");
  const gridEl = document.getElementById("minimapGrid");
  if (!container || !gridEl || !state.map) return;

  if (state.gameState === "paused") {
    container.style.display = "none";
    return;
  }
  container.style.display = "block";
  renderMapGrid(gridEl);
}

/**
 * Generate a crisp SVG floorplan icon for a Blue Prince draft card.
 */
function buildRoomBlueprintSvg(card) {
  const { doors, enterFromDir, template } = card;
  const accent = template.accentColor || "#66bbff";

  const doorSvg = (dir) => {
    if (!doors[dir]) return "";
    const isEntry = dir === enterFromDir;
    const color = isEntry ? "#ffffff" : "#33ccff";
    if (dir === "north") {
      return `<rect x="30" y="5" width="20" height="8" fill="${color}" rx="1"/>`;
    }
    if (dir === "south") {
      return `<rect x="30" y="67" width="20" height="8" fill="${color}" rx="1"/>`;
    }
    if (dir === "west") {
      return `<rect x="5" y="30" width="8" height="20" fill="${color}" rx="1"/>`;
    }
    if (dir === "east") {
      return `<rect x="67" y="30" width="8" height="20" fill="${color}" rx="1"/>`;
    }
    return "";
  };

  return `
    <svg class="draft-card-svg" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="10" width="60" height="60" rx="4" fill="rgba(22,26,38,0.95)" stroke="${accent}" stroke-width="2.5"/>
      ${doorSvg("north")}
      ${doorSvg("south")}
      ${doorSvg("west")}
      ${doorSvg("east")}
      <text x="40" y="47" text-anchor="middle" fill="${accent}" font-size="22" font-family="monospace">${template.icon}</text>
    </svg>
  `;
}

/**
 * Show the Blue Prince 3-Card Room Draft Modal.
 */
export function showDraftModal(pendingDraft, onSelect, onReroll, onCancel) {
  const modal = document.getElementById("draftModal");
  const cardsEl = document.getElementById("draftCards");
  const draftMapGrid = document.getElementById("draftMapGrid");
  const subtitleEl = document.getElementById("draftSubtitle");
  const rerollBtn = document.getElementById("draftRerollBtn");
  const cancelBtn = document.getElementById("draftCancelBtn");
  if (!modal || !cardsEl) return;

  const targetCoords = { x: pendingDraft.targetX, y: pendingDraft.targetY };
  renderMapGrid(draftMapGrid, { targetCoords });

  const dirLabel = pendingDraft.dir.toUpperCase();
  const sealsLeft = Math.max(0, state.sealsRequired - state.sealsBroken);
  subtitleEl.textContent =
    sealsLeft > 0
      ? `HEADING ${dirLabel} · ${sealsLeft} SEAL${sealsLeft > 1 ? "S" : ""} REMAINING`
      : `HEADING ${dirLabel} · THRONE UNSEALED`;

  cardsEl.innerHTML = "";

  pendingDraft.options.forEach((card) => {
    const btn = document.createElement("button");
    btn.className = "draft-card";
    btn.style.borderColor = card.template.accentColor;

    const exitCount = Object.values(card.doors).filter(Boolean).length - 1;
    const exitLabel =
      exitCount === 0
        ? "DEAD END"
        : `${exitCount} NEW EXIT${exitCount > 1 ? "S" : ""}`;
    const enemyLabel =
      card.enemies === 0
        ? "SAFE"
        : `${card.enemies} ENEM${card.enemies > 1 ? "IES" : "Y"}`;

    btn.innerHTML = `
      <div class="draft-card-title" style="color:${card.template.accentColor}">${card.template.name}</div>
      ${buildRoomBlueprintSvg(card)}
      <div class="draft-card-badge">${exitLabel} · ${enemyLabel}</div>
      ${
        card.connectsSanctum
          ? `<div class="draft-card-sanctum-tag">👑 CONNECTS TO THRONE</div>`
          : ""
      }
      <div class="draft-card-meta">${card.template.rewardText}</div>
    `;

    btn.addEventListener("mouseenter", () => {
      renderMapGrid(draftMapGrid, { targetCoords, previewCard: card });
    });
    btn.addEventListener("mouseleave", () => {
      renderMapGrid(draftMapGrid, { targetCoords });
    });

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      hideDraftModal();
      onSelect(card);
    });
    cardsEl.appendChild(btn);
  });

  rerollBtn.textContent = `REROLL (🎲 ${state.rerollDice})`;
  rerollBtn.disabled = state.rerollDice <= 0;
  rerollBtn.onclick = (e) => {
    e.stopPropagation();
    if (state.rerollDice > 0) onReroll();
  };

  cancelBtn.onclick = (e) => {
    e.stopPropagation();
    hideDraftModal();
    onCancel();
  };

  modal.style.display = "flex";
}

export function hideDraftModal() {
  const modal = document.getElementById("draftModal");
  if (modal) modal.style.display = "none";
}

/**
 * Reusable sleek card picker for Forge Blessings & Armory Weapons.
 */
export function showChoiceModal(title, subtitle, items, onPick, onSkip) {
  const modal = document.getElementById("choiceModal");
  const titleEl = document.getElementById("choiceTitle");
  const subtitleEl = document.getElementById("choiceSubtitle");
  const cardsEl = document.getElementById("choiceCards");
  const skipBtn = document.getElementById("choiceSkipBtn");
  if (!modal || !cardsEl) return;

  titleEl.textContent = title;
  subtitleEl.textContent = subtitle;
  cardsEl.innerHTML = "";

  items.forEach((item) => {
    const btn = document.createElement("button");
    btn.className = "draft-card";
    btn.style.borderColor = item.color || "#cc66ff";
    btn.innerHTML = `
      <div class="draft-card-title" style="color:${item.color || "#fff"}">${item.name}</div>
      <div style="font-size:32px;line-height:1.2">${item.icon || "✦"}</div>
      ${item.badge ? `<div class="draft-card-badge">${item.badge}</div>` : ""}
      <div class="draft-card-meta">${item.description}</div>
    `;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      hideChoiceModal();
      onPick(item);
    });
    cardsEl.appendChild(btn);
  });

  skipBtn.onclick = (e) => {
    e.stopPropagation();
    hideChoiceModal();
    if (onSkip) onSkip();
  };

  modal.onclick = (e) => {
    if (e.target === modal) {
      hideChoiceModal();
      if (onSkip) onSkip();
    }
  };

  modal.style.display = "flex";
}

export function hideChoiceModal() {
  const modal = document.getElementById("choiceModal");
  if (modal) modal.style.display = "none";
}
