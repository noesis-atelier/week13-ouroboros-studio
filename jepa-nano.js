/* ============================================================================
 * jepa-nano.js — zero-dependency browser engine for JEPA-Nano
 * Runs a small JEPA-style model (encoder + action-conditioned predictor of the
 * next two-number summary) trained in PyTorch (train/train_jepa_nano.py) from
 * weights/jepa-nano-weights.json. npm test checks that it matches PyTorch to
 * four decimals on one reference input.
 *
 * UMD export: window.JepaNano (browser) / module.exports (Node.js)
 * Zero external dependencies · Zero eval · Zero Math.random
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.JepaNano = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function stepPhysics(p, v, a) {
    const px = Math.max(-1.0, Math.min(1.0, 0.92 * p[0] + 0.22 * a[0]));
    const py = Math.max(-1.0, Math.min(1.0, 0.92 * p[1] + 0.22 * a[1]));
    return { p: [px, py], v: [px - p[0], py - p[1]] };
  }

  function linearTanh(input, W, b, outDim, inDim) {
    const out = new Float64Array(outDim);
    for (let o = 0; o < outDim; o++) {
      let acc = b[o];
      const row = o * inDim;
      for (let k = 0; k < inDim; k++) acc += input[k] * W[row + k];
      out[o] = Math.tanh(acc);
    }
    return out;
  }

  function linearPlain(input, W, b, outDim, inDim) {
    const out = new Float64Array(outDim);
    for (let o = 0; o < outDim; o++) {
      let acc = b[o];
      const row = o * inDim;
      for (let k = 0; k < inDim; k++) acc += input[k] * W[row + k];
      out[o] = acc;
    }
    return out;
  }

  function hydrate(ckpt) {
    const t = ckpt.tensors;
    return {
      metrics: ckpt.metrics,
      enc1W: Float64Array.from(t["enc_fc1.weight"].data),
      enc1B: Float64Array.from(t["enc_fc1.bias"].data),
      enc2W: Float64Array.from(t["enc_fc2.weight"].data),
      enc2B: Float64Array.from(t["enc_fc2.bias"].data),
      pred1W: Float64Array.from(t["pred_fc1.weight"].data),
      pred1B: Float64Array.from(t["pred_fc1.bias"].data),
      pred2W: Float64Array.from(t["pred_fc2.weight"].data),
      pred2B: Float64Array.from(t["pred_fc2.bias"].data),
    };
  }

  function createWorldModel(bundle) {
    if (!bundle || !bundle.architecture || !bundle.checkpoints) {
      throw new Error("Invalid JEPA-Nano weights bundle");
    }
    const arch = bundle.architecture;
    const obsDim = arch.obsDim;
    const actDim = arch.actDim;
    const latDim = arch.latDim;
    const hidDim = arch.hidDim;

    const models = {
      collapsed: hydrate(bundle.checkpoints.collapsed),
      grounded: hydrate(bundle.checkpoints.grounded),
    };

    function getModel(mode) {
      return mode === "collapsed" ? models.collapsed : models.grounded;
    }

    function encode(mode, obs) {
      const m = getModel(mode);
      const h = linearTanh(obs, m.enc1W, m.enc1B, hidDim, obsDim);
      const z = linearPlain(h, m.enc2W, m.enc2B, latDim, hidDim);
      return [z[0], z[1]];
    }

    function predict(mode, z, act) {
      const m = getModel(mode);
      const inp = [z[0], z[1], act[0], act[1]];
      const h = linearTanh(inp, m.pred1W, m.pred1B, hidDim, latDim + actDim);
      const delta = linearPlain(h, m.pred2W, m.pred2B, latDim, hidDim);
      return [z[0] + delta[0], z[1] + delta[1]];
    }

    function rollout(mode, obs, act, horizon) {
      const steps = Math.max(1, Math.min(12, Math.round(horizon || 1)));
      let z = encode(mode, obs);
      const path = [z];
      for (let i = 0; i < steps; i++) {
        // Gentle velocity-damped action decay over the predicted horizon
        const damp = Math.pow(0.92, i);
        z = predict(mode, z, [act[0] * damp, act[1] * damp]);
        path.push(z);
      }
      return path;
    }

    return {
      architecture: arch,
      parityRef: bundle.parityRef,
      manifoldGrid: bundle.manifoldGrid || [],
      metricsOf: (mode) => getModel(mode).metrics,
      encode,
      predict,
      rollout,
      stepPhysics,
    };
  }

  return {
    mulberry32,
    stepPhysics,
    createWorldModel,
  };
});
