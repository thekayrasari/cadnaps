// ============================================================
// COLORMAP — Precomputed 32-bit ABGR LUTs for LBM Fields
// ============================================================

function rgbTo32(r, g, b, a = 255) {
  return (a << 24) | (b << 16) | (g << 8) | r;
}

/**
 * Generates velocity, pressure, and vorticity 256-entry lookup tables
 * for the requested canvas theme ('light' | 'dark').
 */
export function buildColorLUTs(theme = 'light') {
  const velocityLUT = new Uint32Array(256);
  const pressureLUT = new Uint32Array(256);
  const vorticityLUT = new Uint32Array(256);

  for (let i = 0; i < 256; i++) {
    const t = i / 255;

    // 1. Velocity magnitude
    if (theme === 'light') {
      const r = Math.round(240 - 200 * t);
      const g = Math.round(245 - 140 * t);
      const b = Math.round(250 - 50 * t);
      velocityLUT[i] = rgbTo32(r, g, b);
    } else {
      let r = 0;
      let g = 0;
      let b = 0;
      if (t < 0.25) {
        b = Math.round(t * 4 * 255);
      } else if (t < 0.5) {
        g = Math.round((t - 0.25) * 4 * 255);
        b = 255;
      } else if (t < 0.75) {
        r = Math.round((t - 0.5) * 4 * 255);
        g = 255;
        b = Math.round((0.75 - t) * 4 * 255);
      } else {
        r = 255;
        g = Math.round((1.0 - t) * 4 * 255);
      }
      velocityLUT[i] = rgbTo32(r, g, b);
    }

    // 2. Pressure (diverging around p_inf)
    if (theme === 'light') {
      if (t < 0.5) {
        const nt = t * 2;
        pressureLUT[i] = rgbTo32(
          Math.round(30 + 215 * nt),
          Math.round(58 + 187 * nt),
          Math.round(138 + 112 * nt)
        );
      } else {
        const nt = (t - 0.5) * 2;
        pressureLUT[i] = rgbTo32(
          Math.round(245 + 10 * nt),
          Math.round(245 - 200 * nt),
          Math.round(250 - 210 * nt)
        );
      }
    } else {
      if (t < 0.5) {
        const nt = t * 2;
        pressureLUT[i] = rgbTo32(
          Math.round(30 * (1 - nt)),
          Math.round(58 * (1 - nt)),
          Math.round(255 - 230 * nt)
        );
      } else {
        const nt = (t - 0.5) * 2;
        pressureLUT[i] = rgbTo32(
          Math.round(25 + 230 * nt),
          10,
          Math.round(25 * (1 - nt))
        );
      }
    }

    // 3. Vorticity (diverging curl)
    if (theme === 'light') {
      if (t < 0.5) {
        const nt = t * 2;
        vorticityLUT[i] = rgbTo32(
          Math.round(2 + 240 * nt),
          Math.round(132 + 113 * nt),
          Math.round(199 + 51 * nt)
        );
      } else {
        const nt = (t - 0.5) * 2;
        vorticityLUT[i] = rgbTo32(
          Math.round(242 + 13 * nt),
          Math.round(245 - 188 * nt),
          Math.round(250 - 220 * nt)
        );
      }
    } else {
      if (t < 0.5) {
        const nt = t * 2;
        vorticityLUT[i] = rgbTo32(0, Math.round(130 * nt), Math.round(100 + 155 * nt));
      } else {
        const nt = (t - 0.5) * 2;
        vorticityLUT[i] = rgbTo32(Math.round(100 + 155 * nt), Math.round(130 * (1 - nt)), 0);
      }
    }
  }

  return { velocityLUT, pressureLUT, vorticityLUT };
}
