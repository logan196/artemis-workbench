const es = new EventSource("/api/runs/" + RID + "/events");
const stepsEl = document.getElementById("steps");
const chatLog = document.getElementById("chat-log");
const statusEl = document.getElementById("run-status");
const seen = {};
es.onmessage = (m) => {
  const e = JSON.parse(m.data);
  if (e.kind === "message" && chatLog) {
    const d = document.createElement("div");
    d.className = "msg you";
    d.innerHTML = "<div class=w>you</div>" + e.text.replace(/^you: /, "").replace(/</g, "&lt;");
    chatLog.appendChild(d);
  }
  if (e.kind === "step" && stepsEl) {
    let card = document.getElementById("step-live-" + e.step);
    if (!card) {
      card = document.createElement("div");
      card.className = "step running";
      card.id = "step-live-" + e.step;
      stepsEl.appendChild(card);
    }
    const done = e.status === "done";
    card.className = "step " + (done ? "done" : e.status === "failed" ? "failed" : "running");
    card.innerHTML = "<div class=n></div><div class=b><div class=nm>" + e.step.replace(/_/g, " ") +
      " <span class='pill " + (done ? "" : "live") + "'><span class=dot></span>" + e.status + "</span></div>" +
      "<div class=meta>" + (e.text || "") + "</div></div>";
  }
  if (e.kind === "run" && e.status === "done") {
    if (statusEl) { statusEl.className = "pill"; statusEl.innerHTML = "done"; }
    const b = document.getElementById("done-banner");
    if (b) b.innerHTML = "<div class=evbanner style='margin-top:16px'><div class=big>Run complete.</div>" +
      "<div class=muted>Report and cell explorer are ready.</div>" +
      "<a class=btn href='?tab=portal'>Open the explorer</a><a class='btn ghost' href='?tab=report'>Read the report</a></div>";
  }
  if (e.kind === "error" && statusEl) { statusEl.className = "pill err"; statusEl.innerHTML = "failed"; }
};
const mf = document.getElementById("msg-form");
if (mf) mf.onsubmit = async (ev) => {
  ev.preventDefault();
  const inp = document.getElementById("msg-in");
  if (!inp.value.trim()) return;
  await fetch("/api/runs/" + RID + "/message", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({text: inp.value})});
  inp.value = "";
};
