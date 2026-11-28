// Renderer — draws the current atlas frame on a DPI-aware transparent canvas.
// All animation state lives in the main process; this file only paints + inputs.
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

let spriteImg = null;      // HTMLImageElement of the spritesheet
let cell = { w: 192, h: 208 };
let scale = 1.0;
let opacity = 1.0;
let lastFrame = null;      // redraw target between config changes
let dpr = 1;

function resizeCanvas() {
  dpr = window.devicePixelRatio || 1;
  const cssW = Math.round(cell.w * scale);
  const cssH = Math.round(cell.h * scale);
  document.body.style.width = cssW + 'px';
  document.body.style.height = cssH + 'px';
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  draw();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!spriteImg || !lastFrame) return;
  const { sx, sy, sw, sh, flip } = lastFrame;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (flip) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(spriteImg, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

let spriteGeneration = 0; // closeout T3: async image-load race guard
window.pet.onSprite(({ url, width, height }) => {
  const gen = ++spriteGeneration;
  const img = new Image();
  img.onload = () => {
    if (gen !== spriteGeneration) return; // a newer sprite request superseded this one
    // F05: decoded-size sanity — wrong or absurd atlas images degrade, never render
    const maxDim = 8192;
    const expectedOk = width && height
      ? img.naturalWidth === width && img.naturalHeight === height
      : true;
    if (!expectedOk || img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
      spriteImg = null;
      window.pet.spriteError({ naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, expectedWidth: width, expectedHeight: height });
      return;
    }
    spriteImg = img;
    draw();
  };
  img.onerror = () => {
    if (gen !== spriteGeneration) return; // stale load — never report
    spriteImg = null;
    window.pet.spriteError({ reason: 'decode-failed' });
  };
  img.src = url;
});

window.pet.onFrame((f) => {
  lastFrame = f;
  if (Math.abs(f.scale - scale) > 1e-6) {
    scale = f.scale;
    resizeCanvas(); // includes draw()
  } else {
    draw();
  }
});

window.pet.onConfig((c) => {
  cell = c.cell;
  opacity = c.opacity;
  resizeCanvas();
  canvas.style.cursor = c.clickThrough ? 'default' : 'grab';
});

// inputs: drag over the sprite, click/double-click feedback
let pointerDown = false;
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  pointerDown = true;
  window.pet.dragStart({ cursorX: e.screenX, cursorY: e.screenY });
});
window.addEventListener('mouseup', () => {
  if (!pointerDown) return;
  pointerDown = false;
  window.pet.dragEnd();
});
let clickTimer = null;
canvas.addEventListener('click', () => {
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => window.pet.click(), 240); // wait to distinguish double-click
});
canvas.addEventListener('dblclick', () => {
  clearTimeout(clickTimer);
  window.pet.dblclick();
});

window.pet.ready();
resizeCanvas();
