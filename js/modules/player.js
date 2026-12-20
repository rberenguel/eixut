import { state } from "./state.js";
import {
  PLAYER_SIZE,
  SHIELD_RADIUS,
  SWORD_LENGTH,
  ATTACK_DISTANCE,
} from "./constants.js";

export function createPlayer() {
  // Root gameplay transform (keeps y = 0.5 * PLAYER_SIZE for collision/bullet compatibility)
  state.player = new THREE.Group();
  state.player.position.set(0, 0.5 * PLAYER_SIZE, 0);
  state.player.name = "playerRoot";

  // Feet-anchored visual group so squash, stretch, and dash lean pivot cleanly from the floor
  state.playerVisual = new THREE.Group();
  state.playerVisual.position.set(0, -0.5 * PLAYER_SIZE, 0);
  state.player.add(state.playerVisual);

  const bodyW = 0.5 * PLAYER_SIZE;
  const bodyH = PLAYER_SIZE;
  const bodyD = 0.5 * PLAYER_SIZE;
  const geometry = new THREE.BoxGeometry(bodyW, bodyH, bodyD);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.1,
  });

  state.playerBody = new THREE.Mesh(geometry, material);
  state.playerBody.position.set(0, bodyH / 2, 0);
  state.playerBody.name = "playerBody";
  state.playerBody.castShadow = true;
  state.playerBody.receiveShadow = true;
  state.playerBody.renderOrder = 2;
  state.playerBody.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x050508 }),
    ),
  );

  // Subtle dark visor on the front (+Z) face so player facing is instantly readable
  const visorGeo = new THREE.BoxGeometry(bodyW * 0.78, bodyH * 0.14, 0.06);
  const visorMat = new THREE.MeshBasicMaterial({ color: 0x111822 });
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, bodyH * 0.26, bodyD / 2 + 0.015);
  state.playerBody.add(visor);

  state.playerVisual.add(state.playerBody);

  // Fresnel energy shield dome anchored at floor level
  const shieldGeometry = new THREE.SphereGeometry(
    SHIELD_RADIUS,
    32,
    16,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  const shieldMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00ccff) },
      uOpacity: { value: 0.95 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewVector;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vViewVector = normalize(cameraPosition - worldPosition.xyz);
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewVector;
      void main() {
        float fresnelTerm = 1.0 - abs(dot(vNormal, vViewVector));
        fresnelTerm = pow(fresnelTerm, 2.2);
        gl_FragColor = vec4(uColor, fresnelTerm * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  state.shield = new THREE.Mesh(shieldGeometry, shieldMaterial);
  state.shield.position.y = -0.5 * PLAYER_SIZE + 0.02;
  state.shield.visible = false;
  state.player.add(state.shield);

  // Subtle stamina readiness rings around player's feet
  const innerRadius = PLAYER_SIZE * 0.65;
  const outerRadius = PLAYER_SIZE * 1.1;
  const indicatorGeo = new THREE.RingGeometry(innerRadius, outerRadius, 32);

  const vertexShader = `
    varying float vRadius;
    void main() {
      vRadius = length(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const fragmentShader = `
    uniform vec3 uColor;
    uniform float innerRadius;
    uniform float outerRadius;
    varying float vRadius;
    void main() {
      float gradient = smoothstep(outerRadius, innerRadius, vRadius);
      gl_FragColor = vec4(uColor, gradient * 0.35);
    }
  `;

  const attackIndicatorMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00aaff) },
      innerRadius: { value: innerRadius },
      outerRadius: { value: outerRadius },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });

  state.attackIndicator = new THREE.Mesh(indicatorGeo, attackIndicatorMat);
  state.attackIndicator.rotation.x = -Math.PI / 2;
  state.attackIndicator.position.y = -0.5 * PLAYER_SIZE + 0.025;
  state.attackIndicator.visible = false;
  state.player.add(state.attackIndicator);

  const shieldIndicatorMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00ee88) },
      innerRadius: { value: innerRadius },
      outerRadius: { value: outerRadius },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });

  state.shieldIndicator = new THREE.Mesh(
    indicatorGeo.clone(),
    shieldIndicatorMat,
  );
  state.shieldIndicator.rotation.x = -Math.PI / 2;
  state.shieldIndicator.position.y = -0.5 * PLAYER_SIZE + 0.025;
  state.shieldIndicator.visible = false;
  state.player.add(state.shieldIndicator);

  // Sword pivot + blade + luminous slash crescent
  state.swordPivot = new THREE.Object3D();
  state.player.add(state.swordPivot);

  const swordGeometry = new THREE.BoxGeometry(0.11, 0.08, SWORD_LENGTH);
  const swordMaterial = new THREE.MeshBasicMaterial({
    color: 0x00ccff,
  });
  state.sword = new THREE.Mesh(swordGeometry, swordMaterial);
  state.sword.position.z = SWORD_LENGTH / 2;
  state.swordPivot.add(state.sword);
  state.sword.visible = false;

  // Flat luminous slash smear trailing behind the blade
  const arcGeo = new THREE.RingGeometry(
    SWORD_LENGTH * 0.36,
    SWORD_LENGTH * 1.04,
    20,
    1,
    -Math.PI * 0.55,
    Math.PI * 0.55,
  );
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x00ccff,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  state.swordSlashArc = new THREE.Mesh(arcGeo, arcMat);
  state.swordSlashArc.rotation.x = -Math.PI / 2;
  state.swordSlashArc.rotation.z = -Math.PI / 2;
  state.swordSlashArc.position.y = 0.04;
  state.swordSlashArc.visible = false;
  state.swordPivot.add(state.swordSlashArc);

  state.swordTip = new THREE.Object3D();
  state.swordTip.position.z = SWORD_LENGTH;
  state.swordPivot.add(state.swordTip);

  // Shotgun barrel flash visual
  state.shotgunPivot = new THREE.Object3D();
  state.player.add(state.shotgunPivot);

  const shotgunStickGeometry = new THREE.BoxGeometry(0.08, 0.08, SWORD_LENGTH * 0.75);
  const shotgunStickMaterial = new THREE.MeshBasicMaterial({
    color: 0xffaa44,
  });
  state.shotgunStick = new THREE.Mesh(
    shotgunStickGeometry,
    shotgunStickMaterial,
  );
  state.shotgunStick.position.z = SWORD_LENGTH * 0.38;
  state.shotgunPivot.add(state.shotgunStick);
  state.shotgunStick.visible = false;

  // Ground attack range ring (shown while holding)
  const ringRadius = ATTACK_DISTANCE + SWORD_LENGTH * 0.35;
  const ringGeo = new THREE.RingGeometry(ringRadius - 0.07, ringRadius + 0.07, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x00aaff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  state.attackRangeIndicator = new THREE.Mesh(ringGeo, ringMat);
  state.attackRangeIndicator.rotation.x = -Math.PI / 2;
  state.attackRangeIndicator.visible = false;
  state.scene.add(state.attackRangeIndicator);

  // Live directional aim arrow (shown when holding + dragging)
  state.aimIndicator = new THREE.Group();
  const shaftGeo = new THREE.PlaneGeometry(0.22, ATTACK_DISTANCE);
  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0x00ccff,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  state.aimArrowLine = new THREE.Mesh(shaftGeo, shaftMat);
  state.aimArrowLine.rotation.x = -Math.PI / 2;
  state.aimArrowLine.position.set(0, 0.04, ATTACK_DISTANCE / 2);
  state.aimIndicator.add(state.aimArrowLine);

  const headShape = new THREE.Shape();
  headShape.moveTo(0, 0.65);
  headShape.lineTo(-0.42, -0.2);
  headShape.lineTo(0.42, -0.2);
  headShape.closePath();
  const headGeo = new THREE.ShapeGeometry(headShape);
  const headMat = new THREE.MeshBasicMaterial({
    color: 0x00ccff,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  state.aimArrowHead = new THREE.Mesh(headGeo, headMat);
  state.aimArrowHead.rotation.x = Math.PI / 2;
  state.aimArrowHead.position.set(0, 0.045, ATTACK_DISTANCE);
  state.aimIndicator.add(state.aimArrowHead);

  state.aimIndicator.visible = false;
  state.scene.add(state.aimIndicator);

  state.scene.add(state.player);
}

export function setPlayerBodyColor(hex) {
  if (state.playerBody && state.playerBody.material) {
    state.playerBody.material.color.setHex(hex);
  }
}

export function setPlayerEmissive(hex) {
  if (state.playerBody && state.playerBody.material) {
    state.playerBody.material.emissive.setHex(hex);
  }
}

export function updatePlayerHealthColor() {
  if (state.playerInvincibilityTimer > 0) return;
  setPlayerEmissive(0x000000);
  switch (state.playerHealth) {
    case 5:
    case 4:
    case 3:
      setPlayerBodyColor(0xffffff);
      break;
    case 2:
      setPlayerBodyColor(0xbbbbbb);
      break;
    case 1:
      setPlayerBodyColor(0x888888);
      break;
    default:
      setPlayerBodyColor(0x555555);
      break;
  }
}
