const es = new EventSource("/api/runs/" + RID + "/events");
const log = document.getElementById("live-log");
es.onmessage = (m) => {
  const e = JSON.parse(m.data);
  const d = document.createElement("div");
  d.className = "ev " + e.kind;
  const t = new Date(e.t * 1000).toLocaleTimeString();
  d.innerHTML = "<span class='slate mono'>" + t + "</span> " + (e.text || "");
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
  if (e.status === "done" && e.kind === "run") { document.getElementById("run-status").textContent = "done"; }
  if (e.status === "failed") { document.getElementById("run-status").textContent = "failed"; }
};
document.getElementById("msg-form").onsubmit = async (ev) => {
  ev.preventDefault();
  const inp = document.getElementById("msg-in");
  await fetch("/api/runs/" + RID + "/message", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({text: inp.value})});
  inp.value = "";
};
