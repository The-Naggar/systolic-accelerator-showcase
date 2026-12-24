# Systolic2D — Interactive Sky130A Silicon Showcase

Interactive web showcase and 3D RTL assembly simulator for the **64-PE Weight-Stationary 2D Convolution Accelerator** (Base 2-SRAM + 4-SRAM Ping-Pong Bonus) taped out in **Sky130A** via LibreLane 3.0.14 (CUFE CMPG307).

## Highlights

- **1080p 3D Architecture Walkthrough Film** with interactive chapter jump strip (`01 GPU Teardown` → `06 Sky130A Silicon`)
- **Interactive 3D RTL Chip Assembly & Execution Game** — snap all 7 Verilog subsystems (`input_aligner.v` → `output_packer.v`) onto the Sky130A QFN die, overlay real placed DEF cells, then power on the chip and compute live bit-exact 2D convolution output
- **Cycle-Accurate Silicon Lab** — Base 8×8 Snaked WS Simulator (`split_mode`, `mid_mode`, `multi_blk`, live backpressure stalls), Bonus 4-SRAM Ping-Pong Simulator, and interactive 2D Convolution Sandbox
- **Real Routed Sky130A Physical Layouts** — interactive Metal-Route ↔ Placement-Density peel slider and full-resolution channel close-up gallery
- **Animated Silicon Trace Background** + minimal snowflake (`❄`) winter theme toggle

## Deploy

- **GitHub Pages:** Preconfigured via `.github/workflows/pages.yml` (`git push -u origin main`, enable *Settings → Pages → GitHub Actions*).
- **Vercel:** Preconfigured via `vercel.json` (zero build step, root directory `.`).
