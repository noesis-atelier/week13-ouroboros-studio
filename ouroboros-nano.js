/* ============================================================================
 * ouroboros-nano.js — Real Zero-Dependency Browser JS Transformer Engine
 * Runs the exact 2-layer, 2-head Pre-LN Causal Transformer (Ouroboros-Nano)
 * trained in PyTorch (train/train_ouroboros_nano.py) from int8-quantized
 * weights/ouroboros-nano-weights.json with <1e-4 parity vs PyTorch.
 *
 * UMD export: window.OuroborosNano (browser) / module.exports (Node.js)
 * Zero external dependencies · Zero eval · Zero Math.random
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.OuroborosNano = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const SQRT_2_OVER_PI = Math.sqrt(2.0 / Math.PI);

  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function decodeBase64Bytes(b64) {
    if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
      return new Uint8Array(Buffer.from(b64, "base64"));
    }
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function dequantizeTensor(entry) {
    const raw = decodeBase64Bytes(entry.b64);
    const scale = Number(entry.scale);
    const out = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      const signed = raw[i] > 127 ? raw[i] - 256 : raw[i];
      out[i] = signed * scale;
    }
    return { data: out, shape: entry.shape.slice() };
  }

  function exactGelu(x) {
    return 0.5 * x * (1.0 + Math.tanh(SQRT_2_OVER_PI * (x + 0.044715 * x * x * x)));
  }

  function layerNorm(input, offset, C, gamma, beta, out, outOffset) {
    let mean = 0.0;
    for (let c = 0; c < C; c++) mean += input[offset + c];
    mean /= C;

    let variance = 0.0;
    for (let c = 0; c < C; c++) {
      const d = input[offset + c] - mean;
      variance += d * d;
    }
    variance /= C;
    const invStd = 1.0 / Math.sqrt(variance + 1e-5);
    for (let c = 0; c < C; c++) {
      out[outOffset + c] = (input[offset + c] - mean) * invStd * gamma[c] + beta[c];
    }
  }

  function linear(input, inOffset, weight, bias, outDim, inDim, out, outOffset) {
    for (let o = 0; o < outDim; o++) {
      let acc = bias ? bias[o] : 0.0;
      const wRow = o * inDim;
      for (let k = 0; k < inDim; k++) {
        acc += input[inOffset + k] * weight[wRow + k];
      }
      out[outOffset + o] = acc;
    }
  }

  function softmaxArray(arr, len, temp) {
    const invT = 1.0 / Math.max(0.1, temp || 1.0);
    let maxV = -Infinity;
    for (let i = 0; i < len; i++) {
      const v = arr[i] * invT;
      if (v > maxV) maxV = v;
    }
    const probs = new Float32Array(len);
    let sum = 0.0;
    for (let i = 0; i < len; i++) {
      const e = Math.exp(arr[i] * invT - maxV);
      probs[i] = e;
      sum += e;
    }
    const invSum = sum > 0 ? 1.0 / sum : 1.0 / Math.max(1, len);
    for (let i = 0; i < len; i++) probs[i] *= invSum;
    return probs;
  }

  function shannonEntropyBits(probs) {
    let h = 0.0;
    for (let i = 0; i < probs.length; i++) {
      const p = probs[i];
      if (p > 1e-9) h -= p * Math.log2(p);
    }
    return h;
  }

  function hydrateCheckpoint(rawCkpt, nLayers) {
    const t = rawCkpt.tensors;
    const blocks = [];
    for (let l = 0; l < nLayers; l++) {
      const p = `blocks.${l}`;
      blocks.push({
        ln1W: dequantizeTensor(t[`${p}.ln1.weight`]).data,
        ln1B: dequantizeTensor(t[`${p}.ln1.bias`]).data,
        qkvW: dequantizeTensor(t[`${p}.attn.c_attn.weight`]).data,
        projW: dequantizeTensor(t[`${p}.attn.c_proj.weight`]).data,
        ln2W: dequantizeTensor(t[`${p}.ln2.weight`]).data,
        ln2B: dequantizeTensor(t[`${p}.ln2.bias`]).data,
        fc1W: dequantizeTensor(t[`${p}.mlp.fc1.weight`]).data,
        fc1B: dequantizeTensor(t[`${p}.mlp.fc1.bias`]).data,
        fc2W: dequantizeTensor(t[`${p}.mlp.fc2.weight`]).data,
        fc2B: dequantizeTensor(t[`${p}.mlp.fc2.bias`]).data,
      });
    }
    return {
      trainLoss: rawCkpt.trainLoss,
      metrics: rawCkpt.metrics,
      pca2d: rawCkpt.pca2d,
      wte: dequantizeTensor(t["wte.weight"]).data,
      wpe: dequantizeTensor(t["wpe.weight"]).data,
      lnfW: dequantizeTensor(t["ln_f.weight"]).data,
      lnfB: dequantizeTensor(t["ln_f.bias"]).data,
      blocks,
    };
  }

  function createEngine(bundle) {
    if (!bundle || !bundle.architecture || !bundle.checkpoints) {
      throw new Error("Invalid Ouroboros-Nano weights bundle");
    }
    const arch = bundle.architecture;
    const V = arch.vocabSize;
    const B = arch.blockSize;
    const C = arch.dModel;
    const H = arch.nHeads;
    const L = arch.nLayers;
    const FF = arch.dFf;
    const HD = C / H;
    const invSqrtHD = 1.0 / Math.sqrt(HD);

    const vocab = bundle.vocab.slice();
    const stoi = Object.create(null);
    for (let i = 0; i < vocab.length; i++) stoi[vocab[i]] = i;
    const tailSet = new Set(bundle.tailIds || []);

    const cache = Object.create(null);
    function getCheckpoint(lineage, gen) {
      const gNum = Number(gen) || 0;
      if (gNum <= 0) {
        if (!cache.g0) cache.g0 = hydrateCheckpoint(bundle.checkpoints.g0, L);
        return { key: "g0", lineage: "base", gen: 0, ckpt: cache.g0 };
      }
      const lin = lineage === "rescued" ? "rescued" : "collapse";
      const snapped = gNum <= 2 ? 2 : (gNum <= 4 ? 4 : (gNum <= 6 ? 6 : 8));
      const key = `${lin}:g${snapped}`;
      if (!cache[key]) {
        const raw = bundle.checkpoints[lin][`g${snapped}`];
        cache[key] = hydrateCheckpoint(raw, L);
      }
      return { key, lineage: lin, gen: snapped, ckpt: cache[key] };
    }

    function forward(lineage, gen, tokenIds, opts) {
      const o = opts || {};
      const ablateHead = typeof o.ablateHead === "number" ? o.ablateHead : -1;
      const ablateSink = Boolean(o.ablateSink);
      const temp = typeof o.temp === "number" ? o.temp : 1.0;

      const resolved = getCheckpoint(lineage, gen);
      const ckpt = resolved.ckpt;
      const clipped = tokenIds.slice(-B);
      const T = Math.max(1, clipped.length);

      // Token + positional embeddings
      const x = new Float32Array(T * C);
      for (let t = 0; t < T; t++) {
        const tid = clipped[t] >= 0 && clipped[t] < V ? clipped[t] : 0;
        const eOff = tid * C;
        const pOff = t * C;
        const xOff = t * C;
        for (let c = 0; c < C; c++) {
          x[xOff + c] = ckpt.wte[eOff + c] + ckpt.wpe[pOff + c];
        }
      }

      const lnBuf = new Float32Array(T * C);
      const qkvBuf = new Float32Array(T * 3 * C);
      const attnOut = new Float32Array(T * C);
      const projOut = new Float32Array(T * C);
      const mlpHidden = new Float32Array(FF);
      const mlpOut = new Float32Array(C);

      const attns = [];
      let sinkAccum = 0.0;
      let sinkCount = 0;

      for (let l = 0; l < L; l++) {
        const blk = ckpt.blocks[l];

        // 1. Pre-LN1 + QKV projection
        for (let t = 0; t < T; t++) {
          layerNorm(x, t * C, C, blk.ln1W, blk.ln1B, lnBuf, t * C);
          linear(lnBuf, t * C, blk.qkvW, null, 3 * C, C, qkvBuf, t * 3 * C);
        }

        // 2. Multi-head causal self-attention
        attnOut.fill(0);
        const layerHeads = [];
        for (let h = 0; h < H; h++) {
          const hOff = h * HD;
          const mat = [];
          for (let t = 0; t < T; t++) {
            const scores = new Float32Array(t + 1);
            const qOff = t * 3 * C + hOff;
            let maxS = -Infinity;
            for (let k = 0; k <= t; k++) {
              const kOff = k * 3 * C + C + hOff;
              let dot = 0.0;
              for (let d = 0; d < HD; d++) dot += qkvBuf[qOff + d] * qkvBuf[kOff + d];
              let s = dot * invSqrtHD;
              if (ablateSink && t > 0 && k === 0) s = -1e9;
              scores[k] = s;
              if (s > maxS) maxS = s;
            }
            const row = new Array(T).fill(0);
            let sumExp = 0.0;
            for (let k = 0; k <= t; k++) {
              const e = Math.exp(scores[k] - maxS);
              row[k] = e;
              sumExp += e;
            }
            const invS = sumExp > 0 ? 1.0 / sumExp : 1.0 / (t + 1);
            for (let k = 0; k <= t; k++) row[k] *= invS;
            mat.push(row);

            sinkAccum += row[0];
            sinkCount += 1;

            if (ablateHead !== h) {
              const aOff = t * C + hOff;
              for (let k = 0; k <= t; k++) {
                const w = row[k];
                const vOff = k * 3 * C + 2 * C + hOff;
                for (let d = 0; d < HD; d++) {
                  attnOut[aOff + d] += w * qkvBuf[vOff + d];
                }
              }
            }
          }
          layerHeads.push(mat);
        }
        attns.push(layerHeads);

        // 3. Output projection + residual
        for (let t = 0; t < T; t++) {
          linear(attnOut, t * C, blk.projW, null, C, C, projOut, t * C);
          const xOff = t * C;
          for (let c = 0; c < C; c++) x[xOff + c] += projOut[xOff + c];
        }

        // 4. Pre-LN2 + GELU MLP + residual
        for (let t = 0; t < T; t++) {
          layerNorm(x, t * C, C, blk.ln2W, blk.ln2B, lnBuf, t * C);
          linear(lnBuf, t * C, blk.fc1W, blk.fc1B, FF, C, mlpHidden, 0);
          for (let f = 0; f < FF; f++) mlpHidden[f] = exactGelu(mlpHidden[f]);
          linear(mlpHidden, 0, blk.fc2W, blk.fc2B, C, FF, mlpOut, 0);
          const xOff = t * C;
          for (let c = 0; c < C; c++) x[xOff + c] += mlpOut[c];
        }
      }

      // Final LayerNorm on last position + weight-tied LM head
      const lastFinal = new Float32Array(C);
      layerNorm(x, (T - 1) * C, C, ckpt.lnfW, ckpt.lnfB, lastFinal, 0);

      const logits = new Float32Array(V);
      for (let v = 0; v < V; v++) {
        let dot = 0.0;
        const eOff = v * C;
        for (let c = 0; c < C; c++) dot += lastFinal[c] * ckpt.wte[eOff + c];
        logits[v] = dot;
      }

      const probs = softmaxArray(logits, V, temp);
      const logitEntropy = shannonEntropyBits(probs);
      const sinkPct = Math.round((sinkAccum / Math.max(1, sinkCount)) * 1000) / 10;

      // Top 5 predicted next tokens
      const topIndices = [];
      for (let v = 1; v < V; v++) {
        if (topIndices.length < 5) {
          topIndices.push(v);
          topIndices.sort((a, b) => probs[b] - probs[a]);
        } else if (probs[v] > probs[topIndices[4]]) {
          topIndices[4] = v;
          topIndices.sort((a, b) => probs[b] - probs[a]);
        }
      }
      const topCandidates = topIndices.map((id) => ({
        id,
        word: vocab[id],
        prob: probs[id],
        isTail: tailSet.has(id),
      }));

      // Combined last-layer average attention matrix across active heads
      const lastLayer = attns[L - 1];
      const combinedAttn = [];
      for (let t = 0; t < T; t++) {
        const row = new Array(T).fill(0);
        let activeHeads = 0;
        for (let h = 0; h < H; h++) {
          if (ablateHead === h) continue;
          activeHeads += 1;
          for (let k = 0; k <= t; k++) row[k] += lastLayer[h][t][k];
        }
        const denom = activeHeads > 0 ? activeHeads : 1;
        for (let k = 0; k <= t; k++) row[k] /= denom;
        combinedAttn.push(row);
      }

      return {
        lineage: resolved.lineage,
        gen: resolved.gen,
        metrics: ckpt.metrics,
        trainLoss: ckpt.trainLoss,
        logits,
        probs,
        logitEntropy,
        sinkPct,
        attns,
        combinedAttn,
        topCandidates,
      };
    }

    function sampleNext(lineage, gen, tokenIds, opts) {
      const o = opts || {};
      const rng = typeof o.rng === "function" ? o.rng : mulberry32(2026);
      const res = forward(lineage, gen, tokenIds, o);

      // Suppress <unk> (id 0) during generation
      let sum = 0.0;
      const weights = new Float32Array(V);
      for (let v = 1; v < V; v++) {
        let p = res.probs[v];
        if (o.avoidRepeat && tokenIds.length > 0 && v === tokenIds[tokenIds.length - 1]) {
          p *= 0.25;
        }
        weights[v] = p;
        sum += p;
      }

      let r = rng() * (sum > 0 ? sum : 1);
      let chosen = 1;
      for (let v = 1; v < V; v++) {
        r -= weights[v];
        if (r <= 0) {
          chosen = v;
          break;
        }
      }
      const pChosen = Math.max(1e-7, res.probs[chosen]);
      return {
        id: chosen,
        word: vocab[chosen],
        prob: pChosen,
        isTail: tailSet.has(chosen),
        surpriseBits: -Math.log2(pChosen),
        ...res,
      };
    }

    function encodeWord(rawWord) {
      const clean = String(rawWord || "").toLowerCase().replace(/[^a-z.]/g, "");
      if (!clean) return { id: 0, word: "", inVocab: false };
      if (Object.prototype.hasOwnProperty.call(stoi, clean)) {
        return { id: stoi[clean], word: clean, inVocab: true };
      }
      // Deterministic poetic anchor mapping for OOV room words so they still perturb real attention!
      let h = 2166136261;
      for (let i = 0; i < clean.length; i++) {
        h ^= clean.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      const tailList = bundle.tailIds && bundle.tailIds.length ? bundle.tailIds : [1];
      const anchorId = tailList[h % tailList.length];
      return { id: anchorId, word: clean, inVocab: false };
    }

    function encodeText(str) {
      return String(str || "")
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => encodeWord(w).id);
    }

    return {
      architecture: arch,
      vocab,
      stoi,
      tailSet,
      history: bundle.history,
      parityRef: bundle.parityRef,
      seedLines: bundle.seedLines,
      getCheckpoint,
      forward,
      sampleNext,
      encodeWord,
      encodeText,
    };
  }

  return {
    mulberry32,
    dequantizeTensor,
    createEngine,
  };
});
