import { initSimulators } from './simulators.js';
import { initDie3D } from './die3d.js';

// ============================================================================
// 1. ANIMATED ARCHITECTURAL SILICON PCB TRACE BACKGROUND (FULL WEBSITE)
// ============================================================================
function initAnimatedPCBBackground() {
  const canvas = document.getElementById('pcbBgCanvas');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  let traces = [];
  let pulses = [];
  const mouse = { x: -9999, y: -9999 };

  function buildNetwork() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    traces = [];
    pulses = [];
    const step = 76;
    const cols = Math.ceil(W / step) + 2;
    const rows = Math.ceil(H / step) + 2;

    // Create crisp orthogonal + 45-degree chamfered silicon bus routes
    for (let i = 0; i < 26; i++) {
      const horiz = i % 2 === 0;
      const pts = [];
      if (horiz) {
        let y = ((i * 3 + 1) % rows) * step;
        let x = -step;
        pts.push({ x, y });
        while (x < W + step) {
          const seg = (2 + ((i * 7 + pts.length * 3) % 4)) * step;
          x += seg;
          pts.push({ x, y });
          if (x < W && pts.length < 8) {
            const dy = ((i + pts.length) % 2 === 0 ? 1 : -1) * step;
            pts.push({ x: x + step * 0.65, y: y + dy });
            x += step * 0.65;
            y += dy;
          }
        }
      } else {
        let x = ((i * 5 + 2) % cols) * step;
        let y = -step;
        pts.push({ x, y });
        while (y < H + step) {
          const seg = (2 + ((i * 5 + pts.length * 2) % 4)) * step;
          y += seg;
          pts.push({ x, y });
          if (y < H && pts.length < 7) {
            const dx = ((i + pts.length) % 2 === 0 ? 1 : -1) * step;
            pts.push({ x: x + dx, y: y + step * 0.65 });
            x += dx;
            y += step * 0.65;
          }
        }
      }
      // Precompute cumulative segment lengths for constant-speed systolic packets
      let total = 0;
      const cum = [0];
      for (let k = 1; k < pts.length; k++) {
        total += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        cum.push(total);
      }
      traces.push({ pts, cum, total });
      pulses.push({
        traceIdx: i,
        pos: Math.random() * total,
        speed: 44 + (i % 5) * 14,
        colorSlot: i % 3,
      });
    }
  }

  function pointAt(tr, dist) {
    const d = Math.max(0, Math.min(tr.total, dist));
    for (let k = 1; k < tr.cum.length; k++) {
      if (d <= tr.cum[k]) {
        const segLen = Math.max(1, tr.cum[k] - tr.cum[k - 1]);
        const u = (d - tr.cum[k - 1]) / segLen;
        return {
          x: tr.pts[k - 1].x + (tr.pts[k].x - tr.pts[k - 1].x) * u,
          y: tr.pts[k - 1].y + (tr.pts[k].y - tr.pts[k - 1].y) * u,
        };
      }
    }
    return tr.pts[tr.pts.length - 1];
  }

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    ctx.clearRect(0, 0, W, H);
    const traceStroke = isDark ? 'rgba(56, 189, 248, 0.095)' : 'rgba(15, 23, 42, 0.052)';
    const viaStroke = isDark ? 'rgba(16, 185, 129, 0.24)' : 'rgba(2, 132, 199, 0.12)';
    const pulseColors = isDark
      ? ['rgba(52, 211, 153, 0.72)', 'rgba(56, 189, 248, 0.68)', 'rgba(251, 191, 36, 0.58)']
      : ['rgba(5, 150, 105, 0.48)', 'rgba(2, 132, 199, 0.45)', 'rgba(217, 119, 6, 0.40)'];

    // Draw etched copper trace lines & micro-vias
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = traceStroke;
    for (const tr of traces) {
      ctx.beginPath();
      ctx.moveTo(tr.pts[0].x, tr.pts[0].y);
      for (let k = 1; k < tr.pts.length; k++) ctx.lineTo(tr.pts[k].x, tr.pts[k].y);
      ctx.stroke();

      // Subtle micro-via rings at corners
      ctx.strokeStyle = viaStroke;
      for (let k = 1; k < tr.pts.length - 1; k++) {
        const p = tr.pts[k];
        const near = Math.hypot(p.x - mouse.x, p.y - mouse.y) < 170;
        ctx.beginPath();
        ctx.arc(p.x, p.y, near ? 3.5 : 2.3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = traceStroke;
    }

    // Draw moving systolic data pulses with smooth fading comet tails
    for (const pl of pulses) {
      const tr = traces[pl.traceIdx];
      pl.pos = (pl.pos + pl.speed * dt) % tr.total;
      const head = pointAt(tr, pl.pos);
      const tail = pointAt(tr, Math.max(0, pl.pos - 54));

      const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, pulseColors[pl.colorSlot]);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      ctx.fillStyle = pulseColors[pl.colorSlot];
      ctx.beginPath();
      ctx.arc(head.x, head.y, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', buildNetwork);
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  buildNetwork();
  requestAnimationFrame(frame);
}

// ============================================================================
// 2. SUN (LIGHT DAY) <-> SNOWFLAKE (DARK WINTER NIGHT) TOGGLE + SNOWFALL
// ============================================================================
function initSnowToggle() {
  const html = document.documentElement;
  const btn = document.getElementById('snowToggle');
  const canvas = document.getElementById('snowCanvas');
  const ctx = canvas.getContext('2d');

  let flakes = [];
  let rafId = null;
  let darkSnow = false;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function seed() {
    flakes = Array.from({ length: 82 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.2 + Math.random() * 2.6,
      vy: 0.45 + Math.random() * 1.05,
      vx: (Math.random() - 0.5) * 0.45,
      a: 0.35 + Math.random() * 0.55,
      ph: Math.random() * Math.PI * 2,
    }));
  }

  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.y += f.vy;
      f.ph += 0.015;
      f.x += f.vx + Math.sin(f.ph) * 0.36;
      if (f.y > canvas.height + 6) { f.y = -6; f.x = Math.random() * canvas.width; }
      if (f.x < -6) f.x = canvas.width + 6;
      if (f.x > canvas.width + 6) f.x = -6;
      // Luminous crisp night-sky snowflakes (soft ice halo + white core)
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 1.65, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125, 211, 252, ${(f.a * 0.18).toFixed(2)})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(241, 245, 249, ${(f.a * 0.85).toFixed(2)})`;
      ctx.fill();
    }
    rafId = requestAnimationFrame(tick);
  }

  function setDarkSnow(on) {
    darkSnow = on;
    html.setAttribute('data-theme', on ? 'dark' : 'studio');
    btn.setAttribute('aria-pressed', String(on));
    window.dispatchEvent(new CustomEvent('themechange', { detail: { dark: on } }));
    if (on) {
      resize();
      seed();
      if (!rafId) tick();
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  btn.addEventListener('click', () => setDarkSnow(!darkSnow));
  window.addEventListener('resize', () => { if (darkSnow) resize(); });
}

// ============================================================================
// 3. HERO VERIFIED SIGNOFF KPI SWITCHER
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
      note: 'Base best_base_1shot · 0.973\u00a0mm² (1350×1160\u00a0µm) · 6,623\u00a0FFs · 51\u00a0ICGs · 0\u00a0DRC / 0\u00a0LVS',
    },
    bonus: {
      cards: [
        { k: 'Effective Clock', v: '118.8 MHz', d: 'T_eff 8.41 ns (+4.09 ns WS)', cls: 'cb' },
        { k: 'Workload Time (p6)', v: '0.115 ms', d: '6.9× faster · −606 cyc overlap', cls: 'em' },
        { k: 'Total Energy (p6)', v: '1.24 µJ', d: '9.7× lower · −23.2% vs Base', cls: 'em' },
        { k: 'Worst-Corner Power', v: '10.70 mW', d: '4-SRAM macro = 0.247 mW gated', cls: '' },
      ],
      note: 'Bonus ws_overlapped_abs_4sram · 1.388\u00a0mm² (1700×1500\u00a0µm) · 6,783\u00a0FFs · 60\u00a0ICGs · 0\u00a0DRC / 0\u00a0LVS',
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
// 4. VIDEO CHAPTER SYNC & RELIABLE SEEK
// ============================================================================
function initVideoChapters() {
  const vid = document.getElementById('showcaseVideo');
  const badge = document.getElementById('videoChapterBadge');
  const btns = Array.from(document.querySelectorAll('.chap-btn'));

  btns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.time);
      const doSeek = () => {
        vid.currentTime = target;
        vid.play().catch(() => {});
      };
      if (vid.readyState >= 1) doSeek();
      else {
        vid.addEventListener('loadedmetadata', doSeek, { once: true });
        vid.load();
      }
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
// 5. LAB TABS + TRUE DOCS/RENDER PEEL SLIDER + LIGHTBOX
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

  const range = document.getElementById('cmpRange');
  const overlay = document.getElementById('cmpOverlay');
  const divider = document.getElementById('cmpDivider');
  const handle = document.getElementById('cmpHandle');
  function syncSlider() {
    const v = Number(range.value);
    overlay.style.clipPath = `inset(0 ${(100 - v).toFixed(2)}% 0 0)`;
    if (divider) divider.style.left = `${v}%`;
    handle.style.left = `${v}%`;
  }
  range.addEventListener('input', syncSlider);
  syncSlider();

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
// BOOTSTRAP
// ============================================================================
initAnimatedPCBBackground();
initSnowToggle();
initHeroKPIs();
initVideoChapters();
initLabTabsAndGallery();
initSimulators();
initDie3D();
