// ============================================================================
// INTERACTIVE 3D SKY130A SILICON DIE INSPECTOR (Three.js WebGL2 + Real DEF)
// ============================================================================

export async function initDie3D() {
  const canvas = document.getElementById('die3dCanvas');
  const statsEl = document.getElementById('die3dStats');
  const btnBase = document.getElementById('dieBtnBase');
  const btnBonus = document.getElementById('dieBtnBonus');
  const btnSpin = document.getElementById('dieAutoSpin');
  const btnReset = document.getElementById('dieResetCam');
  const layerChips = Array.from(document.querySelectorAll('.layer-chip'));

  const defData = await fetch('./data/def_clouds.json').then((r) => r.json());

  let THREE, OrbitControls;
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
  } catch (err) {
    // Graceful 2D Canvas fallback if offline without CDN
    render2DFallback(canvas, defData, statsEl, btnBase, btnBonus, layerChips);
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060b16);

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 120);
  camera.position.set(10.5, 9.6, 12.2);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 6.0;
  controls.maxDistance = 26.0;
  controls.maxPolarAngle = Math.PI / 2.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.85;

  // Lighting
  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.95));
  const key = new THREE.DirectionalLight(0xe0f2fe, 1.9);
  key.position.set(12, 20, 14);
  scene.add(key);
  const rim1 = new THREE.PointLight(0x10b981, 14, 40, 1.5);
  rim1.position.set(-12, 8, -10);
  scene.add(rim1);
  const rim2 = new THREE.PointLight(0x38bdf8, 12, 40, 1.5);
  rim2.position.set(12, 8, -10);
  scene.add(rim2);

  // Subtle floor grid
  const grid = new THREE.GridHelper(38, 38, 0x16314a, 0x0b1628);
  grid.position.y = -0.02;
  scene.add(grid);

  // Ceramic QFN Package + 48 Gold Pads + Curved Bondwires
  const pkg = new THREE.Mesh(
    new THREE.BoxGeometry(10.2, 0.42, 10.2),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.78 })
  );
  pkg.position.y = 0.22;
  scene.add(pkg);
  pkg.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(pkg.geometry),
    new THREE.LineBasicMaterial({ color: 0x334155 })
  ));

  const padMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.22, metalness: 0.92 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.58 });
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 12; i++) {
      const u = -3.7 + i * 0.67;
      let px, pz, ix, iz;
      if (side === 0)      { px = u; pz = -4.75; ix = u * 0.72; iz = -3.1; }
      else if (side === 1) { px = u; pz =  4.75; ix = u * 0.72; iz =  3.1; }
      else if (side === 2) { px = -4.75; pz = u; ix = -3.1; iz = u * 0.72; }
      else                 { px =  4.75; pz = u; ix =  3.1; iz = u * 0.72; }

      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(side < 2 ? 0.32 : 0.72, 0.12, side < 2 ? 0.72 : 0.32),
        padMat
      );
      pad.position.set(px, 0.48, pz);
      scene.add(pad);

      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(px, 0.54, pz),
        new THREE.Vector3((px + ix) * 0.5, 1.25, (pz + iz) * 0.5),
        new THREE.Vector3(ix, 0.72, iz)
      );
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)), wireMat));
    }
  }

  function makeOpenRAMTex(label, colorHex) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0c1628';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = colorHex;
    ctx.globalAlpha = 0.26;
    ctx.fillRect(28, 28, 206, 206); ctx.fillRect(278, 28, 206, 206);
    ctx.fillRect(28, 278, 206, 206); ctx.fillRect(278, 278, 206, 206);
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = colorHex; ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 492);
    ctx.fillStyle = 'rgba(4,10,22,0.88)';
    ctx.fillRect(42, 214, 428, 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, 256, 268);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const CAT_HEX = [0x10b981, 0x38bdf8, 0xf59e0b, 0xa78bfa, 0xfde047, 0x94a3b8];
  const activeCats = new Set([0, 1, 2, 3, 4, 5]);

  function buildDie(d, span, accentHex) {
    const grp = new THREE.Group();
    const [x0, y0, x1, y1] = d.die;
    const W = x1 - x0, H = y1 - y0;
    const sx = span / Math.max(W, H);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(W * sx, 0.24, H * sx),
      new THREE.MeshStandardMaterial({ color: 0x071324, roughness: 0.22, metalness: 0.82, emissive: accentHex, emissiveIntensity: 0.12 })
    );
    slab.position.y = 0.56;
    slab.add(new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: accentHex })));
    grp.add(slab);

    // Split points by RTL category so visitors can toggle layers live!
    const layerClouds = {};
    for (let cat = 0; cat < 6; cat++) {
      const pts = d.cells.filter((p) => p[2] === cat);
      const pos = new Float32Array(pts.length * 3);
      for (let i = 0; i < pts.length; i++) {
        pos[i * 3 + 0] = (pts[i][0] - W / 2) * sx;
        pos[i * 3 + 1] = 0.72;
        pos[i * 3 + 2] = -(pts[i][1] - H / 2) * sx;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const cloud = new THREE.Points(g, new THREE.PointsMaterial({ color: CAT_HEX[cat], size: 0.095, transparent: true, opacity: 0.95 }));
      grp.add(cloud);
      layerClouds[cat] = cloud;
    }

    // Real 3D OpenRAM Macros at true DEF coordinates
    const macroLabels = d.macros.length === 2
      ? [['BANK 0 · IMG', '#38bdf8'], ['BANK 1 · K+P', '#f59e0b']]
      : [['IMG BANK A', '#38bdf8'], ['IMG BANK B', '#10b981'], ['KERNEL SRAM', '#f59e0b'], ['PSUM SRAM', '#a78bfa']];

    d.macros.forEach((m, idx) => {
      const [lbl, col] = macroLabels[idx % macroLabels.length];
      const tex = makeOpenRAMTex(lbl, col);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(m.w * sx, 0.52, m.h * sx),
        new THREE.MeshStandardMaterial({ map: tex, color: 0xdbeafe, roughness: 0.25, metalness: 0.65 })
      );
      mesh.position.set((m.x + m.w / 2 - W / 2) * sx, 0.94, -(m.y + m.h / 2 - H / 2) * sx);
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: col })));
      grp.add(mesh);
    });

    scene.add(grp);
    return { grp, layerClouds };
  }

  const baseObj = buildDie(defData.base, 6.4, 0x38bdf8);
  const bonusObj = buildDie(defData.bonus, 6.6, 0x10b981);
  let mode = 'bonus';

  function syncVisibility() {
    baseObj.grp.visible = (mode === 'base');
    bonusObj.grp.visible = (mode === 'bonus');
    for (let c = 0; c < 6; c++) {
      const vis = activeCats.has(c);
      baseObj.layerClouds[c].visible = vis;
      bonusObj.layerClouds[c].visible = vis;
    }
    statsEl.textContent = mode === 'bonus'
      ? 'BONUS 4-SRAM · 1700×1500 µm · 4,400 placed cells · 4 OpenRAM macros · 118.8 MHz · 0 DRC/LVS'
      : 'BASE 2-SRAM · 1350×1160 µm · 3,800 placed cells · 2 OpenRAM macros · 110.4 MHz · 0 DRC/LVS';
  }

  btnBase.addEventListener('click', () => {
    mode = 'base';
    btnBase.classList.add('active'); btnBonus.classList.remove('active');
    syncVisibility();
  });
  btnBonus.addEventListener('click', () => {
    mode = 'bonus';
    btnBonus.classList.add('active'); btnBase.classList.remove('active');
    syncVisibility();
  });
  btnSpin.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    btnSpin.classList.toggle('active', controls.autoRotate);
  });
  btnReset.addEventListener('click', () => {
    camera.position.set(10.5, 9.6, 12.2);
    controls.target.set(0, 0.5, 0);
    controls.update();
  });
  layerChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const cat = Number(chip.dataset.cat);
      if (activeCats.has(cat)) { activeCats.delete(cat); chip.classList.remove('active'); }
      else { activeCats.add(cat); chip.classList.add('active'); }
      syncVisibility();
    });
  });

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  syncVisibility();

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

// Clean 2D Canvas Fallback if CDN Three.js is unreachable offline
function render2DFallback(canvas, defData, statsEl, btnBase, btnBonus, layerChips) {
  const ctx = canvas.getContext('2d');
  const COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#fde047', '#94a3b8'];
  let mode = 'bonus';
  const active = new Set([0, 1, 2, 3, 4, 5]);

  function draw() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(400, Math.floor(rect.width));
    canvas.height = Math.max(360, Math.floor(rect.height));
    ctx.fillStyle = '#060b16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const d = defData[mode];
    const [x0, y0, x1, y1] = d.die;
    const W = x1 - x0, H = y1 - y0;
    const scale = Math.min((canvas.width - 140) / W, (canvas.height - 120) / H);
    const ox = (canvas.width - W * scale) / 2;
    const oy = (canvas.height - H * scale) / 2;

    ctx.strokeStyle = mode === 'bonus' ? '#10b981' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox, oy, W * scale, H * scale);

    for (const [cx, cy, cat] of d.cells) {
      if (!active.has(cat)) continue;
      ctx.fillStyle = COLORS[cat];
      ctx.fillRect(ox + cx * scale, oy + (H - cy) * scale, 2.2, 2.2);
    }
    for (const m of d.macros) {
      ctx.fillStyle = 'rgba(56,189,248,0.22)';
      ctx.strokeStyle = '#38bdf8';
      const mx = ox + m.x * scale, my = oy + (H - m.y - m.h) * scale;
      ctx.fillRect(mx, my, m.w * scale, m.h * scale);
      ctx.strokeRect(mx, my, m.w * scale, m.h * scale);
    }
    statsEl.textContent = `${mode.toUpperCase()} DIE (2D DEF View) · ${d.cells.length} cells · ${d.macros.length} OpenRAM macros`;
  }
  btnBase.addEventListener('click', () => { mode = 'base'; btnBase.classList.add('active'); btnBonus.classList.remove('active'); draw(); });
  btnBonus.addEventListener('click', () => { mode = 'bonus'; btnBonus.classList.add('active'); btnBase.classList.remove('active'); draw(); });
  layerChips.forEach((c) => c.addEventListener('click', () => {
    const k = Number(c.dataset.cat);
    if (active.has(k)) { active.delete(k); c.classList.remove('active'); } else { active.add(k); c.classList.add('active'); }
    draw();
  }));
  window.addEventListener('resize', draw);
  draw();
}
