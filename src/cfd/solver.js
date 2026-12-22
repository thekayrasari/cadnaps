// ============================================================
// LBM SOLVER — D2Q9 Engine with Smagorinsky SGS Turbulence
// ============================================================

import { GRID_NX, GRID_NY, NUM_CELLS, AIRFOIL_CHORD, PIVOT_X, PIVOT_Y } from './constants.js';
import { rasterizeSolidMask } from '../math/nacaGenerator.js';

export class LbmSolver {
  constructor() {
    this.Nx = GRID_NX;
    this.Ny = GRID_NY;
    this.numCells = NUM_CELLS;
    this.chord = AIRFOIL_CHORD;
    this.pivotX = PIVOT_X;
    this.pivotY = PIVOT_Y;

    this.aoa = 4;
    this.Re = 150;
    this.u0 = 0.05;
    this.viscosity = 0;
    this.tau = 0;

    // Obstacle mask & latest lattice polygon
    this.solid = new Uint8Array(this.numCells);
    this.prevSolid = new Uint8Array(this.numCells);
    this.polygon = [];
    this.airfoilCoords = null;

    // Distribution function double-buffers (9 directions × 2)
    this.f0 = new Float32Array(this.numCells);
    this.f1 = new Float32Array(this.numCells);
    this.f2 = new Float32Array(this.numCells);
    this.f3 = new Float32Array(this.numCells);
    this.f4 = new Float32Array(this.numCells);
    this.f5 = new Float32Array(this.numCells);
    this.f6 = new Float32Array(this.numCells);
    this.f7 = new Float32Array(this.numCells);
    this.f8 = new Float32Array(this.numCells);

    this.f0New = new Float32Array(this.numCells);
    this.f1New = new Float32Array(this.numCells);
    this.f2New = new Float32Array(this.numCells);
    this.f3New = new Float32Array(this.numCells);
    this.f4New = new Float32Array(this.numCells);
    this.f5New = new Float32Array(this.numCells);
    this.f6New = new Float32Array(this.numCells);
    this.f7New = new Float32Array(this.numCells);
    this.f8New = new Float32Array(this.numCells);

    // Macroscopic fields
    this.uxGrid = new Float32Array(this.numCells);
    this.uyGrid = new Float32Array(this.numCells);
    this.rhoGrid = new Float32Array(this.numCells);

    this.recalcDerived();
  }

  recalcDerived() {
    this.viscosity = (this.u0 * this.chord) / this.Re;
    this.tau = 3.0 * this.viscosity + 0.5;
  }

  setCellEquilibrium(idx, rho, ux, uy) {
    this.uxGrid[idx] = ux;
    this.uyGrid[idx] = uy;
    this.rhoGrid[idx] = rho;

    const u2 = ux * ux + uy * uy;
    const u2_15 = 1.5 * u2;
    const ux3 = 3.0 * ux;
    const uy3 = 3.0 * uy;
    const uPlus = ux + uy;
    const uMinus = -ux + uy;

    const feq0 = (4 / 9) * rho * (1 - u2_15);
    const feq1 = (1 / 9) * rho * (1 + ux3 + 4.5 * ux * ux - u2_15);
    const feq2 = (1 / 9) * rho * (1 + uy3 + 4.5 * uy * uy - u2_15);
    const feq3 = (1 / 9) * rho * (1 - ux3 + 4.5 * ux * ux - u2_15);
    const feq4 = (1 / 9) * rho * (1 - uy3 + 4.5 * uy * uy - u2_15);
    const feq5 = (1 / 36) * rho * (1 + 3 * uPlus + 4.5 * uPlus * uPlus - u2_15);
    const feq6 = (1 / 36) * rho * (1 + 3 * uMinus + 4.5 * uMinus * uMinus - u2_15);
    const feq7 = (1 / 36) * rho * (1 - 3 * uPlus + 4.5 * uPlus * uPlus - u2_15);
    const feq8 = (1 / 36) * rho * (1 - 3 * uMinus + 4.5 * uMinus * uMinus - u2_15);

    this.f0[idx] = this.f0New[idx] = feq0;
    this.f1[idx] = this.f1New[idx] = feq1;
    this.f2[idx] = this.f2New[idx] = feq2;
    this.f3[idx] = this.f3New[idx] = feq3;
    this.f4[idx] = this.f4New[idx] = feq4;
    this.f5[idx] = this.f5New[idx] = feq5;
    this.f6[idx] = this.f6New[idx] = feq6;
    this.f7[idx] = this.f7New[idx] = feq7;
    this.f8[idx] = this.f8New[idx] = feq8;
  }

  /**
   * Updates the airfoil geometry and/or AoA, rasterizing the exact solid mask.
   * Preserves existing fluid flow and cleanly initializes newly uncovered cells.
   */
  updateAirfoil(coords, aoaDeg = this.aoa) {
    this.airfoilCoords = coords;
    this.aoa = aoaDeg;
    this.prevSolid.set(this.solid);

    this.polygon = rasterizeSolidMask(
      this.solid,
      this.Nx,
      this.Ny,
      coords,
      aoaDeg,
      this.chord,
      this.pivotX,
      this.pivotY
    );

    for (let i = 0; i < this.numCells; i++) {
      if (this.solid[i]) {
        this.uxGrid[i] = 0;
        this.uyGrid[i] = 0;
        this.rhoGrid[i] = 1.0;
      } else if (this.prevSolid[i]) {
        // Cell just transitioned from solid -> fluid: initialize cleanly to equilibrium
        this.setCellEquilibrium(i, 1.0, this.u0 * 0.5, 0.0);
      }
    }
  }

  /**
   * Resets the entire domain to uniform freestream equilibrium flow.
   */
  reset() {
    this.recalcDerived();
    if (this.airfoilCoords) {
      this.polygon = rasterizeSolidMask(
        this.solid,
        this.Nx,
        this.Ny,
        this.airfoilCoords,
        this.aoa,
        this.chord,
        this.pivotX,
        this.pivotY
      );
    }

    for (let i = 0; i < this.numCells; i++) {
      const ux = this.solid[i] ? 0.0 : this.u0;
      this.setCellEquilibrium(i, 1.0, ux, 0.0);
    }
  }

  /**
   * Advances the LBM simulation by one lattice time step.
   */
  step() {
    const minRho = 0.2;
    const maxRho = 2.0;
    const maxVel = 0.25;
    const { Nx, Ny, u0, tau, solid, uxGrid, uyGrid, rhoGrid } = this;
    const { f0, f1, f2, f3, f4, f5, f6, f7, f8 } = this;
    const { f0New, f1New, f2New, f3New, f4New, f5New, f6New, f7New, f8New } = this;

    const Cs = 0.15;
    const CsSq18Sqrt2 = 18.0 * Cs * Cs * Math.SQRT2;

    for (let y = 0; y < Ny; y++) {
      const row = y * Nx;
      const yp = (y + 1) % Ny;
      const ym = (y - 1 + Ny) % Ny;
      const rowP = yp * Nx;
      const rowM = ym * Nx;

      for (let x = 0; x < Nx; x++) {
        const idx = row + x;
        if (solid[idx]) continue;

        const v0 = f0[idx];
        const v1 = f1[idx];
        const v2 = f2[idx];
        const v3 = f3[idx];
        const v4 = f4[idx];
        const v5 = f5[idx];
        const v6 = f6[idx];
        const v7 = f7[idx];
        const v8 = f8[idx];

        let rho = v0 + v1 + v2 + v3 + v4 + v5 + v6 + v7 + v8;
        if (rho < minRho) rho = minRho;
        else if (rho > maxRho) rho = maxRho;

        let ux = (v1 - v3 + v5 - v6 - v7 + v8) / rho;
        let uy = (v2 - v4 + v5 + v6 - v7 - v8) / rho;

        if (ux > maxVel) ux = maxVel;
        else if (ux < -maxVel) ux = -maxVel;
        if (uy > maxVel) uy = maxVel;
        else if (uy < -maxVel) uy = -maxVel;

        uxGrid[idx] = ux;
        uyGrid[idx] = uy;
        rhoGrid[idx] = rho;

        const u2 = ux * ux + uy * uy;
        const u2_15 = 1.5 * u2;
        const ux3 = 3.0 * ux;
        const uy3 = 3.0 * uy;
        const uPlus = ux + uy;
        const uMinus = -ux + uy;

        const feq0 = (4.0 / 9.0) * rho * (1.0 - u2_15);
        const feq1 = (1.0 / 9.0) * rho * (1.0 + ux3 + 4.5 * ux * ux - u2_15);
        const feq2 = (1.0 / 9.0) * rho * (1.0 + uy3 + 4.5 * uy * uy - u2_15);
        const feq3 = (1.0 / 9.0) * rho * (1.0 - ux3 + 4.5 * ux * ux - u2_15);
        const feq4 = (1.0 / 9.0) * rho * (1.0 - uy3 + 4.5 * uy * uy - u2_15);
        const feq5 = (1.0 / 36.0) * rho * (1.0 + 3.0 * uPlus + 4.5 * uPlus * uPlus - u2_15);
        const feq6 = (1.0 / 36.0) * rho * (1.0 + 3.0 * uMinus + 4.5 * uMinus * uMinus - u2_15);
        const feq7 = (1.0 / 36.0) * rho * (1.0 - 3.0 * uPlus + 4.5 * uPlus * uPlus - u2_15);
        const feq8 = (1.0 / 36.0) * rho * (1.0 - 3.0 * uMinus + 4.5 * uMinus * uMinus - u2_15);

        // Smagorinsky SGS non-equilibrium strain tensor
        const q1 = v1 - feq1;
        const q2 = v2 - feq2;
        const q3 = v3 - feq3;
        const q4 = v4 - feq4;
        const q5 = v5 - feq5;
        const q6 = v6 - feq6;
        const q7 = v7 - feq7;
        const q8 = v8 - feq8;

        const Qxx = q1 + q3 + q5 + q6 + q7 + q8;
        const Qyy = q2 + q4 + q5 + q6 + q7 + q8;
        const Qxy = q5 - q6 + q7 - q8;
        const Qnorm = Math.sqrt(Qxx * Qxx + Qyy * Qyy + 2.0 * Qxy * Qxy);

        const tauLocal = tau + 0.5 * (Math.sqrt(tau * tau + (CsSq18Sqrt2 * Qnorm) / rho) - tau);
        const omega = 1.0 / tauLocal;

        const s0 = v0 + omega * (feq0 - v0);
        const s1 = v1 + omega * (feq1 - v1);
        const s2 = v2 + omega * (feq2 - v2);
        const s3 = v3 + omega * (feq3 - v3);
        const s4 = v4 + omega * (feq4 - v4);
        const s5 = v5 + omega * (feq5 - v5);
        const s6 = v6 + omega * (feq6 - v6);
        const s7 = v7 + omega * (feq7 - v7);
        const s8 = v8 + omega * (feq8 - v8);

        // Streaming + bounce-back
        f0New[idx] = s0;

        if (x + 1 < Nx) {
          const nIdx = row + x + 1;
          if (solid[nIdx]) f3New[idx] = s1;
          else f1New[nIdx] = s1;
        }

        {
          const nIdx = rowP + x;
          if (solid[nIdx]) f4New[idx] = s2;
          else f2New[nIdx] = s2;
        }

        if (x - 1 >= 0) {
          const nIdx = row + x - 1;
          if (solid[nIdx]) f1New[idx] = s3;
          else f3New[nIdx] = s3;
        }

        {
          const nIdx = rowM + x;
          if (solid[nIdx]) f2New[idx] = s4;
          else f4New[nIdx] = s4;
        }

        if (x + 1 < Nx) {
          const nIdx = rowP + x + 1;
          if (solid[nIdx]) f7New[idx] = s5;
          else f5New[nIdx] = s5;
        }

        if (x - 1 >= 0) {
          const nIdx = rowP + x - 1;
          if (solid[nIdx]) f8New[idx] = s6;
          else f6New[nIdx] = s6;
        }

        if (x - 1 >= 0) {
          const nIdx = rowM + x - 1;
          if (solid[nIdx]) f5New[idx] = s7;
          else f7New[nIdx] = s7;
        }

        if (x + 1 < Nx) {
          const nIdx = rowM + x + 1;
          if (solid[nIdx]) f6New[idx] = s8;
          else f8New[nIdx] = s8;
        }
      }
    }

    // Zou-He velocity inlet (x = 0)
    for (let y = 0; y < Ny; y++) {
      const idx = y * Nx;
      const v0 = f0New[idx];
      const v2 = f2New[idx];
      const v4 = f4New[idx];
      const v3 = f3New[idx];
      const v6 = f6New[idx];
      const v7 = f7New[idx];

      let rho = (v0 + v2 + v4 + 2.0 * (v3 + v6 + v7)) / (1.0 - u0);
      if (rho < minRho) rho = minRho;
      else if (rho > maxRho) rho = maxRho;

      f1New[idx] = v3 + (2.0 / 3.0) * rho * u0;
      f5New[idx] = v7 - 0.5 * (v2 - v4) + (1.0 / 6.0) * rho * u0;
      f8New[idx] = v6 + 0.5 * (v2 - v4) + (1.0 / 6.0) * rho * u0;
    }

    // Zero-gradient extrapolation outlet (x = Nx - 1)
    for (let y = 0; y < Ny; y++) {
      const idx = y * Nx + (Nx - 1);
      const nb = idx - 1;
      f0New[idx] = f0New[nb];
      f1New[idx] = f1New[nb];
      f2New[idx] = f2New[nb];
      f3New[idx] = f3New[nb];
      f4New[idx] = f4New[nb];
      f5New[idx] = f5New[nb];
      f6New[idx] = f6New[nb];
      f7New[idx] = f7New[nb];
      f8New[idx] = f8New[nb];
    }

    // Swap double buffers
    this.f0 = f0New; this.f0New = f0;
    this.f1 = f1New; this.f1New = f1;
    this.f2 = f2New; this.f2New = f2;
    this.f3 = f3New; this.f3New = f3;
    this.f4 = f4New; this.f4New = f4;
    this.f5 = f5New; this.f5New = f5;
    this.f6 = f6New; this.f6New = f6;
    this.f7 = f7New; this.f7New = f7;
    this.f8 = f8New; this.f8New = f8;

    // Auto-recover from numerical divergence
    if (Number.isNaN(this.f0[0])) {
      console.warn('Numerical divergence detected — resetting LBM solver.');
      this.reset();
    }
  }

  computeVorticity(x, y) {
    const { Nx, Ny, uxGrid, uyGrid } = this;
    const xp = x + 1 >= Nx ? Nx - 1 : x + 1;
    const xm = x - 1 < 0 ? 0 : x - 1;
    const yp = (y + 1) % Ny;
    const ym = (y - 1 + Ny) % Ny;

    const uyX = (uyGrid[y * Nx + xp] - uyGrid[y * Nx + xm]) * 0.5;
    const uxY = (uxGrid[yp * Nx + x] - uxGrid[ym * Nx + x]) * 0.5;
    return uyX - uxY;
  }
}
