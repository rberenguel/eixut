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

    // Crisp frame outline on door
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

  // Special end-of-floor portal arch
  const specialDoorGroup = new THREE.Group();

  const archShape = new THREE.Shape();
  const archRadius = 2.4;
  const frameThickness = 0.5;
  archShape.moveTo(-archRadius - frameThickness, 0);
  archShape.lineTo(-archRadius - frameThickness, archRadius);
  archShape.absarc(
    0,
    archRadius,
    archRadius + frameThickness,
    Math.PI,
    0,
    true,
  );
  archShape.lineTo(archRadius + frameThickness, 0);
  archShape.lineTo(archRadius, 0);
  archShape.absarc(0, archRadius, archRadius, 0, Math.PI, false);
  archShape.closePath();

  const extrudeSettings = { depth: 0.5, bevelEnabled: false };
  const frameGeo = new THREE.ExtrudeGeometry(archShape, extrudeSettings);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x330808,
    emissive: 0x1a0000,
    roughness: 0.35,
  });
  const archFrame = new THREE.Mesh(frameGeo, frameMat);
  archFrame.position.z = -0.25;
  archFrame.castShadow = true;

  const portalGeo = new THREE.PlaneGeometry(archRadius * 2, archRadius * 1.4);
  const portalMat = new THREE.MeshBasicMaterial({
    color: 0xff1122,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const portalPlane = new THREE.Mesh(portalGeo, portalMat);
  portalPlane.position.set(0, archRadius * 0.7, 0);

  specialDoorGroup.add(archFrame);
  specialDoorGroup.add(portalPlane);
  specialDoorGroup.position.set(0, 0, -ARENA_DEPTH / 2);
  specialDoorGroup.rotation.y = Math.PI;
  specialDoorGroup.visible = false;

  state.scene.add(specialDoorGroup);
  state.doors.special = specialDoorGroup;
}

export function createArena() {
  const halfWidth = ARENA_WIDTH / 2;
  const halfDepth = ARENA_DEPTH / 2;

  // Grounded stone diorama floor receiving real shadows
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

  // Thick dark diorama plinth beneath the floor so the arena feels physically substantial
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

  // Corner stone bollards for crisp diorama framing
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

  // Signature crimson arena boundary line (flashes white on player hit)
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

  // Subtle dark edges for Bleak Sword graphic clarity
  obstacle.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: 0x050508 }),
    ),
  );

  // Thin top trim slab catching directional light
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

export function createSealObelisk(broken = false) {
  const group = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(0.7, 0.9, 0.45, 6);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x261c22,
    roughness: 0.75,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.22;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: broken ? 0x33333b : 0xff2244,
    emissive: broken ? 0x000000 : 0xaa0022,
    roughness: 0.25,
    metalness: 0.2,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.position.y = 1.45;
  crystal.castShadow = true;
  group.add(crystal);

  let light = null;
  if (!broken) {
    light = new THREE.PointLight(0xff2244, 1.8, 8);
    light.position.y = 1.6;
    group.add(light);
  }

  group.position.set(0, 0, -2.2);
  state.scene.add(group);
  state.roomInteractable = {
    type: "seal",
    mesh: group,
    crystal,
    light,
    used: broken,
    position: group.position,
    time: 0,
  };
}

export function createObstacles() {
  clearObstacles();
  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (!room) return;

  // Entrance & Boss Sanctum have clean open floors (Sanctum gets corner pillars)
  if (room.type === "entrance") return;

  const rx = state.currentRoom.x;
  const ry = state.currentRoom.y;
  const seed = room.layoutSeed || Math.abs(rx * 7 + ry * 13);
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

  if (room.type === "sanctum") {
    addMonolith(-4.3, -4.3, 1.3, 2.4, 1.3, bodyMat, trimMat);
    addMonolith(4.3, -4.3, 1.3, 2.4, 1.3, bodyMat, trimMat);
    addMonolith(-4.3, 4.3, 1.3, 2.4, 1.3, bodyMat, trimMat);
    addMonolith(4.3, 4.3, 1.3, 2.4, 1.3, bodyMat, trimMat);
    return;
  }

  // Seal chambers always place the Seal Obelisk + flanking cover pillars
  if (room.category === "seal") {
    addMonolith(-3.4, 1.2, 1.3, 2.0, 1.3, bodyMat, trimMat);
    addMonolith(3.4, 1.2, 1.3, 2.0, 1.3, bodyMat, trimMat);
    createSealObelisk(Boolean(room.sealBroken));
    return;
  }

  if (room.type !== "normal") return;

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
