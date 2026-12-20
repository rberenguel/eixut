import { state } from "./state.js";
import {
  TRAIL_PARTICLE_COUNT,
  EXPLOSION_PARTICLE_COUNT,
  SPLATTER_COUNT,
  PLAYER_SIZE,
  EXPLOSION_PARTICLE_LIFETIME,
  EXPLOSION_SPEED,
  PARTICLES_PER_EXPLOSION,
  SPLATTER_LIFETIME,
  TRAIL_PARTICLE_LIFETIME,
  DASH_GHOST_COUNT,
  DASH_GHOST_LIFETIME,
} from "./constants.js";

export function initParticles() {
  state.swordTrailContainer = new THREE.Group();
  state.scene.add(state.swordTrailContainer);
  const trailParticleGeo = new THREE.PlaneGeometry(0.24, 0.24);
  for (let i = 0; i < TRAIL_PARTICLE_COUNT; i++) {
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0x88ddff,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const particleMesh = new THREE.Mesh(trailParticleGeo, particleMat);
    particleMesh.visible = false;
    state.swordTrailContainer.add(particleMesh);
    state.swordTrailParticles.push({ mesh: particleMesh, lifetime: 0 });
  }

  state.explosionContainer = new THREE.Group();
  state.scene.add(state.explosionContainer);
  const explosionParticleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  for (let i = 0; i < EXPLOSION_PARTICLE_COUNT; i++) {
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      roughness: 0.5,
      transparent: true,
    });
    const particleMesh = new THREE.Mesh(explosionParticleGeo, particleMat);
    particleMesh.visible = false;
    state.explosionContainer.add(particleMesh);
    state.explosionParticles.push({
      mesh: particleMesh,
      lifetime: 0,
      maxLifetime: EXPLOSION_PARTICLE_LIFETIME,
      gravity: 22,
      velocity: new THREE.Vector3(),
      spin: new THREE.Vector3(),
    });
  }

  state.splatterContainer = new THREE.Group();
  state.scene.add(state.splatterContainer);
  const splatterGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < SPLATTER_COUNT; i++) {
    const splatterTexture =
      state.splatterTextures[
        Math.floor(Math.random() * state.splatterTextures.length)
      ];

    const material = new THREE.MeshStandardMaterial({
      map: splatterTexture,
      color: 0xcc1118,
      roughness: 0.75,
      transparent: true,
      opacity: 0.9,
      alphaTest: 0.12,
      depthWrite: false,
    });
    const decal = new THREE.Mesh(splatterGeo, material);
    decal.renderOrder = 1;
    decal.visible = false;
    state.splatterContainer.add(decal);
    state.splatters.push({ mesh: decal, lifetime: 0 });
  }

  // Pooled translucent dash/lunge afterimage silhouettes
  state.dashGhostContainer = new THREE.Group();
  state.scene.add(state.dashGhostContainer);
  const ghostGeo = new THREE.BoxGeometry(
    0.5 * PLAYER_SIZE * 0.92,
    PLAYER_SIZE * 0.94,
    0.5 * PLAYER_SIZE * 0.92,
  );
  for (let i = 0; i < DASH_GHOST_COUNT; i++) {
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xaaddff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const ghostMesh = new THREE.Mesh(ghostGeo, ghostMat);
    ghostMesh.visible = false;
    state.dashGhostContainer.add(ghostMesh);
    state.dashGhosts.push({
      mesh: ghostMesh,
      lifetime: 0,
      maxLifetime: DASH_GHOST_LIFETIME,
    });
  }
}

export function spawnDashGhost(position, quaternion, colorHex = 0x88ccff) {
  if (!state.dashGhosts || state.dashGhosts.length === 0) return;
  const ghost = state.dashGhosts[state.nextDashGhostIndex];
  ghost.mesh.position.copy(position);
  ghost.mesh.quaternion.copy(quaternion);
  ghost.mesh.material.color.setHex(colorHex);
  ghost.mesh.material.opacity = 0.28;
  ghost.mesh.scale.set(0.95, 0.95, 1.05);
  ghost.mesh.visible = true;
  ghost.lifetime = DASH_GHOST_LIFETIME;
  ghost.maxLifetime = DASH_GHOST_LIFETIME;
  state.nextDashGhostIndex = (state.nextDashGhostIndex + 1) % DASH_GHOST_COUNT;
}

export function updateDashGhosts(deltaTime) {
  for (const ghost of state.dashGhosts) {
    if (ghost.lifetime > 0) {
      ghost.lifetime -= deltaTime;
      const ratio = Math.max(0, ghost.lifetime / ghost.maxLifetime);
      ghost.mesh.material.opacity = 0.28 * ratio * ratio;
      ghost.mesh.scale.set(0.85 + 0.1 * ratio, 0.85 + 0.1 * ratio, 0.95 + 0.1 * ratio);
      if (ghost.lifetime <= 0) {
        ghost.mesh.visible = false;
      }
    }
  }
}

function spawnParticle(
  position,
  velocity,
  color,
  lifetime,
  scale = 1.0,
  gravity = 22,
) {
  const particle = state.explosionParticles[state.nextExplosionParticleIndex];
  particle.mesh.position.copy(position);
  particle.mesh.scale.set(scale, scale, scale);
  particle.mesh.rotation.set(
    Math.random() * Math.PI,
    Math.random() * Math.PI,
    Math.random() * Math.PI,
  );
  particle.mesh.material.color.setHex(color);
  particle.mesh.material.opacity = 1;
  particle.mesh.visible = true;
  particle.lifetime = lifetime;
  particle.maxLifetime = lifetime;
  particle.gravity = gravity;
  particle.velocity.copy(velocity);
  particle.spin.set(
    (Math.random() - 0.5) * 14,
    (Math.random() - 0.5) * 14,
    (Math.random() - 0.5) * 14,
  );
  state.nextExplosionParticleIndex =
    (state.nextExplosionParticleIndex + 1) % EXPLOSION_PARTICLE_COUNT;
}

export function clearSplatters() {
  for (const splatter of state.splatters) {
    splatter.mesh.visible = false;
    splatter.lifetime = 0;
  }
  state.nextSplatIndex = 0;
}

function showSplat(splatterData) {
  const decal = state.splatters[state.nextSplatIndex];
  if (!decal) return;

  decal.mesh.position.fromArray(splatterData.position);
  decal.mesh.scale.set(splatterData.size, splatterData.size, splatterData.size);

  if (splatterData.onWall) {
    decal.mesh.quaternion.fromArray(splatterData.quaternion);
  } else {
    decal.mesh.rotation.set(
      splatterData.rotation.x,
      splatterData.rotation.y,
      splatterData.rotation.z,
    );
  }

  decal.lifetime = -1;
  decal.mesh.visible = true;
  decal.mesh.material.opacity = splatterData.opacity;
  state.nextSplatIndex = (state.nextSplatIndex + 1) % SPLATTER_COUNT;
}

export function loadSplattersForRoom(room) {
  clearSplatters();
  if (room && room.splatters) {
    room.splatters.forEach(showSplat);
  }
}

export function createSplat(
  position,
  size,
  count,
  onWall = false,
  wallNormal = null,
) {
  const currentRoom = state.map.grid[state.currentRoom.y][state.currentRoom.x];
  if (!currentRoom) return;

  for (let i = 0; i < count; i++) {
    const randomSize = size * (0.55 + Math.random() * 0.85);
    const randomOffset = new THREE.Vector3(
      (Math.random() - 0.5) * size * 2,
      0,
      (Math.random() - 0.5) * size * 2,
    );
    const splatterPosition = new THREE.Vector3()
      .copy(position)
      .add(randomOffset);
    if (!onWall) {
      // Keep floor decals cleanly above y=0 to avoid z-fighting with the stone floor
      splatterPosition.y = 0.015 + Math.random() * 0.012;
    }

    const rotation = onWall
      ? null
      : { x: -Math.PI / 2, y: 0, z: Math.random() * Math.PI * 2 };
    const quaternion = onWall
      ? new THREE.Quaternion()
          .setFromUnitVectors(new THREE.Vector3(0, 0, 1), wallNormal)
          .toArray()
      : null;

    const splatterData = {
      position: splatterPosition.toArray(),
      size: randomSize,
      onWall,
      quaternion,
      rotation,
      opacity: 0.7 + Math.random() * 0.25,
    };
    currentRoom.splatters.push(splatterData);
    showSplat(splatterData);
  }
}

export function createDashDust(position, direction, count = 4) {
  const basePos = new THREE.Vector3(position.x, 0.1, position.z);
  const vel = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    vel
      .set(
        -direction.x * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.4,
        1.2 + Math.random() * 1.6,
        -direction.z * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 2.4,
      );
    const puffPos = basePos.clone().add(
      new THREE.Vector3(
        (Math.random() - 0.5) * 0.35,
        Math.random() * 0.1,
        (Math.random() - 0.5) * 0.35,
      ),
    );
    const shade = Math.random() > 0.5 ? 0x666672 : 0x8a8a96;
    spawnParticle(puffPos, vel, shade, 0.28 + Math.random() * 0.14, 0.65 + Math.random() * 0.45, 4);
  }
}

export function createHitSparks(position, direction, isHard = false) {
  const count = isHard ? 14 : 9;
  const vel = new THREE.Vector3();
  const baseDir = direction
    ? direction.clone().normalize()
    : new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < count; i++) {
    vel
      .copy(baseDir)
      .multiplyScalar(EXPLOSION_SPEED * (0.55 + Math.random() * 0.85))
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          2.2 + Math.random() * 4.5,
          (Math.random() - 0.5) * 7,
        ),
      );
    const color =
      i % 3 === 0 ? 0xffffff : isHard ? 0xff55cc : 0xcc1122;
    spawnParticle(
      position,
      vel,
      color,
      0.24 + Math.random() * 0.2,
      isHard ? 0.95 : 0.75,
      20,
    );
  }
}

export function createImpactFlare(position) {
  const flareParticleCount = 10;
  const vel = new THREE.Vector3();
  for (let i = 0; i < flareParticleCount; i++) {
    vel
      .set(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5)
      .normalize()
      .multiplyScalar(EXPLOSION_SPEED * (1.0 + Math.random() * 0.7));
    const color = i % 2 === 0 ? 0xffffff : 0x66ddff;
    spawnParticle(position, vel, color, EXPLOSION_PARTICLE_LIFETIME * 0.4, 0.8, 14);
  }
}

export function createPlayerExplosion(position) {
  const vel = new THREE.Vector3();
  for (let i = 0; i < 32; i++) {
    vel
      .set(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5)
      .normalize()
      .multiplyScalar(EXPLOSION_SPEED * (0.8 + Math.random() * 0.9));
    const color = Math.random() > 0.3 ? 0xffffff : 0x00ccff;
    spawnParticle(
      position,
      vel,
      color,
      EXPLOSION_PARTICLE_LIFETIME * 1.4,
      1.1,
      20,
    );
  }
}

export function createPlayerHitExplosion(position) {
  const vel = new THREE.Vector3();
  for (let i = 0; i < PARTICLES_PER_EXPLOSION; i++) {
    vel
      .set(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5)
      .normalize()
      .multiplyScalar(EXPLOSION_SPEED * (0.55 + Math.random() * 0.45));
    const color = i % 2 === 0 ? 0xff3333 : 0xffffff;
    spawnParticle(
      position,
      vel,
      color,
      EXPLOSION_PARTICLE_LIFETIME * 0.6,
      0.85,
      22,
    );
  }
}

export function createEnemyExplosion(position, direction = null) {
  createSplat(position, PLAYER_SIZE * 0.85, 5);
  createSplat(position, PLAYER_SIZE * 0.45, 7);

  // Physical shatter cubes flying outward and skittering on the stone floor
  const burstOrigin = new THREE.Vector3(position.x, 0.55, position.z);
  const vel = new THREE.Vector3();
  for (let i = 0; i < 16; i++) {
    vel.set(
      (Math.random() - 0.5) * 11,
      3.0 + Math.random() * 5.5,
      (Math.random() - 0.5) * 11,
    );
    if (direction) {
      vel.addScaledVector(direction, 5.5);
    }
    const color = i % 3 === 0 ? 0x2c2c34 : 0xcc1118;
    spawnParticle(
      burstOrigin,
      vel,
      color,
      0.42 + Math.random() * 0.3,
      0.7 + Math.random() * 0.6,
      24,
    );
  }
}

export function createDebrisSplat(position) {
  const decal = state.splatters[state.nextSplatIndex];
  decal.mesh.position.set(position.x, 0.018, position.z);
  decal.mesh.rotation.z = Math.random() * Math.PI * 2;
  decal.lifetime = SPLATTER_LIFETIME;
  decal.mesh.visible = true;
  decal.mesh.material.opacity = 0.55;
  state.nextSplatIndex = (state.nextSplatIndex + 1) % SPLATTER_COUNT;
}

export function updateSwordTrail(deltaTime) {
  for (const particle of state.swordTrailParticles) {
    if (particle.lifetime > 0) {
      particle.lifetime -= deltaTime;
      const lifeRatio = Math.max(0, particle.lifetime / TRAIL_PARTICLE_LIFETIME);
      particle.mesh.material.opacity = 0.7 * lifeRatio;
      const scale = 1.45 * lifeRatio;
      particle.mesh.scale.set(scale, scale, scale);
      particle.mesh.lookAt(state.camera.position);
      if (particle.lifetime <= 0) {
        particle.mesh.visible = false;
      }
    }
  }
}

export function updateExplosionParticles(deltaTime) {
  for (const particle of state.explosionParticles) {
    if (particle.lifetime > 0) {
      particle.lifetime -= deltaTime;
      particle.velocity.y -= particle.gravity * deltaTime;
      particle.mesh.position.addScaledVector(particle.velocity, deltaTime);

      // Bounce and skitter on the stone floor
      if (particle.mesh.position.y < 0.08) {
        particle.mesh.position.y = 0.08;
        if (particle.velocity.y < 0) {
          particle.velocity.y *= -0.35;
        }
        particle.velocity.x *= 0.72;
        particle.velocity.z *= 0.72;
      }

      particle.mesh.rotation.x += particle.spin.x * deltaTime;
      particle.mesh.rotation.y += particle.spin.y * deltaTime;
      particle.mesh.rotation.z += particle.spin.z * deltaTime;

      const lifeRatio = Math.max(0, particle.lifetime / particle.maxLifetime);
      particle.mesh.material.opacity = lifeRatio;
      if (particle.lifetime <= 0) {
        particle.mesh.visible = false;
      }
    }
  }
}

export function updateSplatters(deltaTime) {
  for (const decal of state.splatters) {
    if (decal.lifetime > 0) {
      decal.lifetime -= deltaTime;
      decal.mesh.material.opacity = 0.5 * (decal.lifetime / SPLATTER_LIFETIME);
      if (decal.lifetime <= 0) {
        decal.mesh.visible = false;
      }
    }
  }
}
