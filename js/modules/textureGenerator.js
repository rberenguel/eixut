function createSplatter(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = height / 2;
  const mainRadius = width * (0.14 + Math.random() * 0.09);

  // Darker core pool
  ctx.beginPath();
  ctx.arc(centerX, centerY, mainRadius * 0.75, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(110, 0, 8, 0.85)";
  ctx.fill();

  // Main organic droplets
  const droplets = 45 + Math.random() * 45;
  for (let i = 0; i < droplets; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * mainRadius;
    const distance = Math.random() * (width / 2 - mainRadius);
    const x =
      centerX + Math.cos(angle) * (mainRadius * 0.6 + distance * Math.random());
    const y =
      centerY + Math.sin(angle) * (mainRadius * 0.6 + distance * Math.random());

    const dropletRadius =
      radius * (0.2 + Math.random() * 0.75) * (1 - distance / (width / 2));

    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, dropletRadius), 0, Math.PI * 2);
    const r = 120 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${r}, 4, 10, ${0.45 + Math.random() * 0.45})`;
    ctx.fill();
  }
}

export function generateSplatterTextures(count = 8, size = 128) {
  const textures = [];
  for (let i = 0; i < count; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    createSplatter(ctx, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    textures.push(texture);
  }
  return textures;
}

export function generateFloorTexture(size = 512, tiles = 6) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  // Base dark slate grout
  ctx.fillStyle = "#101014";
  ctx.fillRect(0, 0, size, size);

  const tileSize = size / tiles;
  const grout = 3;

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      // Deterministic subtle variation per stone slab
      const hash = Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const shade = 24 + Math.floor(frac * 10);
      ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade + 4})`;
      ctx.fillRect(
        tx * tileSize + grout,
        ty * tileSize + grout,
        tileSize - grout * 2,
        tileSize - grout * 2,
      );

      // Subtle inner highlight on top-left bevel
      ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
      ctx.fillRect(
        tx * tileSize + grout,
        ty * tileSize + grout,
        tileSize - grout * 2,
        2,
      );
    }
  }

  // Fine stone grain noise
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright
      ? "rgba(255, 255, 255, 0.025)"
      : "rgba(0, 0, 0, 0.08)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dark perimeter vignette
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.28,
    size / 2,
    size / 2,
    size * 0.72,
  );
  grad.addColorStop(0, "rgba(0, 0, 0, 0)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.45)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
