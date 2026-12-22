// ============================================================
// PARTICLES — Tracing Particle Advection & Ink Injection
// ============================================================

import { MAX_PARTICLES_LIMIT } from './constants.js';

export class ParticleSystem {
  constructor(Nx, Ny, initialCount = 1200) {
    this.Nx = Nx;
    this.Ny = Ny;
    this.maxParticles = initialCount;
    this.px = new Float32Array(MAX_PARTICLES_LIMIT);
    this.py = new Float32Array(MAX_PARTICLES_LIMIT);
    this.life = new Float32Array(MAX_PARTICLES_LIMIT);
    this.reset();
  }

  reset() {
    for (let i = 0; i < MAX_PARTICLES_LIMIT; i++) {
      this.px[i] = Math.random() * this.Nx;
      this.py[i] = Math.random() * this.Ny;
      this.life[i] = Math.random();
    }
  }

  update(solver) {
    const { Nx, Ny, uxGrid, uyGrid, solid } = solver;
    const count = Math.min(this.maxParticles, MAX_PARTICLES_LIMIT);

    for (let p = 0; p < count; p++) {
      let x = this.px[p];
      let y = this.py[p];

      const x0 = Math.max(0, Math.min(Nx - 1, Math.floor(x)));
      const x1 = Math.min(Nx - 1, x0 + 1);
      const y0 = Math.floor(y);
      const y0p = ((y0 % Ny) + Ny) % Ny;
      const y1p = (y0p + 1) % Ny;

      const tx = x - x0;
      const ty = y - y0;

      const i00 = y0p * Nx + x0;
      const i10 = y0p * Nx + x1;
      const i01 = y1p * Nx + x0;
      const i11 = y1p * Nx + x1;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      const ux = w00 * uxGrid[i00] + w10 * uxGrid[i10] + w01 * uxGrid[i01] + w11 * uxGrid[i11];
      const uy = w00 * uyGrid[i00] + w10 * uyGrid[i10] + w01 * uyGrid[i01] + w11 * uyGrid[i11];

      x += ux;
      y += uy;

      const gx = Math.round(x);
      const gy = ((Math.round(y) % Ny) + Ny) % Ny;
      const hitObstacle = gx >= 0 && gx < Nx && solid[gy * Nx + gx] === 1;

      this.life[p] -= 0.00015 + Math.random() * 0.00015;

      if (x >= Nx - 1 || x <= 0 || y < 0 || y >= Ny || hitObstacle || this.life[p] <= 0) {
        this.px[p] = 0;
        this.py[p] = Math.random() * Ny;
        this.life[p] = 1.0;
      } else {
        this.px[p] = x;
        this.py[p] = y;
      }
    }
  }

  injectAt(lx, ly) {
    const count = Math.max(1, Math.min(this.maxParticles, MAX_PARTICLES_LIMIT));
    for (let i = 0; i < 15; i++) {
      const idx = Math.floor(Math.random() * count);
      this.px[idx] = Math.max(0, Math.min(this.Nx - 1, lx + (Math.random() - 0.5) * 1.5));
      this.py[idx] = ((ly + (Math.random() - 0.5) * 1.5) % this.Ny + this.Ny) % this.Ny;
      this.life[idx] = 1.0;
    }
  }
}
