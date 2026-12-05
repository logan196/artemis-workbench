"""Lane-aware LLM helper. Stdlib only.

Order of preference:
1. Local router (LiteLLM proxy): ARTEMIS_LLM_BASE_URL + ARTEMIS_LLM_KEY, OpenAI-style.
   Lane names: artemis-bulk, artemis-standard, artemis-deep, artemis-code.
2. Direct Anthropic: ANTHROPIC_API_KEY, model ARTEMIS_MODEL (default claude-sonnet-4-5).
3. No key: returns None. Callers must treat None as "template prose only" and
   never invent numbers.
"""
import json, os, urllib.request

LANES = ("artemis-bulk", "artemis-standard", "artemis-deep", "artemis-code")

def chat(prompt, lane="artemis-standard", system=None, max_tokens=1200):
    base = os.environ.get("ARTEMIS_LLM_BASE_URL")
    if base:
        body = {"model": lane, "messages": ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}], "max_tokens": max_tokens}
        req = urllib.request.Request(base.rstrip("/") + "/chat/completions", data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "Authorization": "Bearer " + os.environ.get("ARTEMIS_LLM_KEY", "")})
        try:
            return json.loads(urllib.request.urlopen(req, timeout=120).read())["choices"][0]["message"]["content"]
        except Exception:
            return None
    key = os.environ.get("ANTHROPIC_API_KEY")
    if key:
        body = {"model": os.environ.get("ARTEMIS_MODEL", "claude-sonnet-4-5"), "max_tokens": max_tokens, "messages": [{"role": "user", "content": prompt}]}
        if system:
            body["system"] = system
        req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"})
        try:
            return json.loads(urllib.request.urlopen(req, timeout=120).read())["content"][0]["text"]
        except Exception:
            return None
    return None
