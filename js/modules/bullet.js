import { state } from "./state.js";
import { BULLET_SIZE, BULLET_SPEED, PLAYER_SIZE, PLAYER_DAMAGE } from "./constants.js";

export class Bullet {
  constructor(
    startPosition,
    targetPosition,
    maxDistance = Infinity,
    fromPlayer = false,
    options = {},
  ) {
    this.isReflected = false;
    this.origin = startPosition.clone();
    this.maxDistance = maxDistance;
    this.fromPlayer = fromPlayer;
    this.damage = options.damage ?? PLAYER_DAMAGE;
    this.isHard = Boolean(options.isHard);

    const direction = targetPosition.clone().sub(startPosition);
    direction.y = 0;
    if (direction.lengthSq() > 0.0001) {
      direction.normalize();
    } else {
      direction.set(0, 0, 1);
    }

    const sizeMult = options.sizeMultiplier || 1.0;
    const geometry = new THREE.CylinderGeometry(
      (BULLET_SIZE / 2) * sizeMult,
      (BULLET_SIZE / 2) * sizeMult,
      BULLET_SIZE * 2.2 * sizeMult,
      8,
    );
    const bulletColor =
      options.color !== undefined
        ? options.color
        : fromPlayer
          ? 0x00ccff
          : 0xff2233;
    const material = new THREE.MeshBasicMaterial({
      color: bulletColor,
    });
    this.mesh = new THREE.Mesh(geometry, material);

    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(direction.x, 0, direction.z),
    );
    this.mesh.quaternion.copy(quaternion);

    this.light = new THREE.PointLight(bulletColor, 1, 5);
    this.mesh.add(this.light);
    this.mesh.position.set(startPosition.x, PLAYER_SIZE / 2, startPosition.z);
    state.scene.add(this.mesh);

    this.velocity = new THREE.Vector3(
      direction.x * BULLET_SPEED,
      0,
      direction.z * BULLET_SPEED,
    );
  }

  destroy() {
    state.scene.remove(this.mesh);
  }
}
