// ============================================================
// EXPORTER — Watertight Selig (.dat) Coordinate Writer
// ============================================================

/**
 * Exports airfoil coordinates to standard Selig (.dat) format and downloads the file.
 *
 * @param {string} airfoilName - Designation (e.g., "NACA 2412")
 * @param {{upper: Array<{x: number, y: number}>, lower: Array<{x: number, y: number}>}} coordinates
 */
export function exportToDat(airfoilName, coordinates) {
  if (!coordinates || !coordinates.upper || !coordinates.lower) {
    console.error('Invalid coordinates provided for export.');
    return;
  }

  let content = `${airfoilName}\n`;

  // Upper surface: Trailing Edge -> Leading Edge
  for (let i = coordinates.upper.length - 1; i >= 0; i--) {
    const pt = coordinates.upper[i];
    content += ` ${pt.x.toFixed(6).padStart(9, ' ')}  ${pt.y.toFixed(6).padStart(9, ' ')}\n`;
  }

  // Lower surface: Leading Edge (skip duplicate) -> Trailing Edge
  for (let i = 1; i < coordinates.lower.length; i++) {
    const pt = coordinates.lower[i];
    content += ` ${pt.x.toFixed(6).padStart(9, ' ')}  ${pt.y.toFixed(6).padStart(9, ' ')}\n`;
  }

  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${airfoilName.replace(/\s+/g, '_')}.dat`;
  document.body.appendChild(a);
  a.click();

  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
