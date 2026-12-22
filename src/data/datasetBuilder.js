// ============================================================
// DATASET BUILDER — Thin Airfoil Theory Training Space
// ============================================================

import { computeTheoreticalCl } from '../math/aerodynamics.js';

/**
 * Generates a deduplicated, min-max normalized training dataset mapping
 * theoretical Cl at the design angle of attack to NACA camber parameters (m, p).
 *
 * @param {number} sampleCount - Approximate grid sample count
 * @param {number} designAlphaDeg - Reference design angle of attack (degrees)
 */
export function generateTrainingData(sampleCount = 1000, designAlphaDeg = 4) {
  const data = [];
  const steps = Math.ceil(Math.sqrt(sampleCount));

  for (let i = 0; i < steps; i++) {
    const m = (i / (steps - 1 || 1)) * 0.06;
    for (let j = 0; j < steps; j++) {
      const p = 0.2 + (j / (steps - 1 || 1)) * 0.4;
      const cl = computeTheoreticalCl(m, p, designAlphaDeg);
      data.push({ inputCl: cl, m, p });
    }
  }

  // Deduplicate symmetric m=0 cases where different p yield identical Cl
  const seen = new Map();
  const deduped = [];
  for (const d of data) {
    const key = d.inputCl.toFixed(8);
    if (!seen.has(key)) {
      seen.set(key, true);
      deduped.push(d);
    }
  }

  const maxCl = Math.max(...deduped.map((d) => d.inputCl));
  const minCl = Math.min(...deduped.map((d) => d.inputCl));
  const span = Math.max(1e-6, maxCl - minCl);

  const inputs = deduped.map((d) => (d.inputCl - minCl) / span);
  const outputs = deduped.map((d) => [d.m / 0.06, (d.p - 0.2) / 0.4]);

  return { inputs, outputs, raw: deduped, minCl, maxCl, designAlphaDeg };
}
