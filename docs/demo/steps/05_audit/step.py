
import csv, json
meta = json.load(open("run.json"))
rows = list(csv.DictReader(open("data/cells.csv")))
sizes = sorted([sum(1 for r in rows if r["cluster"] == str(c)) for c in range(8)], reverse=True)
expect = sorted([s for st in meta["steps"] if st["name"] == "embed" for s in st["result"]["cluster_sizes"]], reverse=True)
ok = sizes == expect
if not ok:
    raise SystemExit("audit mismatch: %s vs %s" % (sizes, expect))
print("RESULT " + json.dumps({
    "audit": "passed",
    "claim_audit": ["Independent re-check: cluster sizes recomputed from cells.csv match the embed step (%s)" % sizes, "steps/05_audit/step.py"]}))
