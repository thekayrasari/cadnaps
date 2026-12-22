// ============================================================
// WIND TUNNEL RENDERER — Field Heatmap, Overlays & Cambered Airfoil
// ============================================================

import { buildColorLUTs } from './colormap.js';
import { airfoilToLattice } from '../math/nacaGenerator.js';

export class WindTunnelRenderer {
  constructor(canvas, Nx, Ny) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.Nx = Nx;
    this.Ny = Ny;
    this.width = 0;
    this.height = 0;

    this.bgFieldType = 'velocity';
    this.overlayType = 'particles';
    this.theme = 'light';
    this.luts = buildColorLUTs(this.theme);

    // Offscreen LBM pixel buffer
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = Nx;
    this.offscreen.height = Ny;
    this.offCtx = this.offscreen.getContext('2d');
    this.offImg = this.offCtx.createImageData(Nx, Ny);
    this.offBuf = new ArrayBuffer(Nx * Ny * 4);
    this.offBuf8 = new Uint8ClampedArray(this.offBuf);
    this.offBuf32 = new Uint32Array(this.offBuf);

    this.resize();
  }

  setTheme(theme) {
    this.theme = theme;
    this.luts = buildColorLUTs(theme);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(solver, particles) {
    if (this.width === 0 || this.height === 0) return;
    this.renderField(solver);
    this.renderOverlay(solver, particles);
  }

  renderField(solver) {
    const { Nx, Ny, numCells, solid, uxGrid, uyGrid, rhoGrid } = solver;
    const { velocityLUT, pressureLUT, vorticityLUT } = this.luts;
    const buf32 = this.offBuf32;

    if (this.bgFieldType === 'none') {
      buf32.fill(this.theme === 'light' ? 0xfffcfafa : 0xff0b0f19);
    } else {
      const solidHex = this.theme === 'light' ? 0xff786b53 : 0xff332f2a;
      for (let i = 0; i < numCells; i++) {
        if (solid[i]) {
          buf32[i] = solidHex;
          continue;
        }

        if (this.bgFieldType === 'velocity') {
          const speed = Math.hypot(uxGrid[i], uyGrid[i]);
          const val = Math.min(255, Math.round((speed / 0.12) * 255));
          buf32[i] = velocityLUT[val];
        } else if (this.bgFieldType === 'pressure') {
          const val = Math.min(255, Math.max(0, Math.round(((rhoGrid[i] - 0.93) / 0.14) * 255)));
          buf32[i] = pressureLUT[val];
        } else if (this.bgFieldType === 'vorticity') {
          const x = i % Nx;
          const y = (i / Nx) | 0;
          const vort = solver.computeVorticity(x, y);
          const val = Math.min(255, Math.max(0, Math.round(((vort + 0.05) / 0.1) * 255)));
          buf32[i] = vorticityLUT[val];
        }
      }
    }

    this.offImg.data.set(this.offBuf8);
    this.offCtx.putImageData(this.offImg, 0, 0);

    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(this.offscreen, 0, 0, this.width, this.height);
  }

  renderOverlay(solver, particles) {
    const ctx = this.ctx;
    const { Nx, Ny, uxGrid, uyGrid, solid, polygon, airfoilCoords, aoa, chord, pivotX, pivotY } = solver;
    const scaleX = this.width / Nx;
    const scaleY = this.height / Ny;

    // 1. Streamlines
    if (this.overlayType === 'streamlines') {
      ctx.lineWidth = 1.2;
      ctx.strokeStyle =
        this.theme === 'light' ? 'rgba(83, 107, 120, 0.45)' : 'rgba(110, 231, 183, 0.55)';

      const numStreamlines = 22;
      const dt = 0.8;

      for (let s = 0; s < numStreamlines; s++) {
        let px = 0;
        let py = (s + 0.5) * (Ny / numStreamlines);

        ctx.beginPath();
        ctx.moveTo(px * scaleX, py * scaleY);

        for (let step = 0; step < 260; step++) {
          const x0 = Math.max(0, Math.min(Nx - 2, Math.floor(px)));
          const y0 = Math.floor(py);
          const y0p = ((y0 % Ny) + Ny) % Ny;
          const y1p = (y0p + 1) % Ny;
          const tx = px - x0;
          const ty = py - y0;

          const i00 = y0p * Nx + x0;
          const i10 = y0p * Nx + (x0 + 1);
          const i01 = y1p * Nx + x0;
          const i11 = y1p * Nx + (x0 + 1);

          const ux =
            (1 - tx) * (1 - ty) * uxGrid[i00] +
            tx * (1 - ty) * uxGrid[i10] +
            (1 - tx) * ty * uxGrid[i01] +
            tx * ty * uxGrid[i11];
          const uy =
            (1 - tx) * (1 - ty) * uyGrid[i00] +
            tx * (1 - ty) * uyGrid[i10] +
            (1 - tx) * ty * uyGrid[i01] +
            tx * ty * uyGrid[i11];

          px += ux * dt;
          py += uy * dt;

          if (px < 0 || px >= Nx || py < 0 || py >= Ny) break;
          const gx = Math.round(px);
          const gy = ((Math.round(py) % Ny) + Ny) % Ny;
          if (solid[gy * Nx + gx]) break;

          ctx.lineTo(px * scaleX, py * scaleY);
        }
        ctx.stroke();
      }
    }

    // 2. Tracing particles
    else if (this.overlayType === 'particles' && particles) {
      ctx.fillStyle =
        this.theme === 'light' ? 'rgba(83, 107, 120, 0.8)' : 'rgba(6, 182, 212, 0.85)';
      const count = particles.maxParticles;
      for (let p = 0; p < count; p++) {
        ctx.fillRect(particles.px[p] * scaleX - 1, particles.py[p] * scaleY - 1, 2.4, 2.4);
      }
    }

    // 3. Exact cambered vector airfoil polygon
    if (polygon && polygon.length > 2) {
      ctx.beginPath();
      ctx.moveTo(polygon[0].x * scaleX, polygon[0].y * scaleY);
      for (let i = 1; i < polygon.length; i++) {
        ctx.lineTo(polygon[i].x * scaleX, polygon[i].y * scaleY);
      }
      ctx.closePath();

      ctx.fillStyle = '#536b78';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = this.theme === 'light' ? '#111827' : '#ffffff';
      ctx.stroke();
    }

    // 4. Subtle camber line overlay inside the airfoil
    if (airfoilCoords && airfoilCoords.camber && airfoilCoords.camber.length > 1) {
      const rad = (aoa * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);

      ctx.beginPath();
      for (let i = 0; i < airfoilCoords.camber.length; i += 3) {
        const pt = airfoilToLattice(
          airfoilCoords.camber[i].x,
          airfoilCoords.camber[i].y,
          cosA,
          sinA,
          chord,
          pivotX,
          pivotY
        );
        if (i === 0) ctx.moveTo(pt.x * scaleX, pt.y * scaleY);
        else ctx.lineTo(pt.x * scaleX, pt.y * scaleY);
      }
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(206, 229, 242, 0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
