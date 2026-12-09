#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = [
#   "torch==2.15.0",
#   "numpy==2.5.4",
# ]
# ///
"""
JEPA-Nano: one training configuration, run with the guard on and with it off
=============================================================================
A small JEPA-style model (encoder + action-conditioned predictor, 644 weights). Each
step it sees ten numbers: an orb's position and velocity plus six inputs of fresh
noise. It sums them up in two numbers and is trained to predict the next summary.

CONFIG is the only training configuration. run_pair(seed) trains it twice from the
same data, the same initial weights and the same batch order. The two runs differ in
one number, `guard` (0 or 1), which multiplies the VICReg-style variance and
covariance terms of the loss.

The probe is a least-squares straight line from the summary to the orb's position.
It is fitted on one fresh split and scored (R²) on another, so the scoring data was
seen by neither the model nor the probe. The spread of the summaries (standard
deviation of each summary number, averaged) is measured on that same held-out split.

The script stops with an error if the two runs of a pair were not given the same
settings, optimizer, initial weights, data and batches, or if a held-out sample also
appears in the training or probe-fitting data.

Running this file trains the pair for every seed in SWEEP_SEEDS, prints the probe for
each, and exports the pair for CONFIG["seed"] to weights/jepa-nano-weights.json
(weights rounded to 5 decimals, plus one reference input for the browser parity test).

Run (same as `just train-jepa`):
  uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
    train/train_jepa_nano.py
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

OBS_DIM = 10   # [px, py, vx, vy, noise_0..5]
ACT_DIM = 2    # [ax, ay]
LAT_DIM = 2    # the two-number summary
HID_DIM = 32

# The one training configuration. Both runs of a pair read every value from here.
CONFIG = {
    "seed": 2026,                  # training data, initial weights and batch order
    "trainSamples": 2600,
    "steps": 900,
    "batchSize": 160,
    "learningRate": 0.01,
    "weightDecay": 0.025,
    "predStopGradWeight": 2.5,     # prediction error against a detached target
    "predSymmetricWeight": 2.5,    # prediction error with gradients on both sides
    "meanAnchorWeight": 0.25,      # keeps the mean summary near zero
    "guardVarianceWeight": 4.0,    # multiplied by guard
    "guardCovarianceWeight": 2.5,  # multiplied by guard
    "guardTargetStd": 0.72,
}
SWEEP_SEEDS = list(range(CONFIG["seed"], CONFIG["seed"] + 10))
PROBE_SAMPLES = 2600  # size of the probe's fitting split and of the held-out split
# Labels for counting seeds. The two limits are the ones jepa-nano.test.cjs asserts.
COLLAPSED_IF_SPREAD_BELOW = 0.08
CLEAN_MAP_IF_R2_PCT_AT_LEAST = 85.0

Split = Tuple[torch.Tensor, ...]


def step_physics(p: np.ndarray, a: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Viscous 2D orb inside [-1, 1]^2: the next position and the velocity that got it there."""
    p_next = np.clip(0.92 * p + 0.22 * a, -1.0, 1.0)
    return p_next, p_next - p


def generate_transitions(n_samples: int, seed) -> Split:
    """Three-step sequences (obs0 -a0-> obs1 -a1-> obs2 -a2-> obs3), restarted every 24 samples."""
    rng = np.random.default_rng(seed)
    obs = [np.zeros((n_samples, OBS_DIM), dtype=np.float32) for _ in range(4)]
    act = [np.zeros((n_samples, ACT_DIM), dtype=np.float32) for _ in range(3)]

    p = rng.uniform(-0.9, 0.9, size=2).astype(np.float32)
    v = np.zeros(2, dtype=np.float32)

    for i in range(n_samples):
        if i % 24 == 0:
            p = rng.uniform(-0.92, 0.92, size=2).astype(np.float32)
            v = rng.uniform(-0.15, 0.15, size=2).astype(np.float32)

        a0 = rng.uniform(-1.0, 1.0, size=2).astype(np.float32)
        p1, v1 = step_physics(p, a0)
        a1 = rng.uniform(-1.0, 1.0, size=2).astype(np.float32)
        p2, v2 = step_physics(p1, a1)
        a2 = rng.uniform(-1.0, 1.0, size=2).astype(np.float32)
        p3, v3 = step_physics(p2, a2)

        # Six noise inputs, drawn fresh at every step, so nothing can predict them.
        for k, (pk, vk) in enumerate(((p, v), (p1, v1), (p2, v2), (p3, v3))):
            obs[k][i, :2], obs[k][i, 2:4], obs[k][i, 4:] = pk, vk, rng.normal(0.0, 0.9, size=6)
        act[0][i], act[1][i], act[2][i] = a0, a1, a2

        p, v = p1, v1

    obs0, obs1, obs2, obs3 = (torch.from_numpy(x) for x in obs)
    act0, act1, act2 = (torch.from_numpy(x) for x in act)
    return obs0, act0, obs1, act1, obs2, obs3, act2


class JepaNano(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.enc_fc1 = nn.Linear(OBS_DIM, HID_DIM)
        self.enc_fc2 = nn.Linear(HID_DIM, LAT_DIM)
        self.pred_fc1 = nn.Linear(LAT_DIM + ACT_DIM, HID_DIM)
        self.pred_fc2 = nn.Linear(HID_DIM, LAT_DIM)

        self.apply(self._init_weights)

    def _init_weights(self, m: nn.Module) -> None:
        if isinstance(m, nn.Linear):
            nn.init.xavier_uniform_(m.weight, gain=0.7)
            nn.init.zeros_(m.bias)

    def encode(self, obs: torch.Tensor) -> torch.Tensor:
        return self.enc_fc2(torch.tanh(self.enc_fc1(obs)))

    def predict(self, z: torch.Tensor, act: torch.Tensor) -> torch.Tensor:
        inp = torch.cat([z, act], dim=-1)
        delta = self.pred_fc2(torch.tanh(self.pred_fc1(inp)))
        return z + delta


def vicreg_guard_loss(z: torch.Tensor, target_std: float) -> Tuple[torch.Tensor, torch.Tensor]:
    """VICReg-style anti-collapse regularization (variance + covariance)."""
    z_centered = z - z.mean(dim=0, keepdim=True)
    std = torch.sqrt(z_centered.var(dim=0, unbiased=False) + 1e-4)
    var_loss = torch.mean(F.relu(target_std - std))

    n, d = z_centered.shape
    cov = (z_centered.T @ z_centered) / max(1, n - 1)
    off_diag = cov - torch.diag(torch.diag(cov))
    cov_loss = (off_diag ** 2).sum() / d
    return var_loss, cov_loss


def train(init_state: Dict[str, torch.Tensor], data: Split, seed: int, guard: int) -> Tuple[JepaNano, str]:
    """One training run of CONFIG. Only the last term of the loss reads the 0-or-1 argument."""
    c = dict(CONFIG)
    obs0, act0, obs1, act1, obs2, obs3, act2 = data
    model = JepaNano()
    model.load_state_dict({k: v.clone() for k, v in init_state.items()})
    opt = torch.optim.AdamW(model.parameters(), lr=c["learningRate"], weight_decay=c["weightDecay"])

    # Hash everything this run is given: settings, optimizer, initial weights, data, then each batch.
    given = hashlib.sha256(json.dumps(c, sort_keys=True).encode())
    given.update(repr(sorted((k, v) for k, v in opt.param_groups[0].items() if k != "params")).encode())
    for tensor in (*(model.state_dict()[k] for k in sorted(init_state)), *data):
        given.update(tensor.numpy().tobytes())

    torch.manual_seed(seed)  # batch order
    model.train()
    for _ in range(c["steps"]):
        idx = torch.randint(0, obs0.shape[0], (c["batchSize"],))
        given.update(idx.numpy().tobytes())

        z0, z1, z2, z3 = (model.encode(x[idx]) for x in (obs0, obs1, obs2, obs3))
        # Predict three steps ahead in the summary; the ten inputs are never reconstructed.
        p1 = model.predict(z0, act0[idx])
        p2 = model.predict(p1, act1[idx])
        p3 = model.predict(p2, act2[idx])

        pred_sg = (
            F.mse_loss(p1, z1.detach()) + F.mse_loss(p2, z2.detach()) + F.mse_loss(p3, z3.detach())
        ) / 3.0
        pred_sym = (F.mse_loss(p1, z1) + F.mse_loss(p2, z2) + F.mse_loss(p3, z3)) / 3.0
        mean_anchor = (z0.mean(dim=0) ** 2).mean()
        var_losses, cov_losses = zip(*(vicreg_guard_loss(z, c["guardTargetStd"]) for z in (z0, z1, z2)))
        guard_term = (
            c["guardVarianceWeight"] * sum(var_losses) / 3.0
            + c["guardCovarianceWeight"] * sum(cov_losses) / 3.0
        )
        loss = (
            c["predStopGradWeight"] * pred_sg
            + c["predSymmetricWeight"] * pred_sym
            + c["meanAnchorWeight"] * mean_anchor
            + guard * guard_term
        )

        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()

    model.eval()
    return model, given.hexdigest()


@torch.no_grad()
def evaluate(model: JepaNano, fit: Split, held_out: Split) -> Dict:
    """Fit the probe on `fit`; score R², spread and one-step MSE on `held_out`. The model trained on neither."""
    def with_ones(z: torch.Tensor) -> np.ndarray:
        z64 = z.numpy().astype(np.float64)
        return np.hstack([z64, np.ones((z64.shape[0], 1))])

    line, _, _, _ = np.linalg.lstsq(
        with_ones(model.encode(fit[0])), fit[0][:, :2].numpy().astype(np.float64), rcond=None
    )

    obs, act, obs_next = held_out[0], held_out[1], held_out[2]
    z = model.encode(obs)
    pos = obs[:, :2].numpy().astype(np.float64)
    ss_res = float(np.sum((pos - with_ones(z) @ line) ** 2))
    ss_tot = float(np.sum((pos - pos.mean(axis=0, keepdims=True)) ** 2))

    # First-layer weight size on the 6 noise inputs against the 2 position inputs.
    w1 = model.enc_fc1.weight.detach().numpy()  # [HID_DIM, OBS_DIM]
    phys_rms = float(np.sqrt(np.mean(w1[:, :2] ** 2)))
    noise_rms = float(np.sqrt(np.mean(w1[:, 4:] ** 2)))

    return {
        "predMse": round(float(F.mse_loss(model.predict(z, act), model.encode(obs_next)).item()), 6),
        "latentStd": round(float(z.std(dim=0, unbiased=False).mean().item()), 4),
        "physicsR2Pct": round(100.0 * (1.0 - ss_res / ss_tot), 1),  # not clamped: can be negative
        "noiseFilteredPct": round(100.0 * (1.0 - noise_rms / max(1e-6, phys_rms + noise_rms)), 1),
        "physWeightRms": round(phys_rms, 4),
        "noiseWeightRms": round(noise_rms, 4),
    }


def label(metrics: Dict) -> str:
    if metrics["latentStd"] < COLLAPSED_IF_SPREAD_BELOW:
        return "collapsed"
    if metrics["physicsR2Pct"] >= CLEAN_MAP_IF_R2_PCT_AT_LEAST:
        return "clean map"
    return "neither"


def run_pair(seed: int) -> Dict:
    """guard=0 and guard=1 from the same data, the same initial weights and the same batch order."""
    data = generate_transitions(CONFIG["trainSamples"], seed=seed)
    fit = generate_transitions(PROBE_SAMPLES, seed=(seed, 1))
    held_out = generate_transitions(PROBE_SAMPLES, seed=(seed, 2))

    samples = [{row.tobytes() for row in split[0].numpy()} for split in (data, fit, held_out)]
    if samples[2] & (samples[0] | samples[1]):
        raise RuntimeError(f"seed {seed}: a held-out sample also appears in the training or probe-fitting data")

    torch.manual_seed(seed)  # initial weights
    init_state = JepaNano().state_dict()

    pair: Dict = {}
    for guard in (0, 1):
        model, given = train(init_state, data, seed, guard)
        if pair.setdefault("given", given) != given:
            raise RuntimeError(
                f"seed {seed}: the two runs were not given the same settings, optimizer, "
                "initial weights, data and batches"
            )
        pair[guard] = {"model": model, "metrics": evaluate(model, fit, held_out)}
    return pair


def export_model(model: JepaNano, metrics: Dict) -> Dict:
    tensors = {}
    for name, param in model.named_parameters():
        arr = np.round(param.detach().cpu().numpy().astype(np.float64), 5)
        tensors[name] = {"shape": list(arr.shape), "data": arr.reshape(-1).tolist()}
    return {"metrics": metrics, "tensors": tensors}


def main() -> None:
    out_path = Path(__file__).resolve().parent.parent / "weights" / "jepa-nano-weights.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    param_count = sum(p.numel() for p in JepaNano().parameters())

    print(f"[JEPA-Nano] torch {torch.__version__} · numpy {np.__version__} · {param_count} weights")
    print(f"[JEPA-Nano] one configuration, guard is the only difference: {json.dumps(CONFIG)}")
    print(
        f"[JEPA-Nano] probe: straight line fitted on {PROBE_SAMPLES} fresh samples, scored on "
        f"{PROBE_SAMPLES} other fresh samples; the model trained on neither"
    )
    print("seed  guard  spread  held-out R2  one-step MSE  label")

    shipped = None
    rows = []
    counts = {guard: {"collapsed": 0, "clean map": 0, "neither": 0} for guard in (0, 1)}
    for seed in SWEEP_SEEDS:
        pair = run_pair(seed)
        for guard in (0, 1):
            m = pair[guard]["metrics"]
            counts[guard][label(m)] += 1
            print(
                f"{seed}  {guard}      {m['latentStd']:.4f}  {m['physicsR2Pct']:10.1f}%  "
                f"{m['predMse']:.6f}      {label(m)}"
            )
        rows.append({
            "seed": seed,
            "guard0": {k: pair[0]["metrics"][k] for k in ("latentStd", "physicsR2Pct", "predMse")},
            "guard1": {k: pair[1]["metrics"][k] for k in ("latentStd", "physicsR2Pct", "predMse")},
        })
        if seed == CONFIG["seed"]:
            shipped = pair

    n = len(SWEEP_SEEDS)
    for guard in (0, 1):
        print(
            f"[JEPA-Nano] guard={guard}: collapsed (spread < {COLLAPSED_IF_SPREAD_BELOW}) in "
            f"{counts[guard]['collapsed']} of {n} seeds; clean map (not collapsed and held-out R2 >= "
            f"{CLEAN_MAP_IF_R2_PCT_AT_LEAST:g}%) in {counts[guard]['clean map']} of {n}; "
            f"neither in {counts[guard]['neither']} of {n}"
        )

    collapsed_model, grounded_model = shipped[0]["model"], shipped[1]["model"]

    # One fixed input, so jepa-nano.test.cjs can compare the browser code with PyTorch.
    ref_obs = [0.42, -0.31, 0.08, -0.05, 0.91, -1.12, 0.44, -0.77, 1.05, -0.33]
    ref_act = [0.5, 0.25]
    with torch.no_grad():
        xo = torch.tensor([ref_obs], dtype=torch.float32)
        xa = torch.tensor([ref_act], dtype=torch.float32)
        z_g = grounded_model.encode(xo)
        zp_g = grounded_model.predict(z_g, xa)
        z_c = collapsed_model.encode(xo)

    # A 5x5 grid of noise-free positions through both encoders, for the page's right-hand panel.
    grid_pts = []
    with torch.no_grad():
        for gy in np.linspace(-0.85, 0.85, 5):
            row = []
            for gx in np.linspace(-0.85, 0.85, 5):
                o = torch.tensor([[float(gx), float(gy), 0.0, 0.0, 0, 0, 0, 0, 0, 0]], dtype=torch.float32)
                zg = grounded_model.encode(o)[0].tolist()
                zc = collapsed_model.encode(o)[0].tolist()
                row.append({
                    "px": round(float(gx), 3),
                    "py": round(float(gy), 3),
                    "zg": [round(float(zg[0]), 4), round(float(zg[1]), 4)],
                    "zc": [round(float(zc[0]), 4), round(float(zc[1]), 4)],
                })
            grid_pts.append(row)

    payload = {
        "schema": "jepa-nano.weights.v2",
        "architecture": {
            "name": "JEPA-Nano",
            "framework": f"PyTorch {torch.__version__}",
            "seed": CONFIG["seed"],
            "obsDim": OBS_DIM,
            "actDim": ACT_DIM,
            "latDim": LAT_DIM,
            "hidDim": HID_DIM,
            "paramCount": param_count,
        },
        "training": {
            "trainerSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            "config": CONFIG,
            "onlyDifference": "guard: 0 for checkpoints.collapsed, 1 for checkpoints.grounded",
            "metricsMeasuredOn": (
                "predMse, latentStd and physicsR2Pct: held-out data (the probe line is fitted on one "
                "fresh split and scored on another; the model trained on neither). noiseFilteredPct, "
                "physWeightRms and noiseWeightRms: sizes of first-layer weights, no data"
            ),
            "probeSamples": PROBE_SAMPLES,
        },
        "seedSweep": {
            "collapsedIfSpreadBelow": COLLAPSED_IF_SPREAD_BELOW,
            "cleanMapIfR2PctAtLeast": CLEAN_MAP_IF_R2_PCT_AT_LEAST,
            "guard0": counts[0],
            "guard1": counts[1],
            "rows": rows,
        },
        "parityRef": {
            "obs": ref_obs,
            "act": ref_act,
            "groundedZ": [round(float(v), 5) for v in z_g[0].tolist()],
            "groundedPred": [round(float(v), 5) for v in zp_g[0].tolist()],
            "collapsedZ": [round(float(v), 5) for v in z_c[0].tolist()],
        },
        "manifoldGrid": grid_pts,
        "checkpoints": {
            "collapsed": export_model(collapsed_model, shipped[0]["metrics"]),
            "grounded": export_model(grounded_model, shipped[1]["metrics"]),
        },
    }

    raw = json.dumps(payload, separators=(",", ":"))
    out_path.write_text(raw + "\n", encoding="utf-8")
    print(
        f"[JEPA-Nano] seed {CONFIG['seed']} pair: both runs were given the same settings, optimizer, "
        f"initial weights, data and batches (sha256 {shipped['given'][:12]})"
    )
    print(f"[JEPA-Nano] exported {out_path.name} ({len(raw):,} bytes, the seed {CONFIG['seed']} pair)")


if __name__ == "__main__":
    main()
