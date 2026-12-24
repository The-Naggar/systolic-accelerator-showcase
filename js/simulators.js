// ============================================================================
// INTERACTIVE SILICON LAB:
// 1. Base 8x8 Snaked WS Cycle Simulator
// 2. Bonus 4-SRAM Ping-Pong Overlapped Simulator
// 3. Interactive Live 2D Hardware Convolution Sandbox
// ============================================================================

export function initSimulators() {
  initBaseSim();
  initBonusSim();
  initConvSandbox();
}

// ---------- 1. BASE 8x8 SNAKED WEIGHT-STATIONARY SIMULATOR ----------
function initBaseSim() {
  const modeSel = document.getElementById('simMode');
  const btnStep = document.getElementById('btnStep');
  const btnPlay = document.getElementById('btnPlay');
  const btnStall = document.getElementById('btnStall');
  const btnReset = document.getElementById('btnReset');
  const cycLabel = document.getElementById('cycLabel');
  const icgLabel = document.getElementById('icgLabel');
  const enLabel = document.getElementById('enLabel');
  const peGrid = document.getElementById('peGrid');
  const pipeTelemetry = document.getElementById('pipeTelemetry');

  let cyc = 22; // Start mid-wave so the page immediately looks alive!
  let stalled = false;
  let timer = null;

  function render() {
    const mode = modeSel.value;
    let phase = 'ST_IDLE (ready=1)';
    if (cyc >= 1 && cyc <= 8) phase = 'ST_WAIT_KER — input_aligner writes Kernel → Bank 1 (0..63)';
    else if (cyc >= 9 && cyc <= 16) phase = 'ST_RUN (wload) — 8 rows w_shadow shift N→S + Bank 0 Image load';
    else if (cyc >= 17 && cyc <= 90) phase = `ST_RUN (compute) — wave-pipelined contra-flow (${mode})`;
    else if (cyc >= 91 && cyc <= 99) phase = 'Drain — output_rescaler (3-stage) → output_packer (4B/word)';
    else if (cyc >= 100) phase = 'Job Complete — 1-cycle done=1 pulse → return to ST_IDLE';

    cycLabel.textContent = `Cycle ${cyc} — ${stalled ? 'FROZEN (global_stall=1, en=0)' : phase}`;
    enLabel.textContent = stalled ? 'en = 0 (FROZEN · elastic skid active)' : 'en = 1 (active)';
    enLabel.className = `tag-mono ${stalled ? 'err' : 'ok'}`;

    let rowMask = 0;
    let htmlGrid = '';
    for (let r = 0; r < 8; r++) {
      if (mode === 'split' && r === 4) {
        htmlGrid += `<div class="split-bar">─── split_mode=1 CUT: PE(3,0) → Rescaler A  |  PE(4,0).psum_in = 24'd0 ───</div>`;
      }
      const rowWakeCyc = 17 + r * 8;
      const rowActive = (cyc >= rowWakeCyc && cyc <= rowWakeCyc + 24);
      if (rowActive) rowMask |= (1 << r);
      const dir = (r % 2 === 0) ? 'p→ px←' : '←p →px';

      for (let c = 0; c < 8; c++) {
        const snakeIdx = (r % 2 === 0) ? (r * 8 + c) : (r * 8 + (7 - c));
        let cls = 'pe', st = dir;
        if (stalled) { cls += ' stalled'; st = 'HOLD(en=0)'; }
        else if (cyc >= 9 && cyc <= 16 && (cyc - 9) >= r) { cls += ' wload'; st = 'w_sh↓'; }
        else if (rowActive) {
          cls += (mode === 'split' && r >= 4) ? ' split-bot' : ' active';
          const isSwap = (cyc === rowWakeCyc + (r % 2 === 0 ? c : 7 - c));
          st = isSwap ? 'SWAP!' : `MAC #${snakeIdx}`;
        } else { cls += ' gated'; st = 'ICG OFF'; }
        htmlGrid += `<div class="${cls}"><div class="id">PE(${r},${c})</div><div class="st">${st}</div></div>`;
      }
    }
    peGrid.innerHTML = htmlGrid;
    icgLabel.textContent = `row_clk_en = 8'b${rowMask.toString(2).padStart(8, '0')}`;

    const stages = [
      { t: '1. input_aligner (2-entry skid + 7B window)', d: cyc <= 8 ? 'ST_KER: unpacking K×K into Bank 1 (0..63), discards trailing pad.' : 'ST_IMG: streaming N×N into Bank 0 circular buffer (mod 16); in_ready decoupled via skid_d0/d1.' },
      { t: '2. sram_subsystem (2×1 KB OpenRAM + elastic skid)', d: stalled ? 'en=0: cap_* saved into skid_* (skid_vld=1) → 0 lost OpenRAM reads.' : 'Port-0 dlclkp_4 ICG active only on wr/rd0; Port-1 ungated (NO_SRAM_CLK1_ICG); exact 2-cycle latency.' },
      { t: '3. pixel_serializer (8-row wave + row_en_sr)', d: cyc < 17 ? 'Reverse-row shadow weight loader (odd rows byte-reversed) + wload_early_ok prefetch.' : 'row_en_sr wakes row r at +8*r cycles; row-reuse px_cur_o[r-1]→e[r] cuts Bank-0 Port-0 reads by 87.5%.' },
      { t: `4. ctrl_top Bank-1 Role (${mode})`, d: mode === 'split' ? '12-slot × 16w ring (4×8b/word) + 4-entry bp FIFO → 2 px/cycle straight to output_packer.' : (mode === 'mid' ? '3-slot × 64w Bank-1 ring for 0-gap back-to-back row-pair launches.' : '4-pass (rb,cb) 2×2 tiled accumulation in Bank 1 (64..191) with live bypass on final pass.') },
      { t: '5. output_rescaler (A & B) → output_packer', d: stalled ? 'out_ready=0: out_valid & out_data held steady; 1-beat skid latches arriving beat; global_stall=1.' : '3-stage split 12×8 mul → combine → shift-first round-half-up + clamp 255 → 4B LSB-first pack + 1-cycle done.' },
    ];
    pipeTelemetry.innerHTML = stages.map((s) => `<div class="stage-item"><div class="t">${s.t}</div><div class="d">${s.d}</div></div>`).join('');
  }

  function step() { if (!stalled) cyc = (cyc + 1) % 105; render(); }
  btnStep.addEventListener('click', step);
  btnPlay.addEventListener('click', () => {
    if (timer) { clearInterval(timer); timer = null; btnPlay.textContent = 'Auto Play'; }
    else { timer = setInterval(step, 380); btnPlay.textContent = 'Pause'; }
  });
  btnStall.addEventListener('click', () => {
    stalled = !stalled;
    btnStall.classList.toggle('active', stalled);
    btnStall.textContent = stalled ? 'Release Stall (out_ready=1)' : 'Inject out_ready=0 Stall';
    render();
  });
  btnReset.addEventListener('click', () => {
    cyc = 0; stalled = false;
    btnStall.classList.remove('active');
    btnStall.textContent = 'Inject out_ready=0 Stall';
    render();
  });
  modeSel.addEventListener('change', () => { cyc = 22; render(); });
  render();
}

// ---------- 2. BONUS 4-SRAM PING-PONG OVERLAPPED SIMULATOR ----------
function initBonusSim() {
  const BATCH_CFG = {
    p6: { j0: 'N=64, K=3 (split_mode)', j1: 'N=64, K=16 (multi_blk)', baseCyc: 14338, bonusCyc: 13732, saved: 606, pct: '−4.2%', j1Mode: 'multi_blk (2-pair)' },
    p4: { j0: 'N=16, K=3 (split_mode)', j1: 'N=32, K=5 (mid_mode)', baseCyc: 2120, bonusCyc: 2002, saved: 118, pct: '−5.6%', j1Mode: 'mid_mode (3-slot)' },
    e2: { j0: 'Batch Job j (heavy stall)', j1: 'Batch Job j+1 (K=16)', baseCyc: 51086, bonusCyc: 49666, saved: 1420, pct: '−2.8%', j1Mode: 'multi_blk (2-pair)' },
  };
  const batchSel = document.getElementById('bSimBatch');
  const btnStep = document.getElementById('bBtnStep');
  const btnPlay = document.getElementById('bBtnPlay');
  const btnStall = document.getElementById('bBtnStall');
  const btnReset = document.getElementById('bBtnReset');
  const btnJumpOverlap = document.getElementById('bJumpOverlap');
  const btnJumpPromote = document.getElementById('bJumpPromote');
  const cycLabel = document.getElementById('bCycLabel');
  const enLabel = document.getElementById('bEnLabel');
  const invBanner = document.getElementById('bInvBanner');
  const sram4Grid = document.getElementById('sram4Grid');
  const cfgPair = document.getElementById('cfgPair');
  const ganttEl = document.getElementById('bGantt');
  const teleEl = document.getElementById('bPipeTelemetry');

  let bTick = 20; // Start right in active Ping-Pong overlap so visitors see the magic immediately!
  let bStalled = false;
  let bTimer = null;

  function render() {
    const B = BATCH_CFG[batchSel.value];
    let inSel = 0, cmpSel = 0, queued = 0, earlyReady = 0, kerDone = 0, p0Masked = 0, splitQ = 1, cmdPair = 0;
    let phaseTitle = 'ST_IDLE (ready=1, waiting for Job 0)';

    if (bTick >= 1 && bTick <= 13) {
      inSel = 0; cmpSel = 0; queued = 0; kerDone = bTick >= 4 ? 1 : 0; splitQ = 1;
      phaseTitle = bTick < 4 ? 'Job 0 ST_WAIT_KER — loading K into u_ker_bank[A]' : 'Job 0 ST_RUN (Bank A) — Bank B sleeps (ICG OFF)';
    } else if (bTick === 14) {
      inSel = 1; cmpSel = 0; queued = 1; earlyReady = 1; p0Masked = 1; splitQ = 1;
      phaseTitle = 'OVERLAP TRIGGER! early_ready=1 → Job 1 accepted · in_bank_sel flips 0→1';
    } else if (bTick >= 15 && bTick <= 35) {
      inSel = 1; cmpSel = 0; queued = 1; p0Masked = 1; kerDone = bTick >= 22 ? 1 : 0; splitQ = 1;
      phaseTitle = bTick < 22 ? 'OVERLAP! Job 0 computes Bank A ∥ Job 1 loads Kernel → u_ker_bank[B]' : 'OVERLAP! Job 0 finishes Bank A ∥ Job 1 preloads 16 image rows → Bank B';
    } else if (bTick === 36) {
      inSel = 1; cmpSel = 1; queued = 0; kerDone = 1; splitQ = 0;
      phaseTitle = 'ZERO-WAIT PROMOTION! cmp_bank_sel→1 · ker_done==1 SKIPS ST_WAIT_KER';
    } else if (bTick >= 37 && bTick <= 65) {
      inSel = 1; cmpSel = 1; queued = 0; kerDone = 1; splitQ = 0; cmdPair = Math.floor((bTick - 37) / 6) % 2;
      phaseTitle = `Job 1 ST_RUN (Bank B · ${B.j1Mode}) — Dedicated u_ker_bank ∥ u_psum_bank Pair ${cmdPair}`;
    } else if (bTick >= 66) {
      inSel = 1; cmpSel = 1; queued = 0; kerDone = 1; splitQ = 0;
      phaseTitle = bTick === 71 ? `Job 1 done=1 — Batch Complete! Saved ${B.saved} cycles` : 'Job 1 Final Drain → output_packer';
    }

    cycLabel.textContent = `Tick ${bTick}/71 — ${bStalled ? 'FROZEN (global_stall=1, en=0)' : phaseTitle}`;
    enLabel.textContent = bStalled ? 'en = 0 (FROZEN · cap_0/1/k/p saved to skid)' : 'en = 1 (active)';
    enLabel.className = `tag-mono ${bStalled ? 'err' : 'ok'}`;

    const invOk = (inSel ^ cmpSel) === queued;
    invBanner.innerHTML = `
      <span class="inv-pill ${queued ? 'gold' : 'em'}">INVARIANT: in_bank_sel(${inSel}) ⊕ cmp_bank_sel(${cmpSel}) == job_queued(${queued}) [${invOk ? 'HOLD ✓' : 'ERR'}]</span>
      <span class="inv-pill ${earlyReady ? 'gold' : ''}">early_ready=${earlyReady}</span>
      <span class="inv-pill ${p0Masked ? 'em' : ''}">img_p0_busy_eff=${p0Masked ? '0 (MASKED)' : 'img_p0_busy'}</span>
      <span class="inv-pill">ker_done=${kerDone}</span>
      <span class="inv-pill">cmd_pair=${cmdPair}</span>
    `;

    const imgAActive = bTick >= 1 && bTick <= 35;
    const imgBActive = bTick >= 14 && bTick <= 68;
    const kerCls = (bTick >= 14 && bTick <= 35) ? 'both' : (bTick >= 1 && bTick <= 65 ? (bTick >= 36 ? 'j1' : 'j0') : 'idle');
    const psumCls = (bTick >= 5 && bTick <= 70) ? 'psum' : 'idle';

    sram4Grid.innerHTML = `
      <div class="sram-card ${imgAActive ? 'j0' : 'idle'}">
        <div class="sh"><span>1. u_img_bank0_a (Bank A)</span><span class="icg-tag ${imgAActive ? '' : 'off'}">${imgAActive ? 'ON' : 'GATED 0mW'}</span></div>
        <div class="sb">${bTick === 0 ? 'Idle' : (bTick <= 13 ? 'Job 0 WR + RD · 16-row circular' : (bTick <= 35 ? 'Job 0 RD ONLY (zero WR collision)' : 'Clock-gated OFF while Job 1 runs'))}</div>
        <div class="sp">Owner: ${imgAActive ? 'Job 0 (cmp_bank_sel=0)' : 'Sleeping'}</div>
      </div>
      <div class="sram-card ${imgBActive ? 'j1' : 'idle'}">
        <div class="sh"><span>2. u_img_bank0_b (Bank B)</span><span class="icg-tag ${imgBActive ? '' : 'off'}">${imgBActive ? 'ON' : 'GATED 0mW'}</span></div>
        <div class="sb">${bTick < 14 ? 'Clock-gated OFF while Job 0 runs' : (bTick <= 35 ? 'Job 1 PRELOAD WR ONLY (0 Port-0 stall)' : 'Job 1 active compute bank')}</div>
        <div class="sp">Owner: ${imgBActive ? (bTick <= 35 ? 'Job 1 Preload (in_bank_sel=1)' : 'Job 1 Compute (cmp_bank_sel=1)') : 'Sleeping'}</div>
      </div>
      <div class="sram-card ${kerCls}">
        <div class="sh"><span>3. u_ker_bank (Kernel A|B)</span><span class="icg-tag ${bTick >= 1 && bTick <= 65 ? '' : 'off'}">${bTick >= 1 && bTick <= 65 ? 'ON' : 'GATED 0mW'}</span></div>
        <div class="sb">${bTick === 0 ? 'Idle' : (bTick <= 13 ? 'Job 0 [0..63]' : (bTick <= 35 ? 'SIMULTANEOUS: WR J1 [64..127] ∥ RD J0 [0..63]' : 'RD J1 [64..127] · never blocked by psum_rd (−600c)'))}</div>
        <div class="sp">Addr = {1'b0, sel, ker_addr[5:0]}</div>
      </div>
      <div class="sram-card ${psumCls}">
        <div class="sh"><span>4. u_psum_bank (256w Psum)</span><span class="icg-tag ${bTick >= 5 && bTick <= 70 ? '' : 'off'}">${bTick >= 5 && bTick <= 70 ? 'ON' : 'GATED 0mW'}</span></div>
        <div class="sb">${bTick < 5 ? 'Idle' : (bTick <= 35 ? 'Job 0 Split-Mode 12-Slot Ring' : '2-Pair Double-Buffered Psum: Pair 0 (0..127) ∥ Pair 1 (128..255)')}</div>
        <div class="sp">Dedicated psum_dout port</div>
      </div>
    `;

    cfgPair.innerHTML = `
      <div class="cfg-box ${bTick === 0 ? '' : (bTick < 36 ? 'active-j0' : 'active-j1')}">
        <div style="font-weight:700;margin-bottom:3px;">Active Config (cfg_*_q)</div>
        <div>${bTick === 0 ? '— (IDLE)' : (bTick < 36 ? 'Job 0: ' + B.j0 : 'Job 1: ' + B.j1 + ' (PROMOTED)')}</div>
      </div>
      <div class="cfg-box ${queued ? 'queued' : ''}">
        <div style="font-weight:700;margin-bottom:3px;">Queued Config (next_*_q)</div>
        <div>${queued ? 'Job 1: ' + B.j1 + ' (PRELOADING)' : 'Empty (job_queued = 0)'}</div>
      </div>
    `;

    const pctPos = Math.min(99, Math.round((bTick / 71) * 100));
    ganttEl.innerHTML = `
      <div class="g-row">
        <div class="g-lbl"><span>Base Sequential (${B.baseCyc.toLocaleString()} cyc)</span><span>No overlap · ker↔psum stall</span></div>
        <div class="g-track">
          <div class="g-seg" style="left:0;width:36%;background:#0284c7;">Job 0</div>
          <div class="g-seg" style="left:36%;width:64%;background:#d97706;">Job 1 (waits for Job 0 done)</div>
          <div class="g-cursor" style="left:${pctPos}%;"></div>
        </div>
      </div>
      <div class="g-row">
        <div class="g-lbl"><span style="color:var(--accent);font-weight:700;">4-SRAM Bonus (${B.bonusCyc.toLocaleString()} cyc · Saved ${B.saved} / ${B.pct})</span><span>−11.1% Time · −23.2% Energy</span></div>
        <div class="g-track">
          <div class="g-seg" style="left:0;width:36%;background:#0284c7;">Job 0 (Bank A)</div>
          <div class="g-seg" style="left:19%;width:21%;background:rgba(5,150,105,0.85);border:1px solid #f59e0b;">J1 Preload (B)</div>
          <div class="g-seg" style="left:36%;width:54%;background:#059669;">Job 1 (0-wait promote + parallel K∥P)</div>
          <div class="g-cursor" style="left:${pctPos}%;"></div>
        </div>
      </div>
    `;

    const bStages = [
      { t: '1. Verbatim input_aligner (in_job_start & img_p0_busy_eff)', d: bTick < 14 ? 'Loading Job 0 into Bank A & u_ker_bank[A].' : (bTick <= 35 ? 'OVERLAP ACTIVE: img_p0_busy_eff=0 masks Bank A reads so Job 1 preloads Bank B at 100% speed.' : 'Streaming remaining Job 1 rows into Bank B with registered oldest_row_needed_q.') },
      { t: '2. sram_subsystem_overlapped (4×1 KB · 8× dlclkp_4 ICGs)', d: bStalled ? 'en=0: Shared cap_0/1 + dedicated cap_k/p copied into elastic skid regs (0 dropped reads).' : 'All 8 clock ports individually gated → 4-SRAM macro power = 0.247 mW (12.5× lower than Base).' },
      { t: '3. ctrl_top_overlapped (early_ready + zero-wait promote)', d: bTick === 14 ? 'early_ready fired on input_done! Latched next_*_q and flipped in_bank_sel.' : (bTick === 36 ? 'cur_job_finishing promoted next_*_q → cfg_*_q in 1 cycle and skipped ST_WAIT_KER.' : 'Maintains in_bank_sel ⊕ cmp_bank_sel == job_queued and 2-pair multi_blk double buffering.') },
      { t: '4. pixel_serializer_overlapped (Dedicated ker_dout & psum_dout)', d: 'Reads ker_dout and psum_dout simultaneously! Eliminates ker↔psum Port-1 contention (−600 cycles on p6 Job 1).' },
      { t: '5. Verbatim 8×8 Array + Dual Rescalers + Output Packer', d: bStalled ? 'out_ready=0 freezes compute core cleanly via global_stall while Job 1 preload stays isolated.' : 'Strict job-order drain, dynamic split_mode_out_q reload, and exact 1-cycle done pulse per job.' },
    ];
    teleEl.innerHTML = bStages.map((s) => `<div class="stage-item em"><div class="t">${s.t}</div><div class="d">${s.d}</div></div>`).join('');
  }

  function step() { if (!bStalled) bTick = (bTick + 1) % 72; render(); }
  btnStep.addEventListener('click', step);
  btnPlay.addEventListener('click', () => {
    if (bTimer) { clearInterval(bTimer); bTimer = null; btnPlay.textContent = 'Auto Play'; }
    else { bTimer = setInterval(step, 400); btnPlay.textContent = 'Pause'; }
  });
  btnJumpOverlap.addEventListener('click', () => { bTick = 18; render(); });
  btnJumpPromote.addEventListener('click', () => { bTick = 36; render(); });
  btnStall.addEventListener('click', () => {
    bStalled = !bStalled;
    btnStall.classList.toggle('active', bStalled);
    btnStall.textContent = bStalled ? 'Release Stall' : 'Inject Stall';
    render();
  });
  btnReset.addEventListener('click', () => { bTick = 0; bStalled = false; btnStall.classList.remove('active'); render(); });
  batchSel.addEventListener('change', () => { bTick = 20; render(); });
  render();
}

// ---------- 3. INTERACTIVE LIVE 2D CONVOLUTION SANDBOX ----------
function initConvSandbox() {
  const KERNELS = {
    gauss:  { k: [[1, 2, 1], [2, 4, 2], [1, 2, 1]], M: 1, s: 4, label: 'Gaussian (M=1, s=4)' },
    box:    { k: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], M: 7, s: 6, label: 'Box Blur (M=7, s=6)' },
    sharp:  { k: [[0, 1, 0], [1, 8, 1], [0, 1, 0]], M: 5, s: 6, label: 'Center Focus (M=5, s=6)' },
    v_edge: { k: [[0, 1, 3], [0, 2, 4], [0, 1, 3]], M: 1, s: 2, label: 'Vertical Gradient (M=1, s=2)' },
  };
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
    diag: Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => Math.abs(r - c) <= 1 ? 230 : 25)),
    cross: Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r === 3 || r === 4 || c === 3 || c === 4) ? 235 : 25)),
    clear: Array.from({ length: 8 }, () => Array(8).fill(20)),
  };

  let img = PATTERNS.ring.map((r) => [...r]);
  let selR = 2, selC = 2;
  let painting = false;

  const presetSel = document.getElementById('convKernelPreset');
  const inGrid = document.getElementById('convInputGrid');
  const kerGrid = document.getElementById('convKernelGrid');
  const outGrid = document.getElementById('convOutputGrid');
  const winTag = document.getElementById('convWinTag');
  const readout = document.getElementById('convMathReadout');

  function hardwareRescale(acc, M, s) {
    const prod = acc * M;
    if (s === 0) return Math.min(prod, 255);
    // Exact round-half-up shift matching rtl/output_rescaler.v
    const half = 1 << (s - 1);
    return Math.min((prod + half) >> s, 255);
  }

  function render() {
    const K = KERNELS[presetSel.value];
    winTag.textContent = `Window (${selR}, ${selC})`;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    // Input 8x8 Grid
    inGrid.innerHTML = '';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const v = img[r][c];
        const inWin = r >= selR && r <= selR + 2 && c >= selC && c <= selC + 2;
        const cell = document.createElement('div');
        cell.className = `px-cell${inWin ? ' in-win' : ''}`;
        const alpha = (isDark ? 0.14 : 0.08) + (v / 255) * 0.84;
        cell.style.background = `rgba(2, 132, 199, ${alpha.toFixed(2)})`;
        cell.style.color = (isDark || v > 130) ? '#ffffff' : '#0f172a';
        cell.textContent = v;
        cell.addEventListener('mousedown', () => {
          painting = true;
          img[r][c] = img[r][c] > 120 ? 20 : 240;
          render();
        });
        cell.addEventListener('mouseenter', () => {
          if (painting) { img[r][c] = 240; render(); }
        });
        inGrid.appendChild(cell);
      }
    }

    // Kernel 3x3 + live products
    kerGrid.innerHTML = '';
    let acc = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const px = img[selR + i][selC + j];
        const w = K.k[i][j];
        const p = px * w;
        acc += p;
        const kd = document.createElement('div');
        kd.className = 'ker-cell';
        kd.innerHTML = `<div class="w">×${w}</div><div class="prod">${px}·${w}=${p}</div>`;
        kerGrid.appendChild(kd);
      }
    }

    const resOut = hardwareRescale(acc, K.M, K.s);
    readout.innerHTML = `
      <div class="row"><span>24-Bit Accumulator</span><strong style="color:var(--amber)">${acc.toLocaleString()}</strong></div>
      <div class="row"><span>Scale Formula</span><strong>round(${acc}·${K.M} / 2^${K.s})</strong></div>
      <div class="row"><span>8-Bit Saturated Output</span><strong style="color:var(--accent);font-size:15px">${resOut}</strong></div>
      <div class="row"><span>Hardware Guarantee</span><span>0 overflow (&lt; 2²⁴−1)</span></div>
    `;

    // Output 6x6 Grid
    outGrid.innerHTML = '';
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        let a = 0;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a += img[r + i][c + j] * K.k[i][j];
        const out = hardwareRescale(a, K.M, K.s);
        const cell = document.createElement('div');
        cell.className = `px-cell${r === selR && c === selC ? ' out-active' : ''}`;
        const alpha = (isDark ? 0.14 : 0.08) + (out / 255) * 0.84;
        cell.style.background = `rgba(5, 150, 105, ${alpha.toFixed(2)})`;
        cell.style.color = (isDark || out > 125) ? '#ffffff' : '#0f172a';
        cell.textContent = out;
        cell.addEventListener('mouseenter', () => { selR = r; selC = c; render(); });
        cell.addEventListener('click', () => { selR = r; selC = c; render(); });
        outGrid.appendChild(cell);
      }
    }
  }

  window.addEventListener('mouseup', () => { painting = false; });
  window.addEventListener('themechange', render);
  presetSel.addEventListener('change', render);
  document.getElementById('convPresetRing').addEventListener('click', () => { img = PATTERNS.ring.map((r) => [...r]); render(); });
  document.getElementById('convPresetDiag').addEventListener('click', () => { img = PATTERNS.diag.map((r) => [...r]); render(); });
  document.getElementById('convPresetCross').addEventListener('click', () => { img = PATTERNS.cross.map((r) => [...r]); render(); });
  document.getElementById('convClear').addEventListener('click', () => { img = PATTERNS.clear.map((r) => [...r]); render(); });
  render();
}
