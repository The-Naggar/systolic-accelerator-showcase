# Systolic 2D Convolution Accelerator — Interactive Silicon Showcase

Interactive web showcase for the **64-PE Weight-Stationary 2D Convolution Accelerator** (Base 2-SRAM + 4-SRAM Ping-Pong Bonus) taped out in **Sky130A** via LibreLane 3.0.14 (CUFE CMPG307).

## Highlights

- **1080p 3D Architecture Walkthrough** with interactive chapter jump strip
- **Base 8×8 Snaked WS Simulator** (`split_mode`, `mid_mode`, `multi_blk`, live `out_ready=0` backpressure stall injection, per-row `dlclkp_4` ICGs)
- **Bonus 4-SRAM Ping-Pong Simulator** (live `in_bank_sel ^ cmp_bank_sel == job_queued` invariant, 4 gated OpenRAM banks, Base vs Bonus Gantt overlap)
- **Live 2D Convolution Sandbox** (paint 8×8 sensor pixels, switch hardware kernels, inspect exact 24-bit accumulation & round-half-up 8-bit rescaling)
- **Interactive 3D Sky130A Die Inspector** (WebGL2 Three.js rendered from real signed-off DEF cell clouds & OpenRAM macro coordinates with per-module layer toggles)
- **Routed GDSII Floorplan Diff Slider** + high-res zoom gallery + **PPA Evolution Charts** + **Annotated Verilog RTL Explorer**
- **Editorial Silicon Light Studio + Nordic Christmas Mode Toggle**

## Local Preview

```bash
python3 -m http.server 8080
```

## Deploy

- **GitHub Pages:** Push to `main` and enable *Settings → Pages → Source: GitHub Actions* (`.github/workflows/pages.yml` is preconfigured).
- **Vercel:** Import the repository directly (`vercel.json` is preconfigured; zero build step required).
