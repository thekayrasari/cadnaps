// ============================================================
// AIRFOIL VIEW — High-DPI NAPS Section Geometry Canvas
// ============================================================

export class AirfoilView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.theme = 'light';
    this.lastCoords = null;
    this.lastMeta = null;
    this.resize();
  }

  setTheme(theme) {
    this.theme = theme;
    if (this.lastCoords) {
      this.draw(this.lastCoords, this.lastMeta);
    }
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
    if (this.lastCoords) {
      this.draw(this.lastCoords, this.lastMeta);
    }
  }

  draw(coords, meta = {}) {
    this.lastCoords = coords;
    this.lastMeta = meta;
    if (!coords || !coords.upper.length || this.width === 0 || this.height === 0) return;

    const ctx = this.ctx;
    const isLight = this.theme === 'light';

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = isLight ? '#fafcfd' : '#0b0f19';
    ctx.fillRect(0, 0, this.width, this.height);

    const padX = 28;
    const scale = this.width - padX * 2;
    const xOffset = padX;
    const yOffset = this.height * 0.56;

    // Grid lines
    ctx.strokeStyle = isLight ? 'rgba(83, 107, 120, 0.12)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= 1.001; x += 0.1) {
      const px = xOffset + x * scale;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, this.height);
    }
    for (let y = -0.3; y <= 0.301; y += 0.1) {
      const py = yOffset - y * scale;
      ctx.moveTo(0, py);
      ctx.lineTo(this.width, py);
    }
    ctx.stroke();

    // Chord line
    ctx.beginPath();
    ctx.strokeStyle = isLight ? 'rgba(83, 107, 120, 0.45)' : 'rgba(206, 229, 242, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.moveTo(xOffset, yOffset);
    ctx.lineTo(xOffset + scale, yOffset);
    ctx.stroke();
    ctx.setLineDash([]);

    // Airfoil closed path
    ctx.beginPath();
    ctx.moveTo(xOffset + coords.upper[0].x * scale, yOffset - coords.upper[0].y * scale);
    for (let i = 1; i < coords.upper.length; i++) {
      ctx.lineTo(xOffset + coords.upper[i].x * scale, yOffset - coords.upper[i].y * scale);
    }
    for (let i = coords.lower.length - 2; i >= 0; i--) {
      ctx.lineTo(xOffset + coords.lower[i].x * scale, yOffset - coords.lower[i].y * scale);
    }
    ctx.closePath();

    ctx.fillStyle = isLight ? 'rgba(83, 107, 120, 0.25)' : 'rgba(206, 229, 242, 0.2)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isLight ? '#2f3e46' : '#cee5f2';
    ctx.stroke();

    // Mean camber line
    if (coords.camber && coords.camber.length > 1) {
      ctx.beginPath();
      ctx.moveTo(xOffset + coords.camber[0].x * scale, yOffset - coords.camber[0].y * scale);
      for (let i = 1; i < coords.camber.length; i++) {
        ctx.lineTo(xOffset + coords.camber[i].x * scale, yOffset - coords.camber[i].y * scale);
      }
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Quarter-chord pivot marker
    const qx = xOffset + 0.25 * scale;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(qx, yOffset, 3, 0, Math.PI * 2);
    ctx.fill();

    // Tiny labels
    ctx.font = '10px "Roboto Mono", monospace';
    ctx.fillStyle = isLight ? '#536b78' : '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('LE', xOffset, yOffset + 14);
    ctx.textAlign = 'right';
    ctx.fillText('TE', xOffset + scale, yOffset + 14);
    if (meta.name) {
      ctx.textAlign = 'left';
      ctx.fillStyle = isLight ? '#2f3037' : '#cee5f2';
      ctx.fillText(`${meta.name}  (c/4 pivot)`, 8, 15);
    }
  }
}
