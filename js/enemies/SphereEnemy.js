import {
  handleObstacleCollision,
  isLineOfSightBlocked,
  startScreenShake,
  startHardScreenShake,
  triggerHitstop,
  isPlayerDashInvulnerable,
} from "../modules/utils.js";
import {
  SPHERE_ENEMY_HEALTH,
  PLAYER_SIZE,
  SPHERE_ENEMY_MIN_ACTION_INTERVAL,
  SPHERE_ENEMY_CHARGE_TIME,
  SPHERE_ENEMY_WANDER_SPEED,
  SPHERE_ENEMY_DASH_SPEED,
  SHIELD_RADIUS,
  SHIELD_STUN_DURATION,
  PLAYER_INVINCIBILITY_DURATION,
  PLAYER_MAX_ENERGY,
  PARRY_ENERGY_REWARD,
  ARENA_BORDER_FLASH_DURATION,
  PLAYER_DEATH_DURATION,
  ARENA_WIDTH,
  ARENA_DEPTH,
  HITSTOP_PARRY,
  HITSTOP_PLAYER_HIT,
  SCREEN_SHAKE_INTENSITY,
} from "../modules/constants.js";
import {
  createImpactFlare,
  createPlayerHitExplosion,
  createPlayerExplosion,
  createDashDust,
} from "../modules/particles.js";
import { setPlayerBodyColor } from "../modules/player.js";
import { sound } from "../modules/audio.js";
import { updateUI } from "../modules/ui.js";
import { state } from "../modules/state.js";
import { BaseEnemy } from "./BaseEnemy.js";

const BASE_COLOR = new THREE.Color(0x6e6e7c);
const CHARGE_COLOR = new THREE.Color(0xff2233);
const STUN_COLOR = new THREE.Color(0x3a3a46);

export class SphereEnemy extends BaseEnemy {
  constructor(spawnPosition) {
    super(spawnPosition);
    this.maxHealth = SPHERE_ENEMY_HEALTH;
    this.health = this.maxHealth;
    this.state = "wandering";
    this.actionTimer = SPHERE_ENEMY_MIN_ACTION_INTERVAL;
    this.wanderDirection = new THREE.Vector3();
    this.dashTarget = new THREE.Vector3();
    this.dashDirection = new THREE.Vector3();
    this.radius = PLAYER_SIZE / 1.5;
    this.stunTimer = 0;
    this.dustTimer = 0;

    const geometry = new THREE.SphereGeometry(this.radius, 14, 14);
    this.material = new THREE.MeshStandardMaterial({
      color: BASE_COLOR.getHex(),
      roughness: 0.5,
      metalness: 0.25,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.copy(spawnPosition);
    this.mesh.position.y = this.radius;

    const edges = new THREE.EdgesGeometry(geometry);
    this.mesh.add(
      new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x050508 }),
      ),
    );

    // Crimson armored equator ring so its spin/roll reads clearly
    const ringGeo = new THREE.TorusGeometry(this.radius * 1.02, 0.055, 8, 20);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xcc1122 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    this.mesh.add(ring);

    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;

    // Ground charge-lane telegraph
    const laneGeo = new THREE.PlaneGeometry(this.radius * 1.5, 1);
    laneGeo.translate(0, 0.5, 0); // Anchor at origin, extend along +Y (becomes +Z after rotation)
    this.chargeLaneMat = new THREE.MeshBasicMaterial({
      color: 0xff2233,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.chargeLane = new THREE.Mesh(laneGeo, this.chargeLaneMat);
    this.chargeLane.rotation.x = Math.PI / 2;
    this.chargeLane.position.y = 0.035;
    this.chargeLane.visible = false;
    state.scene.add(this.chargeLane);

    // Orbiting stun halo ring above the sphere when stunned
    const stunGeo = new THREE.RingGeometry(this.radius * 0.65, this.radius * 0.9, 20);
    const stunMat = new THREE.MeshBasicMaterial({
      color: 0x55ddff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.stunHalo = new THREE.Mesh(stunGeo, stunMat);
    this.stunHalo.rotation.x = -Math.PI / 2;
    this.stunHalo.visible = false;
    state.scene.add(this.stunHalo);

    state.scene.add(this.mesh);
    state.scene.add(this.healthBarGroup);

    this.setNewWanderDirection();
    state.sphereEnemyCount++;
  }

  cleanupTelegraph() {
    if (this.chargeLane) {
      state.scene.remove(this.chargeLane);
      this.chargeLane = null;
    }
    if (this.stunHalo) {
      state.scene.remove(this.stunHalo);
      this.stunHalo = null;
    }
  }

  destroy(hitDirection = null) {
    super.destroy(hitDirection);
    state.sphereEnemyCount = Math.max(0, state.sphereEnemyCount - 1);
  }

  setNewWanderDirection() {
    const angle = Math.random() * Math.PI * 2;
    this.wanderDirection.set(Math.cos(angle), 0, Math.sin(angle));
  }

  enterStun(duration = SHIELD_STUN_DURATION) {
    this.state = "stunned";
    this.stunTimer = duration;
    this.velocity.set(0, 0, 0);
    this.material.color.copy(STUN_COLOR);
    this.baseEmissiveHex = 0x001a28;
    if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x001a28);
    if (this.chargeLane) this.chargeLane.visible = false;
    if (this.stunHalo) this.stunHalo.visible = true;
  }

  updateChargeLane(progress) {
    if (!this.chargeLane) return;
    const len = 7.5;
    this.chargeLane.position.set(this.mesh.position.x, 0.035, this.mesh.position.z);
    const angle = Math.atan2(this.dashDirection.x, this.dashDirection.z);
    this.chargeLane.rotation.set(Math.PI / 2, 0, -angle);
    this.chargeLane.scale.set(1, len * (0.4 + 0.6 * progress), 1);
    this.chargeLaneMat.opacity = 0.22 + 0.45 * progress;
    this.chargeLaneMat.color.setHex(progress > 0.82 ? 0xffaaaa : 0xff2233);
    this.chargeLane.visible = true;
  }

  update(deltaTime, playerPosition) {
    super.update(deltaTime, playerPosition);

    this.healthBarGroup.position.copy(this.mesh.position);
    this.healthBarGroup.position.y += this.radius + 0.55;

    if (this.stunHalo && this.stunHalo.visible) {
      this.stunHalo.position.set(
        this.mesh.position.x,
        this.radius * 2 + 0.22,
        this.mesh.position.z,
      );
      this.stunHalo.rotation.z += deltaTime * 5;
    }

    if (state.gameState !== "playing" || this.isSpawning()) {
      this.velocity.set(0, 0, 0);
      if (this.chargeLane) this.chargeLane.visible = false;
      return;
    }

    this.actionTimer -= deltaTime;
    const losBlocked = isLineOfSightBlocked(this.mesh.position, playerPosition);

    switch (this.state) {
      case "stunned":
        this.stunTimer -= deltaTime;
        // Subtle dazed wobble
        this.mesh.position.y =
          this.radius + Math.abs(Math.sin(this.stunTimer * 14)) * 0.06;
        if (this.stunTimer <= 0) {
          this.state = "wandering";
          this.mesh.position.y = this.radius;
          this.material.color.copy(BASE_COLOR);
          this.baseEmissiveHex = 0x000000;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x000000);
          if (this.stunHalo) this.stunHalo.visible = false;
          this.actionTimer = SPHERE_ENEMY_MIN_ACTION_INTERVAL;
          this.setNewWanderDirection();
        }
        return;

      case "wandering":
        if (this.chargeLane) this.chargeLane.visible = false;
        if (this.actionTimer <= 0 && !losBlocked) {
          this.state = "charging";
          this.actionTimer = SPHERE_ENEMY_CHARGE_TIME;
          this.velocity.set(0, 0, 0);
          this.dashTarget.copy(playerPosition);
          this.dashDirection
            .copy(this.dashTarget)
            .sub(this.mesh.position);
          this.dashDirection.y = 0;
          if (this.dashDirection.lengthSq() > 0.0001) {
            this.dashDirection.normalize();
          } else {
            this.dashDirection.set(0, 0, 1);
          }
        } else {
          this.velocity
            .copy(this.wanderDirection)
            .multiplyScalar(SPHERE_ENEMY_WANDER_SPEED);
        }
        break;

      case "charging": {
        if (losBlocked) {
          this.state = "wandering";
          this.actionTimer = SPHERE_ENEMY_MIN_ACTION_INTERVAL * 0.7;
          this.setNewWanderDirection();
          this.material.color.copy(BASE_COLOR);
          if (this.chargeLane) this.chargeLane.visible = false;
          break;
        }
        this.velocity.set(0, 0, 0);
        const chargeProgress = Math.max(
          0,
          Math.min(1, 1 - this.actionTimer / SPHERE_ENEMY_CHARGE_TIME),
        );
        this.material.color.lerpColors(BASE_COLOR, CHARGE_COLOR, chargeProgress);

        // Coil/squash & rev-up spin in place
        if (this.hitSquashTimer <= 0) {
          this.mesh.scale.set(
            1 + 0.22 * chargeProgress,
            1 - 0.24 * chargeProgress,
            1 + 0.22 * chargeProgress,
          );
        }
        this.mesh.rotateOnWorldAxis(
          new THREE.Vector3(this.dashDirection.z, 0, -this.dashDirection.x),
          deltaTime * (6 + 14 * chargeProgress),
        );
        this.updateChargeLane(chargeProgress);

        if (this.actionTimer <= 0) {
          this.state = "dashing";
          if (this.chargeLane) this.chargeLane.visible = false;
          this.velocity
            .copy(this.dashDirection)
            .multiplyScalar(SPHERE_ENEMY_DASH_SPEED);
          this.material.color.copy(BASE_COLOR);
          createDashDust(this.mesh.position, this.dashDirection, 5);
        }
        break;
      }

      case "dashing": {
        this.dustTimer -= deltaTime;
        if (this.dustTimer <= 0) {
          this.dustTimer = 0.055;
          createDashDust(this.mesh.position, this.dashDirection, 2);
        }

        const distToPlayer = this.mesh.position.distanceTo(playerPosition);

        // Shield parry check!
        if (state.shieldTimer > 0 && distToPlayer < SHIELD_RADIUS + this.radius * 0.4) {
          createImpactFlare(this.mesh.position);
          this.enterStun(SHIELD_STUN_DURATION);
          // Bounce sphere slightly back + reward player stamina & hitstop
          this.knockbackVelocity
            .copy(this.dashDirection)
            .negate()
            .multiplyScalar(9.0);
          state.playerEnergy = Math.min(
            PLAYER_MAX_ENERGY,
            state.playerEnergy + PARRY_ENERGY_REWARD,
          );
          triggerHitstop(HITSTOP_PARRY);
          startHardScreenShake(this.dashDirection);
          sound.playParry();
          return;
        }

        // Player collision check (respecting dash i-frames!)
        if (
          distToPlayer < 0.5 * PLAYER_SIZE + this.radius * 0.55 &&
          !isPlayerDashInvulnerable()
        ) {
          if (state.playerInvincibilityTimer <= 0) {
            state.playerHealth--;
            state.playerInvincibilityTimer = PLAYER_INVINCIBILITY_DURATION;
            setPlayerBodyColor(0x555555);
            createPlayerHitExplosion(state.player.position);
            triggerHitstop(HITSTOP_PLAYER_HIT);
            startHardScreenShake(this.dashDirection);
            sound.playPlayerHit();
            state.arenaBorderFlashTimer = ARENA_BORDER_FLASH_DURATION;
            updateUI();
            if (state.playerHealth <= 0 && state.gameState === "playing") {
              state.gameState = "playerDying";
              state.gameOverTimer = PLAYER_DEATH_DURATION;
              state.player.visible = false;
              state.shield.visible = false;
              createPlayerExplosion(state.player.position);
            }
          }
        }
        break;
      }
    }

    // Apply movement ONCE via sliding obstacle collision (fixes old 2x speed bug)
    if (this.velocity.lengthSq() > 0.0001) {
      const movementVector = this.velocity.clone().multiplyScalar(deltaTime);
      const { blockedHeadOn } = handleObstacleCollision(
        this.mesh,
        movementVector,
        state.obstacles,
        this.radius,
      );

      if (blockedHeadOn) {
        if (this.state === "dashing") {
          createImpactFlare(this.mesh.position);
          this.enterStun(SHIELD_STUN_DURATION);
          startScreenShake(SCREEN_SHAKE_INTENSITY * 1.4, 0.14, this.dashDirection);
          sound.playEnemyStun();
          return;
        } else if (this.state === "wandering") {
          this.setNewWanderDirection();
        }
      }

      // Roll visual rotation matching actual speed
      const distanceMoved = this.velocity.length() * deltaTime;
      if (distanceMoved > 0) {
        state.reusableVector1
          .set(this.velocity.z, 0, -this.velocity.x)
          .normalize();
        this.mesh.rotateOnWorldAxis(
          state.reusableVector1,
          distanceMoved / this.radius,
        );
      }
    }

    // Arena boundary bounce
    const halfWidth = ARENA_WIDTH / 2 - this.radius;
    const halfDepth = ARENA_DEPTH / 2 - this.radius;
    let bounced = false;
    if (this.mesh.position.x > halfWidth || this.mesh.position.x < -halfWidth) {
      this.mesh.position.x = Math.max(
        -halfWidth,
        Math.min(halfWidth, this.mesh.position.x),
      );
      this.velocity.x *= -1;
      bounced = true;
    }
    if (this.mesh.position.z > halfDepth || this.mesh.position.z < -halfDepth) {
      this.mesh.position.z = Math.max(
        -halfDepth,
        Math.min(halfDepth, this.mesh.position.z),
      );
      this.velocity.z *= -1;
      bounced = true;
    }

    if (bounced) {
      if (this.state === "dashing") {
        startScreenShake(SCREEN_SHAKE_INTENSITY * 0.9, 0.1);
        sound.playEnemyStun();
        this.state = "wandering";
        this.actionTimer = SPHERE_ENEMY_MIN_ACTION_INTERVAL;
        this.setNewWanderDirection();
      } else if (this.state === "wandering") {
        this.setNewWanderDirection();
      }
    }
  }
}
