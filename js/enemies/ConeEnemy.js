import { BaseEnemy } from "./BaseEnemy.js";
import { state } from "../modules/state.js";
import { Bullet } from "../modules/bullet.js";
import { sound } from "../modules/audio.js";
import {
  handleObstacleCollision,
  isLineOfSightBlocked,
} from "../modules/utils.js";
import {
  CONE_ENEMY_HEALTH,
  PLAYER_SIZE,
  CONE_ENEMY_HEIGHT,
  ENEMY_SPEED,
  ENEMY_ATTACK_CHARGE_TIME,
  ENEMY_PRE_FIRE_TIME,
  ARENA_WIDTH,
  ARENA_DEPTH,
} from "../modules/constants.js";

const BASE_COLOR = new THREE.Color(0x9898a6);
const CHARGE_COLOR = new THREE.Color(0xff2233);

export class ConeEnemy extends BaseEnemy {
  constructor(spawnPosition) {
    super(spawnPosition);
    this.maxHealth = CONE_ENEMY_HEALTH;
    this.health = this.maxHealth;
    this.state = "choosing_action";
    this.chargeTimer = 0;
    this.waitTimer = 0.3;
    this.strafeTimer = 0;
    this.aimTarget = new THREE.Vector3();
    this.strafeDirection = new THREE.Vector3();
    this.wanderDirection = new THREE.Vector3();
    this.radius = PLAYER_SIZE / 2.2;

    const height = CONE_ENEMY_HEIGHT;
    const geometry = new THREE.ConeGeometry(this.radius, height, 12);
    this.material = new THREE.MeshStandardMaterial({
      color: BASE_COLOR.getHex(),
      roughness: 0.6,
      metalness: 0.15,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.copy(spawnPosition);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;

    const edges = new THREE.EdgesGeometry(geometry);
    this.mesh.add(
      new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x050508 }),
      ),
    );

    // Glowing crimson sentinel eye-band near the upper body
    const bandGeo = new THREE.TorusGeometry(this.radius * 0.42, 0.045, 8, 16);
    this.bandMaterial = new THREE.MeshBasicMaterial({ color: 0xcc1122 });
    const band = new THREE.Mesh(bandGeo, this.bandMaterial);
    band.rotation.x = Math.PI / 2;
    band.position.y = height * 0.12;
    this.mesh.add(band);

    // Crisp laser sightline telegraph (world space)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 1),
    ]);
    this.aimLineMaterial = new THREE.LineBasicMaterial({
      color: 0xff2233,
      transparent: true,
      opacity: 0.0,
    });
    this.aimLine = new THREE.Line(lineGeo, this.aimLineMaterial);
    this.aimLine.visible = false;
    state.scene.add(this.aimLine);

    state.scene.add(this.mesh);
    state.scene.add(this.healthBarGroup);
  }

  cleanupTelegraph() {
    if (this.aimLine) {
      state.scene.remove(this.aimLine);
      this.aimLine = null;
    }
  }

  onHit(isHard) {
    // Hard hits stagger/interrupt charging attacks
    if (isHard && (this.state === "charging" || this.state === "pre-firing")) {
      this.state = "idle";
      this.waitTimer = 0.7;
      this.baseEmissiveHex = 0x000000;
      this.material.color.copy(BASE_COLOR);
      this.hideAimLine();
    }
  }

  setNewWanderDirection() {
    const angle = Math.random() * Math.PI * 2;
    this.wanderDirection.set(Math.cos(angle), 0, Math.sin(angle));
  }

  updateAimLine(targetPos, colorHex, opacity) {
    if (!this.aimLine) return;
    const positions = this.aimLine.geometry.attributes.position.array;
    const y = PLAYER_SIZE * 0.5;
    positions[0] = this.mesh.position.x;
    positions[1] = y;
    positions[2] = this.mesh.position.z;
    positions[3] = targetPos.x;
    positions[4] = y;
    positions[5] = targetPos.z;
    this.aimLine.geometry.attributes.position.needsUpdate = true;
    this.aimLineMaterial.color.setHex(colorHex);
    this.aimLineMaterial.opacity = opacity;
    this.aimLine.visible = true;
  }

  hideAimLine() {
    if (this.aimLine) {
      this.aimLine.visible = false;
    }
  }

  update(deltaTime, playerPosition) {
    super.update(deltaTime, playerPosition);

    this.healthBarGroup.position.copy(this.mesh.position);
    this.healthBarGroup.position.y += CONE_ENEMY_HEIGHT / 2 + 0.55;

    if (state.gameState !== "playing" || this.isSpawning()) {
      this.velocity.set(0, 0, 0);
      this.hideAimLine();
      return;
    }

    const losBlocked = isLineOfSightBlocked(
      this.mesh.position,
      playerPosition,
    );

    switch (this.state) {
      case "idle":
        this.velocity.set(0, 0, 0);
        this.hideAimLine();
        this.waitTimer -= deltaTime;
        if (this.waitTimer <= 0) {
          this.state = "choosing_action";
        }
        break;

      case "choosing_action": {
        this.hideAimLine();
        if (losBlocked) {
          this.state = "wandering";
          this.waitTimer = Math.random() * 1.4 + 0.6;
          this.setNewWanderDirection();
          break;
        }
        const toPlayer = new THREE.Vector3()
          .copy(playerPosition)
          .sub(this.mesh.position);
        toPlayer.y = 0;
        toPlayer.normalize();
        this.strafeDirection
          .set(toPlayer.z, 0, -toPlayer.x)
          .multiplyScalar(Math.random() < 0.5 ? 1 : -1);
        this.strafeTimer = Math.random() * 1.1 + 0.55;
        this.state = "strafing";
        break;
      }

      case "wandering":
        this.hideAimLine();
        this.velocity
          .copy(this.wanderDirection)
          .multiplyScalar(ENEMY_SPEED * 0.9);
        this.waitTimer -= deltaTime;
        if (this.waitTimer <= 0 && !losBlocked) {
          this.state = "choosing_action";
        } else if (this.waitTimer <= -1.2) {
          this.waitTimer = 1.0;
          this.setNewWanderDirection();
        }
        break;

      case "strafing":
        this.hideAimLine();
        if (losBlocked) {
          this.state = "wandering";
          this.waitTimer = Math.random() * 1.2 + 0.6;
          this.setNewWanderDirection();
          break;
        }
        this.velocity
          .copy(this.strafeDirection)
          .multiplyScalar(ENEMY_SPEED * 1.4);
        this.strafeTimer -= deltaTime;
        if (this.strafeTimer <= 0) {
          this.state = "charging";
          this.chargeTimer = ENEMY_ATTACK_CHARGE_TIME;
          this.velocity.set(0, 0, 0);
        }
        break;

      case "charging": {
        if (losBlocked) {
          this.state = "wandering";
          this.waitTimer = Math.random() * 1.2 + 0.6;
          this.setNewWanderDirection();
          this.material.color.copy(BASE_COLOR);
          this.baseEmissiveHex = 0x000000;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x000000);
          this.hideAimLine();
          break;
        }
        this.velocity.set(0, 0, 0);
        const chargeProgress = Math.max(
          0,
          Math.min(1, 1 - this.chargeTimer / ENEMY_ATTACK_CHARGE_TIME),
        );
        this.material.color.lerpColors(BASE_COLOR, CHARGE_COLOR, chargeProgress);
        // Subtle coil-up anticipation
        if (this.hitSquashTimer <= 0) {
          this.mesh.scale.set(
            1 + 0.14 * chargeProgress,
            1 - 0.12 * chargeProgress,
            1 + 0.14 * chargeProgress,
          );
        }
        this.updateAimLine(playerPosition, 0xff2233, 0.25 + 0.4 * chargeProgress);

        this.chargeTimer -= deltaTime;
        if (this.chargeTimer <= 0) {
          this.state = "pre-firing";
          this.chargeTimer = ENEMY_PRE_FIRE_TIME;
          this.baseEmissiveHex = 0xff2222;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0xff2222);
          this.aimTarget.copy(playerPosition);
        }
        break;
      }

      case "pre-firing":
        // Locked aim + bright flash right before the shot
        this.velocity.set(0, 0, 0);
        this.updateAimLine(this.aimTarget, 0xffcccc, 0.95);
        this.chargeTimer -= deltaTime;
        if (this.chargeTimer <= 0) {
          this.state = "firing";
          this.baseEmissiveHex = 0x000000;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x000000);
          this.material.color.copy(BASE_COLOR);
        }
        break;

      case "firing":
        this.hideAimLine();
        this.fireBullet();
        this.state = "idle";
        this.waitTimer = Math.random() * 1.1 + 0.65;
        break;
    }

    // Apply movement cleanly ONCE through sliding obstacle collision
    if (this.velocity.lengthSq() > 0.0001) {
      const movementVector = this.velocity.clone().multiplyScalar(deltaTime);
      const { blockedHeadOn } = handleObstacleCollision(
        this.mesh,
        movementVector,
        state.obstacles,
        this.radius,
      );
      if (blockedHeadOn && this.state === "wandering") {
        this.setNewWanderDirection();
      } else if (blockedHeadOn && this.state === "strafing") {
        this.strafeDirection.negate();
      }
    }

    // Arena wall clamping
    const halfWidth = ARENA_WIDTH / 2 - this.radius;
    const halfDepth = ARENA_DEPTH / 2 - this.radius;
    let hitWall = false;
    if (
      this.mesh.position.x >= halfWidth ||
      this.mesh.position.x <= -halfWidth
    ) {
      this.mesh.position.x = Math.max(
        -halfWidth,
        Math.min(halfWidth, this.mesh.position.x),
      );
      hitWall = true;
    }
    if (
      this.mesh.position.z >= halfDepth ||
      this.mesh.position.z <= -halfDepth
    ) {
      this.mesh.position.z = Math.max(
        -halfDepth,
        Math.min(halfDepth, this.mesh.position.z),
      );
      hitWall = true;
    }

    if (hitWall) {
      if (this.state === "strafing") {
        this.state = "charging";
        this.chargeTimer = ENEMY_ATTACK_CHARGE_TIME;
        this.velocity.set(0, 0, 0);
      } else if (this.state === "wandering") {
        this.setNewWanderDirection();
      }
    }
  }

  fireBullet() {
    state.bullets.push(new Bullet(this.mesh.position, this.aimTarget));
    sound.playEnemyFire();
    // Subtle recoil kick opposite firing direction
    const recoil = new THREE.Vector3()
      .copy(this.mesh.position)
      .sub(this.aimTarget);
    recoil.y = 0;
    if (recoil.lengthSq() > 0.001) {
      recoil.normalize().multiplyScalar(3.5);
      this.knockbackVelocity.add(recoil);
    }
  }
}
