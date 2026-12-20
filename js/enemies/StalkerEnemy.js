import { BaseEnemy } from "./BaseEnemy.js";
import { state } from "../modules/state.js";
import { sound } from "../modules/audio.js";
import {
  handleObstacleCollision,
  startHardScreenShake,
  triggerHitstop,
  isPlayerDashInvulnerable,
} from "../modules/utils.js";
import {
  PLAYER_SIZE,
  PLAYER_MAX_ENERGY,
  PARRY_ENERGY_REWARD,
  SHIELD_STUN_DURATION,
  PLAYER_INVINCIBILITY_DURATION,
  ARENA_BORDER_FLASH_DURATION,
  PLAYER_DEATH_DURATION,
  ARENA_WIDTH,
  ARENA_DEPTH,
  HITSTOP_PARRY,
  HITSTOP_PLAYER_HIT,
} from "../modules/constants.js";
import {
  createImpactFlare,
  createPlayerHitExplosion,
  createPlayerExplosion,
  createDashDust,
} from "../modules/particles.js";
import { setPlayerBodyColor } from "../modules/player.js";
import { updateUI } from "../modules/ui.js";

const BASE_COLOR = new THREE.Color(0x3a3248);
const WINDUP_COLOR = new THREE.Color(0xff2244);
const STUN_COLOR = new THREE.Color(0x2d3a4a);

export class StalkerEnemy extends BaseEnemy {
  constructor(spawnPosition) {
    super(spawnPosition);
    this.maxHealth = 18;
    this.health = this.maxHealth;
    this.radius = PLAYER_SIZE * 0.45;
    this.state = "stalking";
    this.stateTimer = 0;
    this.attackDir = new THREE.Vector3(0, 0, 1);
    this.hasDealtDamage = false;

    const bodyH = PLAYER_SIZE * 1.35;
    const geometry = new THREE.BoxGeometry(
      PLAYER_SIZE * 0.52,
      bodyH,
      PLAYER_SIZE * 0.52,
    );
    this.material = new THREE.MeshStandardMaterial({
      color: BASE_COLOR.getHex(),
      roughness: 0.55,
      metalness: 0.2,
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.set(spawnPosition.x, bodyH / 2, spawnPosition.z);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;

    this.mesh.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({ color: 0x050508 }),
      ),
    );

    // Glowing crimson eyes on front (+Z)
    const eyeGeo = new THREE.BoxGeometry(PLAYER_SIZE * 0.36, 0.08, 0.06);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    const eyes = new THREE.Mesh(eyeGeo, eyeMat);
    eyes.position.set(0, bodyH * 0.25, PLAYER_SIZE * 0.27);
    this.mesh.add(eyes);

    // Crimson side blade
    this.bladePivot = new THREE.Object3D();
    const bladeGeo = new THREE.BoxGeometry(0.09, 0.09, 1.55);
    this.bladeMat = new THREE.MeshBasicMaterial({ color: 0xcc1133 });
    this.blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    this.blade.position.z = 0.8;
    this.bladePivot.add(this.blade);
    this.bladePivot.rotation.y = -Math.PI * 0.45;
    this.mesh.add(this.bladePivot);

    // Ground cleave telegraph fan
    const fanGeo = new THREE.RingGeometry(0.4, 2.35, 16, 1, -Math.PI * 0.38, Math.PI * 0.76);
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphFan = new THREE.Mesh(fanGeo, this.telegraphMat);
    this.telegraphFan.rotation.x = -Math.PI / 2;
    this.telegraphFan.position.y = 0.04;
    this.telegraphFan.visible = false;
    state.scene.add(this.telegraphFan);

    // Stun halo
    const stunGeo = new THREE.RingGeometry(0.45, 0.65, 18);
    this.stunHalo = new THREE.Mesh(
      stunGeo,
      new THREE.MeshBasicMaterial({
        color: 0x55ddff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.stunHalo.rotation.x = -Math.PI / 2;
    this.stunHalo.visible = false;
    state.scene.add(this.stunHalo);

    state.scene.add(this.mesh);
    state.scene.add(this.healthBarGroup);
  }

  cleanupTelegraph() {
    if (this.telegraphFan) {
      state.scene.remove(this.telegraphFan);
      this.telegraphFan = null;
    }
    if (this.stunHalo) {
      state.scene.remove(this.stunHalo);
      this.stunHalo = null;
    }
  }

  enterStun(duration = SHIELD_STUN_DURATION) {
    this.state = "stunned";
    this.stateTimer = duration;
    this.velocity.set(0, 0, 0);
    this.material.color.copy(STUN_COLOR);
    this.baseEmissiveHex = 0x001a28;
    if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x001a28);
    if (this.telegraphFan) this.telegraphFan.visible = false;
    if (this.stunHalo) this.stunHalo.visible = true;
  }

  onHit(isHard) {
    // Striking a Stalker while it is preparing its swing interrupts the windup!
    if (this.state === "windup") {
      if (isHard) {
        this.enterStun(1.2);
      } else {
        this.state = "recover";
        this.stateTimer = 0.45;
        this.velocity.set(0, 0, 0);
        this.material.color.copy(BASE_COLOR);
        this.bladePivot.rotation.y = -Math.PI * 0.45;
        if (this.telegraphFan) this.telegraphFan.visible = false;
      }
    }
  }

  update(deltaTime, playerPosition) {
    super.update(deltaTime, playerPosition);

    this.healthBarGroup.position.copy(this.mesh.position);
    this.healthBarGroup.position.y += PLAYER_SIZE * 0.85 + 0.45;

    if (this.stunHalo && this.stunHalo.visible) {
      this.stunHalo.position.set(
        this.mesh.position.x,
        PLAYER_SIZE * 1.55,
        this.mesh.position.z,
      );
      this.stunHalo.rotation.z += deltaTime * 5;
    }

    if (state.gameState !== "playing" || this.isSpawning()) {
      this.velocity.set(0, 0, 0);
      if (this.telegraphFan) this.telegraphFan.visible = false;
      return;
    }

    const toPlayer = new THREE.Vector3()
      .copy(playerPosition)
      .sub(this.mesh.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    if (dist > 0.001) toPlayer.divideScalar(dist);

    switch (this.state) {
      case "stunned":
        this.stateTimer -= deltaTime;
        if (this.stateTimer <= 0) {
          this.state = "stalking";
          this.material.color.copy(BASE_COLOR);
          this.baseEmissiveHex = 0x000000;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x000000);
          if (this.stunHalo) this.stunHalo.visible = false;
        }
        return;

      case "stalking": {
        if (this.telegraphFan) this.telegraphFan.visible = false;
        this.bladePivot.rotation.y = -Math.PI * 0.45;

        const targetAngle = Math.atan2(toPlayer.x, toPlayer.z);
        const targetQ = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          targetAngle,
        );
        this.mesh.quaternion.slerp(targetQ, Math.min(1, deltaTime * 10));

        if (dist <= 2.45) {
          this.state = "windup";
          this.stateTimer = 0.62;
          this.attackDir.copy(toPlayer);
          this.velocity.set(0, 0, 0);
          this.hasDealtDamage = false;
        } else {
          this.velocity.copy(toPlayer).multiplyScalar(3.3);
        }
        break;
      }

      case "windup": {
        this.velocity.set(0, 0, 0);
        this.stateTimer -= deltaTime;
        const p = Math.max(0, Math.min(1, 1 - this.stateTimer / 0.62));
        this.material.color.lerpColors(BASE_COLOR, WINDUP_COLOR, p);
        this.bladePivot.rotation.y = -Math.PI * (0.45 + 0.25 * p);

        const angle = Math.atan2(this.attackDir.x, this.attackDir.z);
        this.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

        if (this.telegraphFan) {
          this.telegraphFan.position.set(
            this.mesh.position.x,
            0.04,
            this.mesh.position.z,
          );
          this.telegraphFan.rotation.set(-Math.PI / 2, 0, angle - Math.PI / 2);
          this.telegraphMat.opacity = 0.22 + 0.45 * p;
          this.telegraphMat.color.setHex(p > 0.8 ? 0xffaaaa : 0xff2244);
          this.telegraphFan.visible = true;
        }

        if (this.stateTimer <= 0) {
          this.state = "slashing";
          this.stateTimer = 0.22;
          this.velocity.copy(this.attackDir).multiplyScalar(8.5);
          this.material.color.copy(BASE_COLOR);
          if (this.telegraphFan) this.telegraphFan.visible = false;
          createDashDust(this.mesh.position, this.attackDir, 3);
          sound.playSlash(false);
        }
        break;
      }

      case "slashing": {
        this.stateTimer -= deltaTime;
        const sp = Math.max(0, Math.min(1, 1 - this.stateTimer / 0.22));
        this.bladePivot.rotation.y = -Math.PI * 0.7 + Math.PI * 1.35 * sp;

        // Parry window is generous (sp 0.14..0.86); damage ONLY occurs during the actual visible forward swing (sp 0.34..0.82) and in front of the blade!
        const inFrontCone = dist < 2.1 && toPlayer.dot(this.attackDir) > 0.3;

        if (!this.hasDealtDamage && inFrontCone) {
          if (state.shieldTimer > 0 && sp >= 0.14 && sp <= 0.86) {
            // Crisp Bleak Sword melee parry!
            this.hasDealtDamage = true;
            this.enterStun(SHIELD_STUN_DURATION);
            this.knockbackVelocity
              .copy(this.attackDir)
              .negate()
              .multiplyScalar(11.0);
            state.playerEnergy = Math.min(
              PLAYER_MAX_ENERGY,
              state.playerEnergy + PARRY_ENERGY_REWARD,
            );
            createImpactFlare(this.mesh.position);
            triggerHitstop(HITSTOP_PARRY);
            startHardScreenShake(this.attackDir);
            sound.playParry();
            return;
          } else if (
            sp >= 0.34 &&
            sp <= 0.82 &&
            !isPlayerDashInvulnerable() &&
            state.playerInvincibilityTimer <= 0
          ) {
            this.hasDealtDamage = true;
            state.playerHealth--;
            state.playerInvincibilityTimer = PLAYER_INVINCIBILITY_DURATION;
            setPlayerBodyColor(0x555555);
            createPlayerHitExplosion(state.player.position);
            triggerHitstop(HITSTOP_PLAYER_HIT);
            startHardScreenShake(this.attackDir);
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

        if (this.stateTimer <= 0) {
          this.state = "recover";
          this.stateTimer = 0.62;
          this.velocity.set(0, 0, 0);
        }
        break;
      }

      case "recover":
        this.velocity.set(0, 0, 0);
        this.stateTimer -= deltaTime;
        if (this.stateTimer <= 0) {
          this.state = "stalking";
        }
        break;
    }

    if (this.velocity.lengthSq() > 0.0001) {
      const move = this.velocity.clone().multiplyScalar(deltaTime);
      handleObstacleCollision(this.mesh, move, state.obstacles, this.radius);
    }

    const halfWidth = ARENA_WIDTH / 2 - this.radius;
    const halfDepth = ARENA_DEPTH / 2 - this.radius;
    this.mesh.position.x = Math.max(-halfWidth, Math.min(halfWidth, this.mesh.position.x));
    this.mesh.position.z = Math.max(-halfDepth, Math.min(halfDepth, this.mesh.position.z));
  }
}
