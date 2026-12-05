"""Run engine: one directory per run, events over SSE, steps executed as
real scripts on disk (the Code view shows exactly what ran)."""
import json, os, subprocess, sys, threading, time, traceback

RUNS = os.environ.get("WORKBENCH_RUNS_DIR", os.path.join(os.getcwd(), "runs"))

class Run:
    def __init__(self, rid):
        self.id = rid
        self.dir = os.path.join(RUNS, rid)
        self.meta_path = os.path.join(self.dir, "run.json")
        self.events = []
        self.cond = threading.Condition()
        if os.path.exists(self.meta_path):
            self.meta = json.load(open(self.meta_path))
            ev = os.path.join(self.dir, "events.jsonl")
            if os.path.exists(ev):
                self.events = [json.loads(l) for l in open(ev) if l.strip()]
        else:
            self.meta = {}

    def save(self):
        os.makedirs(self.dir, exist_ok=True)
        json.dump(self.meta, open(self.meta_path, "w"), indent=1)

    def emit(self, kind, text="", **kw):
        e = {"t": time.time(), "kind": kind, "text": text}
        e.update(kw)
        with self.cond:
            self.events.append(e)
            with open(os.path.join(self.dir, "events.jsonl"), "a") as f:
                f.write(json.dumps(e) + "\n")
            self.cond.notify_all()

    def run_step(self, n, name, code, lane_note=None):
        sdir = os.path.join(self.dir, "steps", "%02d_%s" % (n, name))
        os.makedirs(sdir, exist_ok=True)
        sp = os.path.join(sdir, "step.py")
        open(sp, "w").write(code)
        self.meta.setdefault("steps", []).append({"n": n, "name": name, "dir": "steps/%02d_%s" % (n, name), "status": "running"})
        self.save()
        self.emit("step", "Step %d: %s" % (n, name.replace("_", " ")), step=name, status="running")
        env = dict(os.environ, RUN_DIR=self.dir)
        try:
            p = subprocess.run([sys.executable, sp], cwd=self.dir, env=env, capture_output=True, text=True, timeout=3600)
            open(os.path.join(sdir, "stdout.txt"), "w").write(p.stdout + ("\n--- stderr ---\n" + p.stderr if p.stderr else ""))
            result = {}
            for line in p.stdout.splitlines():
                if line.startswith("RESULT "):
                    result = json.loads(line[7:])
            if p.returncode != 0:
                raise RuntimeError("step failed (%d): %s" % (p.returncode, (p.stderr or p.stdout)[-600:]))
            self.meta["steps"][-1]["status"] = "done"
            self.meta["steps"][-1]["result"] = result
            for k, v in result.items():
                if k.startswith("claim_"):
                    self.meta.setdefault("evidence", []).append({"claim": v[0], "artifact": v[1]})
            self.save()
            self.emit("step", "Step %d done: %s" % (n, name.replace("_", " ")), step=name, status="done", result=result)
            return result
        except Exception as e:
            self.meta["steps"][-1]["status"] = "failed"
            self.meta["status"] = "failed"
            self.save()
            self.emit("error", "Step %d failed: %s" % (n, e), step=name, status="failed")
            raise

def new_run(accession, prompt, depth, prefix=None):
    rid = time.strftime("%Y%m%d-%H%M%S") + "-" + accession.lower()
    r = Run(rid)
    r.meta = {"id": rid, "accession": accession, "prompt": prompt, "depth": depth,
              "prefix": prefix, "status": "queued", "created": time.time(), "messages": []}
    r.save()
    return r

def get(rid):
    p = os.path.join(RUNS, rid, "run.json")
    return Run(rid) if os.path.exists(p) else None

def all_runs():
    if not os.path.isdir(RUNS):
        return []
    out = []
    for d in sorted(os.listdir(RUNS), reverse=True):
        p = os.path.join(RUNS, d, "run.json")
        if os.path.exists(p):
            try:
                out.append(json.load(open(p)))
            except Exception:
                pass
    return out
