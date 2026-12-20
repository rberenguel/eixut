import { state } from "./modules/state.js";
import * as CONSTANTS from "./modules/constants.js";
import { ConeEnemy } from "./enemies/ConeEnemy.js";
import { SphereEnemy } from "./enemies/SphereEnemy.js";
import { StalkerEnemy } from "./enemies/StalkerEnemy.js";
import { ObeliskEnemy } from "./enemies/ObeliskEnemy.js";
import { HollowWarden } from "./enemies/BossEnemy.js";
import { Item } from "./modules/item.js";
import {
  createPlayer,
  updatePlayerHealthColor,
  setPlayerBodyColor,
  setPlayerEmissive,
} from "./modules/player.js";
import {
  createArena,
  createObstacles,
  createDoors,
  createInteractablePedestal,
} from "./modules/arena.js";
import {
  initParticles,
  updateSwordTrail,
  updateExplosionParticles,
  updateSplatters,
  updateDashGhosts,
  spawnDashGhost,
  createImpactFlare,
  createHitSparks,
  createDashDust,
  createPlayerHitExplosion,
  createPlayerExplosion,
  createSplat,
  loadSplattersForRoom,
} from "./modules/particles.js";
import { setupControls, consumeBufferedAction } from "./modules/controls.js";
import {
  updateUI,
  updateEnergyBar,
  updateBossHud,
  showToast,
  showDraftModal,
  hideDraftModal,
  showChoiceModal,
  hideChoiceModal,
} from "./modules/ui.js";
import {
  hasBlessing,
  addBlessing,
  getBlessingOptions,
} from "./modules/blessings.js";
import { getWeapon, getArmoryWeaponOptions } from "./modules/weapons.js";
import {
  generateRunSeed,
  formatSeed,
  createMulberry32,
  deriveSeed,
} from "./modules/rng.js";
import { sound } from "./modules/audio.js";
import { MapGenerator } from "./map.js";
import { DIRS, DIR_DELTA, OPPOSITE_DIR } from "./modules/roomCatalog.js";
import {
  updateCameraZoom,
  startScreenShake,
  startHardScreenShake,
  triggerHitstop,
  pointToSegmentDistanceSq,
  handleObstacleCollision,
  pointHitsObstacle,
  isPlayerDashInvulnerable,
  dashCurve,
  dashSpeedCurve,
  isMobile,
} from "./modules/utils.js";
import { generateSplatterTextures } from "./modules/textureGenerator.js";

const isDevel =
  window.location.hostname.startsWith("192") ||
  window.location.hostname.startsWith("127") ||
  window.location.hostname === "localhost";

const needsStandalone = () => {
  const standaloneiOS = window.navigator.standalone === true;
  const standaloneAndroid = window.matchMedia(
    "(display-mode: standalone)",
  ).matches;

  return isMobile() && !isDevel && !standaloneiOS && !standaloneAndroid;
};

function initMapAndRun() {
  state.runSeed = generateRunSeed();
  state.rng = createMulberry32(state.runSeed);
  state.map = new MapGenerator(state.mapWidth, state.mapHeight, state.runSeed);
  const start = state.map.initBluePrince(
    state.mapWidth,
    state.mapHeight,
    state.runSeed,
  );
  state.currentRoom = { x: start.x, y: start.y };
  state.sealsBroken = 0;
  state.sealsRequired = state.map.sealsRequired;
  state.rerollDice = 2;
  state.roomsCleared = 0;
  state.pendingDraft = null;
  state.doorCooldownTimer = 0;
  state.doorStepAwayDirs.clear();
  state.equippedWeapon = "sword";
  state.activeBlessings = [];
  state.bossEntity = null;
}

function setupMapSizeSelector() {
  const selector = document.getElementById("mapSizeSelector");
  if (!selector) return;
  const buttons = selector.querySelectorAll(".size-btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mapWidth = parseInt(btn.dataset.w, 10) || 5;
      state.mapHeight = parseInt(btn.dataset.h, 10) || 7;
      initMapAndRun();
      updateDoors();
      updateUI();
    });
  });
}

function init() {
  window.state = state;
  initMapAndRun();
  state.splatterTextures = generateSplatterTextures(12, 128);

  state.scene = new THREE.Scene();
  state.scene.background = new THREE.Color(0x0b0b0e);
  state.scene.fog = new THREE.FogExp2(0x0b0b0e, 0.014);

  state.camera = new THREE.PerspectiveCamera(
    48,
    window.innerWidth / window.innerHeight,
    1,
    1000,
  );
  state.camera.position.set(0, 16, 19);
  state.camera.lookAt(0, 0, 0);
  state.scene.add(state.camera);

  state.renderer = new THREE.WebGLRenderer({ antialias: true });
  state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  state.renderer.setSize(window.innerWidth, window.innerHeight);
  state.renderer.shadowMap.enabled = true;
  state.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document
    .getElementById("game-container")
    .appendChild(state.renderer.domElement);
  state.renderer.domElement.style.display = "none";

  // Moody Bleak Sword-inspired diorama lighting
  const hemiLight = new THREE.HemisphereLight(0xdce4ff, 0x261018, 0.55);
  state.scene.add(hemiLight);

  const directionalLight = new THREE.DirectionalLight(0xfff4ea, 1.05);
  directionalLight.position.set(-6, 15, 9);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 1024;
  directionalLight.shadow.mapSize.height = 1024;
  directionalLight.shadow.camera.near = 2;
  directionalLight.shadow.camera.far = 45;
  directionalLight.shadow.camera.left = -12;
  directionalLight.shadow.camera.right = 12;
  directionalLight.shadow.camera.top = 12;
  directionalLight.shadow.camera.bottom = -12;
  directionalLight.shadow.bias = -0.0005;
  state.scene.add(directionalLight);

  const rimLight = new THREE.DirectionalLight(0x661128, 0.4);
  rimLight.position.set(8, 6, -10);
  state.scene.add(rimLight);

  createArena();
  createDoors();
  createObstacles();
  updateDoors();
  createPlayer();
  initParticles();
  spawnEnemiesForCurrentRoom();
  spawnItemsForCurrentRoom();

  window.addEventListener("resize", onWindowResize, false);
  document
    .getElementById("gameOverOverlay")
    .addEventListener("click", restartGame);
  const victoryEl = document.getElementById("victoryOverlay");
  if (victoryEl) victoryEl.addEventListener("click", restartGame);

  setupMapSizeSelector();

  if (needsStandalone()) {
    document.getElementById("startModal").innerHTML =
      "Please install as a <span style='color: #c00'>standalone web app</span><br/>Usually this is done via<br/><span style='color: #cc0'>Share -> Add to Home Screen</span>";
    return;
  } else {
    document.getElementById("startModal").addEventListener("click", startGame);
  }

  setupControls();
  updateUI();
  updateCameraZoom();

  state.cameraTargetPos
    .set(
      state.player.position.x * 0.42 + state.cameraOffset.x,
      state.cameraOffset.y,
      state.player.position.z * 0.42 + state.cameraOffset.z,
    );
  state.cameraLookTarget.set(
    state.player.position.x * 0.42,
    0,
    state.player.position.z * 0.42,
  );
  state.camera.position.copy(state.cameraTargetPos);
  state.camera.lookAt(state.cameraLookTarget);

  state.renderer.render(state.scene, state.camera);
}

function updateDoors() {
  const LOCKED_COLOR = 0x44444e;
  const LOCKED_EMISSIVE = 0x101016;
  const CONNECTED_COLOR = 0xffcc33;
  const CONNECTED_EMISSIVE = 0x553800;
  const UNDRAFTED_COLOR = 0x33bbff;
  const UNDRAFTED_EMISSIVE = 0x004477;
  const SANCTUM_LOCKED_COLOR = 0x881122;
  const SANCTUM_LOCKED_EMISSIVE = 0x330008;
  const SANCTUM_OPEN_COLOR = 0xffdd44;
  const SANCTUM_OPEN_EMISSIVE = 0x992200;

  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (!room) return;

  const { x, y } = state.currentRoom;
  const unsealed = state.sealsBroken >= state.sealsRequired;

  for (const dir of DIRS) {
    const door = state.doors[dir];
    if (!door) continue;
    const status = state.map.getDoorStatus(x, y, dir);
    if (status === "none") {
      door.visible = false;
      continue;
    }

    door.visible = true;
    if (!room.cleared) {
      door.material.color.setHex(LOCKED_COLOR);
      if (door.material.emissive) door.material.emissive.setHex(LOCKED_EMISSIVE);
      door.material.opacity = 0.45;
    } else if (status === "undrafted") {
      door.material.color.setHex(UNDRAFTED_COLOR);
      if (door.material.emissive) door.material.emissive.setHex(UNDRAFTED_EMISSIVE);
      door.material.opacity = 0.85;
    } else if (status === "sanctum") {
      door.material.color.setHex(
        unsealed ? SANCTUM_OPEN_COLOR : SANCTUM_LOCKED_COLOR,
      );
      if (door.material.emissive) {
        door.material.emissive.setHex(
          unsealed ? SANCTUM_OPEN_EMISSIVE : SANCTUM_LOCKED_EMISSIVE,
        );
      }
      door.material.opacity = unsealed ? 0.95 : 0.7;
    } else {
      door.material.color.setHex(CONNECTED_COLOR);
      if (door.material.emissive) door.material.emissive.setHex(CONNECTED_EMISSIVE);
      door.material.opacity = 0.82;
    }
  }

  if (state.doors.special) {
    state.doors.special.visible = false;
  }
}

function startGame() {
  sound.unlock();
  document.getElementById("startModal").style.display = "none";
  document.querySelector("#game-container canvas").style.display = "block";
  state.gameState = "playing";
  state.lastFrameTime = performance.now() / 1000;
  updateUI();
  showToast(
    `BREAK ${state.sealsRequired} SEALS TO UNSEAL THE THRONE`,
    2800,
    "#ff3355",
  );
  animate();
}

function updateBullets(deltaTime) {
  for (let i = state.bullets.length - 1; i >= 0; i--) {
    const bullet = state.bullets[i];
    if (!bullet.mesh) continue;

    state.reusableVector1.copy(bullet.velocity).multiplyScalar(deltaTime);
    bullet.mesh.position.add(state.reusableVector1);
    const pos = bullet.mesh.position;

    // Arena wall collision
    if (
      pos.x > CONSTANTS.ARENA_WIDTH / 2 ||
      pos.x < -CONSTANTS.ARENA_WIDTH / 2 ||
      pos.z > CONSTANTS.ARENA_DEPTH / 2 ||
      pos.z < -CONSTANTS.ARENA_DEPTH / 2
    ) {
      bullet.destroy();
      state.bullets.splice(i, 1);
      continue;
    }

    // Cover obstacle collision
    if (pointHitsObstacle(pos, CONSTANTS.BULLET_SIZE * 0.65)) {
      createImpactFlare(pos);
      bullet.destroy();
      state.bullets.splice(i, 1);
      continue;
    }

    if (
      pos.distanceToSquared(bullet.origin) >
      bullet.maxDistance * bullet.maxDistance
    ) {
      bullet.destroy();
      state.bullets.splice(i, 1);
      continue;
    }

    if (bullet.isReflected || bullet.fromPlayer) {
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const enemy = state.enemies[j];
        const hitRadius = enemy.radius + CONSTANTS.BULLET_SIZE * 1.4;
        const dx = pos.x - enemy.mesh.position.x;
        const dz = pos.z - enemy.mesh.position.z;
        if (dx * dx + dz * dz < hitRadius * hitRadius) {
          const hitDir = bullet.velocity.clone().normalize();
          let dmg = bullet.damage || CONSTANTS.PLAYER_DAMAGE;
          if (bullet.isReflected && hasBlessing("mirror_ward")) {
            dmg *= 2.0;
          } else if (bullet.fromPlayer && hasBlessing("keen_edge")) {
            dmg *= 1.35;
          }
          processEnemyHit(enemy, j, dmg, hitDir, bullet.isReflected || bullet.isHard);
          bullet.destroy();
          state.bullets.splice(i, 1);
          break;
        }
      }
    } else {
      const dx = pos.x - state.player.position.x;
      const dz = pos.z - state.player.position.z;
      const distXZ = Math.hypot(dx, dz);

      if (state.shieldTimer > 0 && distXZ < CONSTANTS.SHIELD_RADIUS) {
        bullet.isReflected = true;
        bullet.velocity
          .negate()
          .multiplyScalar(CONSTANTS.REFLECTED_BULLET_SPEED_MULTIPLIER);
        bullet.mesh.material.color.setHex(0x00ccff);
        bullet.light.color.setHex(0x00ccff);
        const newDir = bullet.velocity.clone().normalize();
        bullet.mesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          newDir,
        );
        createImpactFlare(pos);
        state.playerEnergy = Math.min(
          CONSTANTS.PLAYER_MAX_ENERGY,
          state.playerEnergy + CONSTANTS.PARRY_ENERGY_REWARD,
        );
        triggerHitstop(CONSTANTS.HITSTOP_PARRY);
        startScreenShake(CONSTANTS.SCREEN_SHAKE_INTENSITY * 1.2, 0.12, newDir);
        sound.playParry();
      } else if (
        distXZ < (0.5 * CONSTANTS.PLAYER_SIZE) / 2 + CONSTANTS.BULLET_SIZE / 2 &&
        !isPlayerDashInvulnerable()
      ) {
        if (state.playerInvincibilityTimer <= 0) {
          state.playerHealth--;
          state.playerInvincibilityTimer =
            CONSTANTS.PLAYER_INVINCIBILITY_DURATION;
          setPlayerBodyColor(0x555555);
          createPlayerHitExplosion(state.player.position);
          triggerHitstop(CONSTANTS.HITSTOP_PLAYER_HIT);
          startHardScreenShake(bullet.velocity.clone().normalize());
          sound.playPlayerHit();
          state.arenaBorderFlashTimer = CONSTANTS.ARENA_BORDER_FLASH_DURATION;
          updateUI();
          if (state.playerHealth <= 0 && state.gameState === "playing") {
            state.gameState = "playerDying";
            state.gameOverTimer = CONSTANTS.PLAYER_DEATH_DURATION;
            state.player.visible = false;
            state.shield.visible = false;
            createPlayerExplosion(state.player.position);
          }
        }
        bullet.destroy();
        state.bullets.splice(i, 1);
      }
    }
  }
}

function updateHoldStanceVisuals() {
  if (!state.startCoords || state.isDashing || state.isAttacking) {
    if (state.isHolding) {
      state.isHolding = false;
      state.isHardCharging = false;
      state.attackRangeIndicator.visible = false;
      state.aimIndicator.visible = false;
      updatePlayerHealthColor();
    }
    return;
  }

  const holdTime = performance.now() / 1000 - state.holdStartTime;
  const weapon = getWeapon(state.equippedWeapon);
  const normalCost = weapon.normalCost || CONSTANTS.ENERGY_COST_ATTACK;
  const baseHardCost = weapon.hardCost || CONSTANTS.ENERGY_COST_HARD_ATTACK;
  const hardCost = hasBlessing("swift_charge")
    ? Math.max(normalCost, baseHardCost - 15)
    : baseHardCost;
  const longHoldSec =
    (CONSTANTS.LONG_HOLD_DURATION_MS / 1000) *
    (hasBlessing("swift_charge") ? 0.65 : 1.0);
  const canAttack = state.playerEnergy >= normalCost;
  const canHardAttack = state.playerEnergy >= hardCost;

  if (holdTime > CONSTANTS.HOLD_DURATION_MS / 1000) {
    if (!state.isHolding) {
      state.isHolding = true;
      if (canAttack) {
        sound.playChargeReady(false);
      }
    }

    // Enter hard charge only when energy actually supports it
    if (holdTime > longHoldSec && canHardAttack && !state.isHardCharging) {
      state.isHardCharging = true;
      sound.playChargeReady(true);
      if (state.playerVisual) {
        state.playerVisual.scale.set(1.22, 0.72, 1.22);
      }
    } else if (!canHardAttack) {
      state.isHardCharging = false;
    }

    // Live color updates as stamina regenerates during hold
    let stanceColor = 0xff5500; // Low energy orange
    if (state.isHardCharging) {
      stanceColor = weapon.hardColorHex || 0xff44cc;
    } else if (canAttack) {
      stanceColor = weapon.colorHex || 0x00ccff;
    }

    if (state.playerInvincibilityTimer <= 0) {
      setPlayerBodyColor(stanceColor);
    }

    state.attackRangeIndicator.material.color.setHex(stanceColor);
    state.attackRangeIndicator.position.set(
      state.player.position.x,
      0.03,
      state.player.position.z,
    );
    state.attackRangeIndicator.visible = true;

    // Live directional aim arrow + player facing
    if (state.hasAimDirection) {
      const aimAngle = Math.atan2(state.aimDirection.x, state.aimDirection.z);
      state.targetQuaternion.setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        aimAngle,
      );
      state.player.quaternion.slerp(state.targetQuaternion, 0.35);

      const rangeLen =
        state.isHardCharging && weapon.hardAimRange
          ? weapon.hardAimRange
          : weapon.aimRange || CONSTANTS.ATTACK_DISTANCE;
      const scaleRatio = rangeLen / CONSTANTS.ATTACK_DISTANCE;
      state.aimIndicator.position.set(
        state.player.position.x,
        0,
        state.player.position.z,
      );
      state.aimIndicator.rotation.y = aimAngle;
      state.aimIndicator.scale.set(
        state.isHardCharging ? 1.35 : 1.0,
        1,
        scaleRatio,
      );
      state.aimArrowLine.material.color.setHex(stanceColor);
      state.aimArrowHead.material.color.setHex(stanceColor);
      state.aimIndicator.visible = true;
    } else {
      state.aimIndicator.visible = false;
    }
  }
}

function updatePlayerVisualKinematics(deltaTime) {
  if (!state.playerVisual) return;

  // Smooth, continuous kinematics driven by velocity/phase (zero abrupt end-of-dash pops!)
  let targetScaleX = 1;
  let targetScaleY = 1;
  let targetScaleZ = 1;
  let targetLean = 0;
  let targetHopY = 0;

  if (state.isDashing) {
    const t = Math.min(1, state.dashElapsed / CONSTANTS.DASH_DURATION);
    const speedFactor = Math.min(1, dashSpeedCurve(t) / 1.28);
    targetLean = 0.3 * speedFactor;
    targetHopY = Math.sin(t * Math.PI) * 0.16;
    targetScaleX = 1 - 0.12 * speedFactor;
    targetScaleY = 1 - 0.1 * speedFactor;
    targetScaleZ = 1 + 0.22 * speedFactor;
  } else if (state.isAttacking) {
    const lt = Math.min(
      1,
      state.attackLungeElapsed / CONSTANTS.ATTACK_LUNGE_DURATION,
    );
    const speedFactor = Math.min(1, dashSpeedCurve(lt) / 1.28);
    targetLean = 0.34 * speedFactor;
    targetHopY = Math.sin(lt * Math.PI) * 0.1;
    targetScaleX = 1 - 0.12 * speedFactor;
    targetScaleY = 1 - 0.1 * speedFactor;
    targetScaleZ = 1 + 0.24 * speedFactor;
  } else if (state.isHolding) {
    targetScaleX = state.isHardCharging ? 1.14 : 1.08;
    targetScaleY = state.isHardCharging ? 0.76 : 0.84;
    targetScaleZ = state.isHardCharging ? 1.14 : 1.08;
    targetLean = state.hasAimDirection ? 0.12 : 0;
  } else {
    // Subtle idle settling during residual slide
    const slideFactor = Math.min(1, state.playerResidualVelocity.length() / 5);
    targetLean = 0.08 * slideFactor;
  }

  const spring = 1 - Math.exp(-20 * deltaTime);
  state.playerVisual.scale.x +=
    (targetScaleX - state.playerVisual.scale.x) * spring;
  state.playerVisual.scale.y +=
    (targetScaleY - state.playerVisual.scale.y) * spring;
  state.playerVisual.scale.z +=
    (targetScaleZ - state.playerVisual.scale.z) * spring;

  const baseFeetY = -0.5 * CONSTANTS.PLAYER_SIZE;
  state.playerVisual.position.y +=
    (baseFeetY + targetHopY - state.playerVisual.position.y) * spring;

  state.playerLeanAngle += (targetLean - state.playerLeanAngle) * spring;
  state.playerVisual.rotation.x = state.playerLeanAngle;

  // Subtle i-frame glow shimmer while dash-invulnerable
  if (state.playerInvincibilityTimer <= 0 && !state.isHolding) {
    if (isPlayerDashInvulnerable()) {
      setPlayerEmissive(0x114466);
    } else {
      setPlayerEmissive(0x000000);
    }
  }
}

function updateCamera(deltaTime, snap = false) {
  // Composed Bleak Sword-style diorama framing:
  // tracks ~42% of player offset so the whole stone arena stays grounded & readable
  const anchorX = state.player.position.x * 0.42;
  const anchorZ = state.player.position.z * 0.42;

  // Smoothly damped subtle lead (never snaps back abruptly when a dash ends!)
  let leadX = 0;
  let leadZ = 0;
  if (state.isHolding && state.hasAimDirection) {
    leadX = state.aimDirection.x * 0.45;
    leadZ = state.aimDirection.z * 0.45;
  } else if (state.isAttacking) {
    leadX = state.attackDirection.x * 0.35;
    leadZ = state.attackDirection.z * 0.35;
  } else if (state.isDashing) {
    leadX = state.dashDirection.x * 0.25;
    leadZ = state.dashDirection.z * 0.25;
  }

  if (snap) {
    state.cameraLead.set(leadX, 0, leadZ);
  } else {
    const leadSmooth = 1 - Math.exp(-5.5 * deltaTime);
    state.cameraLead.x += (leadX - state.cameraLead.x) * leadSmooth;
    state.cameraLead.z += (leadZ - state.cameraLead.z) * leadSmooth;
  }

  const desiredPos = state.reusableVector1.set(
    anchorX + state.cameraOffset.x + state.cameraLead.x,
    state.cameraOffset.y,
    anchorZ + state.cameraOffset.z + state.cameraLead.z,
  );

  const desiredLook = state.reusableVector2.set(
    anchorX + state.cameraLead.x * 0.5,
    0,
    anchorZ + state.cameraLead.z * 0.5,
  );

  if (snap) {
    state.cameraTargetPos.copy(desiredPos);
    state.cameraLookTarget.copy(desiredLook);
  } else {
    const smooth = 1 - Math.exp(-CONSTANTS.CAMERA_SMOOTHING * deltaTime);
    state.cameraTargetPos.lerp(desiredPos, smooth);
    state.cameraLookTarget.lerp(desiredLook, smooth);
  }

  // Decay directional kick
  state.shakeKick.multiplyScalar(Math.exp(-18 * deltaTime));

  state.camera.position.copy(state.cameraTargetPos).add(state.shakeKick);

  // Crisp decaying camera-space trauma shake
  if (state.screenShakeTimer > 0) {
    state.screenShakeTimer = Math.max(0, state.screenShakeTimer - deltaTime);
    const ratio =
      state.screenShakeDuration > 0
        ? state.screenShakeTimer / state.screenShakeDuration
        : 0;
    const amp = state.screenShakeIntensity * ratio;
    state.camera.position.x += (Math.random() - 0.5) * 2 * amp;
    state.camera.position.y += (Math.random() - 0.5) * 1.4 * amp;
    state.camera.position.z += (Math.random() - 0.5) * 2 * amp;
    if (state.screenShakeTimer <= 0) {
      state.screenShakeIntensity = 0;
    }
  }

  state.camera.lookAt(state.cameraLookTarget);
}

function clampPlayerToArena() {
  const halfWidth = CONSTANTS.ARENA_WIDTH / 2 - CONSTANTS.PLAYER_RADIUS;
  const halfDepth = CONSTANTS.ARENA_DEPTH / 2 - CONSTANTS.PLAYER_RADIUS;
  let hitWall = false;
  if (
    state.player.position.x > halfWidth ||
    state.player.position.x < -halfWidth
  ) {
    state.player.position.x = Math.max(
      -halfWidth,
      Math.min(halfWidth, state.player.position.x),
    );
    hitWall = true;
  }
  if (
    state.player.position.z > halfDepth ||
    state.player.position.z < -halfDepth
  ) {
    state.player.position.z = Math.max(
      -halfDepth,
      Math.min(halfDepth, state.player.position.z),
    );
    hitWall = true;
  }
  return hitWall;
}

function animate() {
  if (state.gameState === "paused") return;
  requestAnimationFrame(animate);
  if (state.gameState === "gameOver") return;

  // Pure monotonic wall-clock delta (avoids THREE.Clock.getElapsedTime stealing delta!)
  const now = performance.now() / 1000;
  const rawDeltaTime = state.lastFrameTime
    ? Math.min(Math.max(0, now - state.lastFrameTime), 0.05)
    : 1 / 60;
  state.lastFrameTime = now;

  if (state.gameState === "drafting" || state.gameState === "choosing") {
    updateCamera(rawDeltaTime);
    state.renderer.render(state.scene, state.camera);
    return;
  }

  // Hitstop freeze-frame: pause simulation while camera shake jitters cleanly
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - rawDeltaTime);
    updateCamera(rawDeltaTime);
    state.renderer.render(state.scene, state.camera);
    return;
  }

  const deltaTime = rawDeltaTime;

  // === ROOM TRANSITION LOGIC ===
  if (state.isTransitioning) {
    state.transitionTimer -= deltaTime;
    if (
      state.transitionTimer <= TRANSITION_DURATION / 2 &&
      state.nextRoomData
    ) {
      const { dx, dy, newPlayerPos } = state.nextRoomData;
      if (dx === null) {
        initMapAndRun();
        clearEnemiesAndBullets();
        clearItems();
        const newRoom = state.map.getRoom(
          state.currentRoom.x,
          state.currentRoom.y,
        );
        loadSplattersForRoom(newRoom);
        createObstacles();
        spawnEnemiesForCurrentRoom();
        spawnItemsForCurrentRoom();
        updateDoors();
        updateUI();
        state.player.position.set(0, CONSTANTS.PLAYER_SIZE * 0.5, 0);
      } else {
        moveRoom(dx, dy);
        state.player.position.copy(newPlayerPos);
      }
      state.nextRoomData = null;
      updateCamera(deltaTime, true);
      document.getElementById("transitionOverlay").style.opacity = "0";
    }

    if (state.transitionTimer <= 0) {
      state.isTransitioning = false;
    }

    state.renderer.render(state.scene, state.camera);
    return;
  }

  updateSwordTrail(deltaTime);
  updateExplosionParticles(deltaTime);
  updateSplatters(deltaTime);
  updateDashGhosts(deltaTime);

  if (state.gameState === "playerDying") {
    state.gameOverTimer -= deltaTime;
    if (state.gameOverTimer <= 0) {
      gameOver();
    }
    updateCamera(deltaTime);
    state.renderer.render(state.scene, state.camera);
    return;
  }

  if (state.gameState === "playing") {
    // Stamina regen with brief post-spend delay
    if (state.energyRegenDelayTimer > 0) {
      state.energyRegenDelayTimer = Math.max(
        0,
        state.energyRegenDelayTimer - deltaTime,
      );
    } else {
      const regenMult = hasBlessing("blood_rush") ? 1.3 : 1.0;
      state.playerEnergy = Math.min(
        state.playerEnergy + CONSTANTS.ENERGY_REGEN_RATE * regenMult * deltaTime,
        CONSTANTS.PLAYER_MAX_ENERGY,
      );
    }

    updateEnergyBar();

    // Foot energy readiness rings
    const mainAttackCost =
      state.hasShotgun && state.shotgunAmmo > 0
        ? CONSTANTS.ENERGY_COST_SHOTGUN
        : CONSTANTS.ENERGY_COST_ATTACK;

    if (state.playerEnergy >= CONSTANTS.ENERGY_COST_SHIELD) {
      state.shieldIndicator.visible = true;
      state.attackIndicator.visible = false;
    } else if (state.playerEnergy >= mainAttackCost) {
      state.shieldIndicator.visible = false;
      state.attackIndicator.visible = true;
    } else {
      state.shieldIndicator.visible = false;
      state.attackIndicator.visible = false;
    }

    if (state.playerInvincibilityTimer > 0) {
      state.playerInvincibilityTimer -= deltaTime;
      if (state.playerInvincibilityTimer <= 0) {
        updatePlayerHealthColor();
      }
    }

    if (state.attackCooldownTimer > 0) {
      state.attackCooldownTimer = Math.max(
        0,
        state.attackCooldownTimer - deltaTime,
      );
    }

    if (state.shieldTimer > 0) {
      state.shieldTimer -= deltaTime;
      // Subtle shield pulse decay
      const sRatio = Math.max(0, state.shieldTimer / CONSTANTS.SHIELD_DURATION);
      state.shield.material.uniforms.uOpacity.value = 0.35 + 0.65 * sRatio;
      if (state.shieldTimer <= 0) {
        state.shield.visible = false;
      }
    }

    if (state.arenaBorderFlashTimer > 0) {
      state.arenaBorderFlashTimer -= deltaTime;
      if (state.arenaBorderFlashTimer <= 0) {
        state.arenaBounds.material.color.setHex(0xcc1122);
      } else {
        state.arenaBounds.material.color.setHex(0xffffff);
      }
    }

    if (state.doorCooldownTimer > 0) {
      state.doorCooldownTimer = Math.max(
        0,
        state.doorCooldownTimer - deltaTime,
      );
    }

    // Consume any buffered input as soon as player is eligible
    consumeBufferedAction();

    // Hold-to-aim visuals
    updateHoldStanceVisuals();

    // Update entities
    state.enemies.forEach((enemy) =>
      enemy.update(deltaTime, state.player.position),
    );
    state.items.forEach((item) => item.update(deltaTime));
    updateBullets(deltaTime);
    updateChakram(deltaTime);
    updateRoomDecor(deltaTime);
    updateRoomHazards(deltaTime);
    updateRoomInteractable(deltaTime);

    checkRoomCompletion();
    handleRoomTransitions();
    handleItemCollisions();

    // === SMOOTH FLUID DASH KINEMATICS ===
    if (state.isDashing) {
      if (state.dashRefineTimer > 0) {
        state.dashRefineTimer = Math.max(0, state.dashRefineTimer - deltaTime);
      }

      state.player.quaternion.slerp(
        state.targetQuaternion,
        Math.min(1, deltaTime * CONSTANTS.PLAYER_ROTATION_SPEED),
      );
      state.dashElapsed += deltaTime;
      const t = Math.min(1, state.dashElapsed / CONSTANTS.DASH_DURATION);
      const eased = dashCurve(t);
      const stepDist = (eased - state.dashPrevProgress) * CONSTANTS.DASH_DISTANCE;
      state.dashPrevProgress = eased;

      if (t >= 0.38 && state.dashDustSpawned === 0) {
        state.dashDustSpawned = 1;
        createDashDust(state.player.position, state.dashDirection, 2);
      }

      // Fading afterimage trail during brisk core of dash
      state.dashGhostTimer -= deltaTime;
      if (state.dashGhostTimer <= 0 && t < 0.78) {
        state.dashGhostTimer = 0.045;
        spawnDashGhost(state.player.position, state.player.quaternion, 0x99ccff);
      }

      const movementVector = state.dashDirection
        .clone()
        .multiplyScalar(stepDist);
      const { blockedHeadOn } = handleObstacleCollision(
        state.player,
        movementVector,
        state.obstacles,
        CONSTANTS.PLAYER_RADIUS,
      );
      const hitArenaWall = clampPlayerToArena();

      // Ghost Step blessing: dashing through enemies zaps them for 7 damage!
      if (hasBlessing("ghost_step")) {
        for (let i = state.enemies.length - 1; i >= 0; i--) {
          const enemy = state.enemies[i];
          if (state.hitEnemiesInAttack.includes(enemy)) continue;
          const dx = state.player.position.x - enemy.mesh.position.x;
          const dz = state.player.position.z - enemy.mesh.position.z;
          const hitR = CONSTANTS.PLAYER_RADIUS + enemy.radius + 0.35;
          if (dx * dx + dz * dz < hitR * hitR) {
            processEnemyHit(enemy, i, 7, state.dashDirection, false);
          }
        }
      }

      if (blockedHeadOn || hitArenaWall) {
        stopDash(false);
      } else if (t >= 1) {
        stopDash(true);
      } else {
        // Allow seamless dash/attack chaining in the tail window
        consumeBufferedAction();
      }
    }

    // === SYNCED WEAPON LUNGE + ARC ===
    if (state.isAttacking) {
      const activeWeapon = getWeapon(state.equippedWeapon);
      const lungeDist = state.isHardAttack
        ? activeWeapon.hardLungeDistance || CONSTANTS.ATTACK_DISTANCE
        : activeWeapon.lungeDistance || CONSTANTS.ATTACK_DISTANCE;
      const lungeDur = activeWeapon.lungeDuration || CONSTANTS.ATTACK_LUNGE_DURATION;
      const arcDur = activeWeapon.arcDuration || CONSTANTS.SWORD_ARC_DURATION;
      const startAng = state.isHardAttack
        ? activeWeapon.hardStartAngle
        : activeWeapon.startAngle;
      const endAng = state.isHardAttack
        ? activeWeapon.hardEndAngle
        : activeWeapon.endAngle;

      state.lastPlayerPosition.copy(state.player.position);

      if (
        !state.attackLungeBlocked &&
        state.attackLungeElapsed < lungeDur
      ) {
        state.attackLungeElapsed += deltaTime;
        const lt = Math.min(1, state.attackLungeElapsed / lungeDur);
        const eased = dashCurve(lt);
        const stepDist = (eased - state.attackPrevProgress) * lungeDist;
        state.attackPrevProgress = eased;

        state.dashGhostTimer -= deltaTime;
        if (state.dashGhostTimer <= 0 && lt < 0.8) {
          state.dashGhostTimer = 0.045;
          spawnDashGhost(
            state.player.position,
            state.player.quaternion,
            state.isHardAttack
              ? activeWeapon.hardColorHex
              : activeWeapon.colorHex,
          );
        }

        const movementVector = state.attackDirection
          .clone()
          .multiplyScalar(stepDist);
        const { blockedHeadOn } = handleObstacleCollision(
          state.player,
          movementVector,
          state.obstacles,
          CONSTANTS.PLAYER_RADIUS,
        );
        const hitArenaWall = clampPlayerToArena();
        if (blockedHeadOn || hitArenaWall) {
          state.attackLungeBlocked = true;
        } else if (lt >= 1) {
          state.playerResidualVelocity
            .copy(state.attackDirection)
            .multiplyScalar(CONSTANTS.ATTACK_EXIT_SPEED);
        }
      }

      state.swordRotationTimer += deltaTime;
      const progress = Math.min(state.swordRotationTimer / arcDur, 1);
      const swingCurve = Math.pow(progress, 0.78);
      state.swordPivot.rotation.y =
        startAng + (endAng - startAng) * swingCurve;

      if (state.swordSlashArc && state.swordSlashArc.visible) {
        const baseOpacity = state.isHardAttack ? 0.58 : 0.42;
        const arcFade = Math.sin(progress * Math.PI);
        state.swordSlashArc.material.opacity = baseOpacity * (0.25 + 0.75 * arcFade);
      }

      // Sync world matrices BEFORE reading sword tip position!
      state.player.updateMatrixWorld(true);
      const currTipPos = new THREE.Vector3().setFromMatrixPosition(
        state.swordTip.matrixWorld,
      );

      if (state.isFirstSwordFrame) {
        state.lastSwordTipPosition.copy(currTipPos);
        state.isFirstSwordFrame = false;
      }

      // Weapon trail particles
      const tipDistance = state.lastSwordTipPosition.distanceTo(currTipPos);
      const particleSpacing = 0.12;
      const particlesToSpawn = Math.max(
        1,
        Math.ceil(tipDistance / particleSpacing),
      );
      const trailColor = state.isHardAttack
        ? activeWeapon.hardColorHex
        : activeWeapon.colorHex;
      const interpPos = new THREE.Vector3();

      for (let i = 1; i <= particlesToSpawn; i++) {
        interpPos.lerpVectors(
          state.lastSwordTipPosition,
          currTipPos,
          i / particlesToSpawn,
        );
        const particle =
          state.swordTrailParticles[state.nextTrailParticleIndex];
        particle.mesh.position.copy(interpPos);
        particle.mesh.material.color.setHex(trailColor);
        particle.lifetime = CONSTANTS.TRAIL_PARTICLE_LIFETIME;
        particle.mesh.visible = true;
        state.nextTrailParticleIndex =
          (state.nextTrailParticleIndex + 1) % CONSTANTS.TRAIL_PARTICLE_COUNT;
      }

      // Sword bullet reflection (checks both tip sweep and full blade segment)
      const bladeRadiusSq = (CONSTANTS.PLAYER_SIZE * 1.05) ** 2;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const bullet = state.bullets[j];
        if (bullet.isReflected || bullet.fromPlayer) continue;

        const bulletPos = bullet.mesh.position;
        const tipDistSq = pointToSegmentDistanceSq(
          { x: bulletPos.x, z: bulletPos.z },
          {
            x: state.lastSwordTipPosition.x,
            z: state.lastSwordTipPosition.z,
          },
          { x: currTipPos.x, z: currTipPos.z },
        );
        const bladeDistSq = pointToSegmentDistanceSq(
          { x: bulletPos.x, z: bulletPos.z },
          { x: state.player.position.x, z: state.player.position.z },
          { x: currTipPos.x, z: currTipPos.z },
        );

        if (tipDistSq <= bladeRadiusSq || bladeDistSq <= bladeRadiusSq) {
          bullet.isReflected = true;
          bullet.mesh.material.color.setHex(0x00ccff);
          bullet.light.color.setHex(0x00ccff);

          const slashNormal = new THREE.Vector3(
            -state.attackDirection.z,
            0,
            state.attackDirection.x,
          );
          const incomingVelocity = bullet.velocity.clone();
          incomingVelocity.reflect(slashNormal);
          bullet.velocity
            .copy(incomingVelocity)
            .multiplyScalar(-CONSTANTS.REFLECTED_BULLET_SPEED_MULTIPLIER);

          const newDir = bullet.velocity.clone().normalize();
          bullet.mesh.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            newDir,
          );

          createImpactFlare(bullet.mesh.position);
          state.playerEnergy = Math.min(
            CONSTANTS.PLAYER_MAX_ENERGY,
            state.playerEnergy + CONSTANTS.PARRY_ENERGY_REWARD,
          );
          triggerHitstop(CONSTANTS.HITSTOP_PARRY);
          startScreenShake(CONSTANTS.SCREEN_SHAKE_INTENSITY * 1.15, 0.12, newDir);
          sound.playParry();
        }
      }

      // Synced enemy hit detection: swept lunge body + swept blade + blade line
      const extraBladeRadius = state.isHardAttack ? 0.55 : 0.35;
      for (let i = state.enemies.length - 1; i >= 0; i--) {
        const enemy = state.enemies[i];
        if (state.hitEnemiesInAttack.includes(enemy)) continue;
        const ep = enemy.mesh.position;

        const lungeRadiusSq = (CONSTANTS.PLAYER_SIZE * 0.9 + enemy.radius) ** 2;
        const bladeHitRadiusSq = (enemy.radius + extraBladeRadius) ** 2;

        const lungeDistSq = pointToSegmentDistanceSq(
          { x: ep.x, z: ep.z },
          { x: state.lastPlayerPosition.x, z: state.lastPlayerPosition.z },
          { x: state.player.position.x, z: state.player.position.z },
        );
        const bladeDistSq = pointToSegmentDistanceSq(
          { x: ep.x, z: ep.z },
          { x: state.player.position.x, z: state.player.position.z },
          { x: currTipPos.x, z: currTipPos.z },
        );
        const tipSweepDistSq = pointToSegmentDistanceSq(
          { x: ep.x, z: ep.z },
          {
            x: state.lastSwordTipPosition.x,
            z: state.lastSwordTipPosition.z,
          },
          { x: currTipPos.x, z: currTipPos.z },
        );

        if (
          lungeDistSq <= lungeRadiusSq ||
          bladeDistSq <= bladeHitRadiusSq ||
          tipSweepDistSq <= bladeHitRadiusSq
        ) {
          processEnemyHit(
            enemy,
            i,
            state.currentAttackDamage,
            state.attackDirection,
            state.isHardAttack,
          );
        }
      }

      state.lastSwordTipPosition.copy(currTipPos);

      // Allow buffered dodge/shield cancels during the recovery tail
      consumeBufferedAction();

      if (progress >= 1) {
        stopAttack();
      }
    }

    // Smooth residual friction glide after dash/attack (zero hard stop!)
    if (
      !state.isDashing &&
      state.playerResidualVelocity.lengthSq() > 0.005
    ) {
      const slideMove = state.playerResidualVelocity
        .clone()
        .multiplyScalar(deltaTime);
      const { blockedHeadOn } = handleObstacleCollision(
        state.player,
        slideMove,
        state.obstacles,
        CONSTANTS.PLAYER_RADIUS,
      );
      const hitWall = clampPlayerToArena();
      if (blockedHeadOn || hitWall) {
        state.playerResidualVelocity.set(0, 0, 0);
      } else {
        state.playerResidualVelocity.multiplyScalar(
          Math.exp(-CONSTANTS.PLAYER_FRICTION_DAMPING * deltaTime),
        );
      }
    }

    updatePlayerVisualKinematics(deltaTime);
  }

  updateCamera(deltaTime);
  state.renderer.render(state.scene, state.camera);
}

function stopDash(handoffMomentum = false) {
  if (!state.isDashing) return;
  state.isDashing = false;
  state.dashRefineTimer = 0;
  state.dashOriginCoords = null;
  if (handoffMomentum) {
    state.playerResidualVelocity
      .copy(state.dashDirection)
      .multiplyScalar(CONSTANTS.DASH_EXIT_SPEED);
  } else {
    state.playerResidualVelocity.set(0, 0, 0);
  }
}

function stopAttack() {
  if (!state.isAttacking) return;
  state.isAttacking = false;
  state.isHardAttack = false;
  state.sword.visible = false;
  if (state.swordSlashArc) state.swordSlashArc.visible = false;
  state.swordPivot.rotation.y = 0;
  state.swordPivot.scale.set(1, 1, 1);
}

function onWindowResize() {
  state.camera.aspect = window.innerWidth / window.innerHeight;
  state.camera.updateProjectionMatrix();
  state.renderer.setSize(window.innerWidth, window.innerHeight);
  updateCameraZoom();
}

export function processEnemyHit(
  enemy,
  index,
  damage,
  hitDirection = null,
  isHard = false,
) {
  state.hitEnemiesInAttack.push(enemy);

  const kbDir = hitDirection
    ? hitDirection.clone()
    : enemy.mesh.position.clone().sub(state.player.position);
  kbDir.y = 0;
  if (kbDir.lengthSq() > 0.0001) {
    kbDir.normalize();
  } else {
    kbDir.set(0, 0, 1);
  }

  const weapon = getWeapon(state.equippedWeapon);
  const kbMult = weapon.knockbackMult || 1.0;
  const kbForce =
    (isHard ? CONSTANTS.ENEMY_KNOCKBACK_HARD : CONSTANTS.ENEMY_KNOCKBACK_NORMAL) *
    kbMult;

  const died = enemy.takeDamage(damage, kbDir, kbForce, isHard);
  const wallThreshold = 1.2;
  const pos = enemy.mesh.position.clone();

  // Directional impact sparks at strike point
  const sparkPos = pos.clone();
  sparkPos.y = Math.max(0.5, pos.y);
  createHitSparks(sparkPos, kbDir, isHard);

  if (died) {
    if (pos.x > CONSTANTS.ARENA_WIDTH / 2 - wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.6, 4, true, new THREE.Vector3(-1, 0, 0));
    }
    if (pos.x < -CONSTANTS.ARENA_WIDTH / 2 + wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.6, 4, true, new THREE.Vector3(1, 0, 0));
    }
    if (pos.z > CONSTANTS.ARENA_DEPTH / 2 - wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.6, 4, true, new THREE.Vector3(0, 0, -1));
    }
    if (pos.z < -CONSTANTS.ARENA_DEPTH / 2 + wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.6, 4, true, new THREE.Vector3(0, 0, 1));
    }

    enemy.destroy(kbDir);
    state.enemies.splice(index, 1);
    state.enemiesKilled++;

    // Small stamina burst on kill keeps combat momentum crisp
    const killBonus =
      CONSTANTS.KILL_ENERGY_REWARD + (hasBlessing("blood_rush") ? 30 : 0);
    state.playerEnergy = Math.min(
      CONSTANTS.PLAYER_MAX_ENERGY,
      state.playerEnergy + killBonus,
    );

    const healEvery = hasBlessing("vampiric") ? 5 : 10;
    if (state.enemiesKilled % healEvery === 0) {
      state.playerHealth = Math.min(
        state.playerHealth + 1,
        CONSTANTS.PLAYER_HEALTH + 2,
      );
      updatePlayerHealthColor();
    }

    triggerHitstop(CONSTANTS.HITSTOP_KILL);
    startScreenShake(
      isHard
        ? CONSTANTS.SCREEN_SHAKE_INTENSITY_HARD
        : CONSTANTS.SCREEN_SHAKE_INTENSITY * 1.4,
      0.16,
      kbDir,
    );
    sound.playKill();
    updateUI();
  } else {
    // Non-lethal blood splatter ON THE FLOOR (fixed old y=20 bug!)
    const floorPos = new THREE.Vector3(pos.x, 0.02, pos.z);
    createSplat(floorPos, CONSTANTS.PLAYER_SIZE * 0.35, 3);

    if (pos.x > CONSTANTS.ARENA_WIDTH / 2 - wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.25, 2, true, new THREE.Vector3(-1, 0, 0));
    }
    if (pos.x < -CONSTANTS.ARENA_WIDTH / 2 + wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.25, 2, true, new THREE.Vector3(1, 0, 0));
    }
    if (pos.z > CONSTANTS.ARENA_DEPTH / 2 - wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.25, 2, true, new THREE.Vector3(0, 0, -1));
    }
    if (pos.z < -CONSTANTS.ARENA_DEPTH / 2 + wallThreshold) {
      createSplat(pos, CONSTANTS.PLAYER_SIZE * 0.25, 2, true, new THREE.Vector3(0, 0, 1));
    }

    triggerHitstop(isHard ? CONSTANTS.HITSTOP_HARD : CONSTANTS.HITSTOP_NORMAL);
    startScreenShake(
      isHard
        ? CONSTANTS.SCREEN_SHAKE_INTENSITY * 1.45
        : CONSTANTS.SCREEN_SHAKE_INTENSITY * 0.9,
      0.12,
      kbDir,
    );
    sound.playHit(isHard);
  }
}

function spawnEnemiesForCurrentRoom() {
  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (!room || room.cleared) return;

  if (room.type === "sanctum") {
    const boss = new HollowWarden(new THREE.Vector3(0, 0, -3.4));
    state.enemies.push(boss);
    showToast("THE HOLLOW WARDEN AWAKENS", 2800, "#ff2244");
    return;
  }

  spawnEnemies(room.enemies, room);
}

function spawnItemsForCurrentRoom() {
  const room = state.map.grid[state.currentRoom.y][state.currentRoom.x];
  if (room) {
    room.items.forEach((itemType) => {
      // Pick an unobstructed spot
      let position = new THREE.Vector3(0, 0, 0);
      for (let attempt = 0; attempt < 10; attempt++) {
        position.set(
          (Math.random() - 0.5) * (CONSTANTS.ARENA_WIDTH - 3),
          0,
          (Math.random() - 0.5) * (CONSTANTS.ARENA_DEPTH - 3),
        );
        if (!pointHitsObstacle(position, 0.8)) break;
      }
      state.items.push(new Item(position, itemType));
    });
  }
}

function handleItemCollisions() {
  for (let i = state.items.length - 1; i >= 0; i--) {
    const item = state.items[i];
    const dx = state.player.position.x - item.mesh.position.x;
    const dz = state.player.position.z - item.mesh.position.z;
    if (dx * dx + dz * dz < CONSTANTS.PLAYER_SIZE * CONSTANTS.PLAYER_SIZE) {
      const room = state.map.grid[state.currentRoom.y][state.currentRoom.x];
      if (item.type === "health") {
        state.playerHealth = Math.min(
          state.playerHealth + 1,
          CONSTANTS.PLAYER_HEALTH + 2,
        );
        updatePlayerHealthColor();
      } else if (item.type === "shotgun") {
        state.hasShotgun = true;
        state.shotgunAmmo = CONSTANTS.SHOTGUN_AMMO;
      }
      if (room && room.items) {
        const itemIdx = room.items.indexOf(item.type);
        if (itemIdx !== -1) room.items.splice(itemIdx, 1);
      }
      createImpactFlare(item.mesh.position);
      sound.playPickup();
      item.destroy();
      state.items.splice(i, 1);
      updateUI();
    }
  }
}

function updateRoomDecor(deltaTime) {
  if (!state.roomDecor || state.roomDecor.length === 0) return;
  const now = performance.now() / 1000;
  for (const obj of state.roomDecor) {
    if (obj.userData.flame) {
      const p = obj.userData.phase || 0;
      const flicker = 0.85 + Math.sin(now * 11 + p) * 0.12 + Math.sin(now * 19 + p) * 0.08;
      obj.userData.flame.scale.set(flicker, 1.0 + (flicker - 0.85) * 1.4, flicker);
      obj.userData.flame.rotation.y += deltaTime * 2.5;
      if (obj.userData.light) {
        obj.userData.light.intensity = 0.75 + (flicker - 0.85) * 1.2;
      }
    }
  }
}

function updateRoomHazards(deltaTime) {
  if (!state.roomHazards || state.roomHazards.length === 0) return;

  const IDLE_DUR = 2.1;
  const WARN_DUR = 0.85;
  const ACTIVE_DUR = 1.15;
  const CYCLE = IDLE_DUR + WARN_DUR + ACTIVE_DUR;

  for (const h of state.roomHazards) {
    h.timer = (h.timer + deltaTime) % CYCLE;
    if (h.damageTickTimer > 0) h.damageTickTimer -= deltaTime;

    if (h.timer < IDLE_DUR) {
      h.phase = "idle";
      h.glowMat.color.setHex(0x280904);
      h.glowMat.opacity = 0.7;
      h.flamesGroup.visible = false;
    } else if (h.timer < IDLE_DUR + WARN_DUR) {
      h.phase = "warning";
      const wt = (h.timer - IDLE_DUR) / WARN_DUR;
      const pulse = 0.5 + 0.5 * Math.sin(wt * Math.PI * 6);
      h.glowMat.color.setHex(pulse > 0.5 ? 0xff7722 : 0xaa2208);
      h.glowMat.opacity = 0.85;
      h.flamesGroup.visible = false;
    } else {
      h.phase = "active";
      h.glowMat.color.setHex(0xffaa33);
      h.glowMat.opacity = 1.0;
      h.flamesGroup.visible = true;
      h.flamesGroup.scale.y = 0.85 + Math.random() * 0.35;

      // Active fire damages BOTH player (unless dash-invulnerable) AND enemies!
      const inGrate = (pos) =>
        Math.abs(pos.x - h.position.x) < h.halfSize &&
        Math.abs(pos.z - h.position.z) < h.halfSize;

      if (
        inGrate(state.player.position) &&
        !isPlayerDashInvulnerable() &&
        state.playerInvincibilityTimer <= 0
      ) {
        state.playerHealth--;
        state.playerInvincibilityTimer = CONSTANTS.PLAYER_INVINCIBILITY_DURATION;
        setPlayerBodyColor(0x555555);
        createPlayerHitExplosion(state.player.position);
        triggerHitstop(CONSTANTS.HITSTOP_PLAYER_HIT);
        startHardScreenShake();
        sound.playPlayerHit();
        state.arenaBorderFlashTimer = CONSTANTS.ARENA_BORDER_FLASH_DURATION;
        updateUI();
        if (state.playerHealth <= 0 && state.gameState === "playing") {
          state.gameState = "playerDying";
          state.gameOverTimer = CONSTANTS.PLAYER_DEATH_DURATION;
          state.player.visible = false;
          state.shield.visible = false;
          createPlayerExplosion(state.player.position);
        }
      }

      if (h.damageTickTimer <= 0) {
        let hitAnyEnemy = false;
        for (let i = state.enemies.length - 1; i >= 0; i--) {
          const enemy = state.enemies[i];
          if (inGrate(enemy.mesh.position)) {
            const away = enemy.mesh.position.clone().sub(h.position);
            away.y = 0;
            processEnemyHit(enemy, i, 12, away, false);
            hitAnyEnemy = true;
          }
        }
        if (hitAnyEnemy) h.damageTickTimer = 0.45;
      }
    }
  }
}

function consumePedestalVisual(inter) {
  inter.used = true;
  if (inter.crystal) {
    inter.crystal.material.color.setHex(0x33333b);
    inter.crystal.material.emissive.setHex(0x000000);
    inter.crystal.scale.set(0.6, 0.6, 0.6);
  }
  if (inter.halo) {
    inter.halo.material.opacity = 0;
  }
  if (inter.light) {
    inter.mesh.remove(inter.light);
    inter.light = null;
  }
}

function updateRoomInteractable(deltaTime) {
  const inter = state.roomInteractable;
  if (!inter) return;
  inter.time += deltaTime;

  if (inter.crystal && !inter.used) {
    inter.crystal.rotation.y += deltaTime * 1.8;
    inter.crystal.position.y = 1.42 + Math.sin(inter.time * 3.2) * 0.12;
  }
  if (inter.halo && !inter.used) {
    const s = 0.96 + Math.sin(inter.time * 4.0) * 0.06;
    inter.halo.scale.set(s, s, 1);
  }

  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (!room || !room.cleared || inter.used || state.doorCooldownTimer > 0) return;

  const dx = state.player.position.x - inter.position.x;
  const dz = state.player.position.z - inter.position.z;
  const distSq = dx * dx + dz * dz;

  // If the player dismissed/left this pedestal, require stepping clearly away before re-opening
  if (inter.requireStepAway) {
    if (distSq > 2.45 * 2.45) {
      inter.requireStepAway = false;
    }
    return;
  }

  if (distSq < 1.65 * 1.65) {
    if (inter.type === "seal") {
      consumePedestalVisual(inter);
      room.sealBroken = true;

      state.sealsBroken++;
      const allBroken = state.sealsBroken >= state.sealsRequired;
      createImpactFlare(new THREE.Vector3(inter.position.x, 1.4, inter.position.z));
      createHitSparks(
        new THREE.Vector3(inter.position.x, 1.4, inter.position.z),
        new THREE.Vector3(0, 1, 0),
        true,
      );
      startHardScreenShake();
      sound.playSealBreak(allBroken);
      updateDoors();
      updateUI();

      if (allBroken) {
        showToast("THE THRONE IS UNSEALED!", 3200, "#ffdd44");
      } else {
        const rem = state.sealsRequired - state.sealsBroken;
        showToast(
          `THRONE SEAL BROKEN (${state.sealsBroken}/${state.sealsRequired}) · ${rem} LEFT`,
          2600,
          "#ff3355",
        );
      }
    } else if (inter.type === "chapel") {
      consumePedestalVisual(inter);
      room.rewardClaimed = true;
      state.playerHealth = Math.min(state.playerHealth + 2, 5);
      updatePlayerHealthColor();
      createImpactFlare(new THREE.Vector3(inter.position.x, 1.2, inter.position.z));
      sound.playPickup();
      updateUI();
      showToast("STILL SPRING HEALED +2 HEARTS", 2200, "#44ee88");
    } else if (inter.type === "forge") {
      // Fixed seeded offerings per Forge room (never re-rolled on leave/revisit)
      if (!room.forgeOffers) {
        const forgeRng = createMulberry32(
          deriveSeed(
            state.runSeed,
            "forge",
            state.currentRoom.x,
            state.currentRoom.y,
          ),
        );
        room.forgeOffers = getBlessingOptions(2, forgeRng);
      }
      const options = room.forgeOffers.filter((b) => !hasBlessing(b.id));
      if (options.length === 0) {
        consumePedestalVisual(inter);
        room.rewardClaimed = true;
        state.playerHealth = Math.min(state.playerHealth + 1, 5);
        updatePlayerHealthColor();
        sound.playPickup();
        updateUI();
        showToast("ALL BLESSINGS OWNED · +1 HEART", 2000, "#cc66ff");
        return;
      }

      stopDash(false);
      stopAttack();
      state.bufferedAction = null;
      state.startCoords = null;
      state.gameState = "choosing";
      sound.playDraftOpen();

      showChoiceModal(
        "HELLFORGE",
        "CHOOSE A PERMANENT BLESSING",
        options,
        (picked) => {
          addBlessing(picked);
          consumePedestalVisual(inter);
          room.rewardClaimed = true;
          state.gameState = "playing";
          state.lastFrameTime = performance.now() / 1000;
          state.doorCooldownTimer = 0.4;
          createImpactFlare(new THREE.Vector3(inter.position.x, 1.4, inter.position.z));
          sound.playDraftSelect();
          updateUI();
          showToast(`BLESSING: ${picked.name}`, 2400, picked.color);
        },
        () => {
          inter.requireStepAway = true;
          state.gameState = "playing";
          state.lastFrameTime = performance.now() / 1000;
          state.doorCooldownTimer = 0.35;
        },
      );
    } else if (inter.type === "armory") {
      openArmoryChoice(inter, room);
    }
  }
}

function updateChakram(deltaTime) {
  const c = state.chakramProjectile;
  if (!c) return;

  c.lifeTimer -= deltaTime;
  c.mesh.rotation.z += deltaTime * 20;

  const pos = c.mesh.position;

  if (c.phase === "out") {
    pos.addScaledVector(c.direction, c.speed * deltaTime);
    const dist = Math.hypot(pos.x - c.origin.x, pos.z - c.origin.z);
    const outOfBounds =
      Math.abs(pos.x) > CONSTANTS.ARENA_WIDTH / 2 - 0.3 ||
      Math.abs(pos.z) > CONSTANTS.ARENA_DEPTH / 2 - 0.3;
    if (dist >= c.maxRange || outOfBounds || pointHitsObstacle(pos, 0.25)) {
      c.phase = "hang";
      createImpactFlare(pos);
    }
  } else if (c.phase === "hang") {
    c.hangTimer -= deltaTime;
    if (c.hangTimer <= 0) {
      c.phase = "return";
    }
  } else {
    const toPlayer = state.player.position.clone().sub(pos);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    if (dist < 0.85 || c.lifeTimer <= 0) {
      state.scene.remove(c.mesh);
      state.chakramProjectile = null;
      return;
    }
    toPlayer.divideScalar(dist);
    pos.addScaledVector(toPlayer, c.speed * 1.15 * deltaTime);
  }

  // Reflect enemy bullets touched by spinning chakram
  for (let j = state.bullets.length - 1; j >= 0; j--) {
    const bullet = state.bullets[j];
    if (bullet.isReflected || bullet.fromPlayer) continue;
    const dx = pos.x - bullet.mesh.position.x;
    const dz = pos.z - bullet.mesh.position.z;
    const r = c.radius + 0.35;
    if (dx * dx + dz * dz <= r * r) {
      bullet.isReflected = true;
      bullet.velocity.negate().multiplyScalar(CONSTANTS.REFLECTED_BULLET_SPEED_MULTIPLIER);
      bullet.mesh.material.color.setHex(0xcc66ff);
      bullet.light.color.setHex(0xcc66ff);
      createImpactFlare(bullet.mesh.position);
      sound.playParry();
    }
  }

  // Pierce enemies once on outbound trip and once on return trip!
  const hitList = c.phase === "return" ? c.hitReturn : c.hitOut;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const enemy = state.enemies[i];
    if (hitList.includes(enemy)) continue;
    const dx = pos.x - enemy.mesh.position.x;
    const dz = pos.z - enemy.mesh.position.z;
    const hitR = c.radius + enemy.radius + 0.15;
    if (dx * dx + dz * dz <= hitR * hitR) {
      hitList.push(enemy);
      const hitDir =
        c.phase === "return"
          ? state.player.position.clone().sub(pos).normalize()
          : c.direction;
      processEnemyHit(enemy, i, c.damage, hitDir, c.isHard);
    }
  }

  if (c.lifeTimer <= 0 && state.chakramProjectile) {
    state.scene.remove(c.mesh);
    state.chakramProjectile = null;
  }
}

function openArmoryChoice(inter, room) {
  stopDash(false);
  stopAttack();
  state.bufferedAction = null;
  state.startCoords = null;
  state.gameState = "choosing";
  sound.playDraftOpen();

  // Fixed per-Armory weapon stock derived deterministically from the run's Mulberry32 seed
  if (!room.armoryOffers) {
    const armoryRng = createMulberry32(
      deriveSeed(
        state.runSeed,
        "armory",
        state.currentRoom.x,
        state.currentRoom.y,
      ),
    );
    room.armoryOffers = getArmoryWeaponOptions(
      state.equippedWeapon,
      2,
      armoryRng,
    );
  }
  const weaponOptions = room.armoryOffers;

  showChoiceModal(
    "IRON CHARNEL",
    `CURRENTLY EQUIPPED: ${getWeapon(state.equippedWeapon).name}`,
    weaponOptions,
    (picked) => {
      state.equippedWeapon = picked.id;
      consumePedestalVisual(inter);
      room.rewardClaimed = true;
      state.gameState = "playing";
      state.lastFrameTime = performance.now() / 1000;
      state.doorCooldownTimer = 0.35;
      createImpactFlare(new THREE.Vector3(inter.position.x, 1.4, inter.position.z));
      sound.playDraftSelect();
      updateUI();
      showToast(`EQUIPPED: ${picked.name}`, 2200, picked.color);
    },
    () => {
      // Dismiss cleanly without re-opening until player steps away and intentionally returns
      inter.requireStepAway = true;
      state.gameState = "playing";
      state.lastFrameTime = performance.now() / 1000;
      state.doorCooldownTimer = 0.35;
    },
  );
}

function checkRoomCompletion() {
  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (room && !room.cleared && state.enemies.length === 0) {
    room.cleared = true;
    state.roomsCleared++;

    // Prevent killing an enemy next to a door from immediately yanking the player through it
    state.doorCooldownTimer = Math.max(state.doorCooldownTimer, 0.65);
    for (const dir of DIRS) {
      const door = state.doors[dir];
      if (!door) continue;
      const ddx = state.player.position.x - door.position.x;
      const ddz = state.player.position.z - door.position.z;
      if (ddx * ddx + ddz * ddz < 2.4 * 2.4) {
        state.doorStepAwayDirs.add(dir);
      }
    }

    if (room.type === "sanctum") {
      updateBossHud(null);
      victory();
      return;
    }

    if (room.category === "gauntlet" && !room.rewardClaimed) {
      createInteractablePedestal("forge", false, 0, 0);
      showToast("SLAUGHTER PIT CLEARED · CLAIM BLESSING!", 2400, "#cc66ff");
    } else if (room.grantsDiceCount > 0) {
      state.rerollDice += room.grantsDiceCount;
      showToast(`+${room.grantsDiceCount} REROLL DICE`, 1800, "#55ccff");
    } else if (room.grantsDie || state.roomsCleared % 2 === 0) {
      state.rerollDice++;
      showToast("CHAMBER CLEARED · +1 DIE", 1800, "#55ccff");
    } else if (room.category === "seal" && !room.sealBroken) {
      showToast("SHATTER THE CRIMSON SEAL!", 2000, "#ff3355");
    } else if (room.category === "armory" && !room.rewardClaimed) {
      showToast("WEAPON PEDESTAL UNLOCKED", 2000, "#ffaa33");
    } else if (room.category === "forge" && !room.rewardClaimed) {
      showToast("HELLFORGE READY · CLAIM BLESSING", 2000, "#cc66ff");
    }

    updateDoors();
    updateUI();
    sound.playDoorOpen();
  }
}

function openDraftForDoor(dir, dx, dy, newPlayerPos) {
  stopDash(false);
  stopAttack();
  state.bufferedAction = null;
  state.startCoords = null;
  state.isHolding = false;
  state.isHardCharging = false;
  state.hasAimDirection = false;
  if (state.attackRangeIndicator) state.attackRangeIndicator.visible = false;
  if (state.aimIndicator) state.aimIndicator.visible = false;

  const targetX = state.currentRoom.x + dx;
  const targetY = state.currentRoom.y + dy;
  const enterFromDir = OPPOSITE_DIR[dir];

  const options = state.map.generateDraftOptions(
    targetX,
    targetY,
    enterFromDir,
    state.sealsBroken,
  );
  state.pendingDraft = {
    dir,
    dx,
    dy,
    targetX,
    targetY,
    enterFromDir,
    newPlayerPos,
    options,
  };
  state.gameState = "drafting";
  sound.playDraftOpen();

  const renderModal = () => {
    showDraftModal(
      state.pendingDraft,
      (chosenCard) => {
        const room = state.map.placeDraftedRoom(chosenCard);
        state.pendingDraft = null;
        state.gameState = "playing";
        state.lastFrameTime = performance.now() / 1000;
        sound.playDraftSelect();
        updateUI();
        startRoomTransition(dx, dy, newPlayerPos);
        showToast(room.name, 1600, room.accentColor);
      },
      () => {
        if (state.rerollDice <= 0 || !state.pendingDraft) return;
        state.rerollDice--;
        state.pendingDraft.options = state.map.generateDraftOptions(
          targetX,
          targetY,
          enterFromDir,
          state.sealsBroken,
        );
        sound.playDraftOpen();
        updateUI();
        renderModal();
      },
      () => {
        // Step back smoothly from the doorway without spending anything
        state.pendingDraft = null;
        state.doorCooldownTimer = 0.65;
        state.player.position.x -= dx * 1.4;
        state.player.position.z -= dy * 1.4;
        state.gameState = "playing";
        state.lastFrameTime = performance.now() / 1000;
      },
    );
  };

  renderModal();
}

function handleRoomTransitions() {
  const room = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (
    !room ||
    state.isTransitioning ||
    state.isAttacking ||
    state.doorCooldownTimer > 0
  ) {
    return;
  }

  if (!room.cleared) {
    return;
  }

  const transitionDistanceSq = 1.95 * 1.95;
  const transitionBuffer = 2.15;

  const doorConfigs = [
    {
      dir: "east",
      dx: 1,
      dy: 0,
      spawn: new THREE.Vector3(
        -CONSTANTS.ARENA_WIDTH / 2 + transitionBuffer,
        state.player.position.y,
        0,
      ),
    },
    {
      dir: "west",
      dx: -1,
      dy: 0,
      spawn: new THREE.Vector3(
        CONSTANTS.ARENA_WIDTH / 2 - transitionBuffer,
        state.player.position.y,
        0,
      ),
    },
    {
      dir: "south",
      dx: 0,
      dy: 1,
      spawn: new THREE.Vector3(
        0,
        state.player.position.y,
        -CONSTANTS.ARENA_DEPTH / 2 + transitionBuffer,
      ),
    },
    {
      dir: "north",
      dx: 0,
      dy: -1,
      spawn: new THREE.Vector3(
        0,
        state.player.position.y,
        CONSTANTS.ARENA_DEPTH / 2 - transitionBuffer,
      ),
    },
  ];

  for (const cfg of doorConfigs) {
    const door = state.doors[cfg.dir];
    if (!door || !door.visible) continue;

    const ddx = state.player.position.x - door.position.x;
    const ddz = state.player.position.z - door.position.z;
    const distSq = ddx * ddx + ddz * ddz;

    // Clear lockout once player steps clearly away OR deliberately dashes into that door
    if (state.doorStepAwayDirs.has(cfg.dir)) {
      const intentionalDashTowardDoor =
        state.isDashing &&
        state.dashDirection.x * cfg.dx + state.dashDirection.z * cfg.dy > 0.55;
      if (distSq > 2.4 * 2.4 || intentionalDashTowardDoor) {
        state.doorStepAwayDirs.delete(cfg.dir);
      } else {
        continue;
      }
    }

    if (distSq >= transitionDistanceSq) continue;

    const status = state.map.getDoorStatus(
      state.currentRoom.x,
      state.currentRoom.y,
      cfg.dir,
    );

    if (status === "undrafted") {
      openDraftForDoor(cfg.dir, cfg.dx, cfg.dy, cfg.spawn);
      return;
    }

    if (status === "sanctum") {
      if (state.sealsBroken < state.sealsRequired) {
        const rem = state.sealsRequired - state.sealsBroken;
        state.doorCooldownTimer = 0.9;
        state.player.position.x -= cfg.dx * 1.2;
        state.player.position.z -= cfg.dy * 1.2;
        stopDash(false);
        sound.playNoEnergy();
        showToast(
          `THRONE SEALED · BREAK ${rem} MORE SEAL${rem > 1 ? "S" : ""}`,
          2200,
          "#ff3355",
        );
        return;
      }
      startRoomTransition(cfg.dx, cfg.dy, cfg.spawn);
      return;
    }

    if (status === "connected") {
      startRoomTransition(cfg.dx, cfg.dy, cfg.spawn);
      return;
    }
  }
}

const TRANSITION_DURATION = 0.42;

function startRoomTransition(dx, dy, newPlayerPos) {
  if (state.isTransitioning) return;

  stopDash();
  stopAttack();
  state.bufferedAction = null;

  state.isTransitioning = true;
  state.transitionTimer = TRANSITION_DURATION;
  state.nextRoomData = { dx, dy, newPlayerPos };
  document.getElementById("transitionOverlay").style.opacity = "1";
}

function moveRoom(dx, dy) {
  const newX = state.currentRoom.x + dx;
  const newY = state.currentRoom.y + dy;
  const nextRoom = state.map.getRoom(newX, newY);

  if (nextRoom) {
    state.currentRoom.x = newX;
    state.currentRoom.y = newY;
    state.doorStepAwayDirs.clear();
    nextRoom.visited = true;
    clearEnemiesAndBullets();
    clearItems();
    loadSplattersForRoom(nextRoom);
    createObstacles();
    spawnEnemiesForCurrentRoom();
    spawnItemsForCurrentRoom();
    updateDoors();
    updateUI();
  }
}

function clearEnemiesAndBullets() {
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    state.enemies[i].cleanupTelegraph();
    state.scene.remove(state.enemies[i].mesh);
    state.scene.remove(state.enemies[i].healthBarGroup);
  }
  state.enemies.length = 0;
  state.sphereEnemyCount = 0;

  for (let i = state.bullets.length - 1; i >= 0; i--) {
    state.bullets[i].destroy();
  }
  state.bullets.length = 0;

  if (state.chakramProjectile) {
    state.scene.remove(state.chakramProjectile.mesh);
    state.chakramProjectile = null;
  }
}

function clearItems() {
  for (let i = state.items.length - 1; i >= 0; i--) {
    state.items[i].destroy();
  }
  state.items.length = 0;
}

function spawnEnemies(count, room = null) {
  if (state.enemies.length + count > CONSTANTS.MAX_ENEMIES) {
    count = CONSTANTS.MAX_ENEMIES - state.enemies.length;
  }
  if (count <= 0) return;

  const corners = [
    { x: CONSTANTS.ARENA_WIDTH / 2 - 1.5, z: CONSTANTS.ARENA_DEPTH / 2 - 1.5 },
    { x: -CONSTANTS.ARENA_WIDTH / 2 + 1.5, z: CONSTANTS.ARENA_DEPTH / 2 - 1.5 },
    { x: -CONSTANTS.ARENA_WIDTH / 2 + 1.5, z: -CONSTANTS.ARENA_DEPTH / 2 + 1.5 },
    { x: CONSTANTS.ARENA_WIDTH / 2 - 1.5, z: -CONSTANTS.ARENA_DEPTH / 2 + 1.5 },
  ];

  const playerPos = state.player.position;
  corners.sort((a, b) => {
    const distA = (a.x - playerPos.x) ** 2 + (a.z - playerPos.z) ** 2;
    const distB = (b.x - playerPos.x) ** 2 + (b.z - playerPos.z) ** 2;
    return distB - distA;
  });

  const spawnPoints = corners.slice(0, 2);
  let obelisksInRoom = 0;

  // Room-seeded Mulberry32 PRNG for deterministic enemy mix & placement per room
  const enemyRng = createMulberry32(
    deriveSeed(
      state.runSeed,
      "enemies",
      state.currentRoom.x,
      state.currentRoom.y,
    ),
  );

  // Depth northward unlocks tougher mixes smoothly
  const progressNorth =
    1 - state.currentRoom.y / Math.max(1, state.mapHeight - 1);

  for (let i = 0; i < count; i++) {
    const spawnPoint = spawnPoints[i % spawnPoints.length];
    const jitterX = (enemyRng() - 0.5) * 1.1;
    const jitterZ = (enemyRng() - 0.5) * 1.1;
    const sx = Math.max(
      -CONSTANTS.ARENA_WIDTH / 2 + 1.3,
      Math.min(CONSTANTS.ARENA_WIDTH / 2 - 1.3, spawnPoint.x + jitterX),
    );
    const sz = Math.max(
      -CONSTANTS.ARENA_DEPTH / 2 + 1.3,
      Math.min(CONSTANTS.ARENA_DEPTH / 2 - 1.3, spawnPoint.z + jitterZ),
    );

    const roll = enemyRng();
    if (
      roll < 0.22 &&
      obelisksInRoom < 1 &&
      (progressNorth > 0.25 || (room && room.category === "gauntlet"))
    ) {
      const obPos = new THREE.Vector3(sx, 0, sz);
      if (pointHitsObstacle(obPos, 0.9)) {
        obPos.set(spawnPoint.x, 0, spawnPoint.z);
      }
      state.enemies.push(new ObeliskEnemy(obPos));
      obelisksInRoom++;
    } else if (roll < 0.52) {
      state.enemies.push(new StalkerEnemy(new THREE.Vector3(sx, 0, sz)));
    } else if (
      roll < 0.76 &&
      state.sphereEnemyCount < CONSTANTS.MAX_SPHERE_ENEMIES
    ) {
      state.enemies.push(new SphereEnemy(new THREE.Vector3(sx, 0, sz)));
    } else {
      state.enemies.push(
        new ConeEnemy(new THREE.Vector3(sx, CONSTANTS.CONE_ENEMY_HEIGHT / 2, sz)),
      );
    }
  }
}

function gameOver() {
  if (state.gameState === "gameOver") return;
  state.gameState = "gameOver";
  updateBossHud(null);
  const stats = document.getElementById("gameOverStats");
  if (stats) {
    stats.innerHTML = `SEED: ${formatSeed(state.runSeed)}<br>ROOMS EXPLORED: ${state.map.draftCount + 1}<br>ENEMIES SLAIN: ${state.enemiesKilled}<br>SEALS BROKEN: ${state.sealsBroken}/${state.sealsRequired}`;
  }
  document.getElementById("gameOverOverlay").style.display = "flex";
}

function victory() {
  if (state.gameState === "gameOver") return;
  state.gameState = "gameOver";
  updateBossHud(null);
  sound.playSealBreak(true);
  const stats = document.getElementById("victoryStats");
  if (stats) {
    stats.innerHTML = `SEED: ${formatSeed(state.runSeed)}<br>MAP: ${state.mapHeight}×${state.mapWidth}<br>ROOMS DRAFTED: ${state.map.draftCount}<br>ENEMIES SLAIN: ${state.enemiesKilled}<br>WEAPON: ${state.equippedWeapon.toUpperCase()}`;
  }
  document.getElementById("victoryOverlay").style.display = "flex";
}

function restartGame() {
  sound.unlock();
  document.getElementById("gameOverOverlay").style.display = "none";
  const victoryEl = document.getElementById("victoryOverlay");
  if (victoryEl) victoryEl.style.display = "none";
  hideDraftModal();
  hideChoiceModal();
  updateBossHud(null);

  state.playerHealth = CONSTANTS.PLAYER_HEALTH;
  state.playerEnergy = CONSTANTS.PLAYER_MAX_ENERGY;
  state.energyRegenDelayTimer = 0;
  state.hasShotgun = false;
  state.shotgunAmmo = 0;
  state.enemiesKilled = 0;
  state.sphereEnemyCount = 0;
  state.playerInvincibilityTimer = 0;
  state.attackCooldownTimer = 0;
  state.shieldTimer = 0;
  state.hitstopTimer = 0;
  state.screenShakeTimer = 0;
  state.screenShakeIntensity = 0;
  state.shakeKick.set(0, 0, 0);

  state.isHolding = false;
  state.isHardCharging = false;
  state.isDashing = false;
  state.isAttacking = false;
  state.isHardAttack = false;
  state.hasAimDirection = false;
  state.bufferedAction = null;
  state.startCoords = null;
  state.gestureConsumed = false;
  state.dashRefineTimer = 0;
  state.dashOriginCoords = null;
  state.playerResidualVelocity.set(0, 0, 0);
  state.cameraLead.set(0, 0, 0);

  if (state.dashGhosts) {
    state.dashGhosts.forEach((g) => {
      g.mesh.visible = false;
      g.lifetime = 0;
    });
  }

  if (state.attackRangeIndicator) state.attackRangeIndicator.visible = false;
  if (state.aimIndicator) state.aimIndicator.visible = false;
  if (state.sword) state.sword.visible = false;
  if (state.swordSlashArc) state.swordSlashArc.visible = false;
  if (state.shield) state.shield.visible = false;
  if (state.playerVisual) {
    state.playerVisual.scale.set(1, 1, 1);
    state.playerVisual.rotation.set(0, 0, 0);
  }

  clearEnemiesAndBullets();
  clearItems();

  const oldRoom = state.map.getRoom(state.currentRoom.x, state.currentRoom.y);
  if (oldRoom) {
    oldRoom.splatters = [];
  }
  loadSplattersForRoom(oldRoom);

  [...state.swordTrailParticles, ...state.explosionParticles].forEach((p) => {
    p.mesh.visible = false;
    p.lifetime = 0;
  });

  initMapAndRun();

  state.player.position.set(0, 0.5 * CONSTANTS.PLAYER_SIZE, 0);
  state.player.quaternion.set(0, 0, 0, 1);
  state.player.visible = true;
  updatePlayerHealthColor();
  updateDoors();
  updateUI();
  updateEnergyBar();
  createObstacles();
  spawnEnemiesForCurrentRoom();
  spawnItemsForCurrentRoom();
  updateCamera(0, true);
  state.lastFrameTime = performance.now() / 1000;
  state.gameState = "playing";
  showToast(
    `BREAK ${state.sealsRequired} SEALS TO UNSEAL THE THRONE`,
    2500,
    "#ff3355",
  );
}

init();
