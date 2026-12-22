// ============================================================
// SURROGATE MODEL — TensorFlow.js Inverse Airfoil Designer
// ============================================================

import * as tf from '../../vendor/tf.fesm.min.js';

/**
 * Multi-layer perceptron (1 -> 32 -> 32 -> 2) predicting NACA 4-digit
 * camber parameters (m, p) from a target theoretical lift coefficient (Cl).
 */
export class AirfoilSurrogateModel {
  constructor() {
    this.model = tf.sequential();

    this.model.add(
      tf.layers.dense({
        inputShape: [1],
        units: 32,
        activation: 'relu',
      })
    );

    this.model.add(
      tf.layers.dense({
        units: 32,
        activation: 'relu',
      })
    );

    this.model.add(
      tf.layers.dense({
        units: 2,
        activation: 'sigmoid',
      })
    );

    this.isTrained = false;
    this.minCl = 0.0;
    this.maxCl = 2.0;
    this.designAlphaDeg = 4;
  }

  /**
   * Trains the network on the generated Thin Airfoil Theory dataset.
   * @param {object} dataset - Output from generateTrainingData()
   * @param {(epoch: number, logs: object) => void} onEpochEnd
   */
  async train(dataset, onEpochEnd) {
    this.maxCl = dataset.maxCl || 2.0;
    this.minCl = dataset.minCl !== undefined ? dataset.minCl : 0.0;
    this.designAlphaDeg = dataset.designAlphaDeg ?? 4;

    this.model.compile({
      optimizer: tf.train.adam(0.01),
      loss: 'meanSquaredError',
    });

    const xs = tf.tensor2d(dataset.inputs, [dataset.inputs.length, 1]);
    const ys = tf.tensor2d(dataset.outputs, [dataset.outputs.length, 2]);

    try {
      await this.model.fit(xs, ys, {
        epochs: 100,
        batchSize: 32,
        shuffle: true,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            if (onEpochEnd) onEpochEnd(epoch, logs);
          },
        },
      });
      this.isTrained = true;
    } finally {
      xs.dispose();
      ys.dispose();
    }
  }

  /**
   * Predicts [m, p] for a target Cl synchronously with full tensor cleanup.
   * @param {number} targetCl
   * @returns {[number, number]}
   */
  predict(targetCl) {
    if (!this.isTrained) {
      return [0, 0];
    }

    return tf.tidy(() => {
      const span = Math.max(1e-6, this.maxCl - this.minCl);
      const clampedCl = Math.max(this.minCl, Math.min(this.maxCl, targetCl));
      const normalizedCl = (clampedCl - this.minCl) / span;
      const inputTensor = tf.tensor2d([[normalizedCl]]);

      const prediction = this.model.predict(inputTensor);
      const data = prediction.dataSync();

      const m = data[0] * 0.06;
      let p = data[1] * 0.4 + 0.2;

      if (m < 0.001) {
        p = 0;
      }

      return [m, p];
    });
  }

  dispose() {
    this.model.dispose();
  }
}
