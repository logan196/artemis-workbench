/* Three more data-driven instruments. Every displayed number comes from
   data/instruments.json (verbatim copies of the audited analysis outputs).
   All honor prefers-reduced-motion: animations become stepped states. */
(function () {
"use strict";
var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
fetch("data/instruments.json").then(function (r) { return r.json(); }).then(function (I) {

  /* ===== Percolation sweep (threshold -> connected components) ===== */
  (function () {
    var host = document.getElementById("perc"); if (!host) return;
    var img = host.querySelector("img"), sl = host.querySelector("input[type=range]");
    var ro = host.querySelector(".perc-ro");
    var F = I.percolation;
    sl.max = F.length - 1;
    F.forEach(function (f) { var pre = new Image(); pre.src = f.png; });
    function set(i) {
      var f = F[i];
      img.src = f.png;
      ro.innerHTML =
        "<li><span>Threshold</span><b>" + f.label + " · ≥" + f.threshold_umi + " UMIs</b></li>" +
        "<li><span>Connected components</span><b>" + f.n_components.toLocaleString() + "</b></li>" +
        "<li><span>Largest component holds</span><b>" + Math.round(100 * f.largest_frac) + "% of kept bins" + (f.percolates ? " — percolated" : "") + "</b></li>" +
        (f.off_share != null ? "<li><span>Raw off-footprint share</span><b>" + f.off_share + "% (swings with threshold)</b></li>" : "") +
        (f.enrichment != null ? "<li><span>Density enrichment</span><b>" + f.enrichment + "× (stays put)</b></li>" : "");
    }
    sl.addEventListener("input", function () { set(+sl.value); });
    set(+sl.value);
  })();

  /* ===== Purity leakage morph (naive 37 um reassignment) ===== */
  (function () {
    var host = document.getElementById("purity"); if (!host) return;
    var cv = host.querySelector("canvas"), btnB = host.querySelector("[data-pb]"), btnA = host.querySelector("[data-pa]");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rows = I.purity.slice().sort(function (a, b) { return b.n_footprints - a.n_footprints; });
    var NICE = { myoepithelial: "Myoepithelial", luminal_epithelial: "Luminal epithelial", fibroblast: "Fibroblast",
                 endothelial_HUVEC: "Endothelial (HUVEC)", macrophage: "Macrophage",
                 mesenchymal_MDA231: "MDA-MB-231", basal_MCF10A: "MCF10A (basal)" };
    var k = 0, target = 0, raf = 0;
    function draw() {
      var W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
      var ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      var left = 168, right = 150, bw = W - left - right, rh = (H - 30) / rows.length;
      ctx.font = "500 11px Inter,sans-serif";
      rows.forEach(function (rw, i) {
        var y = 18 + i * rh, h = Math.min(20, rh - 12);
        var pb = rw.purity_before, pa = rw.purity_after_reassignment;
        var p = pb + (pa - pb) * k;
        ctx.fillStyle = "#3d3a33"; ctx.textAlign = "right"; ctx.fillText(NICE[rw["class"]] || rw["class"], left - 10, y + h - 5);
        ctx.fillStyle = "#6b665c"; ctx.font = "500 9.5px 'JetBrains Mono',monospace";
        ctx.fillText("n=" + rw.n_footprints, left - 10, y + h + 8);
        ctx.font = "500 11px Inter,sans-serif";
        /* track */
        ctx.fillStyle = "#efeadf"; ctx.fillRect(left, y, bw, h);
        /* native purity (teal) */
        ctx.fillStyle = "#14808A"; ctx.fillRect(left, y, bw * p, h);
        /* lawn inflow (amber) = lost purity */
        var lost = Math.max(0, pb - p);
        ctx.fillStyle = "#e0a84a"; ctx.fillRect(left + bw * p, y, bw * lost, h);
        ctx.fillStyle = "#1c1a15"; ctx.textAlign = "left"; ctx.font = "600 11px 'JetBrains Mono',monospace";
        ctx.fillText((100 * p).toFixed(0) + "%", left + bw * Math.max(p, 0.02) + 6, y + h - 5);
        ctx.font = "500 11px Inter,sans-serif";
      });
      ctx.fillStyle = "#6b665c"; ctx.textAlign = "left"; ctx.font = "500 10px 'JetBrains Mono',monospace";
      ctx.fillText(("marker purity per footprint class · " + (k < 0.5 ? "BEFORE reassignment" : "AFTER naive " + I.halo_um + " µm reassignment")), left, H - 2);
    }
    function go(t) {
      target = t;
      if (btnB) btnB.classList.toggle("on", t === 0);
      if (btnA) btnA.classList.toggle("on", t === 1);
      if (reduced) { k = t; draw(); return; }
      cancelAnimationFrame(raf);
      (function step() {
        k += (target - k) * 0.12;
        if (Math.abs(target - k) < 0.004) { k = target; draw(); return; }
        draw(); raf = requestAnimationFrame(step);
      })();
    }
    if (btnB) btnB.addEventListener("click", function () { go(0); });
    if (btnA) btnA.addEventListener("click", function () { go(1); });
    window.addEventListener("resize", draw);
    draw();
    /* auto-demo once when scrolled into view */
    if (!reduced && "IntersectionObserver" in window) {
      var fired = false;
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting && !fired) { fired = true; setTimeout(function () { go(1); }, 900); } });
      }, { threshold: 0.4 }).observe(host);
    }
  })();

  /* ===== Directional drift overlay on the ground-truth comparator ===== */
  (function () {
    var box = document.getElementById("cmp"), chip = document.querySelector("[data-flow]");
    if (!box || !chip) return;
    var cv = document.createElement("canvas");
    cv.className = "flowcv"; cv.setAttribute("aria-hidden", "true"); box.appendChild(cv);
    var on = false, raf = 0, parts = [];
    var g = I.gradient, mag = Math.hypot(g.beta_x, g.beta_y);
    var dx = g.beta_x / mag, dy = g.beta_y / mag; /* downhill fitted direction */
    function resize() { var r = box.getBoundingClientRect(); cv.width = r.width; cv.height = r.height; }
    function seed() { parts = []; for (var i = 0; i < 160; i++) parts.push({ x: Math.random() * cv.width, y: Math.random() * cv.height, a: 0.2 + Math.random() * 0.5 }); }
    function step() {
      var ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = "rgba(14,94,102,.55)"; ctx.lineWidth = 1.2;
      parts.forEach(function (p) {
        ctx.globalAlpha = p.a;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - dx * 14, p.y - dy * 14); ctx.stroke();
        p.x += dx * 1.4; p.y += dy * 1.4;
        if (p.x < -20 || p.x > cv.width + 20 || p.y < -20 || p.y > cv.height + 20) { p.x = Math.random() * cv.width; p.y = Math.random() * cv.height; }
      });
      ctx.globalAlpha = 1;
      if (on && !reduced) raf = requestAnimationFrame(step);
    }
    chip.addEventListener("click", function () {
      on = !on; chip.classList.toggle("on", on); cv.style.display = on ? "block" : "none";
      if (on) { resize(); seed(); step(); } else cancelAnimationFrame(raf);
    });
    window.addEventListener("resize", function () { if (on) { resize(); seed(); } });
  })();
});
})();
