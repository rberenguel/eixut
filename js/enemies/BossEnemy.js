import { BaseEnemy } from "./BaseEnemy.js";
import { state } from "../modules/state.js";
import { Bullet } from "../modules/bullet.js";
import { sound } from "../modules/audio.js";
import {
  handleObstacleCollision,
  startHardScreenShake,
  startScreenShake,
  triggerHitstop,
  isPlayerDashInvulnerable,
} from "../modules/utils.js";
import {
  PLAYER_SIZE,
  PLAYER_MAX_ENERGY,
  PARRY_ENERGY_REWARD,
  PLAYER_INVINCIBILITY_DURATION,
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
  createHitSparks,
} from "../modules/particles.js";
import { setPlayerBodyColor } from "../modules/player.js";
import { updateUI, updateBossHud, showToast } from "../modules/ui.js";

const BASE_COLOR = new THREE.Color(0x282430);
const CHARGE_COLOR = new THREE.Color(0xff1133);
const STUN_COLOR = new THREE.Color(0x243448);

export class HollowWarden extends BaseEnemy {
  constructor(spawnPosition) {
    super(spawnPosition);
    this.maxHealth = 140;
    this.health = this.maxHealth;
    this.radius = PLAYER_SIZE * 0.95;
    this.phase = 1;
    this.state = "stalking";
    this.timer = 1.0;
    this.attackIndex = 0;
    this.attackDir = new THREE.Vector3(0, 0, 1);
    this.hasDealtDamage = false;

    // Hide tiny floating sprite bar; Boss uses dedicated bottom Boss HUD!
    this.healthBarGroup.visible = false;

    const bodyW = 1.15;
    const bodyH = 2.05;
    const bodyD = 1.05;
    const geometry = new THREE.BoxGeometry(bodyW, bodyH, bodyD);
    this.material = new THREE.MeshStandardMaterial({
      color: BASE_COLOR.getHex(),
      roughness: 0.45,
      metalness: 0.35,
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

    // Armored pauldrons
    const pauldronGeo = new THREE.BoxGeometry(1.6, 0.36, 0.9);
    const pauldronMat = new THREE.MeshStandardMaterial({
      color: 0x3b1824,
      roughness: 0.5,
      metalness: 0.4,
    });
    const pauldrons = new THREE.Mesh(pauldronGeo, pauldronMat);
    pauldrons.position.y = bodyH * 0.34;
    this.mesh.add(pauldrons);

    // Floating Hollow Crown halo
    const crownGeo = new THREE.TorusGeometry(0.62, 0.08, 8, 20);
    this.crownMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    this.crown = new THREE.Mesh(crownGeo, this.crownMat);
    this.crown.rotation.x = Math.PI / 2;
    this.crown.position.y = bodyH * 0.65;
    this.mesh.add(this.crown);

    // Glowing crimson visor
    const visorGeo = new THREE.BoxGeometry(0.75, 0.14, 0.1);
    const visor = new THREE.Mesh(
      visorGeo,
      new THREE.MeshBasicMaterial({ color: 0xff2244 }),
    );
    visor.position.set(0, bodyH * 0.26, bodyD / 2 + 0.02);
    this.mesh.add(visor);

    // Massive Crimson Greatsword
    this.bladePivot = new THREE.Object3D();
    const bladeGeo = new THREE.BoxGeometry(0.22, 0.14, 3.1);
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
    this.blade = new THREE.Mesh(bladeGeo, bladeMat);
    this.blade.position.z = 1.65;
    this.bladePivot.add(this.blade);
    this.bladePivot.rotation.y = -Math.PI * 0.55;
    this.mesh.add(this.bladePivot);

    // Dramatic red aura light
    const light = new THREE.PointLight(0xff1133, 1.8, 10);
    light.position.y = 1.2;
    this.mesh.add(light);

    // Charge-lane telegraph
    const laneGeo = new THREE.PlaneGeometry(2.1, 1);
    laneGeo.translate(0, 0.5, 0);
    this.chargeLaneMat = new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.chargeLane = new THREE.Mesh(laneGeo, this.chargeLaneMat);
    this.chargeLane.rotation.x = Math.PI / 2;
    this.chargeLane.position.y = 0.04;
    this.chargeLane.visible = false;
    state.scene.add(this.chargeLane);

    // Stun halo
    const stunGeo = new THREE.RingGeometry(0.85, 1.1, 24);
    this.stunHalo = new THREE.Mesh(
      stunGeo,
      new THREE.MeshBasicMaterial({
        color: 0x55eeff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    this.stunHalo.rotation.x = -Math.PI / 2;
    this.stunHalo.visible = false;
    state.scene.add(this.stunHalo);

    state.scene.add(this.mesh);
    state.bossEntity = this;
    updateBossHud(this);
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
    if (state.bossEntity === this) {
      state.bossEntity = null;
      updateBossHud(null);
    }
  }

  takeDamage(damage, knockbackDir = null, knockbackForce = 0, isHard = false) {
    // Boss resists excessive knockback so it feels massive
    const died = super.takeDamage(damage, knockbackDir, knockbackForce * 0.35, isHard);
    this.healthBarGroup.visible = false;
    updateBossHud(this);

    // Trigger Phase 2 Enrage at 50% HP
    if (!died && this.phase === 1 && this.health <= this.maxHealth * 0.5) {
      this.phase = 2;
      this.crownMat.color.setHex(0xffcc33);
      createImpactFlare(this.mesh.position);
      createHitSparks(this.mesh.position, new THREE.Vector3(0, 1, 0), true);
      startHardScreenShake();
      sound.playSealBreak(true);
      updateBossHud(this);
      showToast("THE HOLLOW WARDEN ENRAGES!", 2600, "#ffaa22");
    }
    return died;
  }

  enterStun(duration = 1.9) {
    this.state = "stunned";
    this.timer = duration;
    this.velocity.set(0, 0, 0);
    this.material.color.copy(STUN_COLOR);
    this.baseEmissiveHex = 0x001a2a;
    if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x001a2a);
    if (this.chargeLane) this.chargeLane.visible = false;
    if (this.stunHalo) this.stunHalo.visible = true;
  }

  update(deltaTime, playerPosition) {
    super.update(deltaTime, playerPosition);
    this.healthBarGroup.visible = false;

    if (this.crown) {
      this.crown.rotation.z += deltaTime * (this.phase === 2 ? 4.5 : 1.8);
    }
    if (this.stunHalo && this.stunHalo.visible) {
      this.stunHalo.position.set(this.mesh.position.x, 2.55, this.mesh.position.z);
      this.stunHalo.rotation.z += deltaTime * 5;
    }

    if (state.gameState !== "playing" || this.isSpawning()) {
      this.velocity.set(0, 0, 0);
      if (this.chargeLane) this.chargeLane.visible = false;
      return;
    }

    const toPlayer = new THREE.Vector3()
      .copy(playerPosition)
      .sub(this.mesh.position);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    if (dist > 0.001) toPlayer.divideScalar(dist);

    const speedMult = this.phase === 2 ? 1.2 : 1.0;

    switch (this.state) {
      case "stunned":
        this.timer -= deltaTime;
        if (this.timer <= 0) {
          this.state = "stalking";
          this.timer = 0.7;
          this.material.color.copy(BASE_COLOR);
          this.baseEmissiveHex = 0x000000;
          if (this.hitFlashTimer <= 0) this.material.emissive.setHex(0x000000);
          if (this.stunHalo) this.stunHalo.visible = false;
        }
        return;

      case "stalking": {
        if (this.chargeLane) this.chargeLane.visible = false;
        this.bladePivot.rotation.y = -Math.PI * 0.55;
        this.timer -= deltaTime;

        const targetAngle = Math.atan2(toPlayer.x, toPlayer.z);
        this.mesh.quaternion.slerp(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            targetAngle,
          ),
          Math.min(1, deltaTime * 7),
        );
        this.velocity.copy(toPlayer).multiplyScalar(2.4 * speedMult);

        if (this.timer <= 0) {
          this.attackDir.copy(toPlayer);
          this.velocity.set(0, 0, 0);
          this.hasDealtDamage = false;

          const pattern = this.phase === 2 ? this.attackIndex % 3 : this.attackIndex % 2;
          this.attackIndex++;

          if (pattern === 0) {
            this.state = "cleave_windup";
            this.timer = 0.72 / speedMult;
          } else if (pattern === 1) {
            this.state = "volley_windup";
            this.timer = 0.75 / speedMult;
          } else {
            this.state = "ring_windup";
            this.timer = 0.8 / speedMult;
          }
        }
        break;
      }

      case "cleave_windup": {
        this.velocity.set(0, 0, 0);
        this.timer -= deltaTime;
        const dur = 0.72 / speedMult;
        const p = Math.max(0, Math.min(1, 1 - this.timer / dur));
        this.material.color.lerpColors(BASE_COLOR, CHARGE_COLOR, p);
        this.bladePivot.rotation.y = -Math.PI * (0.55 + 0.3 * p);

        const angle = Math.atan2(this.attackDir.x, this.attackDir.z);
        this.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

        if (this.chargeLane) {
          this.chargeLane.position.set(this.mesh.position.x, 0.04, this.mesh.position.z);
          this.chargeLane.rotation.set(Math.PI / 2, 0, -angle);
          this.chargeLane.scale.set(1, 7.2 * (0.35 + 0.65 * p), 1);
          this.chargeLaneMat.opacity = 0.25 + 0.45 * p;
          this.chargeLaneMat.color.setHex(p > 0.8 ? 0xffbbbb : 0xff2244);
          this.chargeLane.visible = true;
        }

        if (this.timer <= 0) {
          this.state = "cleaving";
          this.timer = 0.34;
          this.velocity.copy(this.attackDir).multiplyScalar(17.5 * speedMult);
          this.material.color.copy(BASE_COLOR);
          if (this.chargeLane) this.chargeLane.visible = false;
          createDashDust(this.mesh.position, this.attackDir, 6);
          sound.playSlash(true);
        }
        break;
      }

      case "cleaving": {
        this.timer -= deltaTime;
        const sp = Math.max(0, Math.min(1, 1 - this.timer / 0.34));
        this.bladePivot.rotation.y = -Math.PI * 0.85 + Math.PI * 1.65 * sp;

        const inFrontCone = dist < 2.95 && toPlayer.dot(this.attackDir) > 0.2;

        if (!this.hasDealtDamage && inFrontCone) {
          if (state.shieldTimer > 0 && sp >= 0.12 && sp <= 0.88) {
            // Parrying the Boss's cleave staggers it for a big punish!
            this.hasDealtDamage = true;
            this.enterStun(1.9);
            state.playerEnergy = Math.min(
              PLAYER_MAX_ENERGY,
              state.playerEnergy + PARRY_ENERGY_REWARD * 1.5,
            );
            createImpactFlare(this.mesh.position);
            triggerHitstop(HITSTOP_PARRY * 1.3);
            startHardScreenShake(this.attackDir);
            sound.playParry();
            showToast("WARDEN PARRIED!", 1400, "#55eeff");
            return;
          } else if (
            sp >= 0.3 &&
            sp <= 0.84 &&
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

        if (this.timer <= 0) {
          this.state = "recover";
          this.timer = 0.85 / speedMult;
          this.velocity.set(0, 0, 0);
        }
        break;
      }

      case "volley_windup": {
        this.velocity.set(0, 0, 0);
        this.timer -= deltaTime;
        const dur = 0.75 / speedMult;
        const p = Math.max(0, Math.min(1, 1 - this.timer / dur));
        this.material.color.lerpColors(BASE_COLOR, CHARGE_COLOR, p);
        this.attackDir.copy(toPlayer);
        const angle = Math.atan2(this.attackDir.x, this.attackDir.z);
        this.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

        if (this.timer <= 0) {
          const count = this.phase === 2 ? 7 : 5;
          const spread = Math.PI / 11;
          const half = (count - 1) / 2;
          for (let i = 0; i < count; i++) {
            const dir = this.attackDir
              .clone()
              .applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - half) * spread);
            const target = this.mesh.position.clone().add(dir);
            const b = new Bullet(this.mesh.position, target, Infinity, false, {
              sizeMultiplier: 1.25,
            });
            b.velocity.multiplyScalar(1.05 * speedMult);
            state.bullets.push(b);
          }
          sound.playEnemyFire();
          startScreenShake(SCREEN_SHAKE_INTENSITY * 0.9, 0.1);
          this.material.color.copy(BASE_COLOR);
          this.state = "recover";
          this.timer = 0.9 / speedMult;
        }
        break;
      }

      case "ring_windup": {
        this.velocity.set(0, 0, 0);
        this.timer -= deltaTime;
        const dur = 0.8 / speedMult;
        const p = Math.max(0, Math.min(1, 1 - this.timer / dur));
        this.material.color.lerpColors(BASE_COLOR, new THREE.Color(0xffaa22), p);
        this.mesh.rotation.y += deltaTime * 8;

        if (this.timer <= 0) {
          const count = 8;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + this.attackIndex * 0.35;
            const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
            const target = this.mesh.position.clone().add(dir);
            const b = new Bullet(this.mesh.position, target, Infinity, false, {
              sizeMultiplier: 1.2,
              color: 0xff6622,
            });
            state.bullets.push(b);
          }
          sound.playEnemyFire();
          startHardScreenShake();
          this.material.color.copy(BASE_COLOR);
          this.state = "recover";
          this.timer = 0.95 / speedMult;
        }
        break;
      }

      case "recover":
        this.velocity.set(0, 0, 0);
        this.timer -= deltaTime;
        if (this.timer <= 0) {
          this.state = "stalking";
          this.timer = 0.95 / speedMult;
        }
        break;
    }

    if (this.velocity.lengthSq() > 0.0001) {
      const move = this.velocity.clone().multiplyScalar(deltaTime);
      const { blockedHeadOn } = handleObstacleCollision(
        this.mesh,
        move,
        state.obstacles,
        this.radius,
      );
      if (blockedHeadOn && this.state === "cleaving") {
        startScreenShake(SCREEN_SHAKE_INTENSITY * 1.4, 0.14);
        sound.playEnemyStun();
        this.state = "recover";
        this.timer = 0.8;
        this.velocity.set(0, 0, 0);
      }
    }

    const halfWidth = ARENA_WIDTH / 2 - this.radius;
    const halfDepth = ARENA_DEPTH / 2 - this.radius;
    this.mesh.position.x = Math.max(-halfWidth, Math.min(halfWidth, this.mesh.position.x));
    this.mesh.position.z = Math.max(-halfDepth, Math.min(halfDepth, this.mesh.position.z));
  }
}
