// ============================================================
// NACA 4-DIGIT AIRFOIL GEOMETRY — Shared Math Core
// ============================================================

/**
 * Generates coordinate points for a NACA 4-digit airfoil in math frame
 * (x in [0, 1] from LE to TE, +y upward).
 *
 * Uses the closed trailing-edge coefficient (-0.1036 instead of -0.1015)
 * so exported .dat coordinates and LBM obstacle masks are watertight.
 *
 * @param {number} m - Maximum camber as fraction of chord (e.g., 0.02)
 * @param {number} p - Position of maximum camber as fraction of chord (e.g., 0.4)
 * @param {number} t - Maximum thickness as fraction of chord (e.g., 0.12)
 * @param {number} numPoints - Number of cosine-spaced points per surface
 * @returns {{upper: Array<{x: number, y: number}>, lower: Array<{x: number, y: number}>, camber: Array<{x: number, y: number}>}}
 */
export function generateNACACoordinates(m, p, t, numPoints = 150) {
  const upper = [];
  const lower = [];
  const camber = [];

  for (let i = 0; i <= numPoints; i++) {
    const beta = (i / numPoints) * Math.PI;
    const x = 0.5 * (1 - Math.cos(beta));

    const yt =
      5 *
      t *
      (0.2969 * Math.sqrt(x) -
        0.126 * x -
        0.3516 * x * x +
        0.2843 * x * x * x -
        0.1036 * x * x * x * x);

    let yc = 0;
    let dycDx = 0;

    if (m > 0 && p > 0 && p < 1) {
      if (x < p) {
        yc = (m / (p * p)) * (2 * p * x - x * x);
        dycDx = ((2 * m) / (p * p)) * (p - x);
      } else {
        const oneMinusP = 1 - p;
        yc = (m / (oneMinusP * oneMinusP)) * (1 - 2 * p + 2 * p * x - x * x);
        dycDx = ((2 * m) / (oneMinusP * oneMinusP)) * (p - x);
      }
    }

    const theta = Math.atan(dycDx);
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    upper.push({ x: x - yt * sinT, y: yc + yt * cosT });
    lower.push({ x: x + yt * sinT, y: yc - yt * cosT });
    camber.push({ x, y: yc });
  }

  return { upper, lower, camber };
}

/**
 * Formats (m, p, t) into a standard NACA 4-digit designation string.
 * @param {number} m
 * @param {number} p
 * @param {number} t
 * @param {string} prefix
 * @returns {string}
 */
export function formatNacaCode(m, p, t, prefix = 'NACA') {
  const mDigit = Math.round(m * 100);
  const pDigit = mDigit === 0 ? 0 : Math.max(1, Math.min(9, Math.round(p * 10)));
  const tDigits = Math.round(t * 100)
    .toString()
    .padStart(2, '0');
  return `${prefix} ${mDigit}${pDigit}${tDigits}`;
}

/**
 * Transforms a point from airfoil math frame (x in [0, 1], +y UP)
 * to LBM lattice coordinates (freestream +x, +y DOWN), rotating
 * nose-UP for positive AoA around the quarter-chord pivot (0.25, 0).
 *
 * @param {number} xm - Normalized chord coordinate (0..1)
 * @param {number} ym - Normalized vertical coordinate (+y up)
 * @param {number} cosA - cos(aoaRad)
 * @param {number} sinA - sin(aoaRad)
 * @param {number} chord - Chord length in lattice units
 * @param {number} pivotX - Pivot x in lattice units
 * @param {number} pivotY - Pivot y in lattice units
 * @returns {{x: number, y: number}}
 */
export function airfoilToLattice(xm, ym, cosA, sinA, chord, pivotX, pivotY) {
  const rx = (xm - 0.25) * chord;
  const ry = ym * chord;
  return {
    x: pivotX + (rx * cosA + ry * sinA),
    y: pivotY + (rx * sinA - ry * cosA),
  };
}

/**
 * Builds the closed lattice-space polygon for a NACA airfoil at a given AoA.
 * @param {{upper: Array<{x: number, y: number}>, lower: Array<{x: number, y: number}>}} coords
 * @param {number} aoaDeg
 * @param {number} chord
 * @param {number} pivotX
 * @param {number} pivotY
 * @returns {Array<{x: number, y: number}>}
 */
export function buildLatticePolygon(coords, aoaDeg, chord, pivotX, pivotY) {
  const rad = (aoaDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const polygon = [];
  // Upper surface LE -> TE
  for (let i = 0; i < coords.upper.length; i++) {
    polygon.push(
      airfoilToLattice(coords.upper[i].x, coords.upper[i].y, cosA, sinA, chord, pivotX, pivotY)
    );
  }
  // Lower surface TE -> LE (skip duplicate TE and LE points)
  for (let i = coords.lower.length - 2; i > 0; i--) {
    polygon.push(
      airfoilToLattice(coords.lower[i].x, coords.lower[i].y, cosA, sinA, chord, pivotX, pivotY)
    );
  }
  return polygon;
}

/**
 * Tests whether point (px, py) lies inside polygon using ray casting.
 * @param {number} px
 * @param {number} py
 * @param {Array<{x: number, y: number}>} poly
 * @returns {boolean}
 */
function pointInPolygon(px, py, poly) {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersects =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Rasterizes the airfoil coordinates into the LBM solid obstacle Uint8Array.
 * Uses bounding-box ray casting so arbitrary camber, thickness, and AoA are exact.
 *
 * @param {Uint8Array} solid
 * @param {number} Nx
 * @param {number} Ny
 * @param {{upper: Array<{x: number, y: number}>, lower: Array<{x: number, y: number}>}} coords
 * @param {number} aoaDeg
 * @param {number} chord
 * @param {number} pivotX
 * @param {number} pivotY
 * @returns {Array<{x: number, y: number}>} The generated lattice polygon
 */
export function rasterizeSolidMask(solid, Nx, Ny, coords, aoaDeg, chord, pivotX, pivotY) {
  solid.fill(0);
  const poly = buildLatticePolygon(coords, aoaDeg, chord, pivotX, pivotY);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const pt = poly[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const x0 = Math.max(0, Math.floor(minX) - 1);
  const x1 = Math.min(Nx - 1, Math.ceil(maxX) + 1);
  const y0 = Math.max(0, Math.floor(minY) - 1);
  const y1 = Math.min(Ny - 1, Math.ceil(maxY) + 1);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (pointInPolygon(x, y, poly)) {
        solid[y * Nx + x] = 1;
      }
    }
  }

  return poly;
}

/**
 * Computes chordwise surface samples with outward unit normals in lattice space
 * for accurate pressure integration (Cl and Cp) on cambered airfoils.
 *
 * @param {{upper: Array<{x: number, y: number}>, lower: Array<{x: number, y: number}>}} coords
 * @param {number} aoaDeg
 * @param {number} chord
 * @param {number} pivotX
 * @param {number} pivotY
 * @param {number} sampleCount
 * @returns {{upper: Array<object>, lower: Array<object>}}
 */
export function buildSurfaceSamples(coords, aoaDeg, chord, pivotX, pivotY, sampleCount = 40) {
  const rad = (aoaDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const sampleSurface = (pts, isUpper) => {
    const result = [];
    const lastIdx = pts.length - 1;

    for (let s = 0; s < sampleCount; s++) {
      const f = (s / (sampleCount - 1)) * lastIdx;
      const idx = Math.min(lastIdx, Math.round(f));
      const iPrev = Math.max(0, idx - 1);
      const iNext = Math.min(lastIdx, idx + 1);

      const p = pts[idx];
      const pL = airfoilToLattice(p.x, p.y, cosA, sinA, chord, pivotX, pivotY);

      const prevL = airfoilToLattice(pts[iPrev].x, pts[iPrev].y, cosA, sinA, chord, pivotX, pivotY);
      const nextL = airfoilToLattice(pts[iNext].x, pts[iNext].y, cosA, sinA, chord, pivotX, pivotY);

      const tx = nextL.x - prevL.x;
      const ty = nextL.y - prevL.y;
      const len = Math.hypot(tx, ty) || 1;

      // In lattice frame (+x right, +y down), LE->TE tangent is (+1, 0) at AoA=0.
      // Upper outward normal points UP: (ty, -tx) -> (0, -1).
      // Lower outward normal points DOWN: (-ty, tx) -> (0, +1).
      const nx = isUpper ? ty / len : -ty / len;
      const ny = isUpper ? -tx / len : tx / len;

      // Approximate segment arc-length for this sample
      const ds = (len / Math.max(1, iNext - iPrev)) * (lastIdx / Math.max(1, sampleCount - 1));

      result.push({
        xNorm: p.x,
        x: pL.x,
        y: pL.y,
        nx,
        ny,
        ds,
      });
    }
    return result;
  };

  return {
    upper: sampleSurface(coords.upper, true),
    lower: sampleSurface(coords.lower, false),
  };
}
