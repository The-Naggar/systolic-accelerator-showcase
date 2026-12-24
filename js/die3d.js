// ============================================================================
// INTERACTIVE 3D RTL CHIP ASSEMBLY & EXECUTION GAME (Three.js WebGL2)
// Assemble all 7 real Sky130A Verilog subsystems -> Route -> Power On & Run!
// ============================================================================

const PATTERNS = {
  ring: [
    [20, 20, 30, 30, 30, 30, 20, 20],
    [20, 50, 190, 230, 230, 190, 50, 20],
    [30, 190, 240, 120, 120, 240, 190, 30],
    [30, 230, 120, 40, 40, 120, 230, 30],
    [30, 230, 120, 40, 40, 120, 230, 30],
    [30, 190, 240, 120, 120, 240, 190, 30],
    [20, 50, 190, 230, 230, 190, 50, 20],
    [20, 20, 30, 30, 30, 30, 20, 20],
  ],
  cross: Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r === 3 || r === 4 || c === 3 || c === 4) ? 235 : 22)),
  diag: Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => Math.abs(r - c) <= 1 ? 230 : 22)),
};

const KERNELS = {
  gauss:  { k: [[1, 2, 1], [2, 4, 2], [1, 2, 1]], M: 1, s: 4, name: 'Gaussian (M=1, s=4)' },
  v_edge: { k: [[0, 1, 3], [0, 2, 4], [0, 1, 3]], M: 1, s: 2, name: 'Edge Detect (M=1, s=2)' },
  sharp:  { k: [[0, 1, 0], [1, 8, 1], [0, 1, 0]], M: 5, s: 6, name: 'Center Focus (M=5, s=6)' },
};

const RTL_MODULES = [
  { id: 0, file: 'input_aligner.v',    short: 'Aligner',    tag: '2-Entry Skid',   ffs: 130,  sram: 0, desc: 'Place the 2-entry skid FIFO and 3-byte residual unpacker onto the West AXI4-Stream input edge.' },
  { id: 1, file: 'sram_subsystem.v',   short: '4×OpenRAM',  tag: '4 KB Ping-Pong', ffs: 274,  sram: 4, desc: 'Drop all four 1 KB Sky130 OpenRAM hard macros (Img A/B, Kernel, Psum) with 8× dlclkp_4 ICGs into the die corners.' },
  { id: 2, file: 'pixel_serializer.v', short: 'Serializer', tag: '8-Row Spine',    ffs: 1183, sram: 0, desc: 'Mount the 8-row wave-pipelined serializer, North w_load_bus[63:0], and West row_en_sr clock-gate rail.' },
  { id: 3, file: 'systolic_array.v',   short: '8×8 Array',  tag: '64 × pe.v',      ffs: 4113, sram: 0, desc: 'Lock all 64 identical 2-stage Weight-Stationary PEs into the die core (1 hop/cycle, zero broadcast).' },
  { id: 4, file: 'ctrl_top.v',         short: 'Ctrl FSM',   tag: '3-Mode + XOR',   ffs: 504,  sram: 0, desc: 'Snap the 3-mode sequencer and Ping-Pong overlap FSM onto the South spine to route control buses.' },
  { id: 5, file: 'output_rescaler.v',  short: 'Rescalers',  tag: 'Dual 3-Stage',   ffs: 172,  sram: 0, desc: 'Attach Dual 3-Stage round-half-up 24b→8b Output Rescalers (A & B for 2 px/cyc split_mode) on the East exit.' },
  { id: 6, file: 'output_packer.v',    short: 'Packer',     tag: 'AXI4-Stream',    ffs: 407,  sram: 0, desc: 'Complete the chip with the 32-bit LSB-first Output Packer + 1-beat skid + 1-cycle done pulse.' },
];

function hwRescale(acc, M, s) {
  const prod = acc * M;
  if (s === 0) return Math.min(prod, 255);
  return Math.min((prod + (1 << (s - 1))) >> s, 255);
}

function computeConv(patKey, kerKey) {
  const img = PATTERNS[patKey];
  const K = KERNELS[kerKey];
  const out = [];
  let maxAcc = 0;
  for (let r = 0; r < 6; r++) {
    const row = [];
    for (let c = 0; c < 6; c++) {
      let acc = 0;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) acc += img[r + i][c + j] * K.k[i][j];
      if (acc > maxAcc) maxAcc = acc;
      row.push(hwRescale(acc, K.M, K.s));
    }
    out.push(row);
  }
  return { img, out, maxAcc, K };
}

export async function initDie3D() {
  const canvas = document.getElementById('die3dCanvas');
  const statusPill = document.getElementById('builderStatusPill');
  const hudBlocks = document.getElementById('hudBlocks');
  const hudFFs = document.getElementById('hudFFs');
  const hudSram = document.getElementById('hudSram');
  const hudState = document.getElementById('hudState');
  const rtlTray = document.getElementById('rtlTray');
  const btnAuto = document.getElementById('btnAutoAssemble');
  const btnReset = document.getElementById('btnResetChip');
  const btnDEF = document.getElementById('dieToggleDEF');
  const btnSpin = document.getElementById('dieAutoSpin');
  const btnResetCam = document.getElementById('dieResetCam');

  const runStateTag = document.getElementById('runStateTag');
  const missionCard = document.getElementById('missionCard');
  const missionStep = document.getElementById('missionStep');
  const missionTitle = document.getElementById('missionTitle');
  const missionDesc = document.getElementById('missionDesc');
  const patSel = document.getElementById('gamePattern');
  const kerSel = document.getElementById('gameKernel');
  const btnRun = document.getElementById('btnRunChip');
  const btnRunLabel = document.getElementById('btnRunChipLabel');
  const execSteps = Array.from(document.querySelectorAll('#execStages .ex-step'));
  const inGridEl = document.getElementById('gameInGrid');
  const outGridEl = document.getElementById('gameOutGrid');
  const resultBox = document.getElementById('runResultBox');

  const defData = await fetch('./data/def_clouds.json').then((r) => r.json());
  const THREE = await import('three');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');

  // --- Renderer & Studio Scene ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060b15);

  const camera = new THREE.PerspectiveCamera(35, 16 / 10, 0.1, 140);
  camera.position.set(11.4, 10.6, 13.0);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 6.5;
  controls.maxDistance = 26.0;
  controls.maxPolarAngle = Math.PI / 2.08;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.65;

  // Lights
  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 1.0));
  const key = new THREE.DirectionalLight(0xe0f2fe, 2.0);
  key.position.set(12, 22, 14);
  scene.add(key);
  const rim1 = new THREE.PointLight(0x10b981, 16, 40, 1.5);
  rim1.position.set(-12, 8, -10);
  scene.add(rim1);
  const rim2 = new THREE.PointLight(0x38bdf8, 14, 40, 1.5);
  rim2.position.set(12, 8, -10);
  scene.add(rim2);

  const grid = new THREE.GridHelper(36, 36, 0x16314a, 0x0b1628);
  grid.position.y = -0.02;
  scene.add(grid);

  function addEdges(mesh, hex, op = 0.75) {
    const l = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry, 25),
      new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: op })
    );
    mesh.add(l);
    return l;
  }

  function makeOpenRAMTex(label, colorHex) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#0c1628'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = colorHex; ctx.globalAlpha = 0.25;
    ctx.fillRect(26, 26, 208, 208); ctx.fillRect(278, 26, 208, 208);
    ctx.fillRect(26, 278, 208, 208); ctx.fillRect(278, 278, 208, 208);
    ctx.globalAlpha = 0.92; ctx.strokeStyle = colorHex; ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 492);
    ctx.fillStyle = 'rgba(4,10,22,0.88)'; ctx.fillRect(36, 214, 440, 84);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 38px monospace'; ctx.textAlign = 'center';
    ctx.fillText(label, 256, 268);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // --- Bare Sky130A QFN Package + 48 Gold Bondpads + Bondwires + Substrate ---
  const pkg = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.44, 10.6),
    new THREE.MeshStandardMaterial({ color: 0x0e1729, roughness: 0.34, metalness: 0.8 })
  );
  pkg.position.y = 0.22;
  addEdges(pkg, 0x334155, 0.7);
  scene.add(pkg);

  const dieSlab = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.22, 7.6),
    new THREE.MeshStandardMaterial({ color: 0x071222, roughness: 0.22, metalness: 0.84, emissive: 0x0ea5e9, emissiveIntensity: 0.08 })
  );
  dieSlab.position.y = 0.55;
  addEdges(dieSlab, 0x38bdf8, 0.75);
  scene.add(dieSlab);

  const padMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.2, metalness: 0.94 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55 });
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 12; i++) {
      const u = -4.0 + i * 0.72;
      let px, pz, ix, iz;
      if (side === 0)      { px = u; pz = -5.0; ix = u * 0.86; iz = -3.72; }
      else if (side === 1) { px = u; pz =  5.0; ix = u * 0.86; iz =  3.72; }
      else if (side === 2) { px = -5.4; pz = u * 0.92; ix = -4.02; iz = u * 0.80; }
      else                 { px =  5.4; pz = u * 0.92; ix =  4.02; iz = u * 0.80; }

      const pad = new THREE.Mesh(new THREE.BoxGeometry(side < 2 ? 0.34 : 0.72, 0.12, side < 2 ? 0.72 : 0.34), padMat);
      pad.position.set(px, 0.48, pz);
      scene.add(pad);

      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(px, 0.55, pz),
        new THREE.Vector3((px + ix) * 0.5, 1.25, (pz + iz) * 0.5),
        new THREE.Vector3(ix, 0.68, iz)
      );
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(8)), wireMat));
    }
  }

  // --- Optional Real DEF Standard-Cell Cloud Overlay (Bonus 4,400 placed cells) ---
  const defCloudGrp = new THREE.Group();
  {
    const d = defData.bonus;
    const [x0, y0, x1, y1] = d.die;
    const W = x1 - x0, H = y1 - y0;
    const sx = 7.8 / Math.max(W, H);
    const CAT_HEX = [0x10b981, 0x38bdf8, 0xf59e0b, 0xa78bfa, 0xfde047, 0x94a3b8];
    const pos = new Float32Array(d.cells.length * 3);
    const col = new Float32Array(d.cells.length * 3);
    const tc = new THREE.Color();
    for (let i = 0; i < d.cells.length; i++) {
      pos[i * 3 + 0] = (d.cells[i][0] - W / 2) * sx;
      pos[i * 3 + 1] = 0.69;
      pos[i * 3 + 2] = -(d.cells[i][1] - H / 2) * sx;
      tc.setHex(CAT_HEX[d.cells[i][2]] || 0x94a3b8);
      col[i * 3 + 0] = tc.r; col[i * 3 + 1] = tc.g; col[i * 3 + 2] = tc.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    defCloudGrp.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.085, vertexColors: true, transparent: true, opacity: 0.88 })));
  }
  defCloudGrp.visible = false;
  scene.add(defCloudGrp);

  // --- BUILD ALL 7 INTERACTIVE 3D RTL SUBSYSTEM GROUPS + HOLOGRAPHIC SOCKETS ---
  const moduleGroups = [];
  const socketGuides = [];
  const peMeshes = [];
  const sramMacros = [];

  function makeSocket(w, d, x, z, hex = 0x38bdf8) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.675, z);
    const border = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, d)),
      new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.75 })
    );
    m.add(border);
    scene.add(m);
    return m;
  }

  // 0: input_aligner.v (West AXI Input Edge)
  {
    const g = new THREE.Group();
    const blk = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.54, 2.25),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.24, metalness: 0.7, emissive: 0x0ea5e9, emissiveIntensity: 0.35 })
    );
    blk.position.set(-3.45, 0.94, 0.0);
    addEdges(blk, 0x7dd3fc, 0.9);
    g.add(blk);
    moduleGroups.push(g);
    socketGuides.push(makeSocket(0.76, 2.35, -3.45, 0.0, 0x38bdf8));
  }

  // 1: sram_subsystem.v (4 Corner OpenRAM Macros + 8 ICG LEDs)
  {
    const g = new THREE.Group();
    const specs = [
      [-2.55, -2.55, 'IMG BANK A', '#38bdf8', 0x38bdf8],
      [ 2.55, -2.55, 'IMG BANK B', '#10b981', 0x10b981],
      [-2.55,  2.55, 'KERNEL SRAM', '#f59e0b', 0xf59e0b],
      [ 2.55,  2.55, 'PSUM SRAM', '#a78bfa', 0xa78bfa],
    ];
    const sockGrp = new THREE.Group();
    specs.forEach(([x, z, lbl, colStr, hex]) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 0.56, 1.55),
        new THREE.MeshStandardMaterial({ map: makeOpenRAMTex(lbl, colStr), color: 0xe2e8f0, roughness: 0.24, metalness: 0.65, emissive: hex, emissiveIntensity: 0.14 })
      );
      m.position.set(x, 0.95, z);
      addEdges(m, hex, 0.9);
      g.add(m);
      sramMacros.push(m);

      // Dual port dlclkp_4 ICG LEDs
      [-0.65, 0.65].forEach((ox) => {
        const icg = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.16, 0.22),
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.9 })
        );
        icg.position.set(x + ox, 0.76, z + (z < 0 ? 0.88 : -0.88));
        g.add(icg);
      });

      const s = makeSocket(2.22, 1.62, x, z, hex);
      scene.remove(s);
      sockGrp.add(s);
    });
    scene.add(sockGrp);
    moduleGroups.push(g);
    socketGuides.push(sockGrp);
  }

  // 2: pixel_serializer.v (West 8-Row Clock-Gate Spine + North w_load_bus)
  {
    const g = new THREE.Group();
    const wRail = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 0.24, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.24, metalness: 0.8, emissive: 0xf59e0b, emissiveIntensity: 0.6 })
    );
    wRail.position.set(0, 0.80, -1.92);
    addEdges(wRail, 0xfde047, 0.9);
    g.add(wRail);

    for (let r = 0; r < 8; r++) {
      const icg = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.26, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.25, metalness: 0.7, emissive: 0x10b981, emissiveIntensity: 0.75 })
      );
      icg.position.set(-2.05, 0.81, -1.40 + r * 0.40);
      addEdges(icg, 0x6ee7b7, 0.7);
      g.add(icg);
    }
    moduleGroups.push(g);
    socketGuides.push(makeSocket(0.45, 3.3, -2.05, 0.0, 0x10b981));
  }

  // 3: systolic_array.v (64 × pe.v 8x8 Matrix Core!)
  {
    const g = new THREE.Group();
    const peGeo = new THREE.BoxGeometry(0.32, 0.34, 0.32);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x0f3b54, roughness: 0.22, metalness: 0.7,
          emissive: 0x0ea5e9, emissiveIntensity: 0.22,
        });
        const pe = new THREE.Mesh(peGeo, mat);
        pe.position.set(-1.40 + c * 0.40, 0.86, -1.40 + r * 0.40);
        addEdges(pe, 0x38bdf8, 0.6);
        g.add(pe);
        peMeshes.push({ mesh: pe, r, c, snakeIdx: r % 2 === 0 ? r * 8 + c : r * 8 + (7 - c) });
      }
    }
    moduleGroups.push(g);
    socketGuides.push(makeSocket(3.35, 3.35, 0.0, 0.0, 0x10b981));
  }

  // 4: ctrl_top.v (South 3-Mode & Ping-Pong Control FSM + Copper Bus Traces)
  {
    const g = new THREE.Group();
    const fsm = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.42, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.26, metalness: 0.75, emissive: 0xf59e0b, emissiveIntensity: 0.45 })
    );
    fsm.position.set(0.0, 0.88, 2.38);
    addEdges(fsm, 0xfde047, 0.9);
    g.add(fsm);

    // Copper control bus traces linking FSM -> SRAMs & Core
    const busMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    [
      [[-1.4, 0.69, 2.38], [1.4, 0.69, 2.38]],
      [[0.0, 0.69, 1.72], [0.0, 0.69, 2.08]],
    ].forEach(([a, b]) => {
      const curve = new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.04, 6, false), busMat));
    });
    moduleGroups.push(g);
    socketGuides.push(makeSocket(2.45, 0.72, 0.0, 2.38, 0xf59e0b));
  }

  // 5: output_rescaler.v (Dual 3-Stage Output Rescalers A & B on East Edge)
  {
    const g = new THREE.Group();
    [-0.72, 0.72].forEach((zOff) => {
      for (let s = 0; s < 3; s++) {
        const blk = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.44 + s * 0.06, 0.82),
          new THREE.MeshStandardMaterial({ color: 0x5b21b6, roughness: 0.24, metalness: 0.72, emissive: 0x8b5cf6, emissiveIntensity: 0.45 })
        );
        blk.position.set(2.15 + s * 0.34, 0.89 + s * 0.03, zOff);
        addEdges(blk, 0xc4b5fd, 0.85);
        g.add(blk);
      }
    });
    moduleGroups.push(g);
    socketGuides.push(makeSocket(1.12, 2.35, 2.49, 0.0, 0xa78bfa));
  }

  // 6: output_packer.v (East AXI4-Stream 32-bit Output Packer)
  {
    const g = new THREE.Group();
    const pkr = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.50, 2.25),
      new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.24, metalness: 0.72, emissive: 0x10b981, emissiveIntensity: 0.55 })
    );
    pkr.position.set(3.52, 0.92, 0.0);
    addEdges(pkr, 0x6ee7b7, 0.95);
    g.add(pkr);
    moduleGroups.push(g);
    socketGuides.push(makeSocket(0.62, 2.35, 3.52, 0.0, 0x10b981));
  }

  // Hide all 7 modules initially + add to scene
  const dropProgress = new Array(7).fill(0);
  moduleGroups.forEach((g) => { g.visible = false; scene.add(g); });

  // Live Execution Signal Orbs (visible only during Run!)
  const execOrbs = [];
  const orbGeo = new THREE.SphereGeometry(0.14, 12, 12);
  for (let i = 0; i < 10; i++) {
    const o = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    o.visible = false;
    scene.add(o);
    execOrbs.push(o);
  }

  // --- GAME STATE ---
  let placedCount = 0;
  let autoTimer = null;
  let runActive = false;
  let runElapsed = 0;
  let lastConv = computeConv(patSel.value, kerSel.value);
  let revealedCells = 0;

  function renderInputPreview() {
    lastConv = computeConv(patSel.value, kerSel.value);
    inGridEl.innerHTML = '';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const v = lastConv.img[r][c];
        const d = document.createElement('div');
        d.className = 'mcell';
        d.style.background = `rgba(2, 132, 199, ${(0.08 + (v / 255) * 0.9).toFixed(2)})`;
        inGridEl.appendChild(d);
      }
    }
    renderOutputPreview(0);
  }

  function renderOutputPreview(count) {
    outGridEl.innerHTML = '';
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const idx = r * 6 + c;
        const d = document.createElement('div');
        d.className = 'mcell';
        if (idx < count) {
          const v = lastConv.out[r][c];
          d.style.background = `rgba(5, 150, 105, ${(0.12 + (v / 255) * 0.88).toFixed(2)})`;
        } else {
          d.style.background = '#e2e8f0';
        }
        outGridEl.appendChild(d);
      }
    }
  }

  function syncUI() {
    const totalFF = RTL_MODULES.slice(0, placedCount).reduce((s, m) => s + m.ffs, 0);
    const totalSram = RTL_MODULES.slice(0, placedCount).reduce((s, m) => s + m.sram, 0);
    hudBlocks.textContent = `${placedCount} / 7`;
    hudFFs.textContent = totalFF.toLocaleString();
    hudSram.textContent = `${totalSram} KB`;

    const assembled = placedCount === 7;
    if (runActive) {
      hudState.textContent = 'EXECUTING 2D CONV';
      hudState.className = 'st-run';
      statusPill.textContent = 'RUNNING ON SKY130A SILICON · 64 PEs ACTIVE @ 118.8 MHz';
    } else if (assembled) {
      hudState.textContent = 'READY · 0 DRC/LVS';
      hudState.className = 'st-ready';
      statusPill.textContent = 'CHIP ASSEMBLED (7/7) · CLICK "POWER ON & RUN CONVOLUTION"';
    } else {
      hudState.textContent = 'ASSEMBLING';
      hudState.className = 'st-idle';
      statusPill.textContent = `STEP ${placedCount} / 7 · CLICK ${RTL_MODULES[placedCount].file.toUpperCase()} TO PLACE`;
    }

    // Tray buttons
    rtlTray.innerHTML = RTL_MODULES.map((m, idx) => {
      const cls = idx < placedCount ? 'placed' : (idx === placedCount ? 'next' : 'locked');
      return `
        <button class="rtl-chip-btn ${cls}" data-id="${idx}" ${idx !== placedCount ? 'disabled' : ''}>
          <span class="num">${idx < placedCount ? '✓' : `0${idx + 1}`}</span>
          <span class="nm">${m.short}</span>
          <span class="tag">${m.tag}</span>
        </button>
      `;
    }).join('');
    rtlTray.querySelectorAll('.rtl-chip-btn.next').forEach((btn) => {
      btn.addEventListener('click', () => placeNextModule());
    });

    // Mission card & Run button
    if (assembled) {
      runStateTag.textContent = runActive ? 'RUNNING' : 'READY · 7/7';
      runStateTag.className = 'tag-mono ok';
      missionCard.classList.add('done');
      missionStep.textContent = 'TAPE-OUT COMPLETE · 6,783 FFs · 4 KB SRAM';
      missionTitle.textContent = 'All 7 RTL Subsystems Assembled & Routed';
      missionDesc.textContent = 'Select an input sensor pattern and 3×3 kernel below, then power on the chip to compute live bit-exact 2D convolution output.';
      btnRun.disabled = runActive;
      btnRunLabel.textContent = runActive ? 'Executing on 64-PE Silicon Core...' : 'Power On & Run Convolution';
    } else {
      const M = RTL_MODULES[placedCount];
      runStateTag.textContent = `LOCKED · ${placedCount}/7`;
      runStateTag.className = 'tag-mono';
      missionCard.classList.remove('done');
      missionStep.textContent = `STEP 0${placedCount + 1} OF 07 · CLICK IN TRAY BELOW`;
      missionTitle.textContent = `0${placedCount + 1} · ${M.file}`;
      missionDesc.textContent = M.desc;
      btnRun.disabled = true;
      btnRunLabel.textContent = `Assemble ${7 - placedCount} More Module${7 - placedCount > 1 ? 's' : ''} to Power On`;
    }
  }

  function placeNextModule() {
    if (placedCount >= 7) return;
    const idx = placedCount;
    moduleGroups[idx].visible = true;
    dropProgress[idx] = 0.01;
    placedCount++;
    syncUI();
  }

  function resetChip() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    runActive = false; runElapsed = 0; placedCount = 0; revealedCells = 0;
    moduleGroups.forEach((g, i) => { g.visible = false; g.position.y = 0; dropProgress[i] = 0; });
    execOrbs.forEach((o) => { o.visible = false; });
    execSteps.forEach((el) => el.classList.remove('active', 'done'));
    resultBox.className = 'run-result-box';
    resultBox.textContent = 'Assemble all 7 RTL blocks on the 3D die, then run the accelerator to stream real 2D convolution output pixel by pixel.';
    renderInputPreview();
    syncUI();
  }

  function autoAssemble() {
    if (placedCount === 7) return;
    if (autoTimer) clearInterval(autoTimer);
    placeNextModule();
    autoTimer = setInterval(() => {
      if (placedCount >= 7) { clearInterval(autoTimer); autoTimer = null; return; }
      placeNextModule();
    }, 360);
  }

  function startRun() {
    if (placedCount < 7 || runActive) return;
    lastConv = computeConv(patSel.value, kerSel.value);
    renderOutputPreview(0);
    revealedCells = 0;
    runActive = true;
    runElapsed = 0;
    execSteps.forEach((el) => el.classList.remove('active', 'done'));
    resultBox.className = 'run-result-box';
    resultBox.textContent = `Streaming 8×8 sensor & ${lastConv.K.name} through input_aligner → OpenRAM → 64-PE core...`;
    syncUI();
  }

  btnAuto.addEventListener('click', autoAssemble);
  btnReset.addEventListener('click', resetChip);
  btnRun.addEventListener('click', startRun);
  patSel.addEventListener('change', renderInputPreview);
  kerSel.addEventListener('change', renderInputPreview);

  btnDEF.addEventListener('click', () => {
    defCloudGrp.visible = !defCloudGrp.visible;
    btnDEF.classList.toggle('active', defCloudGrp.visible);
  });
  btnSpin.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    btnSpin.classList.toggle('active', controls.autoRotate);
  });
  btnResetCam.addEventListener('click', () => {
    camera.position.set(11.4, 10.6, 13.0);
    controls.target.set(0, 0.5, 0);
    controls.update();
  });

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(340, Math.floor(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  renderInputPreview();
  syncUI();

  // --- ANIMATION LOOP ---
  let prevTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;
    const sec = now * 0.001;

    // Animate module snap-in drop + pulsing holographic target socket
    for (let i = 0; i < 7; i++) {
      if (dropProgress[i] > 0 && dropProgress[i] < 1) {
        dropProgress[i] = Math.min(1, dropProgress[i] + dt * 3.4);
        const ease = 1 - Math.pow(1 - dropProgress[i], 3);
        moduleGroups[i].position.y = (1 - ease) * 3.2;
      }
      const sg = socketGuides[i];
      sg.visible = (i === placedCount && placedCount < 7);
      if (sg.visible) {
        const pulse = 0.2 + 0.18 * Math.sin(sec * 5.0);
        sg.traverse((o) => { if (o.material && o.isMesh) o.material.opacity = pulse; });
      }
    }

    // Animate Live Silicon Execution across all 4 stages!
    if (runActive) {
      runElapsed += dt;
      const stageIdx = runElapsed < 1.1 ? 0 : (runElapsed < 2.1 ? 1 : (runElapsed < 4.1 ? 2 : 3));
      execSteps.forEach((el, idx) => {
        el.classList.toggle('active', idx === stageIdx);
        el.classList.toggle('done', idx < stageIdx);
      });

      execOrbs.forEach((o, i) => {
        o.visible = true;
        const u = ((runElapsed * 1.45 + i * 0.1) % 1.0);
        if (stageIdx === 0) {
          o.material.color.setHex(0x38bdf8);
          o.position.set(-4.6 + u * 2.1, 1.1 + Math.sin(u * Math.PI) * 0.4, -2.5 * u);
        } else if (stageIdx === 1) {
          o.material.color.setHex(0xfde047);
          o.position.set(-1.4 + (i % 8) * 0.4, 1.25, -2.1 + u * 3.5);
        } else if (stageIdx === 2) {
          o.material.color.setHex(i % 2 === 0 ? 0x10b981 : 0x38bdf8);
          const r = i % 8;
          const x = r % 2 === 0 ? (1.6 - u * 3.2) : (-1.6 + u * 3.2);
          o.position.set(x, 1.28, -1.4 + r * 0.4);
        } else {
          o.material.color.setHex(0xa78bfa);
          o.position.set(1.7 + u * 2.8, 1.18 + Math.sin(u * Math.PI) * 0.3, (i % 2 === 0 ? -0.65 : 0.65));
        }
      });

      // Animate 64-PE array wave during stages 1–3
      peMeshes.forEach(({ mesh, r, snakeIdx }) => {
        if (stageIdx === 1) {
          const lit = Math.exp(-Math.pow(r - ((runElapsed - 1.1) * 8.5), 2) * 0.6);
          mesh.material.emissive.setHex(0xf59e0b);
          mesh.material.emissiveIntensity = 0.25 + lit * 1.6;
          mesh.position.y = 0.86 + lit * 0.22;
        } else if (stageIdx === 2) {
          const head = ((runElapsed - 2.1) * 34.0) % 70;
          const d = head - snakeIdx;
          const lit = (d >= 0 && d < 14) ? Math.exp(-d * 0.2) : 0;
          mesh.material.emissive.setHex(0x10b981);
          mesh.material.emissiveIntensity = 0.25 + lit * 1.7;
          mesh.position.y = 0.86 + lit * 0.24;
        } else {
          mesh.material.emissive.setHex(0x0ea5e9);
          mesh.material.emissiveIntensity = 0.28;
          mesh.position.y = 0.86;
        }
      });

      // Stream out real 6x6 output pixels live during stage 2 & 3!
      if (runElapsed >= 2.2) {
        const pct = Math.min(1, (runElapsed - 2.2) / 3.0);
        const target = Math.floor(pct * 36);
        if (target !== revealedCells) {
          revealedCells = target;
          renderOutputPreview(revealedCells);
        }
      }

      if (runElapsed >= 5.3) {
        runActive = false;
        execOrbs.forEach((o) => { o.visible = false; });
        peMeshes.forEach(({ mesh }) => { mesh.material.emissive.setHex(0x10b981); mesh.material.emissiveIntensity = 0.35; mesh.position.y = 0.86; });
        execSteps.forEach((el) => { el.classList.remove('active'); el.classList.add('done'); });
        renderOutputPreview(36);
        resultBox.className = 'run-result-box verified';
        resultBox.textContent = `✓ DONE (1-cycle pulse) · 36/36 output pixels bit-exact vs Python gold model · Peak 24b acc = ${lastConv.maxAcc.toLocaleString()} · 118.8 MHz · 0.115 ms · 1.24 µJ`;
        syncUI();
      }
    } else if (placedCount >= 4) {
      // Gentle living silicon heartbeat on assembled 8x8 array
      peMeshes.forEach(({ mesh, r, c }) => {
        const p = 0.5 + 0.5 * Math.sin(sec * 2.2 - (r + c) * 0.45);
        mesh.material.emissive.setHex(placedCount === 7 ? 0x10b981 : 0x0ea5e9);
        mesh.material.emissiveIntensity = 0.16 + p * 0.28;
      });
    }

    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}
