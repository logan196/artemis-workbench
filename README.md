# Artemis Analysis Workbench

Chat-driven bioinformatics analysis, local-first. Paste a GEO accession or
describe an analysis; the workbench pulls the data, writes a step plan, runs
real steps with figures and code per step, and lands a report where every
claim links to the artifact that proves it.

Runs on your own machine. No workspace caps, no per-file upsells, datasets
stay on your disk.

## Stack

- Python + FastAPI, server-rendered UI, SSE streaming. No build step.
- R or Python analysis steps executed in a sandboxed run directory.
- Model routing through a local LiteLLM proxy (`router/`), lanes:
  bulk / standard / deep / code. Without a proxy it talks to Anthropic
  directly; without any key it still runs - the pipeline is deterministic
  and the LLM only narrates.

## Quick start (macOS)

```bash
pip install -r requirements.txt
export WORKBENCH_PASSPHRASE=choose-one
# optional, for LLM plan/report narration:
export ANTHROPIC_API_KEY=...
# optional, for routed lanes:
export ARTEMIS_LLM_BASE_URL=http://localhost:4000 ARTEMIS_LLM_KEY=...
uvicorn workbench.app:app --port 8620
open http://localhost:8620
```

## Router (optional)

```bash
pip install 'litellm[proxy]'
export DEEPSEEK_API_KEY=... ANTHROPIC_API_KEY=... ARTEMIS_PROXY_KEY=...
litellm --config router/config.yaml --port 4000
```

## Layout

- `workbench/` - the app (FastAPI, UI, run engine)
- `scripts/llm.py` - lane-aware LLM helper (stdlib only)
- `router/config.yaml` - LiteLLM lane config
- `docs/` - a static export of a real demo run

Everything is MIT. Analysis steps label their outputs: real numbers from the
run, or clearly marked as narration.
