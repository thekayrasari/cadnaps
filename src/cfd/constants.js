// ============================================================
// CFD CONSTANTS — Grid, Airfoil Pivot & Particle Limits
// ============================================================

export const GRID_NX = 150;
export const GRID_NY = 75;
export const NUM_CELLS = GRID_NX * GRID_NY;

export const AIRFOIL_CHORD = 40;
// Quarter-chord pivot keeps the airfoil centered across [-20°, +20°] AoA
// with 38 cells upstream and 72 cells downstream for wake development.
export const PIVOT_X = 48;
export const PIVOT_Y = Math.floor(GRID_NY / 2);

export const MAX_PARTICLES_LIMIT = 2500;
export const DESIGN_ALPHA_DEG = 4;
