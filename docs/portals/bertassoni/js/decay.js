/* Spillover instrument: EDT wavefront over the real lattice + the measured decay curve,
   driven by one radius slider. Field pixels come from data/field.png (R = distance-to-
   footprint um, G = in-matrix flag, B = scaled log UMI); curves and every displayed number
   come from data/instruments.json + data/decay.json, all copied verbatim from the analysis.
   Nothing is re-fit in the browser; the only arithmetic is band accumulation. */
(function () {
"use strict";
var host = document.getElementById("decay"); if (!host) return;
var fcv = host.querySelector("canvas.dfield"), cv = host.querySelector("canvas.dcurve"), slider = host.querySelector("input[type=range]");
var big = host.querySelector(".dbig b"), bigsub = host.querySelector(".dbig small"), note = host.querySelector(".dnote");
var ctlBtn = host.querySelector("[data-dctl]"), badge = host.querySelector(".dbadge");
var showCtl = false;

Promise.all([
  fetch("data/decay.json").then(function (r) { return r.json(); }),
  fetch("data/instruments.json").then(function (r) { return r.json(); }),
  new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.src = "data/field.png"; }),
]).then(function (R0) {
  var D = R0[0], I = R0[1], fieldIm = R0[2];
  var xs = D.distance_um, obs = D.observed_mean_umi_per_bin, fit = D.fit_curve_umi_per_bin, nb = D.n_bins_per_band;
  var L = D.fit_exponential.L_um, Cf = D.fit_exponential.C, Af = D.fit_exponential.A, ci = D.bootstrap_L_um_ci95;
  var umiBand = xs.map(function (_, i) { return obs[i] * nb[i]; });
  var totUmi = umiBand.reduce(function (a, b) { return a + b; }, 0);
  function within(r) { var s = 0; for (var i = 0; i < xs.length; i++) { if (xs[i] - 5 < r) s += umiBand[i] * Math.min(1, Math.max(0, (r - (xs[i] - 5)) / 10)); } return s / totUmi; }
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  /* ---- field raster ---- */
  var GR = I.grid[0], GC = I.grid[1];
  var oc = document.createElement("canvas"); oc.width = GC; oc.height = GR;
  var og = oc.getContext("2d", { willReadFrequently: true });
  og.drawImage(fieldIm, 0, 0);
  var px = og.getImageData(0, 0, GC, GR).data;
  var out = og.createImageData(GC, GR), op = out.data;
  function paintField(r) {
    for (var i = 0; i < GC * GR; i++) {
      var d = px[4 * i], inm = px[4 * i + 1] > 127, u = px[4 * i + 2] / 255, j = 4 * i;
      if (!inm) { op[j] = 247; op[j + 1] = 245; op[j + 2] = 240; }
      else if (d === 0) { op[j] = 14; op[j + 1] = 94; op[j + 2] = 102; }          /* footprint: deep teal */
      else if (d <= r) { var k = 1 - d / Math.max(r, 1);                          /* wavefront: amber ramp */
        op[j] = 224 - 30 * (1 - k); op[j + 1] = 168 - 60 * (1 - k); op[j + 2] = 74; }
      else { var s2 = 215 - 55 * u; op[j] = s2 + 14; op[j + 1] = s2 + 7; op[j + 2] = s2 - 6; } /* lawn by UMI */
      op[j + 3] = 255;
    }
    og.putImageData(out, 0, 0);
    var r2 = fcv.getBoundingClientRect(); fcv.width = r2.width * dpr; fcv.height = r2.height * dpr;
    var g = fcv.getContext("2d"); g.imageSmoothingEnabled = false;
    var s = Math.min(fcv.width / GC, fcv.height / GR), w = GC * s, h = GR * s;
    g.clearRect(0, 0, fcv.width, fcv.height);
    g.drawImage(oc, (fcv.width - w) / 2, (fcv.height - h) / 2, w, h);
    g.font = (10 * dpr) + "px 'JetBrains Mono',monospace"; g.fillStyle = "#6b665c";
    g.fillText("wavefront at " + Math.round(r) + " µm from footprint edges", (fcv.width - w) / 2 + 4 * dpr, (fcv.height - h) / 2 + 14 * dpr);
  }

  /* ---- curve panel ---- */
  var P = { l: 54, r: 14, t: 18, b: 40 };
  function norm(cfg) { return cfg.obs.map(function (v) { return (v - cfg.C) / Math.max(cfg.A, 1e-9); }); }
  function drawCurve(r) {
    var W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    var ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    var x0 = P.l, x1 = W - P.r, y0 = H - P.b, y1 = P.t;
    var ymax = Math.ceil(Math.max.apply(null, obs) / 5) * 5, xmax = 200;
    function X(v) { return x0 + (x1 - x0) * v / xmax; } function Y(v) { return y0 - (y0 - y1) * v / ymax; }
    function Yn(v) { return y0 - (y0 - y1) * Math.max(0, Math.min(1.15, v)) / 1.15; }
    ctx.strokeStyle = "#e4ded1"; ctx.lineWidth = 1; ctx.font = "500 10px 'JetBrains Mono',monospace"; ctx.fillStyle = "#6b665c";
    if (showCtl) {
      [0, 0.25, 0.5, 0.75, 1].forEach(function (gv) { ctx.beginPath(); ctx.moveTo(x0, Yn(gv)); ctx.lineTo(x1, Yn(gv)); ctx.stroke(); ctx.textAlign = "right"; ctx.fillText(gv.toFixed(2), x0 - 8, Yn(gv) + 3); });
    } else
    for (var g2 = 0; g2 <= ymax; g2 += 10) { ctx.beginPath(); ctx.moveTo(x0, Y(g2)); ctx.lineTo(x1, Y(g2)); ctx.stroke(); ctx.textAlign = "right"; ctx.fillText(String(g2), x0 - 8, Y(g2) + 3); }
    for (g2 = 0; g2 <= xmax; g2 += 50) { ctx.textAlign = "center"; ctx.fillText(String(g2), X(g2), y0 + 16); }
    ctx.textAlign = "center"; ctx.fillText("DISTANCE FROM FOOTPRINT EDGE (µm)", (x0 + x1) / 2, y0 + 32);
    ctx.save(); ctx.translate(14, (y0 + y1) / 2); ctx.rotate(-Math.PI / 2);
    ctx.fillText(showCtl ? "NORMALISED DECAY SHAPE (0-1)" : "MEAN UMI / 8 µm BIN", 0, 0); ctx.restore();
    ctx.fillStyle = "rgba(20,128,138,.08)"; ctx.fillRect(x0, y1, X(Math.min(r, xmax)) - x0, y0 - y1);
    ctx.fillStyle = "rgba(201,138,46,.14)"; ctx.fillRect(X(ci[0]), y1, X(ci[1]) - X(ci[0]), y0 - y1);
    ctx.strokeStyle = "#c98a2e"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(L), y1); ctx.lineTo(X(L), y0); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#a07424"; ctx.textAlign = "left"; ctx.fillText("L = " + L.toFixed(1) + " µm", X(L) + 5, y1 + 10);
    if (!showCtl) {
      ctx.strokeStyle = "#b9b2a4"; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(x0, Y(Cf)); ctx.lineTo(x1, Y(Cf)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#8a8476"; ctx.fillText("FAR-FIELD FLOOR " + Cf.toFixed(1), x0 + 6, Y(Cf) - 5);
      ctx.strokeStyle = "#1c1a15"; ctx.lineWidth = 1.5; ctx.beginPath();
      fit.forEach(function (v, i) { var a = X(xs[i]), b2 = Y(v); i ? ctx.lineTo(a, b2) : ctx.moveTo(a, b2); }); ctx.stroke();
      ctx.fillStyle = "#14808A";
      obs.forEach(function (v, i) { ctx.beginPath(); ctx.arc(X(xs[i]), Y(v), 3.2, 0, 6.2832); ctx.fill(); });
    } else {
      /* normalised shapes: marker signal vs the two housekeeping controls */
      var mnorm = obs.map(function (v) { return (v - Cf) / Af; });
      var series = [["All signal", mnorm, "#14808A"],
                    ["ACTB (" + Math.round(I.controls.ACTB.total_umi).toLocaleString() + " UMIs)", norm(I.controls.ACTB), "#0E5E66"],
                    ["HPRT1 (" + Math.round(I.controls.HPRT1.total_umi).toLocaleString() + " UMIs)", norm(I.controls.HPRT1), "#C2185B"]];
      series.forEach(function (sr, k) {
        ctx.strokeStyle = sr[2]; ctx.lineWidth = k === 0 ? 2 : 1.4; ctx.setLineDash(k === 2 ? [3, 3] : []);
        ctx.beginPath(); sr[1].forEach(function (v, i) { var a = X(xs[i]), b2 = Yn(v); i ? ctx.lineTo(a, b2) : ctx.moveTo(a, b2); }); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = sr[2]; ctx.textAlign = "left"; ctx.fillText(sr[0].toUpperCase(), x0 + 6, y1 + 12 + 13 * k);
      });
    }
    ctx.strokeStyle = "#0E5E66"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(Math.min(r, xmax)), y1); ctx.lineTo(X(Math.min(r, xmax)), y0); ctx.stroke();
  }

  function update() {
    var r = parseFloat(slider.value);
    paintField(r); drawCurve(r);
    var w = within(r);
    var bi = Math.min(xs.length - 1, Math.max(0, Math.round((r - 5) / 10)));
    if (big) big.textContent = (100 * w).toFixed(1) + "%";
    if (bigsub) bigsub.textContent = "of off-footprint UMIs sit within " + Math.round(r) + " µm of a footprint · observed " + obs[bi].toFixed(1) + " UMIs/bin at that distance";
    if (note) note.innerHTML = "The fitted decay length is <b>" + L.toFixed(1) + " µm</b> (95% CI " + ci[0].toFixed(1) + "–" + ci[1].toFixed(1) + ", bootstrapped over footprints), falling to a far-field floor of <b>" + Cf.toFixed(1) + " UMIs per bin</b> that persists 200 µm out. Toggle the controls: ACTB's shape lands almost on the signal's; the sparser HPRT1 runs shorter — point estimates without their own CIs, so suggestive, not a formal test.";
  }
  if (ctlBtn) ctlBtn.addEventListener("click", function () {
    showCtl = !showCtl; ctlBtn.classList.toggle("on", showCtl);
    if (badge) badge.hidden = !showCtl;
    update();
  });
  slider.addEventListener("input", update);
  window.addEventListener("resize", update);
  update();
});
})();
