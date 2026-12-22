// ============================================================
// LOSS CHART — Live Surrogate Training MSE Curve
// ============================================================

export class LossChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.history = [];
    this.maxLoss = 0;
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
    this.draw();
  }

  addPoint(loss) {
    this.history.push(loss);
    if (loss > this.maxLoss) {
      this.maxLoss = loss;
    }
    this.draw();
  }

  reset() {
    this.history = [];
    this.maxLoss = 0;
    this.draw();
  }

  draw() {
    if (this.width === 0 || this.height === 0) return;
    const ctx = this.ctx;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.width, this.height);

    const padL = 8;
    const padR = 8;
    const padT = 8;
    const padB = 8;
    const graphW = this.width - padL - padR;
    const graphH = this.height - padT - padB;

    // Subtle baseline grid
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 2; i++) {
      const y = padT + (i / 2) * graphH;
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + graphW, y);
    }
    ctx.stroke();

    if (this.history.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "Roboto Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Awaiting training epochs...', this.width / 2, this.height / 2);
      return;
    }

    const mLoss = this.maxLoss || 1;
    ctx.beginPath();
    this.history.forEach((loss, idx) => {
      const x = padL + (idx / Math.max(1, this.history.length - 1)) * graphW;
      const y = padT + graphH - (loss / mLoss) * graphH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Final loss readout inside top-right corner
    const last = this.history[this.history.length - 1];
    ctx.fillStyle = '#536b78';
    ctx.font = '9px "Roboto Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`MSE ${last.toFixed(5)}`, this.width - 8, 6);
  }
}
