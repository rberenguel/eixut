import { state } from "./state.js";
import { ARENA_WIDTH, ARENA_DEPTH, PLAYER_SIZE } from "./constants.js";
import { generateFloorTexture } from "./textureGenerator.js";

export function createDoors() {
  state.doors = {};
  const doorGeometry = new THREE.BoxGeometry(3.8, 1.5, 0.4);
  const doorMaterial = new THREE.MeshStandardMaterial({
    color: 0x555555,
    emissive: 0x111111,
    roughness: 0.4,
    transparent: true,
    opacity: 0.65,
  });

  const createDoor = (name, position, rotationY = 0) => {
    const door = new THREE.Mesh(doorGeometry, doorMaterial.clone());
    door.position.copy(position);
    door.rotation.y = rotationY;
    door.visible = true;
    door.name = name;
    door.castShadow = true;

    const edges = new THREE.EdgesGeometry(doorGeometry);
    door.add(
      new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x000000 }),
      ),
    );

    state.scene.add(door);
    state.doors[name] = door;
  };

  createDoor("north", new THREE.Vector3(0, 0.75, -ARENA_DEPTH / 2));
  createDoor("south", new THREE.Vector3(0, 0.75, ARENA_DEPTH / 2));
  createDoor("east", new THREE.Vector3(ARENA_WIDTH / 2, 0.75, 0), Math.PI / 2);
  createDoor("west", new THREE.Vector3(-ARENA_WIDTH / 2, 0.75, 0), Math.PI / 2);

  state.doors.special = new THREE.Group();
  state.doors.special.visible = false;
  state.scene.add(state.doors.special);
}

export function createArena() {
  const halfWidth = ARENA_WIDTH / 2;
  const halfDepth = ARENA_DEPTH / 2;

  const floorTex = generateFloorTexture(512, 6);
  const floorGeo = new THREE.PlaneGeometry(ARENA_WIDTH, ARENA_DEPTH);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.92,
    metalness: 0.05,
  });
  state.arenaFloor = new THREE.Mesh(floorGeo, floorMat);
  state.arenaFloor.rotation.x = -Math.PI / 2;
  state.arenaFloor.position.y = 0;
  state.arenaFloor.receiveShadow = true;
  state.scene.add(state.arenaFloor);

  const plinthGeo = new THREE.BoxGeometry(
    ARENA_WIDTH + 0.5,
    1.8,
    ARENA_DEPTH + 0.5,
  );
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x0d0d11,
    roughness: 0.95,
    metalness: 0.05,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = -0.92;
  plinth.receiveShadow = true;
  state.scene.add(plinth);

  const bollardGeo = new THREE.BoxGeometry(0.65, 1.1, 0.65);
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c22,
    roughness: 0.85,
  });
  const corners = [
    [-halfWidth - 0.15, -halfDepth - 0.15],
    [halfWidth + 0.15, -halfDepth - 0.15],
    [-halfWidth - 0.15, halfDepth + 0.15],
    [halfWidth + 0.15, halfDepth + 0.15],
  ];
  for (const [cx, cz] of corners) {
    const bollard = new THREE.Mesh(bollardGeo, bollardMat);
    bollard.position.set(cx, 0.45, cz);
    bollard.castShadow = true;
    bollard.receiveShadow = true;
    bollard.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(bollardGeo),
        new THREE.LineBasicMaterial({ color: 0x331115 }),
      ),
    );
    state.scene.add(bollard);
  }

  const points = [
    new THREE.Vector3(-halfWidth, 0.03, -halfDepth),
    new THREE.Vector3(halfWidth, 0.03, -halfDepth),
    new THREE.Vector3(halfWidth, 0.03, halfDepth),
    new THREE.Vector3(-halfWidth, 0.03, halfDepth),
    new THREE.Vector3(-halfWidth, 0.03, -halfDepth),
  ];
  const material = new THREE.LineBasicMaterial({
    color: 0xcc1122,
    linewidth: 1,
  });
  state.arenaBounds = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    material,
  );
  state.scene.add(state.arenaBounds);
}

export function clearObstacles() {
  state.obstacles.forEach((obstacle) => {
    state.scene.remove(obstacle);
  });
  state.obstacles = [];

  if (state.roomDecor) {
    state.roomDecor.forEach((obj) => state.scene.remove(obj));
    state.roomDecor = [];
  }
  if (state.roomInteractable && state.roomInteractable.mesh) {
    state.scene.remove(state.roomInteractable.mesh);
    state.roomInteractable = null;
  }
  if (state.roomHazards) {
    state.roomHazards.forEach((h) => {
      if (h.mesh) state.scene.remove(h.mesh);
    });
    state.roomHazards = [];
  }
}

function addMonolith(x, z, w, h, d, bodyMat, trimMat) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const obstacle = new THREE.Mesh(geo, bodyMat);
  obstacle.position.set(x, h / 2, z);
  obstacle.castShadow = true;
  obstacle.receiveShadow = true;

  obstacle.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x050508 }),
    ),
  );

  const trimGeo = new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08);
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = h / 2 + 0.04;
  trim.receiveShadow = true;
  obstacle.add(trim);

  obstacle.updateMatrixWorld(true);
  obstacle.userData.box = new THREE.Box3().setFromObject(obstacle);

  state.scene.add(obstacle);
  state.obstacles.push(obstacle);
}

function addBrazier(x, z, flameHex = 0xff6622) {
  const group = new THREE.Group();
  const standGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.72, 6);
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x1e1e26,
    roughness: 0.75,
    metalness: 0.3,
  });
  const stand = new THREE.Mesh(standGeo, standMat);
  stand.position.y = 0.36;
  stand.castShadow = true;
  stand.receiveShadow = true;
  group.add(stand);

  const flameGeo = new THREE.OctahedronGeometry(0.22, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: flameHex });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.y = 0.88;
  group.add(flame);

  const light = new THREE.PointLight(flameHex, 0.85, 6.5);
  light.position.y = 1.05;
  group.add(light);

  group.position.set(x, 0, z);
  group.userData.flame = flame;
  group.userData.light = light;
  group.userData.phase = Math.random() * Math.PI * 2;
  state.scene.add(group);
  state.roomDecor.push(group);
}

function addFloorRunner(width, length, colorHex, zOffset = 0) {
  const geo = new THREE.PlaneGeometry(width, length);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.95,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const runner = new THREE.Mesh(geo, mat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.012, zOffset);
  runner.receiveShadow = true;
  state.scene.add(runner);
  state.roomDecor.push(runner);
}

function addFireGrate(x, z, phaseOffset = 0) {
  const size = 2.4;
  const group = new THREE.Group();

  const frameGeo = new THREE.BoxGeometry(size, 0.06, size);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1b1718,
    roughness: 0.85,
    metalness: 0.4,
  });
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.y = 0.02;
  frame.receiveShadow = true;
  group.add(frame);

  // Glowing coal bed underneath grate bars
  const glowGeo = new THREE.PlaneGeometry(size * 0.84, size * 0.84);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x330a04,
    transparent: true,
    opacity: 0.85,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.055;
  group.add(glow);

  // Flame spikes that erupt during active phase
  const flamesGroup = new THREE.Group();
  const spikeGeo = new THREE.ConeGeometry(0.24, 1.35, 5);
  const spikeMat = new THREE.MeshBasicMaterial({
    color: 0xff5511,
    transparent: true,
    opacity: 0.9,
  });
  const offsets = [
    [-0.55, -0.55],
    [0.55, -0.55],
    [0, 0],
    [-0.55, 0.55],
    [0.55, 0.55],
  ];
  for (const [ox, oz] of offsets) {
    const spike = new THREE.Mesh(spikeGeo, spikeMat);
    spike.position.set(ox, 0.65, oz);
    flamesGroup.add(spike);
  }
  flamesGroup.visible = false;
  group.add(flamesGroup);

  group.position.set(x, 0, z);
  state.scene.add(group);

  state.roomHazards.push({
    type: "fire",
    mesh: group,
    glowMat,
    flamesGroup,
    position: group.position,
    halfSize: size * 0.46,
    timer: phaseOffset,
    phase: "idle", // 'idle' -> 'warning' -> 'active'
    damageTickTimer: 0,
  });
}

export function createInteractablePedestal(type, used = false, posX = 0, posZ = -1.8) {
  if (state.roomInteractable && state.roomInteractable.mesh) {
    state.scene.remove(state.roomInteractable.mesh);
    state.roomInteractable = null;
  }

  const palette = {
    seal: { base: 0x281820, crystal: 0xff2244, emissive: 0xaa0022, light: 0xff2244 },
    armory: { base: 0x262018, crystal: 0xffaa33, emissive: 0x884400, light: 0xffaa33 },
    forge: { base: 0x20182a, crystal: 0xcc66ff, emissive: 0x6611aa, light: 0xcc66ff },
    chapel: { base: 0x182822, crystal: 0x44ee88, emissive: 0x117744, light: 0x44ee88 },
  }[type] || { base: 0x222228, crystal: 0xffffff, emissive: 0x444444, light: 0xffffff };

  const group = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.68, 0.88, 0.46, 6);
  const baseMat = new THREE.MeshStandardMaterial({
    color: palette.base,
    roughness: 0.72,
    metalness: 0.15,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.23;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const crystalGeo =
    type === "armory"
      ? new THREE.BoxGeometry(0.24, 0.95, 0.24)
      : type === "chapel"
        ? new THREE.DodecahedronGeometry(0.42, 0)
        : new THREE.OctahedronGeometry(0.5, 0);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: used ? 0x33333b : palette.crystal,
    emissive: used ? 0x000000 : palette.emissive,
    roughness: 0.25,
    metalness: 0.25,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.position.y = 1.42;
  crystal.castShadow = true;
  group.add(crystal);

  // Ground halo ring inviting interaction
  const haloGeo = new THREE.RingGeometry(0.95, 1.15, 28);
  const haloMat = new THREE.MeshBasicMaterial({
    color: palette.crystal,
    transparent: true,
    opacity: used ? 0.0 : 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  group.add(halo);

  let light = null;
  if (!used) {
    light = new THREE.PointLight(palette.light, 1.6, 8);
    light.position.y = 1.55;
    group.add(light);
  }

  group.position.set(posX, 0, posZ);
  state.scene.add(group);
  state.roomInteractable = {
    type,
    mesh: group,
    crystal,
    halo,
    light,
    used,
    position: group.position,
    time: 0,
  };
}

export function createObstacles() {
  clearObstacles();
  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (!room) return;

  const rx = state.currentRoom.x;
  const ry = state.currentRoom.y;
  const seed = room.layoutSeed || Math.abs(rx * 7 + ry * 13);

  // Subtle floor tinting per room theme so every archetype feels immediately distinct
  if (state.arenaFloor && state.arenaFloor.material) {
    const floorTints = {
      stone: 0xffffff,
      crypt: 0xdbe2f0,
      cloister: 0xd0e4f2,
      ossuary: 0xf0d2d8,
      furnace: 0xf4d8c8,
      seal: 0xf2ccd4,
      armory: 0xf2e4cc,
      forge: 0xe6d4f5,
      chapel: 0xd2f0e0,
      sanctum: 0xffc8d0,
    };
    state.arenaFloor.material.color.setHex(floorTints[room.theme] || 0xffffff);
  }

  const hue = Math.abs(Math.sin(rx * 0.55 + ry * 0.37));
  const stoneColor = new THREE.Color().setHSL(hue, 0.18, 0.16);
  const trimColor = new THREE.Color().setHSL(hue, 0.35, 0.28);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: 0.85,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.7,
    metalness: 0.15,
  });

  if (room.type === "entrance") {
    addFloorRunner(2.4, ARENA_DEPTH - 2, 0x3b1018, 0);
    addBrazier(-5.6, -5.6, 0xff7733);
    addBrazier(5.6, -5.6, 0xff7733);
    return;
  }

  if (room.type === "sanctum") {
    addFloorRunner(3.2, ARENA_DEPTH - 1.5, 0x550814, 0);
    addMonolith(-4.4, -4.4, 1.3, 2.5, 1.3, bodyMat, trimMat);
    addMonolith(4.4, -4.4, 1.3, 2.5, 1.3, bodyMat, trimMat);
    addMonolith(-4.4, 4.4, 1.3, 2.5, 1.3, bodyMat, trimMat);
    addMonolith(4.4, 4.4, 1.3, 2.5, 1.3, bodyMat, trimMat);
    addBrazier(-5.8, -5.8, 0xff2244);
    addBrazier(5.8, -5.8, 0xff2244);
    addBrazier(-5.8, 5.8, 0xff2244);
    addBrazier(5.8, 5.8, 0xff2244);
    return;
  }

  if (room.category === "seal") {
    addFloorRunner(2.0, 9.0, 0x4a0c1a, -1.2);
    addMonolith(-3.4, 1.4, 1.3, 2.0, 1.3, bodyMat, trimMat);
    addMonolith(3.4, 1.4, 1.3, 2.0, 1.3, bodyMat, trimMat);
    addBrazier(-5.5, -5.5, 0xff2244);
    addBrazier(5.5, -5.5, 0xff2244);
    createInteractablePedestal("seal", Boolean(room.sealBroken), 0, -1.6);
    return;
  }

  if (room.category === "armory") {
    addFloorRunner(2.2, 8.0, 0x3d2a12, -1.0);
    addMonolith(-3.6, -1.6, 1.1, 1.8, 1.1, bodyMat, trimMat);
    addMonolith(3.6, -1.6, 1.1, 1.8, 1.1, bodyMat, trimMat);
    addBrazier(-5.4, -5.4, 0xffaa33);
    addBrazier(5.4, -5.4, 0xffaa33);
    createInteractablePedestal("armory", Boolean(room.rewardClaimed), 0, -1.2);
    return;
  }

  if (room.category === "forge") {
    addFloorRunner(2.2, 8.0, 0x2c1444, -1.0);
    addMonolith(-3.5, 1.6, 1.2, 1.9, 1.2, bodyMat, trimMat);
    addMonolith(3.5, 1.6, 1.2, 1.9, 1.2, bodyMat, trimMat);
    addBrazier(-5.4, -5.4, 0xcc66ff);
    addBrazier(5.4, -5.4, 0xcc66ff);
    createInteractablePedestal("forge", Boolean(room.rewardClaimed), 0, -1.2);
    return;
  }

  if (room.category === "chapel") {
    addFloorRunner(2.4, 9.5, 0x123828, 0);
    addBrazier(-4.8, -4.8, 0x44ee88);
    addBrazier(4.8, -4.8, 0x44ee88);
    addBrazier(-4.8, 4.8, 0x44ee88);
    addBrazier(4.8, 4.8, 0x44ee88);
    if (room.id === "chapel") {
      createInteractablePedestal("chapel", Boolean(room.rewardClaimed), 0, 0);
    }
    return;
  }

  if (room.category === "hazard") {
    addBrazier(-5.8, -5.8, 0xff5511);
    addBrazier(5.8, -5.8, 0xff5511);
    addBrazier(-5.8, 5.8, 0xff5511);
    addBrazier(5.8, 5.8, 0xff5511);
    addFireGrate(-2.4, -2.2, 0.0);
    addFireGrate(2.4, 2.2, 0.0);
    addFireGrate(2.4, -2.2, 1.9);
    addFireGrate(-2.4, 2.2, 1.9);
    addMonolith(0, 0, 1.5, 1.8, 1.5, bodyMat, trimMat);
    return;
  }

  if (room.category === "gauntlet") {
    addBrazier(-5.8, -5.8, 0xff3344);
    addBrazier(5.8, -5.8, 0xff3344);
    addBrazier(-5.8, 5.8, 0xff3344);
    addBrazier(5.8, 5.8, 0xff3344);
    addMonolith(-3.3, -3.3, 1.25, 2.0, 1.25, bodyMat, trimMat);
    addMonolith(3.3, -3.3, 1.25, 2.0, 1.25, bodyMat, trimMat);
    addMonolith(-3.3, 3.3, 1.25, 2.0, 1.25, bodyMat, trimMat);
    addMonolith(3.3, 3.3, 1.25, 2.0, 1.25, bodyMat, trimMat);
    if (room.cleared && !room.rewardClaimed) {
      createInteractablePedestal("forge", false, 0, 0);
    }
    return;
  }

  // Standard combat rooms with braziers + varied tactical monolith layouts
  addBrazier(-5.8, -5.8, 0xff7733);
  addBrazier(5.8, 5.8, 0xff7733);

  const layoutIndex = seed % 5;
  switch (layoutIndex) {
    case 0:
      addMonolith(0, 0, PLAYER_SIZE * 4.5, 1.5, PLAYER_SIZE * 1.3, bodyMat, trimMat);
      break;
    case 1:
      addMonolith(-3.0, 0, 1.5, 2.0, 1.5, bodyMat, trimMat);
      addMonolith(3.0, 0, 1.5, 2.0, 1.5, bodyMat, trimMat);
      break;
    case 2:
      addMonolith(-3.1, -3.1, 1.25, 1.9, 1.25, bodyMat, trimMat);
      addMonolith(3.1, -3.1, 1.25, 1.9, 1.25, bodyMat, trimMat);
      addMonolith(-3.1, 3.1, 1.25, 1.9, 1.25, bodyMat, trimMat);
      addMonolith(3.1, 3.1, 1.25, 1.9, 1.25, bodyMat, trimMat);
      break;
    case 3:
      addMonolith(-2.6, -2.3, 2.2, 1.55, 1.0, bodyMat, trimMat);
      addMonolith(2.6, 2.3, 2.2, 1.55, 1.0, bodyMat, trimMat);
      break;
    case 4:
      addMonolith(0, 0, 2.0, 1.8, 2.0, bodyMat, trimMat);
      break;
  }
}
