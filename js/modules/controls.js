import { state } from "./state.js";
import { Bullet } from "./bullet.js";
import { sound } from "./audio.js";
import {
  SWIPE_DELTA,
  ATTACK_SWIPE_DELTA,
  LONG_HOLD_DURATION_MS,
  HOLD_DURATION_MS,
  INPUT_BUFFER_DURATION,
  DASH_REFINE_WINDOW,
  PLAYER_DAMAGE,
  ATTACK_COOLDOWN,
  SHOTGUN_DISTANCE,
  HARD_ATTACK_DAMAGE_MULTIPLIER,
  HARD_ATTACK_COOLDOWN_MULTIPLIER,
  HARD_ATTACK_SCALE_MULTIPLIER,
  SWORD_START_ANGLE,
  SHIELD_DURATION,
  SHOTGUN_SPEED_MULTIPLIER,
  ENERGY_COST_ATTACK,
  ENERGY_COST_HARD_ATTACK,
  ENERGY_COST_SHOTGUN,
  ENERGY_COST_SHIELD,
  ENERGY_REGEN_DELAY,
  SCREEN_SHAKE_INTENSITY,
} from "./constants.js";
import { updatePlayerHealthColor } from "./player.js";
import {
  isMobile,
  canCancelAttack,
  canCancelDash,
  startScreenShake,
} from "./utils.js";
import { createDashDust, spawnDashGhost } from "./particles.js";
import { updateUI, flashEnergyBar } from "./ui.js";
import { hasBlessing } from "./blessings.js";
import { getWeapon } from "./weapons.js";

function getMoveDirection(deltaX, deltaY) {
  // World-fixed screen-to-XZ mapping: immune to diorama camera parallax or shake
  const moveDir = new THREE.Vector3(deltaX, 0, deltaY);
  if (moveDir.lengthSq() < 0.0001) {
    return new THREE.Vector3(0, 0, 1);
  }
  moveDir.normalize();
  return moveDir;
}

function cancelAttackForMobility() {
  if (!state.isAttacking) return;
  state.isAttacking = false;
  state.isHardAttack = false;
  state.sword.visible = false;
  if (state.swordSlashArc) state.swordSlashArc.visible = false;
  state.swordPivot.rotation.y = 0;
  state.swordPivot.scale.set(1, 1, 1);
}

function cancelDashForChain() {
  if (!state.isDashing) return;
  state.isDashing = false;
  state.dashRefineTimer = 0;
  state.dashOriginCoords = null;
}

function spendEnergy(amount) {
  state.playerEnergy = Math.max(0, state.playerEnergy - amount);
  state.energyRegenDelayTimer = ENERGY_REGEN_DELAY;
}

function movePlayer(direction, originCoords = null) {
  if (state.isTransitioning) return false;
  if (state.isDashing) {
    if (canCancelDash()) {
      cancelDashForChain();
    } else {
      return false;
    }
  }
  if (state.isAttacking) {
    if (canCancelAttack()) {
      cancelAttackForMobility();
    } else {
      return false;
    }
  }

  state.isDashing = true;
  state.dashElapsed = 0;
  state.dashPrevProgress = 0;
  state.dashDustSpawned = 0;
  state.dashGhostTimer = 0.025;
  state.hitEnemiesInAttack = []; // Track Ghost Step dash-through hits cleanly
  state.dashRefineTimer = originCoords ? DASH_REFINE_WINDOW : 0;
  state.dashOriginCoords = originCoords
    ? { x: originCoords.x, y: originCoords.y }
    : null;
  state.playerResidualVelocity.set(0, 0, 0);
  state.dashStartPosition.copy(state.player.position);
  state.dashDirection.copy(direction);

  const angle = Math.atan2(direction.x, direction.z);
  state.targetQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  state.player.quaternion.slerp(state.targetQuaternion, 0.45);

  spawnDashGhost(state.player.position, state.player.quaternion, 0x99ccff);
  createDashDust(state.player.position, direction, 3);
  sound.playDash();
  return true;
}

function executeWeaponAttack(direction, isHard) {
  const weapon = getWeapon(state.equippedWeapon);
  if (weapon.kind === "shotgun") {
    return executeShotgunAttack(direction, isHard, weapon);
  }
  if (weapon.kind === "chakram") {
    return executeChakramAttack(direction, isHard, weapon);
  }
  return executeSwordAttack(direction, isHard, weapon);
}

function executeSwordAttack(direction, isHard, weapon = getWeapon("sword")) {
  if (state.isTransitioning) return false;
  if (state.isAttacking || state.attackCooldownTimer > 0) {
    return false;
  }
  if (state.isDashing) {
    if (canCancelDash()) {
      cancelDashForChain();
    } else {
      return false;
    }
  }

  const baseHardCost = weapon.hardCost || ENERGY_COST_HARD_ATTACK;
  const normalCost = weapon.normalCost || ENERGY_COST_ATTACK;
  const hardCost = hasBlessing("swift_charge")
    ? Math.max(normalCost, baseHardCost - 15)
    : baseHardCost;

  // Graceful fallback: if hard-attack was requested without enough energy, fall back to normal attack
  if (isHard && state.playerEnergy < hardCost) {
    if (state.playerEnergy >= normalCost) {
      isHard = false;
    } else {
      sound.playNoEnergy();
      flashEnergyBar();
      return true;
    }
  } else if (!isHard && state.playerEnergy < normalCost) {
    sound.playNoEnergy();
    flashEnergyBar();
    return true;
  }

  const cost = isHard ? hardCost : normalCost;
  spendEnergy(cost);

  state.isHardAttack = isHard;
  state.isFirstSwordFrame = true;
  const dmgMult = hasBlessing("keen_edge") ? 1.35 : 1.0;
  const baseDmg = isHard ? weapon.hardDamage : weapon.normalDamage;
  state.currentAttackDamage = baseDmg * dmgMult;
  state.attackCooldownTimer = isHard
    ? ATTACK_COOLDOWN * HARD_ATTACK_COOLDOWN_MULTIPLIER
    : ATTACK_COOLDOWN;

  state.isAttacking = true;
  state.attackLungeElapsed = 0;
  state.attackPrevProgress = 0;
  state.attackLungeBlocked = false;
  state.dashGhostTimer = 0.03;
  state.playerResidualVelocity.set(0, 0, 0);
  state.swordRotationTimer = 0;
  state.hitEnemiesInAttack = [];
  state.attackStartPosition.copy(state.player.position);
  state.lastPlayerPosition.copy(state.player.position);
  state.attackDirection.copy(direction);

  const angle = Math.atan2(direction.x, direction.z);
  state.player.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  state.targetQuaternion.copy(state.player.quaternion);

  // Configure blade color, start angle & size for weapon + normal vs hard
  const bladeColor = isHard ? weapon.hardColorHex : weapon.colorHex;
  const bladeScale = isHard ? weapon.hardBladeScale : weapon.bladeScale;
  const startAngle = isHard ? weapon.hardStartAngle : weapon.startAngle;
  state.sword.material.color.setHex(bladeColor);
  state.swordPivot.rotation.y = startAngle;

  if (weapon.style === "thrust") {
    // Narrow elongated spear thrust
    state.swordPivot.scale.set(0.75, 0.85, bladeScale);
  } else {
    state.swordPivot.scale.set(bladeScale, bladeScale, bladeScale);
  }

  state.sword.visible = true;
  if (state.swordSlashArc) {
    state.swordSlashArc.material.color.setHex(bladeColor);
    state.swordSlashArc.material.opacity = isHard ? 0.55 : 0.4;
    state.swordSlashArc.visible = weapon.style !== "thrust";
  }

  if (state.playerVisual) {
    state.playerVisual.scale.set(0.84, 0.86, 1.32);
  }
  createDashDust(state.player.position, direction, isHard ? 5 : 3);
  if (isHard) {
    state.shakeKick.addScaledVector(direction, SCREEN_SHAKE_INTENSITY * 1.1);
  }
  sound.playSlash(isHard);
  return true;
}

function executeShotgunAttack(direction, isHard, weapon = getWeapon("shotgun")) {
  if (state.isTransitioning) return false;
  if (state.isAttacking || state.attackCooldownTimer > 0) {
    return false;
  }
  if (state.isDashing) {
    if (canCancelDash()) {
      cancelDashForChain();
    } else {
      return false;
    }
  }

  const baseHardCost = weapon.hardCost || 55;
  const normalCost = weapon.normalCost || ENERGY_COST_SHOTGUN;
  const hardCost = hasBlessing("swift_charge")
    ? Math.max(normalCost, baseHardCost - 15)
    : baseHardCost;

  if (isHard && state.playerEnergy < hardCost) {
    if (state.playerEnergy >= normalCost) {
      isHard = false;
    } else {
      sound.playNoEnergy();
      flashEnergyBar();
      return true;
    }
  } else if (!isHard && state.playerEnergy < normalCost) {
    sound.playNoEnergy();
    flashEnergyBar();
    return true;
  }

  spendEnergy(isHard ? hardCost : normalCost);
  state.attackCooldownTimer = 0.14;

  const angle = Math.atan2(direction.x, direction.z);
  state.player.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  state.targetQuaternion.copy(state.player.quaternion);

  const pellets = isHard ? 5 : 3;
  const spreadStep = isHard ? Math.PI / 18 : Math.PI / 15;
  const maxDist = isHard ? weapon.hardAimRange : weapon.aimRange;
  const pelletDmg = isHard ? weapon.hardDamage : weapon.normalDamage;
  const pelletColor = isHard ? weapon.hardColorHex : weapon.colorHex;
  const startPosition = state.player.position;

  const half = (pellets - 1) / 2;
  for (let i = 0; i < pellets; i++) {
    const offsetAngle = (i - half) * spreadStep;
    const dir = direction
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), offsetAngle);
    const target = startPosition.clone().add(dir);
    const bullet = new Bullet(startPosition, target, maxDist, true, {
      damage: pelletDmg,
      isHard,
      color: pelletColor,
      sizeMultiplier: isHard ? 1.25 : 1.0,
    });
    bullet.velocity.multiplyScalar(SHOTGUN_SPEED_MULTIPLIER * (isHard ? 1.15 : 1.0));
    state.bullets.push(bullet);
  }

  // Tactile backward recoil glide + shake + boom
  const recoilDir = direction.clone().negate();
  state.playerResidualVelocity.copy(recoilDir).multiplyScalar(isHard ? 7.0 : 4.5);
  if (state.playerVisual) {
    state.playerVisual.scale.set(1.22, 0.88, 0.78);
  }
  startScreenShake(
    SCREEN_SHAKE_INTENSITY * (isHard ? 1.7 : 1.1),
    isHard ? 0.15 : 0.1,
    recoilDir,
  );
  sound.playShotgun();

  state.shotgunStick.material.color.setHex(pelletColor);
  state.shotgunStick.visible = true;
  setTimeout(() => {
    state.shotgunStick.visible = false;
  }, 110);
  return true;
}

function executeChakramAttack(direction, isHard, weapon = getWeapon("chakram")) {
  if (state.isTransitioning) return false;
  if (state.isAttacking || state.attackCooldownTimer > 0) return false;
  if (state.chakramProjectile) return false; // Wait for active chakram to return
  if (state.isDashing) {
    if (canCancelDash()) {
      cancelDashForChain();
    } else {
      return false;
    }
  }

  const baseHardCost = weapon.hardCost || 50;
  const normalCost = weapon.normalCost || 24;
  const hardCost = hasBlessing("swift_charge")
    ? Math.max(normalCost, baseHardCost - 15)
    : baseHardCost;

  if (isHard && state.playerEnergy < hardCost) {
    if (state.playerEnergy >= normalCost) {
      isHard = false;
    } else {
      sound.playNoEnergy();
      flashEnergyBar();
      return true;
    }
  } else if (!isHard && state.playerEnergy < normalCost) {
    sound.playNoEnergy();
    flashEnergyBar();
    return true;
  }

  spendEnergy(isHard ? hardCost : normalCost);
  state.attackCooldownTimer = 0.1;

  const angle = Math.atan2(direction.x, direction.z);
  state.player.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  state.targetQuaternion.copy(state.player.quaternion);

  const radius = isHard ? 0.68 : 0.48;
  const colorHex = isHard ? weapon.hardColorHex : weapon.colorHex;
  const ringGeo = new THREE.TorusGeometry(radius, 0.08, 8, 20);
  const ringMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const mesh = new THREE.Mesh(ringGeo, ringMat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(state.player.position.x, 0.55, state.player.position.z);

  const light = new THREE.PointLight(colorHex, 1.4, 6);
  mesh.add(light);
  state.scene.add(mesh);

  const dmgMult = hasBlessing("keen_edge") ? 1.35 : 1.0;
  state.chakramProjectile = {
    mesh,
    direction: direction.clone().normalize(),
    origin: state.player.position.clone(),
    maxRange: isHard ? weapon.hardAimRange : weapon.aimRange,
    speed: isHard ? 19.5 : 17.5,
    radius,
    damage: (isHard ? weapon.hardDamage : weapon.normalDamage) * dmgMult,
    isHard,
    phase: "out", // 'out' -> 'hang' -> 'return'
    hangTimer: 0.12,
    hitOut: [],
    hitReturn: [],
    lifeTimer: 2.2,
  };

  state.playerResidualVelocity.copy(direction).multiplyScalar(3.0);
  sound.playSlash(isHard);
  return true;
}

function activateShield() {
  if (state.isTransitioning) return false;
  if (state.shieldTimer > 0 || state.attackCooldownTimer > 0) return false;
  if (state.isDashing && canCancelDash()) {
    cancelDashForChain();
  }
  if (state.isAttacking) {
    if (canCancelAttack()) {
      cancelAttackForMobility();
    } else {
      return false;
    }
  }
  if (state.playerEnergy < ENERGY_COST_SHIELD) {
    sound.playNoEnergy();
    flashEnergyBar();
    return true;
  }

  spendEnergy(ENERGY_COST_SHIELD);
  state.attackCooldownTimer = ATTACK_COOLDOWN;
  state.shieldTimer = hasBlessing("mirror_ward")
    ? SHIELD_DURATION * 1.4
    : SHIELD_DURATION;
  state.shield.visible = true;
  if (state.playerVisual) {
    state.playerVisual.scale.set(1.18, 0.88, 1.18);
  }
  sound.playShield();
  return true;
}

function executeAction(action) {
  switch (action.type) {
    case "dash":
      return movePlayer(action.direction, action.originCoords || null);
    case "attack":
      return executeWeaponAttack(action.direction, false);
    case "hardAttack":
      return executeWeaponAttack(action.direction, true);
    case "shield":
      return activateShield();
    default:
      return true;
  }
}

function requestAction(type, direction = null, originCoords = null) {
  const action = {
    type,
    direction: direction ? direction.clone() : null,
    originCoords: originCoords ? { x: originCoords.x, y: originCoords.y } : null,
    timestamp: performance.now() / 1000,
  };
  if (!executeAction(action)) {
    state.bufferedAction = action;
  }
}

export function consumeBufferedAction() {
  if (!state.bufferedAction) return;
  const age = performance.now() / 1000 - state.bufferedAction.timestamp;
  if (age > INPUT_BUFFER_DURATION) {
    state.bufferedAction = null;
    return;
  }
  if (executeAction(state.bufferedAction)) {
    state.bufferedAction = null;
  }
}

const _log = [];
function log(msg) {
  _log.push(msg);
  if (_log.length > 10) _log.shift();
  const el = document.getElementById("debugLog");
  if (el) el.innerHTML = _log.join("<br>");
}

function clearHoldState() {
  state.isHolding = false;
  state.isHardCharging = false;
  state.hasAimDirection = false;
  if (state.attackRangeIndicator) state.attackRangeIndicator.visible = false;
  if (state.aimIndicator) state.aimIndicator.visible = false;
  updatePlayerHealthColor();
}

function onSwipeStart(e) {
  if (!e) return;
  if (e.button !== undefined && e.button !== 0) return;
  sound.unlock();
  if (state.gameState !== "playing") return;
  state.startCoords = { x: e.clientX, y: e.clientY };
  state.holdStartTime = performance.now() / 1000;
  state.gestureConsumed = false;
  state.hasAimDirection = false;
}

function onSwipeMove(e) {
  if (state.gameState !== "playing") return;
  const coords = e.touches ? e.touches[0] : e;
  if (!coords) return;

  // Refine dash angle smoothly during the first ~38ms of an active flick for laser accuracy
  if (
    state.gestureConsumed &&
    state.isDashing &&
    state.dashRefineTimer > 0 &&
    state.dashOriginCoords
  ) {
    const rdx = coords.clientX - state.dashOriginCoords.x;
    const rdy = coords.clientY - state.dashOriginCoords.y;
    if (Math.hypot(rdx, rdy) > SWIPE_DELTA * 1.1) {
      const refined = getMoveDirection(rdx, rdy);
      state.dashDirection.lerp(refined, 0.65).normalize();
      const angle = Math.atan2(state.dashDirection.x, state.dashDirection.z);
      state.targetQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    }
    return;
  }

  if (!state.startCoords || state.gestureConsumed) return;

  const deltaX = coords.clientX - state.startCoords.x;
  const deltaY = coords.clientY - state.startCoords.y;
  const dist = Math.hypot(deltaX, deltaY);

  const holdDuration = performance.now() / 1000 - state.holdStartTime;

  // Once in hold stance, dragging aims the attack live without firing a dash
  if (state.isHolding || holdDuration > HOLD_DURATION_MS / 1000) {
    if (dist > ATTACK_SWIPE_DELTA * 0.65) {
      state.aimDirection.copy(getMoveDirection(deltaX, deltaY));
      state.hasAimDirection = true;
    } else {
      state.hasAimDirection = false;
    }
    return;
  }

  // Quick flick before hold threshold -> instant dash with 38ms direction refinement
  if (dist > SWIPE_DELTA) {
    log(`MOVE-DASH h=${holdDuration.toFixed(2)} d=${dist.toFixed(0)}`);
    const origin = state.startCoords;
    state.gestureConsumed = true;
    state.startCoords = null;
    requestAction("dash", getMoveDirection(deltaX, deltaY), origin);
  }
}

function onSwipeEnd(e) {
  state.dashOriginCoords = null;
  if (state.gestureConsumed) {
    state.gestureConsumed = false;
    return;
  }
  if (!state.startCoords || state.gameState !== "playing") return;

  const holdDuration = performance.now() / 1000 - state.holdStartTime;
  const endCoords = e.changedTouches ? e.changedTouches[0] : e;
  if (!endCoords) {
    onTouchCancel();
    return;
  }
  const deltaX = endCoords.clientX - state.startCoords.x;
  const deltaY = endCoords.clientY - state.startCoords.y;
  const dist = Math.hypot(deltaX, deltaY);

  state.startCoords = null;

  const wasHolding = state.isHolding;
  const longHoldSec =
    (LONG_HOLD_DURATION_MS / 1000) * (hasBlessing("swift_charge") ? 0.65 : 1.0);
  const isLongHold = holdDuration > longHoldSec;
  const isNormalHold = holdDuration > HOLD_DURATION_MS / 1000 || wasHolding;
  const swipeThreshold = isNormalHold ? ATTACK_SWIPE_DELTA : SWIPE_DELTA;
  const isSwipe = dist > swipeThreshold;

  if (wasHolding) {
    clearHoldState();
  }

  if (isSwipe) {
    const moveDir = getMoveDirection(deltaX, deltaY);
    if (isLongHold) {
      log(`END hard-atk h=${holdDuration.toFixed(2)} d=${dist.toFixed(0)}`);
      requestAction("hardAttack", moveDir);
    } else if (isNormalHold) {
      log(`END atk h=${holdDuration.toFixed(2)} d=${dist.toFixed(0)}`);
      requestAction("attack", moveDir);
    } else {
      log(`END short-dash h=${holdDuration.toFixed(2)} d=${dist.toFixed(0)}`);
      requestAction("dash", moveDir);
    }
  } else if (!wasHolding) {
    log(`END shield h=${holdDuration.toFixed(2)}`);
    requestAction("shield");
  }
}

function onTouchCancel() {
  log(`CANCEL sc=${state.startCoords !== null} gc=${state.gestureConsumed}`);
  state.startCoords = null;
  state.gestureConsumed = false;
  if (state.isHolding) {
    clearHoldState();
  }
}

export function setupControls() {
  if (isMobile()) {
    window.addEventListener(
      "touchstart",
      (e) => onSwipeStart(e.touches[0]),
      { passive: true },
    );
    window.addEventListener("touchmove", onSwipeMove, { passive: true });
    window.addEventListener("touchend", onSwipeEnd);
    window.addEventListener("touchcancel", onTouchCancel);
  } else {
    window.addEventListener("mousedown", onSwipeStart);
    window.addEventListener("mousemove", onSwipeMove);
    window.addEventListener("mouseup", onSwipeEnd);
    window.addEventListener("blur", onTouchCancel);
  }
}
