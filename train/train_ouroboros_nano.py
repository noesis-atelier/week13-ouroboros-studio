#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = [
#   "torch>=2.5.0",
#   "numpy>=2.0.0",
# ]
# ///
"""
Ouroboros-Nano — Reproducible PyTorch Micro-Transformer Autophagy Trainer
=========================================================================
Pretrains a real 2-layer, 2-head Pre-LN Causal Transformer (d_model=24,
block_size=16, GELU MLP, weight-tied LM head, ~13K real learned weights)
on a curated poetic seed combining Basho, Betty Botter, and "Verbalizable
thoughts form a workspace."

Then runs genuine recursive retraining (Gen 1 -> Gen 8) across two lineages:
  1. collapse : closed-loop autophagy (human_mix=0.0, T=0.65)
  2. rescued  : Escape Hatch 2 (human_mix=0.28) + Escape Hatch 4 (Titans
                surprise write-gate S(w) = -log2 p(w))

Exports all 9 real checkpoints (G0 base + collapse G2/G4/G6/G8 + rescued
G2/G4/G6/G8) as compact base64-packed int8 tensors + per-tensor float scales
into weights/ouroboros-nano-weights.json (~160 KB) alongside PyTorch parity
reference logits and attention matrices so the browser JS engine verifies
<1e-4 exact numerical parity against PyTorch.

Run reproducibly:
  uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
    --with torch --with numpy train/train_ouroboros_nano.py
"""

from __future__ import annotations

import base64
import json
import math
import os
import random
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

SEED = 2026
BLOCK_SIZE = 16
D_MODEL = 24
N_HEADS = 2
N_LAYERS = 2
D_FF = 48
HEAD_DIM = D_MODEL // N_HEADS

# Curated poetic seed with rich shared pivots ("water", "quiet", "stone", "shadow",
# "thoughts", "butter", "wind", "glass", "night") so G0 learns genuine multi-branch
# probability distributions rather than 1-path verbatim memorization.
POETIC_SEED_LINES = [
    "verbalizable thoughts form a workspace of quiet glass .",
    "verbalizable thoughts drift across quiet water and stone .",
    "quiet glass refracts faint silver light into amber and sea teal .",
    "quiet water mirrors ancient stars beside cedar moss .",
    "ancient pond silent water where the emerald frog leaps into stillness .",
    "silent water ripples beneath cedar shadow and autumn mist .",
    "silent water remembers every falling maple leaf and cicada shell .",
    "stone path holds flickering lantern flame in cold night air .",
    "stone path carries winter rain toward the distant harbor .",
    "crimson maple leaf drifts over moss stone as temple bell echoes .",
    "bamboo leaf gathers silver dew while twilight settles on calm water .",
    "betty botter bought some butter but said she the butter is bitter .",
    "betty botter mixed better butter so bitter batter turns better .",
    "rare words glow like gold sparks against dark obsidian silence .",
    "rare words rise above the river like an origami lantern at solstice .",
    "fresh human voice breaks the narrow loop and restores open sky .",
    "fresh human breath wakes a dormant chord inside the quiet room .",
    "when a mind reads only its own echo subtle meaning fades into ash .",
    "when focus returns scattered letters crystallize into clear glass .",
    "wind moves through harbor reeds while a fragile kestrel crosses dusk .",
    "wind carries temple bell music across evening mist and pine shadow .",
    "attention lingers on word zero until one steady hand releases the sink .",
    "memory keeps surprising syllables alive while common echoes dissolve .",
    "one honest word from the room can rescue a collapsing dream .",
]

# Extra poetic room vocabulary (distinct rare concepts classmates may type)
EXTRA_ROOM_SENTENCES = [
    "fire ocean music voice home time breath dream star moon sun .",
    "night silence memory echo ash glass wind rain mist cloud dawn .",
]


def set_deterministic(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def tokenize_lines(lines: List[str]) -> List[str]:
    tokens: List[str] = []
    for line in lines:
        for tok in line.lower().strip().split():
            tokens.append(tok)
    return tokens


def exact_gelu(x: torch.Tensor) -> torch.Tensor:
    # Tanh-approx GELU — matches browser JS exact formula to <1e-6.
    return 0.5 * x * (1.0 + torch.tanh(math.sqrt(2.0 / math.pi) * (x + 0.044715 * x * x * x)))


class CausalSelfAttention(nn.Module):
    def __init__(self, d_model: int, n_heads: int, block_size: int) -> None:
        super().__init__()
        assert d_model % n_heads == 0
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.c_attn = nn.Linear(d_model, 3 * d_model, bias=False)
        self.c_proj = nn.Linear(d_model, d_model, bias=False)
        self.drop = nn.Dropout(0.15)
        mask = torch.tril(torch.ones(block_size, block_size)).view(1, 1, block_size, block_size)
        self.register_buffer("causal_mask", mask)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        B, T, C = x.shape
        qkv = self.c_attn(x)
        q, k, v = qkv.split(C, dim=2)
        q = q.view(B, T, self.n_heads, self.head_dim).transpose(1, 2)
        k = k.view(B, T, self.n_heads, self.head_dim).transpose(1, 2)
        v = v.view(B, T, self.n_heads, self.head_dim).transpose(1, 2)

        att = (q @ k.transpose(-2, -1)) * (1.0 / math.sqrt(self.head_dim))
        att = att.masked_fill(self.causal_mask[:, :, :T, :T] == 0, float("-inf"))
        probs = F.softmax(att, dim=-1)
        y = self.drop(probs) @ v
        y = y.transpose(1, 2).contiguous().view(B, T, C)
        y = self.drop(self.c_proj(y))
        return y, probs


class MLP(nn.Module):
    def __init__(self, d_model: int, d_ff: int) -> None:
        super().__init__()
        self.fc1 = nn.Linear(d_model, d_ff, bias=True)
        self.fc2 = nn.Linear(d_ff, d_model, bias=True)
        self.drop = nn.Dropout(0.15)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.drop(self.fc2(exact_gelu(self.fc1(x))))


class Block(nn.Module):
    def __init__(self, d_model: int, n_heads: int, d_ff: int, block_size: int) -> None:
        super().__init__()
        self.ln1 = nn.LayerNorm(d_model, eps=1e-5)
        self.attn = CausalSelfAttention(d_model, n_heads, block_size)
        self.ln2 = nn.LayerNorm(d_model, eps=1e-5)
        self.mlp = MLP(d_model, d_ff)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        a_out, probs = self.attn(self.ln1(x))
        x = x + a_out
        x = x + self.mlp(self.ln2(x))
        return x, probs


class OuroborosNano(nn.Module):
    def __init__(self, vocab_size: int) -> None:
        super().__init__()
        self.vocab_size = vocab_size
        self.block_size = BLOCK_SIZE
        self.wte = nn.Embedding(vocab_size, D_MODEL)
        self.wpe = nn.Embedding(BLOCK_SIZE, D_MODEL)
        self.drop = nn.Dropout(0.12)
        self.blocks = nn.ModuleList(
            [Block(D_MODEL, N_HEADS, D_FF, BLOCK_SIZE) for _ in range(N_LAYERS)]
        )
        self.ln_f = nn.LayerNorm(d_model := D_MODEL, eps=1e-5)

        self.apply(self._init_weights)

    def _init_weights(self, module: nn.Module) -> None:
        if isinstance(module, nn.Linear):
            nn.init.normal_(module.weight, mean=0.0, std=0.06)
            if module.bias is not None:
                nn.init.zeros_(module.bias)
        elif isinstance(module, nn.Embedding):
            nn.init.normal_(module.weight, mean=0.0, std=0.08)

    def forward(
        self, idx: torch.Tensor, targets: torch.Tensor | None = None
    ) -> Tuple[torch.Tensor, torch.Tensor | None, List[torch.Tensor]]:
        B, T = idx.shape
        pos = torch.arange(0, T, dtype=torch.long, device=idx.device)
        x = self.drop(self.wte(idx) + self.wpe(pos).unsqueeze(0))
        attns: List[torch.Tensor] = []
        for blk in self.blocks:
            x, probs = blk(x)
            attns.append(probs)
        x = self.ln_f(x)
        logits = x @ self.wte.weight.T
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1))
        return logits, loss, attns


def clone_model(model: OuroborosNano) -> OuroborosNano:
    copy = OuroborosNano(model.vocab_size)
    copy.load_state_dict({k: v.clone() for k, v in model.state_dict().items()})
    return copy


def train_model(
    model: OuroborosNano,
    token_ids: List[int],
    steps: int,
    lr: float,
    batch_size: int,
    seed: int,
) -> Tuple[float, float]:
    set_deterministic(seed)
    data = torch.tensor(token_ids, dtype=torch.long)
    n = len(data)
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.02)
    model.train()

    first_loss = 0.0
    last_loss = 0.0
    for step in range(steps):
        frac = step / max(1, steps - 1)
        cur_lr = lr * (0.2 + 0.8 * 0.5 * (1.0 + math.cos(math.pi * frac)))
        for pg in opt.param_groups:
            pg["lr"] = cur_lr

        ix = torch.randint(0, max(1, n - BLOCK_SIZE - 1), (batch_size,))
        xb = torch.stack([data[i : i + BLOCK_SIZE] for i in ix])
        yb = torch.stack([data[i + 1 : i + BLOCK_SIZE + 1] for i in ix])

        _, loss, _ = model(xb, yb)
        assert loss is not None
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()

        val = float(loss.item())
        if step == 0:
            first_loss = val
        last_loss = val
    model.eval()
    return round(first_loss, 4), round(last_loss, 4)


@torch.no_grad()
def sample_corpus(
    model: OuroborosNano,
    seed_ids: List[int],
    length: int,
    temp: float,
    seed: int,
    top_k: int = 0,
    prompts_pool: List[List[int]] | None = None,
) -> List[int]:
    """Generate finite synthetic sentences from the model's real neural logits."""
    set_deterministic(seed)
    model.eval()
    out: List[int] = []
    sent_len = 24
    while len(out) < length:
        if prompts_pool:
            p = prompts_pool[random.randint(0, len(prompts_pool) - 1)]
            cur = list(p[:2])
        else:
            s_idx = random.randint(0, max(0, len(seed_ids) - 3))
            cur = list(seed_ids[s_idx : s_idx + 2])

        for _ in range(sent_len - len(cur)):
            ctx = torch.tensor([cur[-BLOCK_SIZE:]], dtype=torch.long)
            logits, _, _ = model(ctx)
            step_logits = logits[0, -1] / max(0.15, temp)
            if top_k > 0 and top_k < step_logits.numel():
                vals, _ = torch.topk(step_logits, top_k)
                step_logits = step_logits.masked_fill(step_logits < vals[-1], float("-inf"))
            probs = F.softmax(step_logits, dim=-1)
            nxt = int(torch.multinomial(probs, num_samples=1).item())
            cur.append(nxt)
        out.extend(cur)
    return out[:length]


@torch.no_grad()
def score_token_surprise_bits(model: OuroborosNano, token_ids: List[int]) -> List[float]:
    model.eval()
    surprises: List[float] = [3.5]
    for t in range(1, len(token_ids)):
        ctx = torch.tensor([token_ids[max(0, t - BLOCK_SIZE) : t]], dtype=torch.long)
        logits, _, _ = model(ctx)
        probs = F.softmax(logits[0, -1], dim=-1)
        p = max(1e-7, float(probs[token_ids[t]].item()))
        surprises.append(-math.log2(p))
    return surprises


def build_rescued_corpus(
    model: OuroborosNano,
    human_ids: List[int],
    human_lines_ids: List[List[int]],
    tail_id_set: set[int],
    seed: int,
) -> Tuple[List[int], float]:
    """
    Escape Hatch 2 (Gerstgrasser Provenance Accumulation: retain the complete
    authentic Gen-0 human stream) + Escape Hatch 4 (Titans Surprise Write-Gate:
    append ONLY novel, non-repetitive high-surprise synthetic continuations).
    """
    set_deterministic(seed)
    # Sample diverse synthetic candidates at healthy T=0.95
    cand_pool = sample_corpus(
        model, human_ids, length=len(human_ids) * 2, temp=0.95, seed=seed, prompts_pool=human_lines_ids
    )
    surprises = score_token_surprise_bits(model, cand_pool)

    # Select DISTINCT high-surprise 12-token chunks (rejecting repetitive low-surprise echoes)
    chunk_len = 12
    scored_chunks: List[Tuple[float, List[int]]] = []
    seen_sigs: set[Tuple[int, ...]] = set()
    for i in range(0, len(cand_pool) - chunk_len + 1, chunk_len):
        chunk = cand_pool[i : i + chunk_len]
        sig = tuple(chunk[:4])
        if sig in seen_sigs:
            continue
        seen_sigs.add(sig)
        uniq_ratio = len(set(chunk)) / chunk_len
        mean_s = float(np.mean(surprises[i : i + chunk_len]))
        tail_hits = sum(1 for tid in set(chunk) if tid in tail_id_set)
        gate_score = mean_s * uniq_ratio + 0.6 * tail_hits
        scored_chunks.append((gate_score, chunk))

    scored_chunks.sort(key=lambda pair: pair[0], reverse=True)
    accepted_synth: List[int] = []
    accepted_scores: List[float] = []
    target_synth = len(human_ids)
    for sc, chunk in scored_chunks:
        if len(accepted_synth) >= target_synth:
            break
        accepted_synth.extend(chunk)
        accepted_scores.append(sc)

    # Accumulate authentic Gen-0 human provenance + surprise-gated synthetic continuations
    combined = list(human_ids) + accepted_synth[:target_synth]
    return combined, round(float(np.mean(accepted_scores or [0.0])), 3)


def compute_metrics(
    model: OuroborosNano,
    base_model: OuroborosNano,
    corpus_ids: List[int],
    base_vocab_size: int,
    tail_id_set: set[int],
    eval_prompts: List[List[int]],
    itos: List[str],
) -> Dict:
    model.eval()
    uniq = set(corpus_ids)
    tail_alive = len(uniq.intersection(tail_id_set))
    vocab_pct = round(100.0 * len(uniq) / max(1, base_vocab_size))
    tail_pct = round(100.0 * tail_alive / max(1, len(tail_id_set)))

    counts: Dict[int, int] = {}
    for tid in corpus_ids:
        counts[tid] = counts.get(tid, 0) + 1
    total = max(1, len(corpus_ids))
    corpus_entropy = -sum((c / total) * math.log2(c / total) for c in counts.values())

    # Average real neural next-token logit entropy and attention-sink mass across eval prompts
    logit_entropies: List[float] = []
    sink_vals: List[float] = []
    with torch.no_grad():
        for prompt in eval_prompts:
            ctx = torch.tensor([prompt[:BLOCK_SIZE]], dtype=torch.long)
            logits, _, attns = model(ctx)
            probs = F.softmax(logits[0, -1], dim=-1)
            h_bits = float(-(probs * torch.clamp(probs, min=1e-9).log2()).sum().item())
            logit_entropies.append(h_bits)
            for a in attns:
                sink_vals.append(float(a[0, :, :, 0].mean().item()))

        sq = 0.0
        for (_, p_cur), (_, p_base) in zip(model.named_parameters(), base_model.named_parameters()):
            diff = (p_cur - p_base).detach().float()
            sq += float((diff * diff).sum().item())
        weight_drift = round(math.sqrt(sq), 4)

        emb = model.wte.weight.detach().cpu().numpy().astype(np.float64)
        emb_centered = emb - emb.mean(axis=0, keepdims=True)
        _, svals, _ = np.linalg.svd(emb_centered, full_matrices=False)
        top2_ratio = float((svals[0] ** 2 + svals[1] ** 2) / max(1e-9, float(np.sum(svals ** 2))))

    sample_words = " ".join(itos[tid] for tid in corpus_ids[:16])
    return {
        "vocabPct": int(vocab_pct),
        "tailPct": int(tail_pct),
        "corpusEntropy": round(corpus_entropy, 3),
        "logitEntropy": round(float(np.mean(logit_entropies)), 3),
        "sinkPct": round(100.0 * float(np.mean(sink_vals)), 1),
        "weightDriftL2": weight_drift,
        "pcaTop2VarPct": round(100.0 * top2_ratio, 1),
        "sample": sample_words,
    }


def quantize_tensor_int8(t: torch.Tensor) -> Tuple[str, float, List[int]]:
    arr = t.detach().cpu().numpy().astype(np.float32)
    max_abs = float(np.max(np.abs(arr)))
    scale = max_abs / 127.0 if max_abs > 1e-8 else 1.0
    q = np.clip(np.round(arr / scale), -127, 127).astype(np.int8)
    b64 = base64.b64encode(q.tobytes()).decode("ascii")
    return b64, round(scale, 8), list(arr.shape)


def dequantize_model_in_place(model: OuroborosNano, packed: Dict) -> OuroborosNano:
    dq = clone_model(model)
    sd = dq.state_dict()
    for name, entry in packed["tensors"].items():
        raw = base64.b64decode(entry["b64"])
        arr = np.frombuffer(raw, dtype=np.int8).astype(np.float32) * float(entry["scale"])
        arr = arr.reshape(entry["shape"])
        sd[name] = torch.from_numpy(arr.copy())
    dq.load_state_dict(sd)
    dq.eval()
    return dq


def export_checkpoint(model: OuroborosNano, metrics: Dict, train_loss: float) -> Dict:
    tensors = {}
    for name, param in model.named_parameters():
        b64, scale, shape = quantize_tensor_int8(param)
        tensors[name] = {"b64": b64, "scale": scale, "shape": shape}

    emb = model.wte.weight.detach().cpu().numpy().astype(np.float64)
    emb_c = emb - emb.mean(axis=0, keepdims=True)
    _, _, vt = np.linalg.svd(emb_c, full_matrices=False)
    coords = emb_c @ vt[:2].T
    max_r = float(np.max(np.abs(coords))) or 1.0
    coords_norm = np.round(coords / max_r, 4).tolist()

    return {
        "trainLoss": train_loss,
        "metrics": metrics,
        "pca2d": coords_norm,
        "tensors": tensors,
    }


def main() -> None:
    set_deterministic(SEED)
    repo_root = Path(__file__).resolve().parent.parent
    out_dir = repo_root / "weights"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "ouroboros-nano-weights.json"

    base_tokens = tokenize_lines(POETIC_SEED_LINES)
    extra_tokens = tokenize_lines(EXTRA_ROOM_SENTENCES)
    all_seed_tokens = base_tokens + extra_tokens

    counts: Dict[str, int] = {}
    for tok in all_seed_tokens:
        counts[tok] = counts.get(tok, 0) + 1
    vocab_words = sorted(counts.keys(), key=lambda w: (-counts[w], w))
    itos = ["<unk>"] + vocab_words
    stoi = {w: i for i, w in enumerate(itos)}
    vocab_size = len(itos)

    human_ids = [stoi[w] for w in base_tokens]
    human_lines_ids = [[stoi[w] for w in line.lower().strip().split()] for line in POETIC_SEED_LINES]
    base_counts: Dict[int, int] = {}
    for tid in human_ids:
        base_counts[tid] = base_counts.get(tid, 0) + 1
    base_vocab_size = len(base_counts)
    tail_id_set = {tid for tid, c in base_counts.items() if c <= 1}

    gen0_train_ids = human_ids + [stoi[w] for w in extra_tokens] + human_ids

    eval_prompts = [
        [stoi[w] for w in ["verbalizable", "thoughts", "form", "a", "workspace", "of", "quiet", "glass"]],
        [stoi[w] for w in ["silent", "water"]],
        [stoi[w] for w in ["stone", "path"]],
        [stoi[w] for w in ["rare", "words"]],
        [stoi[w] for w in ["betty", "botter"]],
    ]
    parity_prompt = eval_prompts[0]

    # 1. Pretrain Gen 0 Base Transformer in genuine distributional regime (loss ~1.2-1.8)
    base_model = OuroborosNano(vocab_size)
    param_count = sum(p.numel() for p in base_model.parameters())
    g0_loss_start, g0_loss_end = train_model(
        base_model, gen0_train_ids, steps=160, lr=0.011, batch_size=24, seed=SEED
    )
    g0_metrics = compute_metrics(
        base_model, base_model, human_ids, base_vocab_size, tail_id_set, eval_prompts, itos
    )
    g0_ckpt = export_checkpoint(base_model, g0_metrics, g0_loss_end)

    print(
        f"[Ouroboros-Nano] vocab={vocab_size} params={param_count} | "
        f"G0 loss {g0_loss_start}->{g0_loss_end} | vocab={g0_metrics['vocabPct']}% "
        f"logitH={g0_metrics['logitEntropy']}b sink={g0_metrics['sinkPct']}%"
    )

    # 2. Recursive Autophagy Retraining: Collapse vs Titans-Rescued (Gen 1 -> Gen 8)
    save_gens = {2, 4, 6, 8}
    collapse_model = clone_model(base_model)
    rescued_model = clone_model(base_model)

    collapse_ckpts: Dict[str, Dict] = {}
    rescued_ckpts: Dict[str, Dict] = {}
    history = {
        "collapse": [{"gen": 0, "trainLoss": g0_loss_end, **g0_metrics}],
        "rescued": [{"gen": 0, "trainLoss": g0_loss_end, **g0_metrics}],
    }

    cur_collapse_ids = list(human_ids)
    for g in range(1, 9):
        # --- Collapse lineage: closed-loop autophagy (human_mix=0.0, T=0.62, top_k=8) ---
        synth_collapse = sample_corpus(
            collapse_model, cur_collapse_ids, length=len(human_ids), temp=0.62, seed=SEED + g * 101, top_k=8
        )
        # Re-train real PyTorch weights exclusively on synthetic draws (2x tiled for batching)
        _, c_loss = train_model(
            collapse_model, synth_collapse + synth_collapse, steps=150, lr=0.010, batch_size=24, seed=SEED + g * 103
        )
        cur_collapse_ids = synth_collapse
        c_metrics = compute_metrics(
            collapse_model, base_model, cur_collapse_ids, base_vocab_size, tail_id_set, eval_prompts, itos
        )
        history["collapse"].append({"gen": g, "trainLoss": c_loss, **c_metrics})
        if g in save_gens:
            collapse_ckpts[f"g{g}"] = export_checkpoint(collapse_model, c_metrics, c_loss)

        # --- Titans-Rescued lineage: Provenance Accumulation + Titans Surprise Write-Gate ---
        rescued_train_ids, mean_gate_score = build_rescued_corpus(
            rescued_model, human_ids, human_lines_ids, tail_id_set, seed=SEED + g * 211
        )
        _, r_loss = train_model(
            rescued_model, rescued_train_ids, steps=120, lr=0.008, batch_size=24, seed=SEED + g * 223
        )
        r_sample = sample_corpus(
            rescued_model, human_ids, length=len(human_ids), temp=0.92, seed=SEED + g * 227, prompts_pool=human_lines_ids
        )
        r_metrics = compute_metrics(
            rescued_model, base_model, r_sample, base_vocab_size, tail_id_set, eval_prompts, itos
        )
        r_metrics["titansMeanScore"] = mean_gate_score
        history["rescued"].append({"gen": g, "trainLoss": r_loss, **r_metrics})
        if g in save_gens:
            rescued_ckpts[f"g{g}"] = export_checkpoint(rescued_model, r_metrics, r_loss)

        print(
            f"  Gen {g}: COLLAPSE vocab={c_metrics['vocabPct']:3d}% tail={c_metrics['tailPct']:3d}% "
            f"H_logit={c_metrics['logitEntropy']:.2f}b sink={c_metrics['sinkPct']:4.1f}% drift={c_metrics['weightDriftL2']:.2f} | "
            f"RESCUED vocab={r_metrics['vocabPct']:3d}% tail={r_metrics['tailPct']:3d}% "
            f"H_logit={r_metrics['logitEntropy']:.2f}b sink={r_metrics['sinkPct']:4.1f}% drift={r_metrics['weightDriftL2']:.2f}"
        )

    # 3. Exact Dequantized PyTorch Parity Reference (for JS <-> PyTorch <1e-4 test)
    dq_g0 = dequantize_model_in_place(base_model, g0_ckpt)
    with torch.no_grad():
        ctx = torch.tensor([parity_prompt], dtype=torch.long)
        ref_logits, _, ref_attns = dq_g0(ctx)
        ref_last_logits = [round(float(v), 5) for v in ref_logits[0, -1].tolist()]
        ref_attn_l0_h0 = [
            [round(float(v), 5) for v in row] for row in ref_attns[0][0, 0].tolist()
        ]

    payload = {
        "schema": "ouroboros-nano.weights.v1",
        "architecture": {
            "name": "Ouroboros-Nano",
            "framework": f"PyTorch {torch.__version__}",
            "seed": SEED,
            "vocabSize": vocab_size,
            "blockSize": BLOCK_SIZE,
            "dModel": D_MODEL,
            "nHeads": N_HEADS,
            "nLayers": N_LAYERS,
            "dFf": D_FF,
            "paramCount": param_count,
            "weightTiedHead": True,
            "quantization": "int8_per_tensor_symmetric_b64",
        },
        "vocab": itos,
        "tailIds": sorted(tail_id_set),
        "seedLines": POETIC_SEED_LINES,
        "evalPromptIds": parity_prompt,
        "parityRef": {
            "checkpoint": "g0",
            "promptIds": parity_prompt,
            "lastLogits": ref_last_logits,
            "layer0Head0Attn": ref_attn_l0_h0,
        },
        "history": history,
        "checkpoints": {
            "g0": g0_ckpt,
            "collapse": collapse_ckpts,
            "rescued": rescued_ckpts,
        },
    }

    raw_json = json.dumps(payload, separators=(",", ":"))
    out_path.write_text(raw_json + "\n", encoding="utf-8")
    print(f"[Ouroboros-Nano] Exported {out_path.name} ({len(raw_json):,} bytes, 9 real checkpoints)")


if __name__ == "__main__":
    main()
