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
