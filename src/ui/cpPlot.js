// ============================================================
// CP PLOT — Chordwise Pressure Coefficient (-Cp vs x/c)
// ============================================================

export class CpPlot {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.resize();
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

  render(cpTop, cpBottom) {
    if (this.width === 0 || this.height === 0) return;
    const ctx = this.ctx;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.width, this.height);

    const marginL = 42;
    const marginR = 12;
    const marginT = 16;
    const marginB = 24;
    const graphW = this.width - marginL - marginR;
    const graphH = this.height - marginT - marginB;

    const minCpY = -1.5;
    const maxCpY = 3.0;
    const getScreenY = (cpVal) => {
      const clamped = Math.max(-maxCpY, Math.min(-minCpY, cpVal));
      const valNeg = -clamped;
      const t = (valNeg - minCpY) / (maxCpY - minCpY);
      return marginT + graphH * (1 - t);
    };

    // Grid ticks
    const ticks = [-1.0, 0.0, 1.0, 2.0];
    ctx.font = '9px "Roboto Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (const tick of ticks) {
      const yTick = getScreenY(tick);
      if (yTick >= marginT && yTick <= marginT + graphH) {
        ctx.strokeStyle = tick === 0 ? '#cbd5e1' : '#f1f5f9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(marginL, yTick);
        ctx.lineTo(marginL + graphW, yTick);
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.fillText(tick.toFixed(1), marginL - 6, yTick);
      }
    }

    // Frame
    ctx.strokeStyle = '#536b78';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(marginL, marginT, graphW, graphH);

    // Axis labels
    ctx.fillStyle = '#536b78';
    ctx.font = '9px "Roboto Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LE (0%)', marginL, this.height - 9);
    ctx.textAlign = 'right';
    ctx.fillText('TE (100%)', marginL + graphW, this.height - 9);

    ctx.save();
    ctx.translate(11, marginT + graphH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('-Cp (Suction ↑)', 0, 0);
    ctx.restore();

    // Curves
    const drawCurve = (pts, color) => {
      if (!pts || pts.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginL + pts[0].x * graphW, getScreenY(pts[0].y));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(marginL + pts[i].x * graphW, getScreenY(pts[i].y));
      }
      ctx.stroke();
    };

    drawCurve(cpTop, '#536b78');
    drawCurve(cpBottom, '#ef4444');

    // Legend
    ctx.textAlign = 'left';
    ctx.font = '9px "Roboto Mono", monospace';
    ctx.fillStyle = '#536b78';
    ctx.fillRect(marginL + 10, marginT + 8, 9, 5);
    ctx.fillStyle = '#475569';
    ctx.fillText('Upper', marginL + 23, marginT + 11);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(marginL + 64, marginT + 8, 9, 5);
    ctx.fillStyle = '#475569';
    ctx.fillText('Lower', marginL + 77, marginT + 11);
  }
}
