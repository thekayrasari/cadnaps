# CADNAPS — Neural Airfoil Synthesizer & LBM Wind Tunnel

Unified aerospace workspace combining:
- **NAPS**: In-browser TensorFlow.js inverse airfoil designer (`1 -> 32 -> 32 -> 2` MLP trained on Thin Airfoil Theory at α = 4°) + watertight Selig `.dat` export.
- **CADES**: Real-time D2Q9 Lattice Boltzmann Method (LBM) CFD wind tunnel with Smagorinsky subgrid turbulence, pressure/velocity/vorticity fields, streamlines, particle ink injection, and live `C_l` / `C_p` telemetry.

The original `cades/` and `naps/` repositories are left untouched alongside the unified app.

## What's Integrated
- **Live Synthesizer → CFD coupling**: Adjusting target `C_l` (AI mode), camber/position (Manual mode), thickness, or presets (`0012`, `2412`, `4415`, `6412`) immediately updates the exact NACA 4-digit solid mask (via bounding-box ray casting), vector airfoil overlay, and surface normal integration in the wind tunnel.
- **Closed-loop telemetry**: Compares **Simulated C_l (LBM)** side-by-side with **Theory C_l (Thin Airfoil Theory)**, with a one-click `Sync AoA → 4°` button.
- **Watertight geometry**: Shared `-0.1036x⁴` closed trailing-edge polynomial used consistently for visualization, `.dat` export, and CFD meshing.
- **Zero-build ready**: Uses native ES modules and a vendored TensorFlow.js ES bundle (`vendor/tf.fesm.min.js`).

## Running Locally

### Option 1: Any static HTTP server (no Node required)
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000`.

### Option 2: Vite dev/build (if Node.js is installed)
```bash
npm install
npm run dev
```

## Controls
- **AI / Manual toggle**: Switch between inverse neural synthesis (`Cl → m, p`) and direct NACA 4-digit editing (`m, p, t`).
- **Drag on wind tunnel canvas**: Inject tracer ink particles.
- **Spacebar**: Play / pause simulation.
- **Export .DAT**: Downloads the active airfoil in closed Selig `.dat` format.
# cadnaps
