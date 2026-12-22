// ============================================================
// AERODYNAMICS — Thin Airfoil Theory & LBM Surface Integration
// ============================================================

/**
 * Evaluates the zero-lift angle of attack (alpha_L0, radians) for a NACA 4-digit
 * camber profile using Thin Airfoil Theory numerical integration (trapezoidal rule).
 *
 * @param {number} m - Maximum camber (fraction of chord)
 * @param {number} p - Position of maximum camber (fraction of chord)
 * @returns {number} alpha_L0 in radians
 */
export function calculateAlphaL0(m, p) {
  if (m <= 0 || p <= 0 || p >= 1) return 0;

  const numSteps = 100;
  let integral = 0;
  const dTheta = Math.PI / numSteps;

  for (let i = 0; i <= numSteps; i++) {
    const weight = i === 0 || i === numSteps ? 0.5 : 1.0;
    const theta = (i / numSteps) * Math.PI;
    const x = 0.5 * (1 - Math.cos(theta));

    let dycDx = 0;
    if (x < p) {
      dycDx = ((2 * m) / (p * p)) * (p - x);
    } else {
      const oneMinusP = 1 - p;
      dycDx = ((2 * m) / (oneMinusP * oneMinusP)) * (p - x);
    }

    integral += weight * dycDx * (1 + Math.cos(theta)) * dTheta;
  }

  return -(1 / Math.PI) * integral;
}

/**
 * Computes the theoretical Thin Airfoil Theory lift coefficient (Cl)
 * for a given camber profile and angle of attack.
 *
 * @param {number} m - Maximum camber (fraction of chord)
 * @param {number} p - Position of maximum camber (fraction of chord)
 * @param {number} alphaDeg - Angle of attack in degrees
 * @returns {number} Theoretical Cl
 */
export function computeTheoreticalCl(m, p, alphaDeg = 4) {
  const alphaRad = (alphaDeg * Math.PI) / 180;
  const alphaL0 = calculateAlphaL0(m, p);
  return 2 * Math.PI * (alphaRad - alphaL0);
}

/**
 * Samples the fluid pressure right outside an obstacle surface point,
 * stepping along the outward normal until a fluid cell is found.
 */
function sampleSurfacePressure(sample, rhoGrid, solid, Nx, Ny, pInf) {
  const offsets = [1.5, 2.2, 3.0];
  for (let k = 0; k < offsets.length; k++) {
    const off = offsets[k];
    const gx = Math.round(sample.x + sample.nx * off);
    const gy = ((Math.round(sample.y + sample.ny * off) % Ny) + Ny) % Ny;
    if (gx >= 0 && gx < Nx) {
      const idx = gy * Nx + gx;
      if (!solid[idx]) {
        return rhoGrid[idx] / 3.0;
      }
    }
  }
  return pInf;
}

/**
 * Integrates surface pressure along upper and lower cambered surfaces
 * to compute lift coefficient (Cl) and chordwise pressure coefficient (Cp).
 *
 * @param {object} solver - LBM solver instance
 * @param {{upper: Array<object>, lower: Array<object>}} samples - Surface samples from buildSurfaceSamples
 * @param {number} u0 - Freestream inlet velocity
 * @param {number} chord - Chord length in lattice units
 * @param {number} aoaDeg - Angle of attack in degrees
 * @returns {{cl: number, cpTop: Array<{x: number, y: number}>, cpBottom: Array<{x: number, y: number}>, isStalling: boolean}}
 */
export function computeLbmAerodynamics(solver, samples, u0, chord, aoaDeg) {
  const pInf = 1.0 / 3.0;
  const qInf = 0.5 * 1.0 * u0 * u0;
  const dynamicForce = qInf * chord;
  const { Nx, Ny, rhoGrid, solid } = solver;

  let fy = 0;
  const cpTop = [];
  const cpBottom = [];

  for (let i = 0; i < samples.upper.length; i++) {
    const su = samples.upper[i];
    const pTop = sampleSurfacePressure(su, rhoGrid, solid, Nx, Ny, pInf);
    // In lattice frame (+y down), upward pressure force is p * ny * ds
    fy += pTop * su.ny * su.ds;
    cpTop.push({
      x: su.xNorm,
      y: qInf > 1e-6 ? (pTop - pInf) / qInf : 0,
    });
  }

  for (let i = 0; i < samples.lower.length; i++) {
    const sl = samples.lower[i];
    const pBot = sampleSurfacePressure(sl, rhoGrid, solid, Nx, Ny, pInf);
    fy += pBot * sl.ny * sl.ds;
    cpBottom.push({
      x: sl.xNorm,
      y: qInf > 1e-6 ? (pBot - pInf) / qInf : 0,
    });
  }

  const cl = dynamicForce > 1e-6 ? fy / dynamicForce : 0;
  const isStalling = Math.abs(aoaDeg) >= 12;

  return { cl, cpTop, cpBottom, isStalling };
}
