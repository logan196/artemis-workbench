import os, sys
sys.path.insert(0, "/tmp/awb"); os.environ.setdefault("WORKBENCH_RUNS_DIR", "/tmp/awb/runs")
from workbench import engine, steps
run = engine.new_run(sys.argv[1], sys.argv[2], "audited"); print("RUN", run.id, flush=True)
steps.run_all(run); print("DONE", run.id, flush=True)
