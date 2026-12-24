import { initSimulators } from './simulators.js';
import { initDie3D } from './die3d.js';

// ============================================================================
// 1. EDITORIAL STUDIO <-> NORDIC CHRISTMAS THEME TOGGLE + SNOWFALL ENGINE
// ============================================================================
function initThemeAndSnow() {
  const html = document.documentElement;
  const btn = document.getElementById('christmasToggle');
  const icon = btn.querySelector('.toggle-icon');
  const label = btn.querySelector('.toggle-label');
  const canvas = document.getElementById('snowCanvas');
  const ctx = canvas.getContext('2d');

  let flakes = [];
  let rafId = null;
  let christmas = false;

  function resizeSnow() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function spawnFlakes() {
    flakes = Array.from({ length: 65 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.4 + Math.random() * 2.6,
      vy: 0.45 + Math.random() * 0.9,
      vx: (Math.random() - 0.5) * 0.45,
      a: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function tickSnow() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += f.vy;
      f.phase += 0.015;
      f.x += f.vx + Math.sin(f.phase) * 0.3;
      if (f.y > canvas.height + 6) { f.y = -6; f.x = Math.random() * canvas.width; }
      if (f.x < -6) f.x = canvas.width + 6;
      if (f.x > canvas.width + 6) f.x = -6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      // Soft frosted pine-tinted snow visible cleanly on warm snow-ivory canvas
      ctx.fillStyle = `rgba(4, 120, 87, ${(f.a * 0.34).toFixed(2)})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(f.x - 0.4, f.y - 0.4, f.r * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180, 83, 9, ${(f.a * 0.25).toFixed(2)})`;
      ctx.fill();
    }
    rafId = requestAnimationFrame(tickSnow);
  }

  function setMode(on) {
    christmas = on;
    html.setAttribute('data-theme', on ? 'christmas' : 'studio');
    btn.setAttribute('aria-pressed', String(on));
    icon.textContent = on ? '🎄' : '❄️';
    label.textContent = on ? 'Christmas On' : 'Holiday Mode';
    if (on) {
      resizeSnow();
      spawnFlakes();
      if (!rafId) tickSnow();
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  btn.addEventListener('click', () => setMode(!christmas));
  window.addEventListener('resize', () => { if (christmas) resizeSnow(); });
}

// ============================================================================
// 2. HERO VERIFIED SIGNOFF KPI SWITCHER (BASE 2-SRAM vs BONUS 4-SRAM)
// ============================================================================
function initHeroKPIs() {
  const DATA = {
    base: {
      cards: [
        { k: 'Effective Clock', v: '110.4 MHz', d: 'T_eff 9.06 ns (+4.44 ns WS)', cls: 'cb' },
        { k: 'Workload Time (p6)', v: '0.130 ms', d: '6.2× faster · 14,337 cycles', cls: 'em' },
        { k: 'Total Energy (p6)', v: '1.61 µJ', d: '7.5× lower than reference', cls: 'em' },
        { k: 'Worst-Corner Power', v: '12.40 mW', d: '−76.8% vs OS · 2×1 KB SRAM', cls: '' },
      ],
      note: 'Base best_base_1shot · 0.973 mm² (1350×1160 µm) · 6,623 FFs · 51 ICGs · 0 DRC / 0 LVS / 100% GLS',
    },
    bonus: {
      cards: [
        { k: 'Effective Clock', v: '118.8 MHz', d: 'T_eff 8.41 ns (+4.09 ns WS)', cls: 'cb' },
        { k: 'Workload Time (p6)', v: '0.115 ms', d: '6.9× faster · −606 cyc overlap', cls: 'em' },
        { k: 'Total Energy (p6)', v: '1.24 µJ', d: '9.7× lower · −23.2% vs Base', cls: 'em' },
        { k: 'Worst-Corner Power', v: '10.70 mW', d: '4-SRAM macro = 0.247 mW gated', cls: '' },
      ],
      note: 'Bonus ws_overlapped_abs_4sram · 1.388 mm² (1700×1500 µm) · 6,783 FFs · 60 ICGs · 0 DRC / 0 LVS',
    },
  };

  const grid = document.getElementById('heroKpiGrid');
  const note = document.getElementById('heroKpiNote');
  const bBase = document.getElementById('kpiBtnBase');
  const bBonus = document.getElementById('kpiBtnBonus');

  function render(mode) {
    const D = DATA[mode];
    grid.innerHTML = D.cards.map((c) => `
      <div class="kpi-box">
        <div class="k">${c.k}</div>
        <div class="v ${c.cls}">${c.v}</div>
        <div class="d">${c.d}</div>
      </div>
    `).join('');
    note.textContent = D.note;
    bBase.classList.toggle('active', mode === 'base');
    bBonus.classList.toggle('active', mode === 'bonus');
  }
  bBase.addEventListener('click', () => render('base'));
  bBonus.addEventListener('click', () => render('bonus'));
  render('bonus');
}

// ============================================================================
// 3. VIDEO CHAPTER SYNC & JUMP BUTTONS
// ============================================================================
function initVideoChapters() {
  const vid = document.getElementById('showcaseVideo');
  const badge = document.getElementById('videoChapterBadge');
  const btns = Array.from(document.querySelectorAll('.chap-btn'));

  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      vid.currentTime = Number(btn.dataset.time);
      vid.play().catch(() => {});
    });
  });

  vid.addEventListener('timeupdate', () => {
    const t = vid.currentTime;
    let cur = btns[0];
    for (const b of btns) {
      if (t >= Number(b.dataset.time) - 0.15) cur = b;
    }
    btns.forEach((b) => b.classList.toggle('active', b === cur));
    badge.textContent = cur.dataset.name;
  });
}

// ============================================================================
// 4. LAB TAB SWITCHER + LAYOUT DIFF SLIDER + LIGHTBOX
// ============================================================================
function initLabTabsAndGallery() {
  const tabs = Array.from(document.querySelectorAll('.lab-tab'));
  const panes = Array.from(document.querySelectorAll('.lab-pane'));
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      panes.forEach((p) => p.classList.toggle('active', p.id === `pane-${tab.dataset.tab}`));
    });
  });

  // Interactive Before/After Layout Slider
  const range = document.getElementById('cmpRange');
  const overlay = document.getElementById('cmpOverlay');
  const handle = document.getElementById('cmpHandle');
  const overlayImg = overlay.querySelector('img');
  function syncSlider() {
    const v = Number(range.value);
    overlay.style.width = `${v}%`;
    handle.style.left = `${v}%`;
    overlayImg.style.width = `${10000 / Math.max(v, 1)}%`;
  }
  range.addEventListener('input', syncSlider);
  syncSlider();

  // Lightbox Zoom
  const lb = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbCap = document.getElementById('lbCap');
  const closeLb = () => { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); };

  document.querySelectorAll('.art-card').forEach((card) => {
    card.addEventListener('click', () => {
      lbImg.src = card.dataset.full;
      lbCap.textContent = card.dataset.caption;
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
    });
  });
  document.getElementById('lbClose').addEventListener('click', closeLb);
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });
}

// ============================================================================
// 5. INTERACTIVE PPA EVOLUTION CHART (Real data from opt_results.csv)
// ============================================================================
async function initPPAChart() {
  const runs = await fetch('./data/ppa_runs.json').then((r) => r.json());
  const chartEl = document.getElementById('ppaChart');
  const titleEl = document.getElementById('ppaChartTitle');
  const deltaEl = document.getElementById('ppaDeltaBadge');
  const btns = Array.from(document.querySelectorAll('#ppaMetricSwitch .seg-btn'));

  // Curated milestone arc (OS baseline from design.md + real CSV sweeps)
  const byTag = Object.fromEntries(runs.map((r) => [r.tag, r]));
  const MILESTONES = [
    { label: 'OS Baseline\n(3-SRAM)', energy_uj: 10.31, power_total_mw: 53.51, time_ms: 0.193, area_mm2: 1.18, tone: '#94a3b8' },
    { label: 'Initial WS\n(main)', energy_uj: +byTag.finalllllll_13p5_sm6p5_dly5_hm27.energy_uj, power_total_mw: +byTag.finalllllll_13p5_sm6p5_dly5_hm27.power_total_mw, time_ms: +byTag.finalllllll_13p5_sm6p5_dly5_hm27.time_ms, area_mm2: +byTag.finalllllll_13p5_sm6p5_dly5_hm27.area_mm2, tone: '#f59e0b' },
    { label: 'WS Opt3\n(dly+CTS)', energy_uj: +byTag.ws_opt3_15p0_sm6p2_tt.energy_uj, power_total_mw: +byTag.ws_opt3_15p0_sm6p2_tt.power_total_mw, time_ms: +byTag.ws_opt3_15p0_sm6p2_tt.time_ms, area_mm2: +byTag.ws_opt3_15p0_sm6p2_tt.area_mm2, tone: '#fb923c' },
    { label: 'Prev 2-SRAM\nBonus', energy_uj: +byTag.ws_overlapped_final.energy_uj, power_total_mw: +byTag.ws_overlapped_final.power_total_mw, time_ms: +byTag.ws_overlapped_final.time_ms, area_mm2: +byTag.ws_overlapped_final.area_mm2, tone: '#38bdf8' },
    { label: 'Submitted Base\n(2-SRAM)', energy_uj: +byTag.best_base_1shot.energy_uj, power_total_mw: +byTag.best_base_1shot.power_total_mw, time_ms: +byTag.best_base_1shot.time_ms, area_mm2: +byTag.best_base_1shot.area_mm2, tone: '#0284c7' },
    { label: 'Submitted Bonus\n(4-SRAM)', energy_uj: +byTag.ws_overlapped_abs_4sram.energy_uj, power_total_mw: +byTag.ws_overlapped_abs_4sram.power_total_mw, time_ms: +byTag.ws_overlapped_abs_4sram.time_ms, area_mm2: +byTag.ws_overlapped_abs_4sram.area_mm2, tone: '#059669' },
  ];

  const META = {
    energy_uj:      { title: 'Total Energy Across Architecture Sweeps (µJ · lower is better)', unit: ' µJ', delta: '−88.0% vs OS (9.7× vs ref)', dec: 2 },
    power_total_mw: { title: 'Worst-Corner Power Across Sweeps (mW · lower is better)', unit: ' mW', delta: '−80.0% vs OS Baseline', dec: 1 },
    time_ms:        { title: 'Reference Workload Execution Time (ms · lower is better)', unit: ' ms', delta: '6.9× faster than 0.80 ms ref', dec: 3 },
    area_mm2:       { title: 'Total Active Silicon Area: Stdcell + OpenRAM (mm²)', unit: ' mm²', delta: 'Base 0.97 mm² · Bonus 1.39 mm²', dec: 2 },
  };

  function drawChart(metric) {
    const M = META[metric];
    titleEl.textContent = M.title;
    deltaEl.textContent = M.delta;

    const W = 720, H = 310, padL = 56, padR = 20, padT = 30, padB = 56;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxV = Math.max(...MILESTONES.map((m) => m[metric])) * 1.15;

    const barW = Math.min(72, (plotW / MILESTONES.length) * 0.58);
    const step = plotW / MILESTONES.length;

    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;font-family:'JetBrains Mono',monospace;">`;
    // Horizontal gridlines
    for (let g = 0; g <= 4; g++) {
      const y = padT + plotH * (1 - g / 4);
      const val = (maxV * g / 4).toFixed(M.dec > 2 ? 2 : 1);
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="4 4"/>`;
      svg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="var(--ink-subtle)" font-size="11">${val}</text>`;
    }

    // Bars + value labels
    MILESTONES.forEach((m, i) => {
      const v = m[metric];
      const bh = (v / maxV) * plotH;
      const cx = padL + step * (i + 0.5);
      const x = cx - barW / 2;
      const y = padT + plotH - bh;
      svg += `<rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="7" fill="${m.tone}" opacity="0.92"/>`;
      svg += `<text x="${cx}" y="${y - 8}" text-anchor="middle" fill="var(--ink)" font-size="12" font-weight="700">${v.toFixed(M.dec)}${M.unit}</text>`;
      const lines = m.label.split('\n');
      lines.forEach((ln, li) => {
        svg += `<text x="${cx}" y="${padT + plotH + 18 + li * 14}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-weight="${i >= 4 ? '700' : '500'}">${ln}</text>`;
      });
    });

    svg += `</svg>`;
    chartEl.innerHTML = svg;
  }

  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((x) => x.classList.toggle('active', x === b));
    drawChart(b.dataset.metric);
  }));
  drawChart('energy_uj');
}

// ============================================================================
// 6. INTERACTIVE RTL CODE EXPLORER (Lazy-loaded Base + Bonus Verilog)
// ============================================================================
async function initRTLExplorer() {
  const rtlAll = await fetch('./data/rtl_data.json').then((r) => r.json());
  const btnBase = document.getElementById('rtlBtnBase');
  const btnBonus = document.getElementById('rtlBtnBonus');
  const fileList = document.getElementById('rtlFileList');
  const codePane = document.getElementById('rtlCodePane');
  const notesPane = document.getElementById('rtlNotesPane');

  let variant = 'base';
  let fileIdx = 0;
  let beatIdx = 0;

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render() {
    const files = rtlAll[variant];
    const F = files[fileIdx] || files[0];
    const beats = F.beats || [];
    const B = beats[beatIdx] || beats[0];

    fileList.innerHTML = files.map((f, idx) => `
      <button class="fitem ${idx === fileIdx ? 'active' : ''}" data-idx="${idx}">${f.file}</button>
    `).join('');
    fileList.querySelectorAll('.fitem').forEach((btn) => {
      btn.addEventListener('click', () => { fileIdx = Number(btn.dataset.idx); beatIdx = 0; render(); });
    });

    const hlStart = B ? B.start : -1;
    const hlEnd = B ? B.end : -1;
    codePane.innerHTML = F.lines.map((line, i) => {
      const lno = i + 1;
      const isHl = lno >= hlStart && lno <= hlEnd;
      return `<div class="cline ${isHl ? 'hl' : ''}" id="rtl-l-${lno}"><span class="lno">${lno}</span><span>${esc(line)}</span></div>`;
    }).join('');

    if (hlStart > 0) {
      const target = document.getElementById(`rtl-l-${Math.max(1, hlStart - 2)}`);
      if (target) target.scrollIntoView({ block: 'start', behavior: 'auto' });
    }

    let notesHtml = '';
    if (B) {
      notesHtml += `
        <div class="beat-detail">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;color:var(--accent);">${B.badge} · Lines ${B.start}–${B.end}</div>
          <div style="font-size:15px;font-weight:800;margin-top:3px;">${B.title}</div>
          ${B.eq ? `<div class="eq">${B.eq}</div>` : ''}
          <ul>${(B.bullets || []).map((x) => `<li>${x}</li>`).join('')}</ul>
        </div>
      `;
    }
    notesHtml += beats.map((bt, idx) => `
      <button class="beat-btn ${idx === beatIdx ? 'active' : ''}" data-bidx="${idx}">
        <div class="bh"><span>${bt.badge}</span><span>L${bt.start}–${bt.end}</span></div>
        <div class="bt">${bt.title}</div>
      </button>
    `).join('');
    notesPane.innerHTML = notesHtml;
    notesPane.querySelectorAll('.beat-btn').forEach((btn) => {
      btn.addEventListener('click', () => { beatIdx = Number(btn.dataset.bidx); render(); });
    });
  }

  btnBase.addEventListener('click', () => {
    variant = 'base'; fileIdx = 0; beatIdx = 0;
    btnBase.classList.add('active'); btnBonus.classList.remove('active');
    render();
  });
  btnBonus.addEventListener('click', () => {
    variant = 'bonus'; fileIdx = 0; beatIdx = 0;
    btnBonus.classList.add('active'); btnBase.classList.remove('active');
    render();
  });
  render();
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
initThemeAndSnow();
initHeroKPIs();
initVideoChapters();
initLabTabsAndGallery();
initSimulators();
initDie3D();
initPPAChart();
initRTLExplorer();
