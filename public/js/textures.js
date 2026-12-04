import * as THREE from 'three';

function makeCanvas(w, h, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTextures() {
  // Ancient carved mossy temple stone
  const stonePath = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5c584f';
    ctx.fillRect(0, 0, w, h);

    // Stone blocks
    const rows = 8;
    const cols = 4;
    const bh = h / rows;
    const bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + offset;
        const y = r * bh;
        const shade = 75 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 12})`;
        ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

        // Ancient carved border inside block
        ctx.strokeStyle = 'rgba(40, 36, 30, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 10, y + 10, bw - 20, bh - 20);
      }
    }

    // Moss patches
    for (let i = 0; i < 160; i++) {
      const mx = Math.random() * w;
      const my = Math.random() * h;
      const mr = 4 + Math.random() * 18;
      ctx.fillStyle = `rgba(${45 + Math.random() * 30}, ${85 + Math.random() * 40}, 32, ${0.18 + Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  stonePath.repeat.set(1, 3);

  // Carved temple pillar stone
  const templeStone = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6d6253';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#5c5245' : '#776a59';
      ctx.fillRect(0, y, w, 28);
      ctx.fillStyle = 'rgba(30, 25, 20, 0.35)';
      ctx.fillRect(0, y + 28, w, 4);
    }
    // Ornamental Indian temple motif band
    ctx.fillStyle = '#9b8357';
    for (let x = 8; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 128);
      ctx.lineTo(x + 12, 112);
      ctx.lineTo(x + 24, 128);
      ctx.lineTo(x + 12, 144);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Wooden plank texture for bridges & barriers
  const wood = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      const r = 82 + Math.floor(Math.random() * 24);
      const g = 52 + Math.floor(Math.random() * 16);
      const b = 30 + Math.floor(Math.random() * 12);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y + 2, w, 28);
      ctx.strokeStyle = 'rgba(30, 18, 10, 0.4)';
      ctx.beginPath();
      ctx.moveTo(0, y + 14);
      ctx.bezierCurveTo(w * 0.3, y + 10, w * 0.7, y + 18, w, y + 14);
      ctx.stroke();
    }
  });

  // Tree bark
  const bark = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3f2d1d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w;
      ctx.fillStyle = Math.random() > 0.5 ? '#2d1f13' : '#533c27';
      ctx.fillRect(x, 0, 3 + Math.random() * 6, h);
    }
  });

  // Jungle foliage
  const foliage = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1f4f24';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const g = 70 + Math.floor(Math.random() * 75);
      ctx.fillStyle = `rgb(${22 + Math.floor(Math.random() * 28)}, ${g}, ${20 + Math.floor(Math.random() * 22)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 10 + Math.random() * 14, 5 + Math.random() * 8, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Bengal tiger striped fur
  const tigerFur = makeCanvas(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#e07a22');
    grad.addColorStop(0.55, '#eb8c2d');
    grad.addColorStop(1, '#f4ede2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Organic black Bengal stripes
    ctx.fillStyle = '#191410';
    for (let x = 16; x < w; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + (Math.random() * 24 - 12), h * 0.45, x + 5, h * 0.78);
      ctx.lineTo(x + 14, h * 0.78);
      ctx.quadraticCurveTo(x + 12 + (Math.random() * 20 - 10), h * 0.45, x + 16, 0);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Water ripples
  const water = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1d6b73';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(170, 235, 240, ${0.12 + Math.random() * 0.18})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 18 + Math.random() * 35, 3);
    }
  });
  water.repeat.set(2, 6);

  return { stonePath, templeStone, wood, bark, foliage, tigerFur, water };
}
