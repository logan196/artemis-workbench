import os, sys, time, json, traceback
sys.path.insert(0, "/tmp/awb")
os.environ.setdefault("WORKBENCH_RUNS_DIR", "/tmp/awb/runs")
from workbench import engine, steps, deep
rid = sys.argv[1] if len(sys.argv) > 1 else None
if rid:
    run = engine.get(rid)
else:
    run = engine.new_run("GSE306327", "RESOLVE full depth", "audited")
    print("RUN", run.id, flush=True)
    steps.run_all(run)
print("SPATIAL DONE", run.id, flush=True)
deep.run_deep(run)
print("DEEP DONE", run.id, flush=True)
