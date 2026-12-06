(() => {
'use strict';
async function fetchRetry(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
      lastErr = new Error('HTTP ' + r.status);
    } catch (e) { lastErr = e; }
    await new Promise(res => setTimeout(res, 250 * (i + 1)));
  }
  throw lastErr;
}


function hexToRgb(hex) {
  const h = (hex || '#888888').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const fmt = n => new Intl.NumberFormat('en-US').format(n);

class ArtemisAtlas3D {
  constructor(container, hooks = {}) {
    this.container = container;
    this.hooks = hooks;
    this.manifest = null;
    this.loaded = 0;
    this.maxCells = window.innerWidth <= 920 ? 500000 : 1000000;
    this.pos = null;       // Float32Array (maxCells * 3) in normalized [-1,1]
    this.rawMM = null;     // Float32Array (maxCells * 3) in CCFv3 mm
    this.nt = null;        // Uint8Array
    this.cls = null;       // Uint8Array
    this.sub = null;       // Uint16Array
    this.genes = null;     // Uint32Array (8 x 4-bit)
    this.rgba = null;      // Uint8Array (maxCells * 4)

    this.state = {
      mode: 'nt',          // 'nt' | 'class' | 'subclass' | 'gene' | 'dual'
      geneA: 6,            // Slc6a3 dopamine
      geneB: 7,            // Slc6a4 serotonin
      hideNonNeuronal: false,
      sliceAxis: 'z',      // 'z' coronal (A-P), 'x' sagittal (L-R), 'y' horizontal (D-V)
      slicePos: 7.5,       // mm
      sliceWidth: 16.0,    // mm (>=15.5 means whole brain)
      ghostContext: true,
      focusType: null,     // null | { kind: 'class'|'subclass', id: number, name: string }
      autoRotate: false,
      pointScale: 1.0,
    };

    // Camera orbit state
    this.cam = {
      yaw: 0.74, pitch: 0.28, dist: 2.68,
      tx: 0, ty: 0, tz: 0,
      tYaw: 0.74, tPitch: 0.28, tDist: 2.68,
      tTx: 0, tTy: 0, tTz: 0,
      lerping: false
    };

    this.gl = null;
    this.prog = null;
    this.posBuf = null;
    this.colBuf = null;
    this.colorDirty = true;
    this.posDirty = false;
    this.frameDirty = true;
    this.lastFrameMs = 8;
    this.interacting = false;
    this.rafId = 0;
    this.destroyed = false;
    this.lastSlabCount = 0;

    this.buildDOM();
    this.initGL();
    this.bindInteraction();
    this.loadData();
    this.loop();
  }

  buildDOM() {
    this.container.innerHTML = `
      <div class="atlas-shell">
        <div class="atlas-stage" id="atlasStage">
          <div class="atlas-stream-bar"><i id="atlasStreamFill"></i></div>
          <canvas class="atlas-canvas" id="atlasCanvas" aria-label="Interactive 3D whole-mouse-brain MERFISH atlas"></canvas>
          <div class="atlas-hud-tl">
            <div class="atlas-tag" id="atlasTag">ALLEN BRAIN CELL ATLAS · CCFv3 (mm)</div>
            <div class="atlas-metric" id="atlasMetric">Loading 3,938,808-cell index…</div>
            <div class="atlas-submetric" id="atlasSubmetric">MERFISH-C57BL6J-638850 · 59 coronal sections</div>
          </div>
          <div class="atlas-hud-bl">
            <div class="slab-bar-wrap">
              <div class="slab-bar-head">
                <span id="slabTitle">Whole brain · all sections</span>
                <b id="slabCount">—</b>
              </div>
              <div class="slab-bar" id="slabBar"></div>
              <div class="slab-legend" id="slabLegend"></div>
            </div>
          </div>
        </div>

        <aside class="atlas-dock" aria-label="3D atlas controls">
          <div class="dock-grp">
            <div class="dock-lbl">Coloring <span id="dockModeLbl">Neurotransmitter</span></div>
            <div class="seg-row">
              <button class="seg-btn on" data-amode="nt">NT</button>
              <button class="seg-btn" data-amode="class">Class</button>
              <button class="seg-btn" data-amode="subclass">Subclass</button>
            </div>
            <div class="seg-row cols2">
              <button class="seg-btn" data-amode="gene">Single gene</button>
              <button class="seg-btn" data-amode="dual">Dual-gene</button>
            </div>
            <div id="geneControls" class="hidden" style="display:flex;flex-direction:column;gap:5px;margin-top:3px">
              <select class="dock-select" id="selGeneA" aria-label="Primary gene"></select>
              <select class="dock-select hidden" id="selGeneB" aria-label="Comparison gene"></select>
            </div>
            <label class="chk-row" id="nnRow" style="margin-top:2px">
              <span>Dim non-neuronal glia</span>
              <input type="checkbox" id="chkHideNN">
            </label>
          </div>

          <div class="dock-grp">
            <div class="dock-lbl">Anatomical slab <span id="slabAxisLbl">Coronal (A–P)</span></div>
            <div class="seg-row">
              <button class="seg-btn on" data-axis="z">Coronal</button>
              <button class="seg-btn" data-axis="x">Sagittal</button>
              <button class="seg-btn" data-axis="y">Horizontal</button>
            </div>
            <div class="range-row">
              <div class="dock-lbl">Position <span id="lblSlicePos">7.5 mm</span></div>
              <input type="range" id="rngSlicePos" min="0" max="15" step="0.1" value="7.5">
            </div>
            <div class="range-row">
              <div class="dock-lbl">Slab width <span id="lblSliceWidth">Full</span></div>
              <input type="range" id="rngSliceWidth" min="0.4" max="16" step="0.2" value="16">
            </div>
            <label class="chk-row">
              <span>Ghost brain outline</span>
              <input type="checkbox" id="chkGhost" checked>
            </label>
          </div>

          <div class="dock-grp">
            <div class="dock-lbl">Cell-type focus <button id="btnClearFocus" class="link-quiet hidden" style="padding:1px 4px;font-size:10px">Clear</button></div>
            <input class="dock-input" id="inpSubSearch" type="text" placeholder="Search 338 subclasses…">
            <div class="dock-hits" id="subHits"></div>
          </div>

          <div class="dock-grp">
            <div class="dock-lbl">Anatomical presets</div>
            <div class="preset-grid">
              <button class="p-btn on" data-preset="whole">Whole brain</button>
              <button class="p-btn" data-preset="coronal">Coronal slab</button>
              <button class="p-btn" data-preset="sagittal">Sagittal cut</button>
              <button class="p-btn" data-preset="dopa">Slc6a3 Dopa</button>
              <button class="p-btn" data-preset="dual">Glut × GABA</button>
            </div>
          </div>

          <div class="dock-grp">
            <div class="dock-lbl">Camera</div>
            <label class="chk-row">
              <span>Auto-orbit</span>
              <input type="checkbox" id="chkRotate">
            </label>
            <div class="range-row">
              <div class="dock-lbl">Point size <span id="lblPtSize">1.0×</span></div>
              <input type="range" id="rngPtSize" min="0.6" max="2.4" step="0.1" value="1.0">
            </div>
          </div>
        </aside>
      </div>
    `;

    this.canvas = this.container.querySelector('#atlasCanvas');
    this.stage = this.container.querySelector('#atlasStage');
    this.$ = q => this.container.querySelector(q);
    this.$$ = q => Array.from(this.container.querySelectorAll(q));
  }

  initGL() {
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    } catch (_) {}
    if (!gl || gl.isContextLost()) {
      this.gl = null;
      this.ctx2d = this.canvas.getContext('2d');
      this.maxCells = Math.min(this.maxCells, 250000);
      return;
    }
    this.gl = gl;

    const vsSrc = `
      attribute vec3 a_pos;
      attribute vec4 a_col;
      uniform mat4 u_mvp;
      uniform float u_ptSize;
      varying vec4 v_col;
      void main() {
        vec4 p = u_mvp * vec4(a_pos, 1.0);
        gl_Position = p;
        float depthScale = clamp(2.4 / max(p.w, 0.35), 0.7, 3.8);
        float boost = a_col.a > 0.5 ? 1.0 : 0.65;
        gl_PointSize = clamp(u_ptSize * depthScale * boost, 1.0, 9.0);
        // Subtle architectural depth attenuation (no neon washout)
        float shade = clamp(1.18 - p.w * 0.14, 0.55, 1.12);
        v_col = vec4(a_col.rgb * shade, a_col.a);
      }
    `;
    const fsSrc = `
      precision mediump float;
      varying vec4 v_col;
      void main() {
        if (v_col.a < 0.015) discard;
        vec2 d = gl_PointCoord - vec2(0.5);
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float edge = smoothstep(0.25, 0.12, r2);
        gl_FragColor = vec4(v_col.rgb, v_col.a * edge);
      }
    `;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;

    this.locPos = gl.getAttribLocation(prog, 'a_pos');
    this.locCol = gl.getAttribLocation(prog, 'a_col');
    this.locMvp = gl.getUniformLocation(prog, 'u_mvp');
    this.locPt = gl.getUniformLocation(prog, 'u_ptSize');

    this.posBuf = gl.createBuffer();
    this.colBuf = gl.createBuffer();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    let rInfo = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      rInfo = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (_) {}
    this.isSoftwareGL = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rInfo);
    if (this.isSoftwareGL) this.maxCells = Math.min(this.maxCells, 250000);
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; });
  }

  async loadData() {
    try {
      const mRes = await fetchRetry('./data/merfish_manifest.json');
      this.manifest = await mRes.json();
      this.populateControls();
      if (this.hooks.onManifest) this.hooks.onManifest(this.manifest);
      const fsEl = document.getElementById('fsCellCount');
      if (fsEl && this.manifest.total_measured_cells) fsEl.textContent = this.manifest.total_measured_cells.toLocaleString('en-US');

      // Prepare palettes as RGB tuples
      this.ntRgb = this.manifest.neurotransmitters.map(n => hexToRgb(n.color));
      this.clsRgb = this.manifest.classes.map(c => hexToRgb(c.color));
      this.subRgb = this.manifest.subclasses.map(s => hexToRgb(s.color));

      const b = this.manifest.bounds_mm;
      this.bounds = {
        x0: b.x[0], dx: b.x[1] - b.x[0],
        y0: b.y[0], dy: b.y[1] - b.y[0],
        z0: b.z[0], dz: b.z[1] - b.z[0],
      };
      this.cx = (b.x[0] + b.x[1]) / 2;
      this.cy = (b.y[0] + b.y[1]) / 2;
      this.cz = (b.z[0] + b.z[1]) / 2;
      this.normScale = 1.85 / Math.max(this.bounds.dx, this.bounds.dy, this.bounds.dz);

      // Allocate typed arrays up to maxCells
      const cap = Math.min(this.maxCells, this.manifest.rendered_cells);
      this.pos = new Float32Array(cap * 3);
      this.rawMM = new Float32Array(cap * 3);
      this.nt = new Uint8Array(cap);
      this.cls = new Uint8Array(cap);
      this.sub = new Uint16Array(cap);
      this.genes = new Uint32Array(cap);
      this.rgba = new Uint8Array(cap * 4);

      const shards = this.manifest.shards;
      const fillEl = this.$('#atlasStreamFill');
      for (let s = 0; s < shards.length; s++) {
        if (this.destroyed || this.loaded >= cap) break;
        const r = await fetchRetry('./data/' + shards[s].file);
        const ab = await r.arrayBuffer();
        const dv = new DataView(ab);
        const n = Math.min(shards[s].count, cap - this.loaded);
        const base = this.loaded;
        const { x0, dx, y0, dy, z0, dz } = this.bounds;
        const { cx, cy, cz, normScale } = this;

        for (let i = 0; i < n; i++) {
          const off = i * 16;
          const idx = base + i;
          const rx = x0 + (dv.getUint16(off, true) / 65535) * dx;
          const ry = y0 + (dv.getUint16(off + 2, true) / 65535) * dy;
          const rz = z0 + (dv.getUint16(off + 4, true) / 65535) * dz;
          this.rawMM[idx * 3] = rx;
          this.rawMM[idx * 3 + 1] = ry;
          this.rawMM[idx * 3 + 2] = rz;
          // Anatomical orientation: x = L/R, -y = Dorsal up, z = A/P
          this.pos[idx * 3] = (rx - cx) * normScale;
          this.pos[idx * 3 + 1] = -(ry - cy) * normScale;
          this.pos[idx * 3 + 2] = (rz - cz) * normScale;
          this.nt[idx] = dv.getUint8(off + 6);
          this.cls[idx] = dv.getUint8(off + 7);
          this.sub[idx] = dv.getUint16(off + 8, true);
          this.genes[idx] = dv.getUint32(off + 12, true);
        }
        this.loaded += n;
        this.posDirty = true;
        this.recolor();
        const pct = Math.min(100, Math.round(this.loaded / cap * 100));
        if (fillEl) fillEl.style.width = pct + '%';
        this.updateHUD();
        await new Promise(res => setTimeout(res, 16));
      }
      if (fillEl) setTimeout(() => { fillEl.style.opacity = '0'; }, 500);
    } catch (err) {
      if (this.loaded === 0) {
        this.$('#atlasMetric').textContent = 'Atlas data failed to load';
        this.$('#atlasSubmetric').textContent = String(err);
      } else {
        this.updateHUD();
      }
    }
  }

  populateControls() {
    const gA = this.$('#selGeneA');
    const gB = this.$('#selGeneB');
    const labels = {
      Slc6a3: 'Slc6a3 · Dopamine transporter (DAT)',
      Slc6a4: 'Slc6a4 · Serotonin transporter (SERT)',
      Slc17a7: 'Slc17a7 · VGLUT1 (cortical glut)',
      Slc32a1: 'Slc32a1 · VGAT (GABAergic)',
      Slc17a6: 'Slc17a6 · VGLUT2 (subcortical glut)',
      Tac2: 'Tac2 · Tachykinin 2',
      Slc6a5: 'Slc6a5 · GlyT2 (glycinergic)',
      Slc17a8: 'Slc17a8 · VGLUT3',
    };
    const opts = this.manifest.genes.map((g, i) =>
      `<option value="${i}">${labels[g.name] || g.name} (${fmt(g.positive_cells)})</option>`
    ).join('');
    gA.innerHTML = opts;
    gB.innerHTML = opts;
    gA.value = String(this.state.geneA);
    gB.value = String(this.state.geneB);

    this.$$('[data-amode]').forEach(btn => btn.addEventListener('click', () => {
      this.setMode(btn.dataset.amode);
    }));
    gA.addEventListener('change', () => { this.state.geneA = +gA.value; this.recolor(); this.updateHUD(); });
    gB.addEventListener('change', () => { this.state.geneB = +gB.value; this.recolor(); this.updateHUD(); });
    this.$('#chkHideNN').addEventListener('change', e => {
      this.state.hideNonNeuronal = e.target.checked;
      this.recolor();
    });

    this.$$('[data-axis]').forEach(btn => btn.addEventListener('click', () => {
      this.setSliceAxis(btn.dataset.axis);
    }));
    this.$('#rngSlicePos').addEventListener('input', e => {
      this.state.slicePos = parseFloat(e.target.value);
      if (this.state.sliceWidth >= 15.2) {
        this.state.sliceWidth = 2.2;
        this.$('#rngSliceWidth').value = '2.2';
      }
      this.recolor();
      this.updateHUD();
    });
    this.$('#rngSliceWidth').addEventListener('input', e => {
      this.state.sliceWidth = parseFloat(e.target.value);
      this.recolor();
      this.updateHUD();
    });
    this.$('#chkGhost').addEventListener('change', e => {
      this.state.ghostContext = e.target.checked;
      this.recolor();
    });
    this.$('#chkRotate').addEventListener('change', e => {
      this.state.autoRotate = e.target.checked; this.frameDirty = true;
    });
    this.$('#rngPtSize').addEventListener('input', e => {
      this.state.pointScale = parseFloat(e.target.value); this.frameDirty = true;
      this.$('#lblPtSize').textContent = this.state.pointScale.toFixed(1) + '×';
    });

    // Subclass & class search
    const inp = this.$('#inpSubSearch');
    const hits = this.$('#subHits');
    const clearBtn = this.$('#btnClearFocus');
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      if (!q) { hits.innerHTML = ''; return; }
      const out = [];
      this.manifest.classes.forEach((c, id) => {
        if (c.name.toLowerCase().includes(q)) out.push({ kind: 'class', id, name: c.name, count: c.count, centroid: c.centroid });
      });
      this.manifest.subclasses.forEach((s, id) => {
        if (s.name.toLowerCase().includes(q)) out.push({ kind: 'subclass', id, name: s.name, count: s.count, centroid: s.centroid });
      });
      out.sort((a, b) => b.count - a.count);
      hits.innerHTML = out.slice(0, 12).map(h => `
        <button class="dock-hit" data-fkind="${h.kind}" data-fid="${h.id}">
          <b>${h.name}</b><span>${fmt(h.count)}</span>
        </button>
      `).join('');
      hits.querySelectorAll('.dock-hit').forEach(b => b.addEventListener('click', () => {
        const kind = b.dataset.fkind;
        const id = +b.dataset.fid;
        this.focusPopulation(kind, id);
        hits.innerHTML = '';
        inp.value = '';
      }));
    });
    clearBtn.addEventListener('click', () => this.clearFocus());

    // Presets
    this.$$('[data-preset]').forEach(btn => btn.addEventListener('click', () => {
      this.applyPreset(btn.dataset.preset);
    }));
  }

  setMode(mode) {
    this.state.mode = mode;
    this.$$('[data-amode]').forEach(b => b.classList.toggle('on', b.dataset.amode === mode));
    const names = { nt: 'Neurotransmitter', class: '34 Classes', subclass: '338 Subclasses', gene: 'Single gene', dual: 'Dual-gene co-expr' };
    this.$('#dockModeLbl').textContent = names[mode] || mode;
    const gc = this.$('#geneControls');
    const gB = this.$('#selGeneB');
    const nnRow = this.$('#nnRow');
    gc.classList.toggle('hidden', mode !== 'gene' && mode !== 'dual');
    gB.classList.toggle('hidden', mode !== 'dual');
    nnRow.classList.toggle('hidden', mode === 'gene' || mode === 'dual');
    this.recolor();
    this.updateHUD();
  }

  setSliceAxis(axis) {
    this.state.sliceAxis = axis;
    this.$$('[data-axis]').forEach(b => b.classList.toggle('on', b.dataset.axis === axis));
    const rng = this.$('#rngSlicePos');
    const b = this.manifest ? this.manifest.bounds_mm[axis] : [0, 15];
    rng.min = b[0].toFixed(1);
    rng.max = b[1].toFixed(1);
    const mid = (b[0] + b[1]) / 2;
    this.state.slicePos = Math.round(mid * 10) / 10;
    rng.value = String(this.state.slicePos);
    const lbls = { z: 'Coronal (A–P)', x: 'Sagittal (L–R)', y: 'Horizontal (D–V)' };
    this.$('#slabAxisLbl').textContent = lbls[axis];
    if (this.state.sliceWidth >= 15.2) {
      this.state.sliceWidth = 2.0;
      this.$('#rngSliceWidth').value = '2.0';
    }
    this.recolor();
    this.updateHUD();
  }

  focusPopulation(kind, id) {
    if (!this.manifest) return;
    const item = kind === 'class' ? this.manifest.classes[id] : this.manifest.subclasses[id];
    if (!item) return;
    this.state.focusType = { kind, id, name: item.name, count: item.count };
    this.$('#btnClearFocus').classList.remove('hidden');
    // Smooth fly-to centroid
    const [rx, ry, rz] = item.centroid;
    this.cam.tTx = (rx - this.cx) * this.normScale;
    this.cam.tTy = -(ry - this.cy) * this.normScale;
    this.cam.tTz = (rz - this.cz) * this.normScale;
    this.cam.tDist = 1.38;
    this.cam.lerping = true; this.frameDirty = true;
    this.recolor();
    this.updateHUD();
  }

  clearFocus() {
    this.state.focusType = null;
    this.$('#btnClearFocus').classList.add('hidden');
    this.cam.tTx = 0; this.cam.tTy = 0; this.cam.tTz = 0; this.cam.tDist = 2.68;
    this.cam.lerping = true; this.frameDirty = true;
    this.recolor();
    this.updateHUD();
  }

  applyPreset(name) {
    this.$$('[data-preset]').forEach(b => b.classList.toggle('on', b.dataset.preset === name));
    this.state.focusType = null;
    this.$('#btnClearFocus').classList.add('hidden');
    if (name === 'whole') {
      this.state.sliceAxis = 'z'; this.state.sliceWidth = 16.0; this.state.slicePos = 7.5;
      this.$('#rngSliceWidth').value = '16';
      this.state.hideNonNeuronal = false; this.$('#chkHideNN').checked = false;
      this.setMode('nt');
      this.cam.tYaw = 0.74; this.cam.tPitch = 0.28; this.cam.tDist = 2.68;
      this.cam.tTx = 0; this.cam.tTy = 0; this.cam.tTz = 0; this.cam.lerping = true; this.frameDirty = true;
    } else if (name === 'coronal') {
      this.setSliceAxis('z');
      this.state.slicePos = 6.8; this.state.sliceWidth = 1.8;
      this.$('#rngSlicePos').value = '6.8'; this.$('#rngSliceWidth').value = '1.8';
      this.setMode('class');
      this.cam.tYaw = 0.08; this.cam.tPitch = 0.08; this.cam.tDist = 1.95;
      this.cam.tTx = 0; this.cam.tTy = 0; this.cam.tTz = 0; this.cam.lerping = true; this.frameDirty = true;
    } else if (name === 'sagittal') {
      this.setSliceAxis('x');
      this.state.slicePos = 5.5; this.state.sliceWidth = 1.6;
      this.$('#rngSlicePos').value = '5.5'; this.$('#rngSliceWidth').value = '1.6';
      this.setMode('nt');
      this.cam.tYaw = 1.48; this.cam.tPitch = 0.08; this.cam.tDist = 2.05;
      this.cam.tTx = 0; this.cam.tTy = 0; this.cam.tTz = 0; this.cam.lerping = true; this.frameDirty = true;
    } else if (name === 'dopa') {
      this.state.sliceAxis = 'z'; this.state.sliceWidth = 16.0;
      this.$('#rngSliceWidth').value = '16';
      this.state.geneA = 6; this.$('#selGeneA').value = '6';
      this.setMode('gene');
      this.cam.tYaw = 0.42; this.cam.tPitch = 0.22; this.cam.tDist = 1.88;
      this.cam.tTx = 0; this.cam.tTy = -0.05; this.cam.tTz = -0.15; this.cam.lerping = true; this.frameDirty = true;
    } else if (name === 'dual') {
      this.state.sliceAxis = 'z'; this.state.slicePos = 7.2; this.state.sliceWidth = 2.4;
      this.$('#rngSlicePos').value = '7.2'; this.$('#rngSliceWidth').value = '2.4';
      this.state.geneA = 4; this.state.geneB = 1; // Slc17a7 vs Slc32a1
      this.$('#selGeneA').value = '4'; this.$('#selGeneB').value = '1';
      this.setMode('dual');
      this.cam.tYaw = 0.14; this.cam.tPitch = 0.12; this.cam.tDist = 1.95;
      this.cam.tTx = 0; this.cam.tTy = 0; this.cam.tTz = 0; this.cam.lerping = true; this.frameDirty = true;
    }
    this.recolor();
    this.updateHUD();
  }

  // Programmatic API called by the Conductor center agent thread!
  applyCommand(cmd) {
    if (!this.manifest) return 'Atlas manifest still loading.';
    if (cmd.preset) { this.applyPreset(cmd.preset); return `Switched 3D atlas to ${cmd.preset} view.`; }
    if (cmd.axis) {
      this.setSliceAxis(cmd.axis);
      if (typeof cmd.pos === 'number') { this.state.slicePos = cmd.pos; this.$('#rngSlicePos').value = String(cmd.pos); }
      if (typeof cmd.width === 'number') { this.state.sliceWidth = cmd.width; this.$('#rngSliceWidth').value = String(cmd.width); }
    }
    if (cmd.mode) {
      if (typeof cmd.geneA === 'number') { this.state.geneA = cmd.geneA; this.$('#selGeneA').value = String(cmd.geneA); }
      if (typeof cmd.geneB === 'number') { this.state.geneB = cmd.geneB; this.$('#selGeneB').value = String(cmd.geneB); }
      this.setMode(cmd.mode);
    }
    if (cmd.hideNonNeuronal !== undefined) {
      this.state.hideNonNeuronal = !!cmd.hideNonNeuronal;
      this.$('#chkHideNN').checked = this.state.hideNonNeuronal;
    }
    if (cmd.focusQuery) {
      const q = cmd.focusQuery.toLowerCase();
      const sIdx = this.manifest.subclasses.findIndex(s => s.name.toLowerCase().includes(q));
      if (sIdx >= 0) this.focusPopulation('subclass', sIdx);
      else {
        const cIdx = this.manifest.classes.findIndex(c => c.name.toLowerCase().includes(q));
        if (cIdx >= 0) this.focusPopulation('class', cIdx);
      }
    }
    this.recolor();
    this.updateHUD();
    return `Updated 3D atlas · ${fmt(this.lastSlabCount)} active cells in view.`;
  }

  recolor() {
    if (!this.loaded || !this.manifest) return;
    const n = this.loaded;
    const rgba = this.rgba;
    const { mode, geneA, geneB, hideNonNeuronal, sliceAxis, slicePos, sliceWidth, ghostContext, focusType } = this.state;
    const axisOff = sliceAxis === 'x' ? 0 : sliceAxis === 'y' ? 1 : 2;
    const halfW = sliceWidth * 0.5;
    const slicing = sliceWidth < 15.2;
    const ghostAlpha = ghostContext ? 16 : 0;
    const shiftA = geneA * 4, shiftB = geneB * 4;

    const ntTallies = new Uint32Array(this.manifest.neurotransmitters.length);
    let activeTotal = 0, posA = 0, posB = 0, posBoth = 0;

    for (let i = 0; i < n; i++) {
      const o = i * 4;
      let inSlab = true;
      if (slicing) {
        const coord = this.rawMM[i * 3 + axisOff];
        inSlab = Math.abs(coord - slicePos) <= halfW;
      }

      if (!inSlab) {
        rgba[o] = 130; rgba[o + 1] = 128; rgba[o + 2] = 122; rgba[o + 3] = ghostAlpha;
        continue;
      }

      const ntId = this.nt[i];
      const clsId = this.cls[i];
      const subId = this.sub[i];

      if (focusType) {
        const match = focusType.kind === 'class' ? clsId === focusType.id : subId === focusType.id;
        if (!match) {
          rgba[o] = 120; rgba[o + 1] = 118; rgba[o + 2] = 114; rgba[o + 3] = ghostContext ? 18 : 0;
          continue;
        }
      }

      if (mode === 'gene') {
        const v = (this.genes[i] >>> shiftA) & 0xF;
        if (v === 0) {
          rgba[o] = 115; rgba[o + 1] = 112; rgba[o + 2] = 108; rgba[o + 3] = ghostContext ? 18 : 0;
        } else {
          const t = v / 15;
          // Warm architectural gold-amber ramp (distinct from Novaflow cyan!)
          rgba[o] = Math.round(215 + 40 * t);
          rgba[o + 1] = Math.round(135 + 100 * t);
          rgba[o + 2] = Math.round(52 + 85 * t);
          rgba[o + 3] = Math.round(165 + 90 * t);
          posA++;
          activeTotal++;
          ntTallies[ntId]++;
        }
        continue;
      }

      if (mode === 'dual') {
        const vA = (this.genes[i] >>> shiftA) & 0xF;
        const vB = (this.genes[i] >>> shiftB) & 0xF;
        if (vA > 0 && vB > 0) {
          rgba[o] = 254; rgba[o + 1] = 240; rgba[o + 2] = 138; rgba[o + 3] = 255;
          posBoth++; activeTotal++; ntTallies[ntId]++;
        } else if (vA > 0) {
          rgba[o] = 249; rgba[o + 1] = 115; rgba[o + 2] = 22; rgba[o + 3] = 215;
          posA++; activeTotal++; ntTallies[ntId]++;
        } else if (vB > 0) {
          rgba[o] = 52; rgba[o + 1] = 211; rgba[o + 2] = 153; rgba[o + 3] = 215;
          posB++; activeTotal++; ntTallies[ntId]++;
        } else {
          rgba[o] = 110; rgba[o + 1] = 108; rgba[o + 2] = 104; rgba[o + 3] = ghostContext ? 14 : 0;
        }
        continue;
      }

      if (hideNonNeuronal && ntId === 0) {
        rgba[o] = 105; rgba[o + 1] = 104; rgba[o + 2] = 100; rgba[o + 3] = ghostContext ? 14 : 0;
        continue;
      }

      const rgb = mode === 'nt' ? this.ntRgb[ntId] : mode === 'class' ? this.clsRgb[clsId] : this.subRgb[subId];
      rgba[o] = rgb[0]; rgba[o + 1] = rgb[1]; rgba[o + 2] = rgb[2];
      rgba[o + 3] = (ntId === 0 && mode === 'nt') ? 115 : 225;
      activeTotal++;
      ntTallies[ntId]++;
    }

    this.lastSlabCount = activeTotal;
    this.colorDirty = true;
    this.frameDirty = true;
    this.renderSlabTelemetry(ntTallies, activeTotal, posA, posB, posBoth);
  }

  renderSlabTelemetry(ntTallies, total, posA, posB, posBoth) {
    const bar = this.$('#slabBar');
    const leg = this.$('#slabLegend');
    const title = this.$('#slabTitle');
    const cnt = this.$('#slabCount');
    if (!this.manifest) return;

    const { mode, sliceAxis, slicePos, sliceWidth, geneA, geneB, focusType } = this.state;
    const slicing = sliceWidth < 15.2;
    const axName = sliceAxis === 'z' ? 'Coronal' : sliceAxis === 'x' ? 'Sagittal' : 'Horizontal';
    const lo = Math.max(0, slicePos - sliceWidth / 2).toFixed(1);
    const hi = (slicePos + sliceWidth / 2).toFixed(1);

    if (focusType) title.textContent = `Focus: ${focusType.name}`;
    else if (slicing) title.textContent = `${axName} slab ${lo}–${hi} mm`;
    else title.textContent = `Whole brain · ${this.manifest.sections} coronal sections`;

    cnt.textContent = `${fmt(total)} rendered`;

    if (mode === 'dual') {
      const gA = this.manifest.genes[geneA].name;
      const gB = this.manifest.genes[geneB].name;
      const denom = Math.max(1, posA + posB + posBoth);
      const segs = [
        { label: `${gA} only`, n: posA, col: '#f97316' },
        { label: `Both (${gA}+ ${gB}+)`, n: posBoth, col: '#fef08a' },
        { label: `${gB} only`, n: posB, col: '#34d399' },
      ];
      bar.innerHTML = segs.map(s => `<span style="width:${(s.n/denom*100).toFixed(1)}%;background:${s.col}"></span>`).join('');
      leg.innerHTML = segs.map(s => `<span><i style="background:${s.col}"></i>${s.label} ${(s.n/denom*100).toFixed(1)}%</span>`).join('');
      return;
    }

    const items = this.manifest.neurotransmitters.map((nt, i) => ({
      name: nt.name, col: nt.color, n: ntTallies[i]
    })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    const denom = Math.max(1, total);
    bar.innerHTML = items.slice(0, 6).map(x =>
      `<span style="width:${(x.n/denom*100).toFixed(1)}%;background:${x.col}"></span>`
    ).join('');
    leg.innerHTML = items.slice(0, 5).map(x =>
      `<span><i style="background:${x.col}"></i>${x.name} ${(x.n/denom*100).toFixed(1)}%</span>`
    ).join('');
  }

  updateHUD() {
    if (!this.manifest) return;
    const { mode, geneA, geneB, slicePos, sliceWidth, focusType } = this.state;
    this.$('#lblSlicePos').textContent = slicePos.toFixed(1) + ' mm';
    this.$('#lblSliceWidth').textContent = sliceWidth >= 15.2 ? 'Full' : sliceWidth.toFixed(1) + ' mm';

    const mEl = this.$('#atlasMetric');
    const sEl = this.$('#atlasSubmetric');
    if (focusType) {
      mEl.textContent = focusType.name;
      sEl.textContent = `${fmt(focusType.count)} measured cells in full atlas · ${fmt(this.loaded)} rendered`;
    } else if (mode === 'gene') {
      const g = this.manifest.genes[geneA];
      mEl.textContent = `${g.name} expression`;
      sEl.textContent = `${fmt(g.positive_cells)} positive cells (>0 log2) of ${fmt(this.manifest.total_measured_cells)}`;
    } else if (mode === 'dual') {
      const gA = this.manifest.genes[geneA].name, gB = this.manifest.genes[geneB].name;
      mEl.textContent = `${gA} × ${gB} co-expression`;
      sEl.textContent = `Coral: ${gA} · Emerald: ${gB} · Gold: co-expressed`;
    } else {
      mEl.textContent = `${fmt(this.manifest.total_measured_cells)} cells indexed`;
      sEl.textContent = `${fmt(this.loaded)} live in WebGL · ${this.manifest.classes.length} classes · ${this.manifest.subclasses.length} subclasses`;
    }

    const fsR = document.getElementById('fsRenderCount');
    if (fsR) fsR.textContent = fmt(this.loaded);
  }

  bindInteraction() {
    let dragging = false, lx = 0, ly = 0;
    const down = (x, y) => { dragging = true; this.interacting = true; lx = x; ly = y; this.cam.lerping = false; this.state.autoRotate = false; this.$('#chkRotate').checked = false; this.frameDirty = true; };
    const move = (x, y) => {
      if (!dragging) return;
      this.cam.yaw += (x - lx) * 0.006;
      this.cam.pitch = Math.max(-1.42, Math.min(1.42, this.cam.pitch + (y - ly) * 0.006));
      lx = x; ly = y; this.frameDirty = true;
    };
    const up = () => { dragging = false; this.interacting = false; this.frameDirty = true; };
    this.canvas.addEventListener('pointerdown', e => { this.canvas.setPointerCapture(e.pointerId); down(e.clientX, e.clientY); });
    this.canvas.addEventListener('pointermove', e => move(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      this.cam.lerping = false;
      this.cam.dist = Math.max(0.75, Math.min(4.6, this.cam.dist * (1 + e.deltaY * 0.0012))); this.frameDirty = true;
    }, { passive: false });
  }

  buildMVP(aspect) {
    // Perspective projection
    const fov = 42 * Math.PI / 180;
    const f = 1 / Math.tan(fov / 2);
    const near = 0.08, far = 25.0;
    const p = new Float32Array(16);
    p[0] = f / aspect; p[5] = f;
    p[10] = (far + near) / (near - far); p[11] = -1;
    p[14] = (2 * far * near) / (near - far);

    // Camera eye from orbit
    const { yaw, pitch, dist, tx, ty, tz } = this.cam;
    const ex = tx + dist * Math.cos(pitch) * Math.sin(yaw);
    const ey = ty + dist * Math.sin(pitch);
    const ez = tz + dist * Math.cos(pitch) * Math.cos(yaw);

    // LookAt matrix
    let zx = ex - tx, zy = ey - ty, zz = ez - tz;
    let rl = 1 / Math.hypot(zx, zy, zz); zx *= rl; zy *= rl; zz *= rl;
    let xx = zz, xy = 0, xz = -zx; // cross(up(0,1,0), z)
    rl = 1 / Math.hypot(xx, xy, xz || 1e-6); xx *= rl; xy *= rl; xz *= rl;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;

    const v = new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx*ex + xy*ey + xz*ez), -(yx*ex + yy*ey + yz*ez), -(zx*ex + zy*ey + zz*ez), 1
    ]);

    // Multiply P * V
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c*4+r] = p[r]*v[c*4] + p[4+r]*v[c*4+1] + p[8+r]*v[c*4+2] + p[12+r]*v[c*4+3];
      }
    }
    return out;
  }

  renderFrame() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(this.stage.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.stage.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.frameDirty = true;
    }
    if (!this.frameDirty && !this.cam.lerping && !this.state.autoRotate && !this.posDirty && !this.colorDirty) return;
    const t0 = performance.now();
    this.frameDirty = false;

    if (this.cam.lerping) {
      const k = 0.085;
      this.cam.yaw += (this.cam.tYaw - this.cam.yaw) * k;
      this.cam.pitch += (this.cam.tPitch - this.cam.pitch) * k;
      this.cam.dist += (this.cam.tDist - this.cam.dist) * k;
      this.cam.tx += (this.cam.tTx - this.cam.tx) * k;
      this.cam.ty += (this.cam.tTy - this.cam.ty) * k;
      this.cam.tz += (this.cam.tTz - this.cam.tz) * k;
      if (Math.abs(this.cam.tDist - this.cam.dist) < 0.002 && Math.abs(this.cam.tYaw - this.cam.yaw) < 0.002) {
        this.cam.lerping = false;
      }
    } else if (this.state.autoRotate) {
      this.cam.yaw += 0.0024;
    }

    const gl = this.gl;
    if (!gl || gl.isContextLost()) {
      if (!this.ctx2d) {
        // Recreate canvas to switch context type cleanly if WebGL was lost
        const nc = document.createElement('canvas');
        nc.className = 'atlas-canvas'; nc.id = 'atlasCanvas';
        nc.width = w; nc.height = h;
        this.canvas.replaceWith(nc); this.canvas = nc;
        this.bindInteraction();
        this.ctx2d = nc.getContext('2d');
      }
      this.posDirty = false; this.colorDirty = false;
      this.render2D(w, h);
      return;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.042, 0.042, 0.039, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const ghostMode = this.state.mode === 'gene' || this.state.mode === 'dual' || !!this.state.focusType || this.state.sliceWidth < 15.2;
    if (ghostMode) gl.disable(gl.DEPTH_TEST); else gl.enable(gl.DEPTH_TEST);
    if (!this.loaded) return;

    if (this.posDirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.pos.subarray(0, this.loaded * 3), gl.STATIC_DRAW);
      this.posDirty = false;
    }
    if (this.colorDirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.rgba.subarray(0, this.loaded * 4), gl.DYNAMIC_DRAW);
      this.colorDirty = false;
    }

    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(this.locPos);
    gl.vertexAttribPointer(this.locPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.colBuf);
    gl.enableVertexAttribArray(this.locCol);
    gl.vertexAttribPointer(this.locCol, 4, gl.UNSIGNED_BYTE, true, 0, 0);

    const mvp = this.buildMVP(w / h);
    gl.uniformMatrix4fv(this.locMvp, false, mvp);
    const basePt = (this.isSoftwareGL ? 2.2 : (w < 900 ? 1.85 : 1.75)) * dpr * this.state.pointScale;
    gl.uniform1f(this.locPt, basePt);

    const capN = this.isSoftwareGL ? Math.min(this.loaded, 250000) : this.loaded;
    const drawN = (this.lastFrameMs > 38 && (this.interacting || this.state.autoRotate || this.cam.lerping))
      ? Math.min(capN, 200000)
      : capN;
    // Chunked drawArrays avoids GPU watchdog timeouts on software/mobile GPUs
    const chunk = 65536;
    for (let off = 0; off < drawN; off += chunk) {
      gl.drawArrays(gl.POINTS, off, Math.min(chunk, drawN - off));
    }
    this.lastFrameMs = performance.now() - t0;
  }


  render2D(w, h) {
    const ctx = this.ctx2d;
    if (!ctx) return;
    ctx.fillStyle = '#0b0b0a';
    ctx.fillRect(0, 0, w, h);
    if (!this.loaded) return;
    const img = ctx.createImageData(w, h);
    const data = img.data;
    // Fill obsidian background
    for (let i = 0; i < data.length; i += 4) { data[i] = 11; data[i + 1] = 11; data[i + 2] = 10; data[i + 3] = 255; }
    const zbuf = new Float32Array(w * h);
    zbuf.fill(1e9);
    const m = this.buildMVP(w / h);
    const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
    const m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7];
    const m8 = m[8], m9 = m[9], m10 = m[10], m11 = m[11];
    const m12 = m[12], m13 = m[13], m14 = m[14], m15 = m[15];
    const hw = w * 0.5, hh = h * 0.5;
    const n = Math.min(this.loaded, 250000);
    const pos = this.pos, rgba = this.rgba;
    const rad = this.state.pointScale >= 1.3 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = rgba[i * 4 + 3];
      if (a < 8) continue;
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const cw = m3 * x + m7 * y + m11 * z + m15;
      if (cw <= 0.1) continue;
      const invW = 1 / cw;
      const sx = Math.floor((m0 * x + m4 * y + m8 * z + m12) * invW * hw + hw);
      const sy = Math.floor(hh - (m1 * x + m5 * y + m9 * z + m13) * invW * hh);
      if (sx < 1 || sx >= w - 1 || sy < 1 || sy >= h - 1) continue;
      const depth = cw;
      const pIdx = sy * w + sx;
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      if (a < 40) {
        // Faint ghost context blend
        const o = pIdx * 4;
        if (zbuf[pIdx] > 1e8) {
          data[o] = Math.min(255, data[o] + 10);
          data[o + 1] = Math.min(255, data[o + 1] + 10);
          data[o + 2] = Math.min(255, data[o + 2] + 9);
        }
        continue;
      }
      const shade = Math.max(0.55, Math.min(1.12, 1.18 - depth * 0.14));
      const rr = Math.min(255, (r * shade) | 0), gg = Math.min(255, (g * shade) | 0), bb = Math.min(255, (b * shade) | 0);
      const alpha = a / 255;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const idx = (sy + dy) * w + (sx + dx);
          if (depth < zbuf[idx]) {
            zbuf[idx] = depth;
            const o = idx * 4;
            data[o] = (data[o] * (1 - alpha) + rr * alpha) | 0;
            data[o + 1] = (data[o + 1] * (1 - alpha) + gg * alpha) | 0;
            data[o + 2] = (data[o + 2] * (1 - alpha) + bb * alpha) | 0;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  loop() {
    if (this.destroyed) return;
    this.renderFrame();
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
  }
}

window.ArtemisAtlas3D = ArtemisAtlas3D;
})();
