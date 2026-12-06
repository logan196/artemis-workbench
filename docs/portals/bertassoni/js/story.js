/* Artemis Biolabs portal: WebGL cell renderer, guided scroll story, hero, and segmentation panes.
   Every point is a real 8 um bin from the deposited Visium HD output; nothing is simulated. */
(function () {
"use strict";
var META = null, CACHE = {}, STORY = JSON.parse(document.getElementById("story-config").textContent);
function hex(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
function getMeta() { return META ? Promise.resolve(META) : fetch("data/meta.json").then(function (r) { return r.json(); }).then(function (m) { META = m; return m; }); }
function loadSection(id) {
  if (CACHE[id]) return CACHE[id];
  CACHE[id] = getMeta().then(function (m) {
    var s = m.sections.filter(function (q) { return q.id === id; })[0];
    return fetch(s.url).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var n = s.n, o = 0, d = { id: id, n: n, meta: s, genes: {} };
      d.x = new Float32Array(buf, o, n); o += 4 * n; d.y = new Float32Array(buf, o, n); o += 4 * n;
      d.fine = new Uint8Array(buf, o, n); o += n; d.maj = new Uint8Array(buf, o, n); o += n; d.niche = new Uint8Array(buf, o, n); o += n; d.flag = new Uint8Array(buf, o, n); o += n;
      m.genes.forEach(function (g) { d.genes[g] = new Uint8Array(buf, o, n); o += n; });
      /* principal-axis rotation so long strips of tissue lie horizontally (display only) */
      var mx = 0, my = 0, i; for (i = 0; i < n; i++) { mx += d.x[i]; my += d.y[i]; } mx /= n; my /= n;
      var sxx = 0, syy = 0, sxy = 0; for (i = 0; i < n; i += 7) { var ax = d.x[i] - mx, ay = d.y[i] - my; sxx += ax * ax; syy += ay * ay; sxy += ax * ay; }
      var th = 0.5 * Math.atan2(2 * sxy, sxx - syy), c = Math.cos(-th), si = Math.sin(-th);
      d.rot = function (x, y) { var ax = x - mx, ay = y - my; return [ax * c - ay * si, ax * si + ay * c]; };
      d.rx = new Float32Array(n); d.ry = new Float32Array(n); var b = [1e9, 1e9, -1e9, -1e9];
      for (i = 0; i < n; i++) { var r = d.rot(d.x[i], d.y[i]); d.rx[i] = r[0]; d.ry[i] = r[1]; if (r[0] < b[0]) b[0] = r[0]; if (r[1] < b[1]) b[1] = r[1]; if (r[0] > b[2]) b[2] = r[0]; if (r[1] > b[3]) b[3] = r[1]; }
      d.rb = b;
      return d;
    });
  });
  return CACHE[id];
}
var VS = "attribute vec2 p;attribute vec4 c;uniform vec2 cam;uniform float sc;uniform vec2 vp;uniform float ps;varying vec4 vc;void main(){vec2 q=(p-cam)*sc;gl_Position=vec4(q.x*2.0/vp.x,-q.y*2.0/vp.y,0.0,1.0);gl_PointSize=ps;vc=c;}";
var FS = "precision mediump float;varying vec4 vc;void main(){vec2 d=gl_PointCoord-0.5;if(dot(d,d)>0.25)discard;gl_FragColor=vec4(vc.rgb*vc.a,vc.a);}";
function Renderer(canvas, opts) {
  this.cv = canvas; this.opts = opts || {}; this.layers = []; this.cam = { x: 0, y: 0, s: 0.05 }; this.target = null; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
  var gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: true, alpha: true }); this.gl = gl;
  if (!gl) { this.fail = true; return; }
  function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  this.pr = pr; this.loc = { p: gl.getAttribLocation(pr, "p"), c: gl.getAttribLocation(pr, "c"), cam: gl.getUniformLocation(pr, "cam"), sc: gl.getUniformLocation(pr, "sc"), vp: gl.getUniformLocation(pr, "vp"), ps: gl.getUniformLocation(pr, "ps") };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  var self = this; this.resize(); window.addEventListener("resize", function () { self.resize(); self.draw(); });
}
Renderer.prototype.resize = function () {
  var r = this.cv.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
  this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
};
Renderer.prototype.setLayers = function (layers) {
  var gl = this.gl; if (!gl) return;
  this.layers.forEach(function (L) { gl.deleteBuffer(L.pb); gl.deleteBuffer(L.cb); });
  this.layers = layers.map(function (L) {
    var pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, L.pos, gl.STATIC_DRAW);
    var cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, L.col, gl.STATIC_DRAW);
    return { pb: pb, cb: cb, n: L.n };
  });
};
Renderer.prototype.draw = function () {
  var gl = this.gl; if (!gl) return; var self = this;
  gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(this.loc.cam, this.cam.x, this.cam.y); gl.uniform1f(this.loc.sc, this.cam.s * this.dpr); gl.uniform2f(this.loc.vp, this.cv.width, this.cv.height);
  var cellUm = this.opts.cellUm || 9, ps = Math.max((this.opts.minPx || 2.2) * this.dpr, Math.min(22 * this.dpr, this.cam.s * cellUm * this.dpr)); gl.uniform1f(this.loc.ps, ps);
  this.layers.forEach(function (L) {
    gl.bindBuffer(gl.ARRAY_BUFFER, L.pb); gl.enableVertexAttribArray(self.loc.p); gl.vertexAttribPointer(self.loc.p, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, L.cb); gl.enableVertexAttribArray(self.loc.c); gl.vertexAttribPointer(self.loc.c, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, L.n);
  });
  if (this.onDraw) this.onDraw();
};
Renderer.prototype.fly = function (cam, ms) {
  var self = this, a = { x: this.cam.x, y: this.cam.y, s: this.cam.s }, t0 = performance.now();
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !ms) { this.cam = cam; this.draw(); return; }
  var tok = this.tok = (this.tok || 0) + 1;
  function step(now) {
    if (tok !== self.tok) return;
    var t = Math.min(1, (now - t0) / ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    var ls = Math.log(a.s) + (Math.log(cam.s) - Math.log(a.s)) * e;
    self.cam = { x: a.x + (cam.x - a.x) * e, y: a.y + (cam.y - a.y) * e, s: Math.exp(ls) }; self.draw();
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
};
Renderer.prototype.fit = function (box, pad) {
  pad = pad || 0.08; var bw = box[2] - box[0], bh = box[3] - box[1];
  var s = Math.min(this.w * (1 - 2 * pad) / bw, this.h * (1 - 2 * pad) / bh);
  return { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, s: s };
};
/* colouring */
var GREY = [0.74, 0.72, 0.68];
function colorFor(d, i, mode, m, hl) {
  var c, a = 0.92, k;
  if (mode === "major") { k = d.maj[i]; c = hex(m.major_colors[k]); if (hl && hl.major && hl.major.indexOf(k) < 0) { c = GREY; a = 0.28; } }
  else if (mode === "niche") { k = d.niche[i]; c = hex(m.niche_colors[k]); if (hl && hl.niche && hl.niche.indexOf(k) < 0) { c = GREY; a = 0.26; } }
  else if (mode === "interface") {
    var IF = STORY.iface; if (d.flag[i] & 1) { c = hex(IF.flag[0]); a = 1; } else if (m.epi_major.indexOf(d.maj[i]) >= 0) { c = hex(IF.epi[0]); a = 0.5; } else if (m.imm_major.indexOf(d.maj[i]) >= 0) { c = hex(IF.imm[0]); a = 0.35; } else { c = GREY; a = 0.22; }
  }
  else if (mode.indexOf("gene:") === 0) { var v = d.genes[mode.slice(5)][i] / 255; if (v <= 0) { c = GREY; a = 0.22; } else { var t = Math.min(1, v); c = [0.05 + 0.85 * t, 0.50 - 0.25 * t + 0.0, 0.54 - 0.30 * t]; c = mix(hex("#9fd8cf"), hex("#7a1240"), t); a = 0.35 + 0.65 * t; } }
  else { k = d.fine[i]; c = hex(m.fine_colors[k]); if (hl && hl.fine && hl.fine.indexOf(k) < 0) { c = GREY; a = 0.26; } }
  return [c[0], c[1], c[2], a];
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function V(d, rot) { return rot ? { x: d.rx, y: d.ry, b: d.rb, t: d.rot } : { x: d.x, y: d.y, b: d.meta.bbox, t: function (x, y) { return [x, y]; } }; }
function buildLayers(ds, mode, m, hl, layout, rot) {
  return ds.map(function (d, j) {
    var n = d.n, pos = new Float32Array(2 * n), col = new Float32Array(4 * n), ox = layout[j].ox, oy = layout[j].oy;
    var order = [];
    for (var i = 0; i < n; i++) order.push(i);
    var al = new Float32Array(n), cc = [];
    for (i = 0; i < n; i++) { var c = colorFor(d, i, mode, m, hl); cc.push(c); al[i] = c[3]; }
    order.sort(function (p, q) { return al[p] - al[q]; }); /* draw faint first, highlighted on top */
    var v = V(d, rot); for (var r = 0; r < n; r++) { i = order[r]; pos[2 * r] = v.x[i] - v.b[0] + ox; pos[2 * r + 1] = v.y[i] - v.b[1] + oy; var c2 = cc[i]; col.set(c2, 4 * r); }
    return { pos: pos, col: col, n: n };
  });
}
function layoutFor(ds, gap, rot, stack) {
  var ox = 0, oy = 0, L = [];
  ds.forEach(function (d) { var b = V(d, rot).b, w = b[2] - b[0], h = b[3] - b[1]; L.push({ ox: ox, oy: oy, w: w, h: h }); if (stack) oy += h + gap; else ox += w + gap; });
  return L;
}
function legendHTML(mode, m, hl, title) {
  var h = '<div class="lt">' + (title || "") + "</div>";
  function item(c, t) { return '<div class="li"><i style="background:' + c + '"></i>' + t + "</div>"; }
  if (mode === "major") m.major.forEach(function (t, k) { if (!hl || !hl.major || hl.major.indexOf(k) >= 0) h += item(m.major_colors[k], t); });
  else if (mode === "niche") m.niche_names.forEach(function (t, k) { if (!hl || !hl.niche || hl.niche.indexOf(k) >= 0) h += item(m.niche_colors[k], "N" + k + ": " + t); });
  else if (mode === "interface") { var IF = STORY.iface; h += item(IF.flag[0], IF.flag[1]) + item(IF.epi[0], IF.epi[1]) + item(IF.imm[0], IF.imm[1]) + item("#cfc8bc", "everything else"); }
  else if (mode.indexOf("gene:") === 0) { h += '<div class="li"><i style="background:#9fd8cf"></i>low</div><div class="li"><i style="background:#7a1240"></i>high (98th percentile)</div><div class="li"><i style="background:#cfc8bc"></i>not detected</div>'; }
  else m.fine.forEach(function (t, k) { if (!hl || !hl.fine || hl.fine.indexOf(k) >= 0) h += item(m.fine_colors[k], t); });
  return h;
}
/* polygons overlay */
var CROPS = {};
function loadCrop(id) { if (!CROPS[id]) CROPS[id] = getMeta().then(function (m) { return fetch(m.crops[id].url).then(function (r) { return r.json(); }); }); return CROPS[id]; }
function drawPolys(ctx, crop, m, toScreen, dpr, alpha) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = "round";
  crop.cells.forEach(function (c) {
    var col = c[0] >= 0 ? m.fine_colors[c[0]] : "#bbb", v = c[1]; ctx.beginPath();
    for (var i = 0; i < v.length; i += 2) { var p = toScreen(v[i], v[i + 1]); if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    ctx.closePath(); ctx.fillStyle = col + "55"; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.2 * dpr; ctx.stroke();
  });
  crop.nuclei.forEach(function (c) {
    var v = c[1]; ctx.beginPath();
    for (var i = 0; i < v.length; i += 2) { var p = toScreen(v[i], v[i + 1]); if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    ctx.closePath(); ctx.fillStyle = "rgba(58,44,104,0.55)"; ctx.fill();
  });
  ctx.restore();
}
/* ---------------- story */
function Story() {
  var stage = document.getElementById("stage"); if (!stage) return;
  var cv = stage.querySelector("canvas.gl"), ov = stage.querySelector("canvas.ov"), leg = stage.querySelector(".legend"), hud = stage.querySelector(".hud"), scl = stage.querySelector(".scale");
  var R = new Renderer(cv, { cellUm: STORY.cellUm || 9 }); if (R.fail) { hud.textContent = "WebGL is not available in this browser; see the figures below."; return; }
  var ROT = !!STORY.rotate, STACK = !!STORY.stack; var octx = ov.getContext("2d"), cur = null, curLayout = null, curDs = null, labels = [];
  function resizeOv() { var r = ov.getBoundingClientRect(); ov.width = r.width * R.dpr; ov.height = r.height * R.dpr; }
  resizeOv(); window.addEventListener("resize", resizeOv);
  function toScreenFor(j) { return function (x, y) { var d = curDs[j], L = curLayout[j], v = V(d, ROT), p = v.t(x, y); var wx = p[0] - v.b[0] + L.ox, wy = p[1] - v.b[1] + L.oy; return [((wx - R.cam.x) * R.cam.s + R.w / 2) * R.dpr, ((wy - R.cam.y) * R.cam.s + R.h / 2) * R.dpr]; }; }
  R.onDraw = function () {
    octx.clearRect(0, 0, ov.width, ov.height);
    if (cur && cur.polygons && curDs) {
      var a = Math.max(0, Math.min(1, (R.cam.s - 0.8) / 1.2));
      if (a > 0) curDs.forEach(function (d, j) { if (cur._crop && cur._crop[d.id]) drawPolys(octx, cur._crop[d.id], META, toScreenFor(j), R.dpr, a); });
    }
    var um = niceScale(R.cam.s); scl.innerHTML = '<div style="width:' + (um * R.cam.s) + 'px"></div>' + um + " &micro;m";
    labels.forEach(function (lb) { var L = curLayout[lb.j], d = curDs[lb.j]; var sx = ((L.ox + L.w / 2) - R.cam.x) * R.cam.s + R.w / 2, sy = (L.oy - R.cam.y) * R.cam.s + R.h / 2; lb.el.style.left = sx + "px"; lb.el.style.top = Math.max(8, sy - 34) + "px"; });
  };
  function niceScale(s) { var target = 110 / s, p = Math.pow(10, Math.floor(Math.log10(target))), n = [1, 2, 5, 10].map(function (k) { return k * p; }).filter(function (v) { return v <= target; }); return n[n.length - 1] || p; }
  function apply(st) {
    cur = st; hud.textContent = "loading real cells...";
    Promise.all([getMeta()].concat(st.sections.map(loadSection))).then(function (res) {
      if (cur !== st) return;
      var m = res[0], ds = res.slice(1); curDs = ds; curLayout = layoutFor(ds, STORY.gap || 500, ROT, STACK);
      R.setLayers(buildLayers(ds, st.color, m, st.highlight, curLayout, ROT));
      leg.innerHTML = legendHTML(st.color, m, st.highlight, st.legendTitle);
      labels.forEach(function (lb) { lb.el.remove(); }); labels = [];
      if (ds.length > 1 || st.labelSections) ds.forEach(function (d, j) { var el = document.createElement("div"); el.className = "sec-label"; el.textContent = d.meta.label || (d.id + " (" + d.meta.genotype + ")"); stage.appendChild(el); labels.push({ el: el, j: j }); });
      var total = ds.reduce(function (a, d) { return a + d.n; }, 0);
      hud.innerHTML = st.hud || (total.toLocaleString() + " real cells &middot; " + ds.map(function (d) { return d.id; }).join(" + "));
      var cam;
      if (st.view && st.view.crop) { var j = 0; ds.forEach(function (d, k) { if (d.id === st.view.crop) j = k; }); var b = m.crops[st.view.crop].box, d0 = ds[j], L = curLayout[j], v0 = V(d0, ROT);
        var cs = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map(function (q) { return v0.t(q[0], q[1]); });
        var xs = cs.map(function (q) { return q[0]; }), ys = cs.map(function (q) { return q[1]; }), cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2 - v0.b[0] + L.ox, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2 - v0.b[1] + L.oy, half = (b[2] - b[0]) / 2;
        cam = R.fit([cx - half, cy - half, cx + half, cy + half], st.view.pad || 0.04); }
      else { var W2 = Math.max.apply(null, curLayout.map(function (q) { return q.ox + q.w; })), H2 = Math.max.apply(null, curLayout.map(function (q) { return q.oy + q.h; })); cam = R.fit([0, (labels.length ? -260 : 0), W2, H2], 0.05);
        var lb = leg.offsetTop + leg.offsetHeight + 12, th = (H2 + (labels.length ? 260 : 0)) * cam.s; if (lb > 0 && th < R.h - lb - 10) cam.y -= (lb / 2) / cam.s; }
      if (st.polygons) { st._crop = {}; Promise.all(ds.filter(function (d) { return m.crops[d.id]; }).map(function (d) { return loadCrop(d.id).then(function (c) { st._crop[d.id] = c; }); })).then(function () { R.draw(); }); }
      R.fly(cam, 1100);
    });
  }
  var steps = Array.prototype.slice.call(document.querySelectorAll(".step"));
  var active = -1;
  function pick() {
    var mid = window.innerHeight * (window.innerWidth < 900 ? 0.75 : 0.5), best = 0, bd = 1e9;
    steps.forEach(function (s, i) { var r = s.querySelector(".box").getBoundingClientRect(), c = (r.top + r.bottom) / 2, dd = Math.abs(c - mid); if (dd < bd) { bd = dd; best = i; } });
    if (best !== active) { active = best; steps.forEach(function (s, i) { s.classList.toggle("on", i === best); }); apply(STORY.steps[best]); }
  }
  window.addEventListener("scroll", function () { if (!pick._r) { pick._r = requestAnimationFrame(function () { pick._r = 0; pick(); }); } }, { passive: true });
  pick();
}
/* ---------------- hero: one real section, slow drift */
function Hero() {
  var host = document.getElementById("heroviz"); if (!host) return;
  var cv = host.querySelector("canvas"), R = new Renderer(cv, { cellUm: STORY.cellUm || 9 }); if (R.fail) return;
  var H = STORY.hero;
  Promise.all([getMeta(), loadSection(H.section)]).then(function (res) {
    var m = res[0], d = res[1], L = layoutFor([d], 0, false, false);
    R.setLayers(buildLayers([d], H.color || "fine", m, null, L, false));
    var full = R.fit([0, 0, L[0].w, L[0].h], 0.04); R.cam = full; R.draw();
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; if (reduce) return;
    var t0 = performance.now(), b = m.crops[H.zoomCrop] && m.crops[H.zoomCrop].box;
    var zc = b ? { x: (b[0] + b[2]) / 2 - d.meta.bbox[0], y: (b[1] + b[3]) / 2 - d.meta.bbox[1] } : { x: full.x, y: full.y };
    function loop(now) {
      if (!document.body.contains(cv)) return;
      var r = host.getBoundingClientRect(); if (r.bottom < 0) { requestAnimationFrame(loop); return; }
      var t = ((now - t0) / 16000) % 1, e = 0.5 - 0.5 * Math.cos(t * 2 * Math.PI);
      R.cam = { x: full.x + (zc.x - full.x) * e, y: full.y + (zc.y - full.y) * e, s: Math.exp(Math.log(full.s) + (Math.log(full.s * 4.5) - Math.log(full.s)) * e) }; R.draw();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });
}
/* ---------------- segmentation panes (real cell and nucleus outlines) */
function Panes() {
  document.querySelectorAll(".pane[data-crop]").forEach(function (pane) {
    var cv = pane.querySelector("canvas"), id = pane.getAttribute("data-crop");
    Promise.all([getMeta(), loadCrop(id)]).then(function (res) {
      var m = res[0], crop = res[1], dpr = Math.min(window.devicePixelRatio || 1, 2);
      function draw() { var r = cv.getBoundingClientRect(); cv.width = r.width * dpr; cv.height = r.height * dpr; var ctx = cv.getContext("2d"); ctx.fillStyle = "#fbfaf6"; ctx.fillRect(0, 0, cv.width, cv.height);
        var b = crop.box, s = Math.min(cv.width / (b[2] - b[0]), cv.height / (b[3] - b[1]));
        drawPolys(ctx, crop, m, function (x, y) { return [(x - b[0]) * s, (y - b[1]) * s]; }, dpr, 1);
        ctx.fillStyle = "#1c1a15"; ctx.fillRect(cv.width - 20 * dpr - 50 * s, cv.height - 18 * dpr, 50 * s, 3 * dpr); ctx.font = (11 * dpr) + "px JetBrains Mono, monospace"; ctx.fillText("50 \u00b5m", cv.width - 20 * dpr - 50 * s, cv.height - 24 * dpr); }
      draw(); window.addEventListener("resize", draw);
    });
  });
}
function startMap(){ getMeta().then(function (m) { m.epi_major = STORY.epiMajor || []; m.imm_major = STORY.immMajor || []; Hero(); Story(); Panes(); }); }
function afterIntro(fn){
  if (!document.querySelector(".ap-intro") && !document.body.classList.contains("ap-intro-on")) { fn(); return; }
  var done=false, fin=function(){ if(done) return; done=true; fn(); };
  var obs=new MutationObserver(function(){ if(!document.querySelector(".ap-intro")) { obs.disconnect(); fin(); } });
  obs.observe(document.documentElement, {childList:true, subtree:true});
  setTimeout(fin, 8000);
}
document.addEventListener("DOMContentLoaded", function () { afterIntro(startMap); });
})();
