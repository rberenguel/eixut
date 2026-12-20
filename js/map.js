import {
  DIRS,
  DIR_DELTA,
  OPPOSITE_DIR,
  ROOM_TEMPLATES,
  rotateShapeForEntry,
} from "./modules/roomCatalog.js";
import { createMulberry32, deriveSeed } from "./modules/rng.js";

export class MapGenerator {
  constructor(width = 5, height = 7, runSeed = 1) {
    this.width = width;
    this.height = height;
    this.runSeed = runSeed >>> 0;
    this.rng = createMulberry32(deriveSeed(this.runSeed, "map"));
    this.grid = this.createGrid();
    this.draftCount = 0;
    this.draftsSinceLastSeal = 0;
    this.templateUsage = {};
    this.sealsRequired = 2;
  }

  createGrid() {
    const grid = [];
    for (let y = 0; y < this.height; y++) {
      grid[y] = [];
      for (let x = 0; x < this.width; x++) {
        grid[y][x] = null;
      }
    }
    return grid;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  getRoom(x, y) {
    if (!this.inBounds(x, y)) return null;
    return this.grid[y][x];
  }

  /**
   * Initialize a draftable abyss grid:
   * - Entrance Hall at bottom-center (3 open doors: N, W, E)
   * - Locked Boss Sanctum at top-center (accessible from S, W, E once unsealed)
   * - All other cells start empty and are drafted tile-by-tile through doors!
   */
  initBluePrince(width = 5, height = 7, runSeed = this.runSeed) {
    this.width = width;
    this.height = height;
    this.runSeed = runSeed >>> 0;
    this.rng = createMulberry32(deriveSeed(this.runSeed, "map", width, height));
    this.grid = this.createGrid();
    this.draftCount = 0;
    this.draftsSinceLastSeal = 0;
    this.templateUsage = {};
    this.sealsRequired = height >= 10 ? 3 : 2;

    const startX = Math.floor(width / 2);
    const startY = height - 1;
    this.startCoords = { x: startX, y: startY };
    this.sanctumCoords = { x: startX, y: 0 };

    this.grid[startY][startX] = {
      id: "entrance",
      name: "ASHEN GATE",
      type: "entrance",
      category: "entrance",
      icon: "▲",
      theme: "stone",
      accentColor: "#cccccc",
      doors: { north: true, east: true, south: false, west: true },
      cleared: true,
      visited: true,
      enemies: 0,
      splatters: [],
      items: [],
      sealBroken: false,
      rewardClaimed: false,
      layoutSeed: 0,
    };

    this.grid[0][startX] = {
      id: "sanctum",
      name: "THRONE OF CINDER",
      type: "sanctum",
      category: "sanctum",
      icon: "👑",
      theme: "sanctum",
      accentColor: "#ff1133",
      doors: { north: false, east: true, south: true, west: true },
      cleared: false,
      visited: false,
      isBossRoom: true,
      enemies: 1,
      splatters: [],
      items: [],
      layoutSeed: 99,
    };

    return this.startCoords;
  }

  /**
   * Returns what a given door in (x, y) leads to:
   * - "none": no door in this room, out of bounds, or adjacent drafted room has a solid wall
   * - "undrafted": leads to an empty in-bounds cell (triggers 3-card Room Draft!)
   * - "connected": leads to an already-drafted connected room
   * - "sanctum": leads directly to the Boss Sanctum
   */
  getDoorStatus(x, y, dir) {
    const room = this.getRoom(x, y);
    if (!room || !room.doors || !room.doors[dir]) return "none";

    const { dx, dy } = DIR_DELTA[dir];
    const nx = x + dx;
    const ny = y + dy;
    if (!this.inBounds(nx, ny)) return "none";

    const neighbor = this.getRoom(nx, ny);
    if (!neighbor) return "undrafted";

    const opp = OPPOSITE_DIR[dir];
    if (!neighbor.doors || !neighbor.doors[opp]) return "none";

    if (neighbor.type === "sanctum") return "sanctum";
    return "connected";
  }

  /**
   * Count total open frontier doors (leading to empty cells) across the whole drafted map,
   * optionally excluding a specific target cell (tx, ty) being drafted right now.
   */
  countOpenFrontiers(excludeTargetX = -1, excludeTargetY = -1) {
    const frontierCells = new Set();
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const room = this.grid[y][x];
        if (!room || room.type === "sanctum") continue;
        for (const dir of DIRS) {
          if (this.getDoorStatus(x, y, dir) === "undrafted") {
            const nx = x + DIR_DELTA[dir].dx;
            const ny = y + DIR_DELTA[dir].dy;
            if (nx === excludeTargetX && ny === excludeTargetY) continue;
            frontierCells.add(`${nx},${ny}`);
          }
        }
      }
    }
    return frontierCells.size;
  }

  isSanctumReachable() {
    const { x: sx, y: sy } = this.sanctumCoords;
    for (const dir of ["south", "east", "west"]) {
      const nx = sx + DIR_DELTA[dir].dx;
      const ny = sy + DIR_DELTA[dir].dy;
      const neighbor = this.getRoom(nx, ny);
      if (neighbor && neighbor.doors[OPPOSITE_DIR[dir]]) {
        return true;
      }
    }
    return false;
  }

  countActiveSealRoomsOnMap() {
    let count = 0;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const room = this.grid[y][x];
        if (room && room.category === "seal") count++;
      }
    }
    return count;
  }

  /**
   * Count how many useful onward exits a candidate door layout would create from (tx, ty)
   * (excluding the entry door back to the room we came from).
   */
  evaluateCandidateExits(tx, ty, doors, enterFromDir) {
    let openEmpty = 0;
    let connectsSanctum = false;
    let connectsExisting = 0;

    for (const dir of DIRS) {
      if (dir === enterFromDir || !doors[dir]) continue;
      const nx = tx + DIR_DELTA[dir].dx;
      const ny = ty + DIR_DELTA[dir].dy;
      if (!this.inBounds(nx, ny)) continue;
      const neighbor = this.getRoom(nx, ny);
      if (!neighbor) {
        openEmpty++;
      } else if (neighbor.type === "sanctum" && neighbor.doors[OPPOSITE_DIR[dir]]) {
        connectsSanctum = true;
      } else if (neighbor.doors[OPPOSITE_DIR[dir]]) {
        connectsExisting++;
      }
    }

    return { openEmpty, connectsSanctum, connectsExisting };
  }

  /**
   * Generate 3 Blue Prince room draft options for empty cell (tx, ty) entered from `enterFromDir`.
   */
  generateDraftOptions(tx, ty, enterFromDir, sealsBroken = 0) {
    const otherFrontiers = this.countOpenFrontiers(tx, ty);
    const sanctumConnected = this.isSanctumReachable();
    const needsGuaranteedExit = otherFrontiers === 0 && !sanctumConnected;

    const totalSealsAvailable = this.countActiveSealRoomsOnMap();
    const sealsStillNeeded = Math.max(0, this.sealsRequired - totalSealsAvailable);
    const closeToSanctum = ty <= 2;
    const forceSealCard =
      sealsStillNeeded > 0 &&
      (this.draftsSinceLastSeal >= 2 || (closeToSanctum && this.draftsSinceLastSeal >= 1));

    // Depth factor: rows closer to y=0 (Sanctum) scale up enemy count gently
    const progressNorth = 1 - ty / Math.max(1, this.height - 1);

    const buildCard = (template) => {
      let shape = template.shape;
      let doors = rotateShapeForEntry(shape, enterFromDir);
      let evalRes = this.evaluateCandidateExits(tx, ty, doors, enterFromDir);

      // Auto-mirror L-turns if the chosen turn goes straight into an outer map wall
      if ((shape === "left" || shape === "right") && evalRes.openEmpty === 0 && !evalRes.connectsSanctum) {
        const flipped = shape === "left" ? "right" : "left";
        const flippedDoors = rotateShapeForEntry(flipped, enterFromDir);
        const flippedEval = this.evaluateCandidateExits(tx, ty, flippedDoors, enterFromDir);
        if (flippedEval.openEmpty > 0 || flippedEval.connectsSanctum) {
          shape = flipped;
          doors = flippedDoors;
          evalRes = flippedEval;
        }
      }

      const depthBonus =
        template.baseEnemies > 0 && progressNorth > 0.55 ? 1 : 0;
      const enemies =
        template.baseEnemies === 0 ? 0 : Math.min(5, template.baseEnemies + depthBonus);

      return {
        template,
        shape,
        doors,
        enterFromDir,
        targetX: tx,
        targetY: ty,
        enemies,
        openEmpty: evalRes.openEmpty,
        connectsSanctum: evalRes.connectsSanctum,
        connectsExisting: evalRes.connectsExisting,
        validOnward: evalRes.openEmpty > 0 || evalRes.connectsSanctum,
      };
    };

    const eligible = ROOM_TEMPLATES.filter((t) => {
      const used = this.templateUsage[t.id] || 0;
      if (used >= t.maxPerRun) return false;
      // Don't offer extra Seal rooms once all required seals already exist on the map
      if (t.category === "seal" && sealsStillNeeded <= 0) return false;
      return true;
    }).map(buildCard);

    const pickWeighted = (pool, usedIds) => {
      const filtered = pool.filter((c) => !usedIds.has(c.template.id));
      if (filtered.length === 0) return null;
      let totalWeight = 0;
      for (const c of filtered) {
        let w = c.template.weight;
        // Slightly boost cards that connect directly to the Sanctum when adjacent!
        if (c.connectsSanctum) w *= 2.5;
        // Penalize cards whose exits are completely walled off unless they are intentional dead-ends
        if (c.template.shape !== "deadend" && !c.validOnward && c.connectsExisting === 0) {
          w *= 0.15;
        }
        totalWeight += w;
      }
      let r = this.rng() * totalWeight;
      for (const c of filtered) {
        let w = c.template.weight;
        if (c.connectsSanctum) w *= 2.5;
        if (c.template.shape !== "deadend" && !c.validOnward && c.connectsExisting === 0) {
          w *= 0.15;
        }
        r -= w;
        if (r <= 0) return c;
      }
      return filtered[filtered.length - 1];
    };

    const cards = [];
    const usedIds = new Set();

    // Slot 1: Guaranteed onward path if last frontier (or high-connectivity corridor)
    if (needsGuaranteedExit) {
      const onwardPool = eligible.filter((c) => c.validOnward);
      const picked = pickWeighted(onwardPool, usedIds);
      if (picked) {
        cards.push(picked);
        usedIds.add(picked.template.id);
      }
    }

    // Slot 2: Guaranteed Seal room if player needs one and hasn't seen one recently
    if (forceSealCard && cards.length < 3) {
      const sealPool = eligible.filter(
        (c) => c.template.category === "seal" && (!needsGuaranteedExit || c.validOnward),
      );
      const fallbackSealPool = eligible.filter((c) => c.template.category === "seal");
      const picked =
        pickWeighted(sealPool, usedIds) || pickWeighted(fallbackSealPool, usedIds);
      if (picked) {
        cards.push(picked);
        usedIds.add(picked.template.id);
      }
    }

    // Encourage 1 special/reward tile (Armory, Forge, Chapel, Seal) alongside combat corridors
    if (cards.length < 2) {
      const specialPool = eligible.filter((c) =>
        ["armory", "forge", "chapel", "seal"].includes(c.template.category),
      );
      if (this.rng() < 0.72) {
        const picked = pickWeighted(specialPool, usedIds);
        if (picked) {
          cards.push(picked);
          usedIds.add(picked.template.id);
        }
      }
    }

    // Fill remaining slots up to 3, preferring variety and valid onward paths
    let safety = 0;
    while (cards.length < 3 && safety < 20) {
      safety++;
      const hasOnward = cards.some((c) => c.validOnward);
      const pool =
        !hasOnward && eligible.some((c) => c.validOnward && !usedIds.has(c.template.id))
          ? eligible.filter((c) => c.validOnward)
          : eligible;
      const picked = pickWeighted(pool, usedIds);
      if (!picked) break;
      cards.push(picked);
      usedIds.add(picked.template.id);
    }

    // Shuffle card display order deterministically with the run's Mulberry32 PRNG
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }

    return cards;
  }

  /**
   * Place a drafted card into the grid at (card.targetX, card.targetY) and return the new room object.
   */
  placeDraftedRoom(card) {
    const { targetX: x, targetY: y, template, doors, enemies } = card;
    this.draftCount++;
    this.templateUsage[template.id] = (this.templateUsage[template.id] || 0) + 1;

    if (template.category === "seal") {
      this.draftsSinceLastSeal = 0;
    } else {
      this.draftsSinceLastSeal++;
    }

    const room = {
      id: template.id,
      name: template.name,
      type: template.category === "chapel" ? "safe" : "normal",
      category: template.category,
      icon: template.icon,
      theme: template.theme,
      accentColor: template.accentColor,
      doors: { ...doors },
      cleared: enemies === 0,
      visited: true,
      enemies,
      grantsDie: Boolean(template.grantsDie),
      grantsDiceCount: template.grantsDiceCount || 0,
      splatters: [],
      items: [],
      sealBroken: false,
      rewardClaimed: false,
      armoryOffers: null,
      forgeOffers: null,
      roomSeed: deriveSeed(this.runSeed, "room", x, y, template.id),
      layoutSeed: deriveSeed(this.runSeed, "layout", x, y) % 1000,
    };

    this.grid[y][x] = room;
    return room;
  }
}
