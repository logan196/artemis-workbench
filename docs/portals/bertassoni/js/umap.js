/* Expression space: standalone WebGL scatter of the Leiden/UMAP embedding (data/umap.bin).
   Every point is a real 8 um bin; coordinates, clusters and gene channels are computed
   offline (portal-build/make_umap.py) and only rendered here. Wheel zooms, drag pans. */
(function () {
"use strict";
var host = document.getElementById("uspace"); if (!host) return;
var cv = host.querySelector("canvas"), leg = host.querySelector(".ulegend"), hud = host.querySelector(".uhud");
var VS = "attribute vec2 p;attribute vec4 c;uniform vec2 cam;uniform float sc;uniform vec2 vp;uniform float ps;varying vec4 vc;void main(){vec2 q=(p-cam)*sc;gl_Position=vec4(q.x*2.0/vp.x,-q.y*2.0/vp.y,0.0,1.0);gl_PointSize=ps;vc=c;}";
var FS = "precision mediump float;varying vec4 vc;void main(){vec2 d=gl_PointCoord-0.5;if(dot(d,d)>0.25)discard;gl_FragColor=vec4(vc.rgb*vc.a,vc.a);}";
function hex(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
var GREY = [0.84, 0.82, 0.78], LO = hex("#9fd8cf"), HI = hex("#7a1240");

Promise.all([fetch("data/umap_meta.json").then(function (r) { return r.json(); }),
             fetch("data/umap.bin").then(function (r) { return r.arrayBuffer(); })]).then(function (res) {
  var m = res[0], buf = res[1], n = m.n, o = 0;
  var x = new Float32Array(buf, o, n); o += 4 * n;
  var y = new Float32Array(buf, o, n); o += 4 * n;
  var clu = new Uint8Array(buf, o, n); o += n;
  var cls = new Uint8Array(buf, o, n); o += n;
  var genes = {};
  m.genes.forEach(function (g) { genes[g] = new Uint8Array(buf, o, n); o += n; });

  var gl = cv.getContext("webgl", { antialias: true, premultipliedAlpha: true, alpha: true });
  if (!gl) { hud.textContent = "WebGL unavailable - see the UMAP figure above."; return; }
  function sh(t, s) { var q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  var loc = { p: gl.getAttribLocation(pr, "p"), c: gl.getAttribLocation(pr, "c"), cam: gl.getUniformLocation(pr, "cam"), sc: gl.getUniformLocation(pr, "sc"), vp: gl.getUniformLocation(pr, "vp"), ps: gl.getUniformLocation(pr, "ps") };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  var dpr = Math.min(window.devicePixelRatio || 1, 2), W, H;
  function resize() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; }
  resize(); window.addEventListener("resize", function () { resize(); draw(); });

  var pb = gl.createBuffer(), cb = gl.createBuffer();
  var pos = new Float32Array(2 * n);
  for (var i = 0; i < n; i++) { pos[2 * i] = x[i]; pos[2 * i + 1] = -y[i]; }
  gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);

  var b = m.bbox, cx = (b[0] + b[2]) / 2, cy = -(b[1] + b[3]) / 2;
  var fit = Math.min(520 * 0.92 / (b[2] - b[0]), 520 * 0.92 / (b[3] - b[1]));
  var cam = { x: cx, y: cy, s: 0 };
  function fitCam() { cam = { x: cx, y: cy, s: Math.min(W * 0.92 / (b[2] - b[0]), H * 0.92 / (b[3] - b[1])) }; }
  fitCam();

  var mode = "clu";
  function colors() {
    var col = new Float32Array(4 * n), i, c, a;
    for (i = 0; i < n; i++) {
      if (mode === "clu") { c = hex(m.clusters[clu[i]] ? m.clusters[clu[i]].color : "#8C8C8C"); a = 0.85; }
      else if (mode === "cls") { c = hex(m.classes[cls[i]].color); a = 0.85; }
      else { var v = genes[mode][i] / 255; if (v <= 0) { c = GREY; a = 0.25; } else { c = mix(LO, HI, Math.min(1, v)); a = 0.3 + 0.7 * v; } }
      col[4 * i] = c[0]; col[4 * i + 1] = c[1]; col[4 * i + 2] = c[2]; col[4 * i + 3] = a;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW);
  }
  function draw() {
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(loc.cam, cam.x, cam.y); gl.uniform1f(loc.sc, cam.s * dpr); gl.uniform2f(loc.vp, cv.width, cv.height);
    gl.uniform1f(loc.ps, Math.max(2.2 * dpr, Math.min(10 * dpr, cam.s * 0.12 * dpr)));
    gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.enableVertexAttribArray(loc.p); gl.vertexAttribPointer(loc.p, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.enableVertexAttribArray(loc.c); gl.vertexAttribPointer(loc.c, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, n);
  }
  function legend() {
    function item(c, t) { return '<div class="li"><i style="background:' + c + '"></i>' + t + "</div>"; }
    var h = "";
    if (mode === "clu") { h = '<div class="lt">Expression clusters (k-means), dominant class</div>'; m.clusters.forEach(function (q) { h += item(q.color, q.label + " · " + q.n.toLocaleString()); }); }
    else if (mode === "cls") { h = '<div class="lt">Bin class from the marker analysis</div>'; m.classes.forEach(function (q) { h += item(q.color, q.label); }); }
    else { h = '<div class="lt">' + mode + ", log-normalised</div>" + item("#9fd8cf", "low") + item("#7a1240", "high (98th pct)") + item("#d5cfc4", "not detected"); }
    leg.innerHTML = h;
  }
  function set(mo) {
    mode = mo; colors(); legend(); draw();
    document.querySelectorAll("#space [data-umode]").forEach(function (bt) { bt.classList.toggle("on", bt.dataset.umode === mo); });
  }
  document.querySelectorAll("#space [data-umode]").forEach(function (bt) { bt.addEventListener("click", function () { set(bt.dataset.umode); }); });

  /* pan + zoom */
  var dragging = false, lx = 0, ly = 0;
  cv.addEventListener("pointerdown", function (e) { dragging = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", function (e) { if (!dragging) return; cam.x -= (e.clientX - lx) / cam.s; cam.y -= (e.clientY - ly) / cam.s; lx = e.clientX; ly = e.clientY; draw(); });
  ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function () { dragging = false; }); });
  cv.addEventListener("wheel", function (e) { e.preventDefault(); var k = Math.exp(-e.deltaY * 0.0015); cam.s = Math.max(fit * 0.4, Math.min(cam.s * k, fit * 60)); draw(); }, { passive: false });
  var rbtn = host.querySelector(".ureset"); if (rbtn) rbtn.addEventListener("click", function () { fitCam(); draw(); });

  hud.textContent = n.toLocaleString() + " real 8 µm bins in expression space · scroll to zoom, drag to pan";
  set("clu");
});
})();
