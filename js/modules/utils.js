import { state } from "./state.js";
import { hasBlessing } from "./blessings.js";
import {
  PLAYER_RADIUS,
  DASH_DURATION,
  DASH_CANCEL_RATIO,
  DASH_IFRAME_RATIO,
  SWORD_ARC_DURATION,
  SWORD_CANCEL_RATIO,
  SCREEN_SHAKE_DURATION,
  SCREEN_SHAKE_INTENSITY,
  SCREEN_SHAKE_INTENSITY_HARD,
} from "./constants.js";

export const isMobile = () => {
  const userAgent = navigator.userAgent.toLowerCase();
  return /android|iphone|ipad|ipod|mobi/i.test(userAgent);
};

const raycaster = new THREE.Raycaster();
const _losStart = new THREE.Vector3();
const _losEnd = new THREE.Vector3();
const _losDir = new THREE.Vector3();
const _tempBox = new THREE.Box3();

export function isLineOfSightBlocked(start, end) {
  if (!state.obstacles || state.obstacles.length === 0) {
    return false;
  }
  _losStart.set(start.x, 0.7, start.z);
  _losEnd.set(end.x, 0.7, end.z);
  _losDir.copy(_losEnd).sub(_losStart);
  const distance = _losDir.length();
  if (distance < 0.001) return false;
  _losDir.divideScalar(distance);

  raycaster.set(_losStart, _losDir);
  raycaster.far = distance;
  const intersects = raycaster.intersectObjects(state.obstacles, false);
  return intersects.length > 0 && intersects[0].distance < distance;
}

export function pointHitsObstacle(point, radius = 0.15) {
  if (!state.obstacles || state.obstacles.length === 0) return false;
  for (let i = 0; i < state.obstacles.length; i++) {
    const obs = state.obstacles[i];
    const box = obs.userData.box || _tempBox.setFromObject(obs);
    const closestX = Math.max(box.min.x, Math.min(point.x, box.max.x));
    const closestZ = Math.max(box.min.z, Math.min(point.z, box.max.z));
    const dx = point.x - closestX;
    const dz = point.z - closestZ;
    if (dx * dx + dz * dz < radius * radius) {
      return true;
    }
  }
  return false;
}

/**
 * Smooth sliding 2D XZ circle-vs-AABB collision with substepping to prevent tunneling.
 * Returns { collided, blockedHeadOn }.
 */
export function handleObstacleCollision(
  movingObject,
  movementVector,
  obstacles,
  entityRadius = PLAYER_RADIUS,
) {
  const moveLen = Math.hypot(movementVector.x, movementVector.z);
  if (!obstacles || obstacles.length === 0 || moveLen === 0) {
    movingObject.position.x += movementVector.x;
    movingObject.position.z += movementVector.z;
    return { collided: false, blockedHeadOn: false };
  }

  const moveDirX = movementVector.x / moveLen;
  const moveDirZ = movementVector.z / moveLen;
  const steps = Math.max(1, Math.ceil(moveLen / Math.max(0.15, entityRadius * 0.75)));
  const stepX = movementVector.x / steps;
  const stepZ = movementVector.z / steps;

  let collided = false;
  let blockedHeadOn = false;

  for (let s = 0; s < steps; s++) {
    movingObject.position.x += stepX;
    movingObject.position.z += stepZ;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const box = obs.userData.box || _tempBox.setFromObject(obs);

      const px = movingObject.position.x;
      const pz = movingObject.position.z;
      const closestX = Math.max(box.min.x, Math.min(px, box.max.x));
      const closestZ = Math.max(box.min.z, Math.min(pz, box.max.z));

      let dx = px - closestX;
      let dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        collided = true;
        let nx = 0;
        let nz = 0;
        let penetration = 0;

        if (distSq > 0.000001) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          penetration = entityRadius - dist;
        } else {
          // Center is inside box: push out along shallowest axis
          const penLeft = Math.abs(px - box.min.x);
          const penRight = Math.abs(box.max.x - px);
          const penTop = Math.abs(pz - box.min.z);
          const penBottom = Math.abs(box.max.z - pz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) {
            nx = -1;
            penetration = penLeft + entityRadius;
          } else if (minPen === penRight) {
            nx = 1;
            penetration = penRight + entityRadius;
          } else if (minPen === penTop) {
            nz = -1;
            penetration = penTop + entityRadius;
          } else {
            nz = 1;
            penetration = penBottom + entityRadius;
          }
        }

        movingObject.position.x += nx * penetration;
        movingObject.position.z += nz * penetration;

        // Head-on impact if normal strongly opposes movement direction
        const dot = nx * moveDirX + nz * moveDirZ;
        if (dot < -0.65) {
          blockedHeadOn = true;
        }
      }
    }
  }

  return { collided, blockedHeadOn };
}

export function pointToSegmentDistanceSq(p, a, b) {
  const l2 = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  if (l2 === 0) return (p.x - a.x) ** 2 + (p.z - a.z) ** 2;
  let t = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projectionX = a.x + t * (b.x - a.x);
  const projectionZ = a.z + t * (b.z - a.z);
  return (p.x - projectionX) ** 2 + (p.z - projectionZ) ** 2;
}

export function triggerHitstop(duration) {
  state.hitstopTimer = Math.max(state.hitstopTimer, duration);
}

export function startScreenShake(
  intensity = SCREEN_SHAKE_INTENSITY,
  duration = SCREEN_SHAKE_DURATION,
  kickDirection = null,
) {
  state.screenShakeIntensity = Math.max(state.screenShakeIntensity, intensity);
  state.screenShakeTimer = Math.max(state.screenShakeTimer, duration);
  state.screenShakeDuration = Math.max(state.screenShakeDuration, duration);
  if (kickDirection) {
    state.shakeKick.addScaledVector(kickDirection, intensity * 1.4);
  }
}

export function startHardScreenShake(kickDirection = null) {
  startScreenShake(
    SCREEN_SHAKE_INTENSITY_HARD,
    SCREEN_SHAKE_DURATION * 1.35,
    kickDirection,
  );
}

export function isPlayerDashInvulnerable() {
  const ratio = hasBlessing("ghost_step") ? 0.92 : DASH_IFRAME_RATIO;
  return state.isDashing && state.dashElapsed / DASH_DURATION <= ratio;
}

export function canCancelDash() {
  return state.isDashing && state.dashElapsed / DASH_DURATION >= DASH_CANCEL_RATIO;
}

export function canCancelAttack() {
  return (
    state.isAttacking &&
    state.swordRotationTimer / SWORD_ARC_DURATION >= SWORD_CANCEL_RATIO
  );
}

/**
 * Smooth brisk-takeoff, peak-momentum, gentle-glide displacement curve on [0, 1].
 * Derivative: v(0)=1.0, peak v(0.33)=1.29, exit v(1)=0.14 (zero frame-1 teleport).
 */
export function dashCurve(t) {
  const c = Math.max(0, Math.min(1, t));
  return c + 0.857 * c * c - 0.857 * c * c * c;
}

export function dashSpeedCurve(t) {
  const c = Math.max(0, Math.min(1, t));
  return Math.max(0, 1 + 1.714 * c - 2.571 * c * c);
}

export function easeOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 3;
}

export function easeOutQuart(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 4;
}

export function updateCameraZoom() {
  const aspect = window.innerWidth / window.innerHeight;
  if (aspect < 1) {
    state.cameraOffset.set(0, 21.5, 22.5);
  } else {
    state.cameraOffset.set(0, 16.0, 17.5);
  }
}
