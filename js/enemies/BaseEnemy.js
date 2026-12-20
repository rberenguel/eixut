import { state } from "../modules/state.js";
import {
  HEALTH_BAR_WIDTH,
  HEALTH_BAR_HEIGHT,
  HEALTH_BAR_VISIBILITY_DURATION,
  ENEMY_SPAWN_DURATION,
  ENEMY_HIT_FLASH_DURATION,
  ENEMY_KNOCKBACK_DAMPING,
  ARENA_WIDTH,
  ARENA_DEPTH,
} from "../modules/constants.js";
import { createEnemyExplosion } from "../modules/particles.js";
import { handleObstacleCollision, easeOutCubic } from "../modules/utils.js";

export class BaseEnemy {
  constructor(spawnPosition) {
    this.mesh = null;
    this.material = null;
    this.velocity = new THREE.Vector3();
    this.knockbackVelocity = new THREE.Vector3();
    this.health = 10;
    this.maxHealth = 10;
    this.radius = 0.4;
    this.healthBarVisibleTimer = 0;

    // Tactile feedback timers
    this.spawnTimer = ENEMY_SPAWN_DURATION;
    this.hitFlashTimer = 0;
    this.hitSquashTimer = 0;
    this.baseEmissiveHex = 0x000000;

    const healthBarBGMaterial = new THREE.SpriteMaterial({ color: 0x220004 });
    this.healthBarBG = new THREE.Sprite(healthBarBGMaterial);
    this.healthBarBG.scale.set(HEALTH_BAR_WIDTH, HEALTH_BAR_HEIGHT, 1);

    const healthBarMaterial = new THREE.SpriteMaterial({ color: 0xee2233 });
    this.healthBar = new THREE.Sprite(healthBarMaterial);
    this.healthBar.scale.set(HEALTH_BAR_WIDTH, HEALTH_BAR_HEIGHT, 1);
    this.healthBar.position.z = 0.1;

    this.healthBarGroup = new THREE.Group();
    this.healthBarGroup.add(this.healthBarBG);
    this.healthBarGroup.add(this.healthBar);
    this.healthBarGroup.visible = false;
  }

  isSpawning() {
    return this.spawnTimer > 0;
  }

  update(deltaTime, playerPosition) {
    if (state.isTransitioning) return;

    // Spawn-in pop animation
    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - deltaTime);
      const t = 1 - this.spawnTimer / ENEMY_SPAWN_DURATION;
      const s = Math.max(0.01, easeOutCubic(t));
      if (this.mesh) {
        this.mesh.scale.set(s, s, s);
      }
    }

    // White hit-flash decay
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= deltaTime;
      if (this.hitFlashTimer <= 0 && this.material) {
        this.material.emissive.setHex(this.baseEmissiveHex);
      }
    }

    // Impact squash/flinch recovery (only after spawn completes)
    if (this.spawnTimer <= 0 && this.mesh) {
      if (this.hitSquashTimer > 0) {
        this.hitSquashTimer = Math.max(0, this.hitSquashTimer - deltaTime);
        const k = this.hitSquashTimer / 0.14;
        this.mesh.scale.set(1 + 0.25 * k, 1 - 0.24 * k, 1 + 0.25 * k);
      } else {
        this.mesh.scale.lerp(
          state.reusableVector3.set(1, 1, 1),
          Math.min(1, deltaTime * 18),
        );
      }
    }

    // Smooth knockback physics with obstacle & arena clamping
    if (this.knockbackVelocity.lengthSq() > 0.01 && this.mesh) {
      const kbMove = this.knockbackVelocity.clone().multiplyScalar(deltaTime);
      handleObstacleCollision(this.mesh, kbMove, state.obstacles, this.radius);
      const damp = Math.exp(-ENEMY_KNOCKBACK_DAMPING * deltaTime);
      this.knockbackVelocity.multiplyScalar(damp);

      const halfWidth = ARENA_WIDTH / 2 - this.radius;
      const halfDepth = ARENA_DEPTH / 2 - this.radius;
      this.mesh.position.x = Math.max(
        -halfWidth,
        Math.min(halfWidth, this.mesh.position.x),
      );
      this.mesh.position.z = Math.max(
        -halfDepth,
        Math.min(halfDepth, this.mesh.position.z),
      );
    }

    // Health bar visibility & smooth drain
    if (this.healthBarVisibleTimer > 0) {
      this.healthBarVisibleTimer -= deltaTime;
      if (this.healthBarVisibleTimer <= 0) {
        this.healthBarGroup.visible = false;
      }
    }
    if (this.healthBarGroup.visible) {
      const targetScaleX = Math.max(
        0.001,
        (this.health / this.maxHealth) * HEALTH_BAR_WIDTH,
      );
      this.healthBar.scale.x +=
        (targetScaleX - this.healthBar.scale.x) * Math.min(1, 10 * deltaTime);
    }
  }

  onHit(isHard) {
    // Subclass hook for stagger / interrupt behavior
  }

  cleanupTelegraph() {
    // Subclass hook to remove any telegraph meshes from the scene
  }

  destroy(hitDirection = null) {
    this.cleanupTelegraph();
    if (this.mesh) {
      const pos = this.mesh.position.clone();
      pos.y = 0;
      createEnemyExplosion(pos, hitDirection);
      state.scene.remove(this.mesh);
    }
    state.scene.remove(this.healthBarGroup);
  }

  takeDamage(damage, knockbackDir = null, knockbackForce = 0, isHard = false) {
    this.health = Math.max(0, this.health - damage);
    this.healthBarGroup.visible = true;
    this.healthBarVisibleTimer = HEALTH_BAR_VISIBILITY_DURATION;

    this.hitFlashTimer = ENEMY_HIT_FLASH_DURATION;
    this.hitSquashTimer = 0.14;
    if (this.material) {
      this.material.emissive.setHex(0xffffff);
    }

    if (knockbackDir && knockbackForce > 0) {
      this.knockbackVelocity
        .set(knockbackDir.x, 0, knockbackDir.z)
        .normalize()
        .multiplyScalar(knockbackForce);
    }

    this.onHit(isHard);
    return this.health <= 0;
  }
}
