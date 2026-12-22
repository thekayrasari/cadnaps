// ============================================================
// CADNAPS — Unified Synthesizer (NAPS) & LBM CFD (CADES) App
// ============================================================

import {
  generateNACACoordinates,
  formatNacaCode,
  buildSurfaceSamples,
} from './math/nacaGenerator.js';
import { computeTheoreticalCl, computeLbmAerodynamics } from './math/aerodynamics.js';
import { generateTrainingData } from './data/datasetBuilder.js';
import { AirfoilSurrogateModel } from './ai/surrogateModel.js';
import { exportToDat } from './data/exporter.js';
import {
  GRID_NX,
  GRID_NY,
  AIRFOIL_CHORD,
  PIVOT_X,
  PIVOT_Y,
  DESIGN_ALPHA_DEG,
} from './cfd/constants.js';
import { LbmSolver } from './cfd/solver.js';
import { ParticleSystem } from './cfd/particles.js';
import { WindTunnelRenderer } from './cfd/windTunnelRenderer.js';
import { AirfoilView } from './ui/airfoilView.js';
import { CpPlot } from './ui/cpPlot.js';
import { LossChart } from './ui/lossChart.js';

const el = {};

const state = {
  mode: 'ai', // 'ai' | 'manual'
  isTraining: false,
  isPaused: false,
  m: 0.02,
  p: 0.4,
  t: 0.12,
  aoa: DESIGN_ALPHA_DEG,
  name: 'NACA 2412',
  coords: null,
  surfaceSamples: null,
  model: new AirfoilSurrogateModel(),
  solver: new LbmSolver(),
  particles: new ParticleSystem(GRID_NX, GRID_NY, 1200),
  tunnelRenderer: null,
  airfoilView: null,
  cpPlot: null,
  lossChart: null,
};

function setMode(mode) {
  state.mode = mode;
  const isAi = mode === 'ai';
  el.modeAi.classList.toggle('active', isAi);
  el.modeAi.setAttribute('aria-selected', String(isAi));
  el.modeManual.classList.toggle('active', !isAi);
  el.modeManual.setAttribute('aria-selected', String(!isAi));

  el.panelAi.classList.toggle('hidden', !isAi);
  el.panelManual.classList.toggle('hidden', isAi);
  el.sectionModeBadge.textContent = isAi ? 'AI Inverse' : 'Manual 4-Digit';

  if (!isAi) {
    el.mSlider.value = state.m.toFixed(3);
    el.pSlider.value = (state.p > 0 ? state.p : 0.4).toFixed(2);
    el.mSliderVal.textContent = state.m.toFixed(3);
    el.pSliderVal.textContent = (state.p > 0 ? state.p : 0.4).toFixed(2);
  }

  refreshGeometry();
}

function updateIndicator() {
  const sign = state.aoa > 0 ? '+' : '';
  const themeTag = state.tunnelRenderer?.theme === 'dark' ? ' [DARK]' : '';
  el.tunnelIndicator.textContent = `LATTICE BOLTZMANN SOLVER${themeTag} • ${state.name} • ${sign}${state.aoa}°`;
}

function rebuildSurfaceSamples() {
  if (!state.coords) return;
  state.surfaceSamples = buildSurfaceSamples(
    state.coords,
    state.aoa,
    AIRFOIL_CHORD,
    PIVOT_X,
    PIVOT_Y,
    40
  );
}

function updateTelemetryReadout() {
  el.paramM.textContent = state.m.toFixed(4);
  el.paramP.textContent = state.p.toFixed(4);
  el.paramT.textContent = state.t.toFixed(4);
  el.nacaName.textContent = state.name;
  el.lblTatAoa.textContent = `${state.aoa > 0 ? '+' : ''}${state.aoa}°`;

  const tatCl = computeTheoreticalCl(state.m, state.p, state.aoa);
  el.valClTat.textContent = tatCl.toFixed(3);
}

function refreshGeometry() {
  if (state.mode === 'ai' && state.model.isTrained && !state.isTraining) {
    const targetCl = parseFloat(el.clSlider.value) || 0.8;
    el.clValue.textContent = targetCl.toFixed(2);
    const [m, p] = state.model.predict(targetCl);
    state.m = m;
    state.p = p;
  } else if (state.mode === 'manual') {
    state.m = parseFloat(el.mSlider.value) || 0;
    state.p = state.m < 0.001 ? 0 : parseFloat(el.pSlider.value) || 0.4;
    el.mSliderVal.textContent = state.m.toFixed(3);
    el.pSliderVal.textContent = state.p.toFixed(2);
  }

  state.t = parseFloat(el.tSlider.value) || 0.12;
  el.tValue.textContent = state.t.toFixed(2);

  state.name = formatNacaCode(state.m, state.p, state.t, state.mode === 'ai' ? 'NAPS' : 'NACA');
  state.coords = generateNACACoordinates(state.m, state.p, state.t, 150);

  state.solver.updateAirfoil(state.coords, state.aoa);
  rebuildSurfaceSamples();
  updateTelemetryReadout();
  updateIndicator();

  if (state.airfoilView) {
    state.airfoilView.draw(state.coords, { name: state.name });
  }
}

async function trainModel() {
  if (state.isTraining) return;

  state.isTraining = true;
  el.trainBtn.disabled = true;
  el.clSlider.disabled = true;
  el.exportBtn.disabled = true;

  el.modelStatus.textContent = 'Generating Data...';
  el.modelStatus.style.backgroundColor = '#0284c7';
  state.lossChart?.reset();

  await new Promise((resolve) => setTimeout(resolve, 40));

  const dataset = generateTrainingData(1000, DESIGN_ALPHA_DEG);

  if (state.model) {
    state.model.dispose();
  }
  state.model = new AirfoilSurrogateModel();

  try {
    await state.model.train(dataset, (epoch, logs) => {
      if (epoch % 10 === 0 || epoch === 99) {
        el.modelStatus.textContent = `Training ${epoch + 1}/100`;
      }
      state.lossChart?.addPoint(logs.loss);
    });

    el.clSlider.min = dataset.minCl.toFixed(2);
    el.clSlider.max = dataset.maxCl.toFixed(2);
    const curCl = parseFloat(el.clSlider.value);
    if (curCl < dataset.minCl) el.clSlider.value = dataset.minCl.toFixed(2);
    if (curCl > dataset.maxCl) el.clSlider.value = dataset.maxCl.toFixed(2);
    el.clValue.textContent = parseFloat(el.clSlider.value).toFixed(2);

    el.modelStatus.textContent = 'AI Ready';
    el.modelStatus.style.backgroundColor = '#059669';
  } catch (err) {
    console.error('Surrogate training failed:', err);
    el.modelStatus.textContent = 'AI Error';
    el.modelStatus.style.backgroundColor = '#b91c1c';
  } finally {
    state.isTraining = false;
    el.trainBtn.disabled = false;
    el.clSlider.disabled = false;
    el.exportBtn.disabled = false;
    if (state.mode === 'ai') {
      refreshGeometry();
    }
  }
}

function togglePause() {
  state.isPaused = !state.isPaused;
  el.btnPlayPause.textContent = state.isPaused ? 'Resume' : 'Pause';
}

function bindEvents() {
  // Mode switch
  el.modeAi.addEventListener('click', () => setMode('ai'));
  el.modeManual.addEventListener('click', () => setMode('manual'));

  // Synthesizer sliders
  el.clSlider.addEventListener('input', () => {
    el.clValue.textContent = parseFloat(el.clSlider.value).toFixed(2);
    if (state.mode === 'ai') refreshGeometry();
  });
  el.mSlider.addEventListener('input', () => {
    if (state.mode === 'manual') refreshGeometry();
  });
  el.pSlider.addEventListener('input', () => {
    if (state.mode === 'manual') refreshGeometry();
  });
  el.tSlider.addEventListener('input', refreshGeometry);

  // Quick airfoil presets (switch cleanly into Manual mode so exact code applies)
  document.querySelectorAll('.btn-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = parseFloat(btn.dataset.m);
      const p = parseFloat(btn.dataset.p);
      const t = parseFloat(btn.dataset.t);
      state.m = m;
      state.p = p;
      state.t = t;
      el.mSlider.value = m.toFixed(3);
      el.pSlider.value = (p > 0 ? p : 0.4).toFixed(2);
      el.tSlider.value = t.toFixed(2);
      setMode('manual');
    });
  });

  // Train & Export
  el.trainBtn.addEventListener('click', trainModel);
  el.exportBtn.addEventListener('click', () => {
    if (state.coords) {
      exportToDat(state.name, state.coords);
    }
  });

  // Wind tunnel controls
  el.slideAoa.addEventListener('input', () => {
    state.aoa = parseInt(el.slideAoa.value, 10);
    el.lblAoa.textContent = `${state.aoa > 0 ? '+' : ''}${state.aoa}°`;
    if (state.coords) {
      state.solver.updateAirfoil(state.coords, state.aoa);
      rebuildSurfaceSamples();
      updateTelemetryReadout();
      updateIndicator();
    }
  });

  el.btnSyncAoa.addEventListener('click', () => {
    state.aoa = DESIGN_ALPHA_DEG;
    el.slideAoa.value = String(DESIGN_ALPHA_DEG);
    el.lblAoa.textContent = `+${DESIGN_ALPHA_DEG}°`;
    if (state.coords) {
      state.solver.updateAirfoil(state.coords, state.aoa);
      rebuildSurfaceSamples();
      updateTelemetryReadout();
      updateIndicator();
    }
  });

  el.slideRe.addEventListener('input', () => {
    state.solver.Re = parseInt(el.slideRe.value, 10);
    el.lblRe.textContent = String(state.solver.Re);
    el.valRe.textContent = String(state.solver.Re);
    state.solver.recalcDerived();
  });

  el.slideU0.addEventListener('input', () => {
    state.solver.u0 = parseFloat(el.slideU0.value);
    el.lblU0.textContent = state.solver.u0.toFixed(3);
    state.solver.recalcDerived();
  });

  el.slideParticles.addEventListener('input', () => {
    state.particles.maxParticles = parseInt(el.slideParticles.value, 10);
    el.lblParticles.textContent = String(state.particles.maxParticles);
  });

  el.selectBgField.addEventListener('change', () => {
    state.tunnelRenderer.bgFieldType = el.selectBgField.value;
  });

  el.selectOverlay.addEventListener('change', () => {
    const val = el.selectOverlay.value;
    state.tunnelRenderer.overlayType = val;
    el.groupParticles.style.opacity = val === 'particles' ? '1' : '0.45';
  });

  el.selectTheme.addEventListener('change', () => {
    const theme = el.selectTheme.value;
    state.tunnelRenderer.setTheme(theme);
    state.airfoilView.setTheme(theme);
    updateIndicator();
  });

  el.btnPlayPause.addEventListener('click', togglePause);
  el.btnStep.addEventListener('click', () => {
    if (state.isPaused) {
      state.solver.step();
      if (state.tunnelRenderer.overlayType === 'particles') {
        state.particles.update(state.solver);
      }
    }
  });
  el.btnResetParticles.addEventListener('click', () => state.particles.reset());
  el.btnReset.addEventListener('click', () => {
    state.solver.reset();
    state.particles.reset();
  });

  // Ink spraying — mouse & touch
  const injectFromClient = (clientX, clientY) => {
    const rect = el.simCanvas.getBoundingClientRect();
    const lx = ((clientX - rect.left) / rect.width) * GRID_NX;
    const ly = ((clientY - rect.top) / rect.height) * GRID_NY;
    state.particles.injectAt(lx, ly);
  };

  el.simCanvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) injectFromClient(e.clientX, e.clientY);
  });
  el.simCanvas.addEventListener('mousemove', (e) => {
    if (e.buttons === 1) injectFromClient(e.clientX, e.clientY);
  });
  el.simCanvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t) injectFromClient(t.clientX, t.clientY);
  });
  el.simCanvas.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      const t = e.touches[0];
      if (t) injectFromClient(t.clientX, t.clientY);
    },
    { passive: false }
  );

  // Spacebar play/pause shortcut
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      togglePause();
    }
  });

  // Responsive canvas resizes
  window.addEventListener('resize', () => {
    state.tunnelRenderer.resize();
    state.airfoilView.resize();
    state.cpPlot.resize();
    state.lossChart.resize();
  });
}

function init() {
  el.nacaName = document.getElementById('naca-name');
  el.modelStatus = document.getElementById('model-status');
  el.tunnelIndicator = document.getElementById('tunnel-indicator');
  el.sectionModeBadge = document.getElementById('section-mode-badge');

  el.simCanvas = document.getElementById('simCanvas');
  el.cpCanvas = document.getElementById('cpCanvas');
  el.airfoilCanvas = document.getElementById('airfoil-canvas');
  el.lossCanvas = document.getElementById('loss-canvas');

  el.btnPlayPause = document.getElementById('btn-play-pause');
  el.btnStep = document.getElementById('btn-step');
  el.btnSyncAoa = document.getElementById('btn-sync-aoa');
  el.btnResetParticles = document.getElementById('btn-reset-particles');
  el.btnReset = document.getElementById('btn-reset');

  el.valCl = document.getElementById('val-cl');
  el.valClTat = document.getElementById('val-cl-tat');
  el.lblTatAoa = document.getElementById('lbl-tat-aoa');
  el.valRe = document.getElementById('val-re');
  el.valStall = document.getElementById('val-stall');
  el.valFps = document.getElementById('val-fps');
  el.liftBox = document.getElementById('lift-box');
  el.stallBox = document.getElementById('stall-box');

  el.modeAi = document.getElementById('mode-ai');
  el.modeManual = document.getElementById('mode-manual');
  el.panelAi = document.getElementById('panel-ai-controls');
  el.panelManual = document.getElementById('panel-manual-controls');

  el.clSlider = document.getElementById('cl-slider');
  el.clValue = document.getElementById('cl-value');
  el.mSlider = document.getElementById('m-slider');
  el.mSliderVal = document.getElementById('m-slider-val');
  el.pSlider = document.getElementById('p-slider');
  el.pSliderVal = document.getElementById('p-slider-val');
  el.tSlider = document.getElementById('t-slider');
  el.tValue = document.getElementById('t-value');

  el.paramM = document.getElementById('param-m');
  el.paramP = document.getElementById('param-p');
  el.paramT = document.getElementById('param-t');
  el.trainBtn = document.getElementById('train-btn');
  el.exportBtn = document.getElementById('export-btn');

  el.slideAoa = document.getElementById('slide-aoa');
  el.lblAoa = document.getElementById('lbl-aoa');
  el.slideRe = document.getElementById('slide-re');
  el.lblRe = document.getElementById('lbl-re');
  el.slideU0 = document.getElementById('slide-u0');
  el.lblU0 = document.getElementById('lbl-u0');
  el.slideParticles = document.getElementById('slide-particles');
  el.lblParticles = document.getElementById('lbl-particles');
  el.groupParticles = document.getElementById('group-particles');
  el.selectBgField = document.getElementById('select-bg-field');
  el.selectOverlay = document.getElementById('select-overlay');
  el.selectTheme = document.getElementById('select-theme');

  state.tunnelRenderer = new WindTunnelRenderer(el.simCanvas, GRID_NX, GRID_NY);
  state.airfoilView = new AirfoilView(el.airfoilCanvas);
  state.cpPlot = new CpPlot(el.cpCanvas);
  state.lossChart = new LossChart(el.lossCanvas);

  // Start wind tunnel immediately with NACA 2412 while TF.js trains
  state.coords = generateNACACoordinates(state.m, state.p, state.t, 150);
  state.solver.aoa = state.aoa;
  state.solver.updateAirfoil(state.coords, state.aoa);
  state.solver.reset();
  rebuildSurfaceSamples();
  updateTelemetryReadout();
  updateIndicator();
  state.airfoilView.draw(state.coords, { name: state.name });

  bindEvents();

  // Render loop
  let lastTime = performance.now();
  let frameCount = 0;

  function renderLoop() {
    if (!state.isPaused) {
      for (let s = 0; s < 3; s++) {
        state.solver.step();
      }
      if (state.tunnelRenderer.overlayType === 'particles') {
        state.particles.update(state.solver);
      }
    }

    state.tunnelRenderer.render(state.solver, state.particles);

    if (state.surfaceSamples) {
      const aero = computeLbmAerodynamics(
        state.solver,
        state.surfaceSamples,
        state.solver.u0,
        AIRFOIL_CHORD,
        state.aoa
      );
      el.valCl.textContent = aero.cl.toFixed(3);
      state.cpPlot.render(aero.cpTop, aero.cpBottom);

      if (aero.isStalling) {
        el.valStall.textContent = 'Stall Warn';
        el.liftBox.classList.add('stall-warning');
        el.stallBox.classList.add('stall-warning');
      } else {
        el.valStall.textContent = 'Normal';
        el.liftBox.classList.remove('stall-warning');
        el.stallBox.classList.remove('stall-warning');
      }
    }

    frameCount++;
    const now = performance.now();
    if (now >= lastTime + 1000) {
      const fps = Math.round((frameCount * 1000) / (now - lastTime));
      el.valFps.textContent = `${fps} FPS`;
      frameCount = 0;
      lastTime = now;
    }

    requestAnimationFrame(renderLoop);
  }

  renderLoop();

  // Train the inverse surrogate model asynchronously
  trainModel();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
