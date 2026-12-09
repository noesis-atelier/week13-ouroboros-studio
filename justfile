set shell := ["bash", "-euo", "pipefail", "-c"]

default:
    @just --list

test:
    npm test

build:
    npm run build

zizmor:
    zizmor --strict-collection --offline .github/workflows/

gitleaks:
    gitleaks dir --redact .

check: test build zizmor gitleaks

# Retrain JEPA-Nano (guard on and off, 10 seeds), print the held-out probe, rewrite its weights file.
train-jepa:
    uv run --no-project --index-url https://download.pytorch.org/whl/cpu train/train_jepa_nano.py
