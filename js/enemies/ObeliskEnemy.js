import { BaseEnemy } from "./BaseEnemy.js";
import { state } from "../modules/state.js";
import { Bullet } from "../modules/bullet.js";
import { sound } from "../modules/audio.js";
import { PLAYER_SIZE } from "../modules/constants.js";

const BASE_COLOR = new THREE.Color(0x4b4c5c);
const CHARGE_COLOR = new THREE.Color(0xff2233);

export class ObeliskEnemy extends BaseEnemy {
  constructor(spawnPosition) {
    super(spawnPosition);
    this.maxHealth = 22;
    this.health = this.maxHealth;
    this.radius = PLAYER_SIZE * 0.65;
    this.state = "idle";
    this.timer = 1.1;
    this.diagonalPhase = false;
    this.bobTime = Math.random() * Math.PI * 2;

    const geo = new THREE.BoxGeometry(0.95, 1.85, 0.95);
    this.material = new THREE.MeshStandardMaterial({
      color: BASE_COLOR.getHex(),
      roughness: 0.65,
      metalness: 0.25,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.set(spawnPosition.x, 1.08, spawnPosition.z);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;

    this.mesh.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0x050508 }),
      ),
    );

    // Glowing rune band around the monolith
    const bandGeo = new THREE.BoxGeometry(1.02, 0.16, 1.02);
    this.bandMat = new THREE.MeshBasicMaterial({ color: 0xcc1133 });
    const band = new THREE.Mesh(bandGeo, this.bandMat);
    band.position.y = 0.2;
    this.mesh.add(band);

    // 4-way telegraph rays
    this.telegraphLines = [];
    for (let i = 0; i < 4; i++) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xff2233,
        transparent: true,
        opacity: 0.5,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      line.visible = false;
      state.scene.add(line);
      this.telegraphLines.push(line);
    }

    state.scene.add(this.mesh);
    state.scene.add(this.healthBarGroup);
  }

  cleanupTelegraph() {
    if (this.telegraphLines) {
      this.telegraphLines.forEach((l) => state.scene.remove(l));
      this.telegraphLines = [];
    }
  }

  getFireDirections() {
    const offset = this.diagonalPhase ? Math.PI / 4 : 0;
    const dirs = [];
    for (let i = 0; i < 4; i++) {
      const a = offset + (i * Math.PI) / 2;
      dirs.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    }
    return dirs;
  }

  updateTelegraphLines(progress) {
    const dirs = this.getFireDirections();
    const len = 5.5;
    const y = PLAYER_SIZE * 0.5;
    for (let i = 0; i < 4; i++) {
      const line = this.telegraphLines[i];
      if (!line) continue;
      const arr = line.geometry.attributes.position.array;
      arr[0] = this.mesh.position.x;
      arr[1] = y;
      arr[2] = this.mesh.position.z;
      arr[3] = this.mesh.position.x + dirs[i].x * len;
      arr[4] = y;
      arr[5] = this.mesh.position.z + dirs[i].z * len;
      line.geometry.attributes.position.needsUpdate = true;
      line.material.color.setHex(progress > 0.82 ? 0xffbbbb : 0xff2233);
      line.material.opacity = 0.22 + 0.65 * progress;
      line.visible = true;
    }
  }

  hideTelegraphLines() {
    for (const line of this.telegraphLines) {
      line.visible = false;
    }
  }

  update(deltaTime, playerPosition) {
    super.update(deltaTime, playerPosition);

    this.bobTime += deltaTime * 2.2;
    this.mesh.position.y = 1.08 + Math.sin(this.bobTime) * 0.1;

    this.healthBarGroup.position.copy(this.mesh.position);
    this.healthBarGroup.position.y += 1.3;

    if (state.gameState !== "playing" || this.isSpawning()) {
      this.hideTelegraphLines();
      return;
    }

    this.timer -= deltaTime;

    switch (this.state) {
      case "idle":
        this.hideTelegraphLines();
        this.mesh.rotation.y += deltaTime * 0.85;
        if (this.timer <= 0) {
          this.state = "charging";
          this.timer = 0.88;
        }
        break;

      case "charging": {
        const p = Math.max(0, Math.min(1, 1 - this.timer / 0.88));
        this.mesh.rotation.y += deltaTime * (1.2 + 5.0 * p);
        this.material.color.lerpColors(BASE_COLOR, CHARGE_COLOR, p);
        this.updateTelegraphLines(p);

        if (this.timer <= 0) {
          const dirs = this.getFireDirections();
          for (const dir of dirs) {
            const target = this.mesh.position.clone().add(dir);
            state.bullets.push(new Bullet(this.mesh.position, target));
          }
          sound.playEnemyFire();
          this.diagonalPhase = !this.diagonalPhase;
          this.material.color.copy(BASE_COLOR);
          this.hideTelegraphLines();
          this.state = "idle";
          this.timer = 1.55;
        }
        break;
      }
    }
  }
}
