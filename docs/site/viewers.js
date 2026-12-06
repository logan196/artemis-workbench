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


const clamp01 = v => Math.max(0, Math.min(1, v));
function decodeB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

class GBMViewer {
  constructor(container) {
    this.container = container;
    this.data = null;
    this.state = { section: 'AT9-FO-2', model: 'D2', tab: 'spatial', singleMode: 'markers' };
    this.load();
  }
  async load() {
    const r = await fetchRetry('./data/gbm_data.json');
    this.data = await r.json();
    this.render();
  }
  applyCommand(cmd) {
    if (!this.data) return 'GBM data loading.';
    if (cmd.section && this.data.sections[cmd.section]) { this.state.section = cmd.section; this.state.tab = 'spatial'; }
    if (cmd.model) this.state.model = cmd.model;
    if (cmd.tab) this.state.tab = cmd.tab;
    if (cmd.singleMode) { this.state.tab = 'single'; this.state.singleMode = cmd.singleMode; }
    this.render();
    return `Updated GBM viewer (${this.state.section} · ${this.state.model} · ${this.state.tab}).`;
  }
  counts(sec) {
    const d = this.data.sections[sec];
    const si = this.state.model === 'C' ? 3 : 4;
    const thr = d.thresholds[this.state.model];
    let hit = 0, den = 0;
    for (const r of d.points) { if (r[2] === 0) { den++; if (r[si] >= thr) hit++; } }
    return [hit, den];
  }
  render() {
    if (!this.data) { this.container.innerHTML = '<div class="v-wrap"><p class="v-sub">Loading GBM-Space public data…</p></div>'; return; }
    const [hit, den] = this.counts(this.state.section);
    const pct = (100 * hit / Math.max(1, den)).toFixed(1);
    const cohort = Object.entries(this.data.cohort);
    const passN = cohort.filter(([, v]) => v >= 0.80).length;

    this.container.innerHTML = `
      <div class="v-wrap">
        <div class="seg-row" style="flex:none">
          <button class="seg-btn ${this.state.tab === 'spatial' ? 'on' : ''}" data-gtab="spatial">Spatial tissue</button>
          <button class="seg-btn ${this.state.tab === 'bench' ? 'on' : ''}" data-gtab="bench">8-tumor benchmark</button>
          <button class="seg-btn ${this.state.tab === 'single' ? 'on' : ''}" data-gtab="single">snRNA + GSEA</button>
        </div>

        ${this.state.tab === 'spatial' ? `
          <div class="v-card">
            <div class="v-head">
              <div>
                <div class="v-title">${this.state.section} · Xenium spatial section</div>
                <div class="v-sub">de Jong et al. 2026 Nature · public S-BIAD2898 · research only</div>
              </div>
              <div class="v-stat">${hit}/${den}<small>${pct}% ref astrocytes called tumor-like</small></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
              ${Object.keys(this.data.sections).map(k => `<button class="p-btn ${k === this.state.section ? 'on' : ''}" data-gsec="${k}">${k.split('-')[0]}</button>`).join('')}
              <span style="width:1px;background:var(--border);margin:0 2px"></span>
              <button class="p-btn ${this.state.model === 'C' ? 'on' : ''}" data-gmod="C">Expression only</button>
              <button class="p-btn ${this.state.model === 'D2' ? 'on' : ''}" data-gmod="D2">+ Nearby cells</button>
            </div>
            <div class="v-canvas-box"><canvas id="gbmCanvas"></canvas></div>
            <div class="slab-legend" style="margin-top:8px">
              <span><i style="background:#f59e0b"></i>Discordant call (${hit})</span>
              <span><i style="background:#8b7ed8"></i>Reference astrocyte (${den - hit})</span>
              <span><i style="background:#3d5e5c"></i>Other tissue cells</span>
            </div>
            <p class="v-sub" style="margin-top:8px;line-height:1.45">Reference labels are transferred, not independent pathology ground truth. Do not use to draw a surgical margin.</p>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
              <a class="btn-subtle" href="${this.data.atlas}" target="_blank" rel="noopener">Open 17-section native DAPI/RNA atlas ↗</a>
            </div>
          </div>
        ` : ''}

        ${this.state.tab === 'bench' ? `
          <div class="v-card">
            <div class="v-head">
              <div>
                <div class="v-title">Held-out tumor AUROC (${cohort.length} tumors)</div>
                <div class="v-sub">Pooled AUROC: ${this.data.scores.D2.toFixed(3)} · Target: ≥7 of 8 tumors ≥ 0.80</div>
              </div>
              <div class="v-stat">${passN}/${cohort.length}<small>2 tumors flagged</small></div>
            </div>
            <div>
              ${cohort.map(([k, v]) => `
                <div class="v-bar-row">
                  <span>${k}</span>
                  <div class="v-bar-track ${v < 0.80 ? 'bad' : ''}"><em style="width:${(v * 100).toFixed(1)}%"></em></div>
                  <span style="color:${v < 0.80 ? 'var(--warn)' : 'var(--ink)'}">${v.toFixed(2)}</span>
                </div>
              `).join('')}
            </div>
            <p class="v-sub" style="margin-top:10px;line-height:1.45">Reported pooled AUROC from the original run: expression alone ${this.data.scores.C.toFixed(3)}, expression + nearby cells ${this.data.scores.D2.toFixed(3)}, earlier candidate A1 ${this.data.scores.A1.toFixed(3)} (set aside). Per-cell scores are not shipped in this demo. The shipped per-tumor values fail the ≥0.80 gate on AT6 (0.75) and AT9 (0.77).</p>
          </div>
        ` : ''}

        ${this.state.tab === 'single' ? `
          <div class="v-card">
            <div class="v-head">
              <div>
                <div class="v-title">Published snRNA-seq state markers &amp; pathways</div>
                <div class="v-sub">de Jong et al. Table S5 (public cohort) · not a patient pairwise test</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;margin-bottom:8px">
              <button class="p-btn ${this.state.singleMode === 'markers' ? 'on' : ''}" data-smode="markers">Top markers</button>
              <button class="p-btn ${this.state.singleMode === 'pathways' ? 'on' : ''}" data-smode="pathways">Enriched pathways</button>
              <button class="p-btn ${this.state.singleMode === 'heiland' ? 'on' : ''}" data-smode="heiland">Heiland 2019 GSEA</button>
            </div>
            ${this.state.singleMode === 'markers' ? `
              <table class="v-table"><thead><tr><th>Reference state</th><th>Published upregulated markers</th></tr></thead><tbody>
                ${this.data.single.rows.map(r => `<tr><td>${r[0]}</td><td><code>${r[1]}</code></td></tr>`).join('')}
              </tbody></table>
            ` : this.state.singleMode === 'pathways' ? `
              <table class="v-table"><thead><tr><th>Reference state</th><th>Published enriched pathways (Table S5)</th></tr></thead><tbody>
                ${this.data.single.programs.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}
              </tbody></table>
            ` : `
              <p class="v-sub" style="margin-bottom:6px">Heiland et al. 2019 Nat Commun — purified HepaCAM+ reactive astrocytes RNA-seq (separate study). ES/FDR values transcribed into this demo; pending verification against the paper&rsquo;s Fig. 1c Source Data:</p>
              <table class="v-table"><thead><tr><th>Pathway</th><th>ES</th><th>FDR</th></tr></thead><tbody>
                ${(this.data.heiland_gsea || []).map(r => `<tr><td>${r.pathway}</td><td><code>${r.enrichment_score}</code></td><td><code>${r.fdr_adjusted_p_value}</code></td></tr>`).join('')}
              </tbody></table>
            `}
          </div>
        ` : ''}
      </div>
    `;

    this.container.querySelectorAll('[data-gtab]').forEach(b => b.addEventListener('click', () => { this.state.tab = b.dataset.gtab; this.render(); }));
    this.container.querySelectorAll('[data-gsec]').forEach(b => b.addEventListener('click', () => { this.state.section = b.dataset.gsec; this.render(); }));
    this.container.querySelectorAll('[data-gmod]').forEach(b => b.addEventListener('click', () => { this.state.model = b.dataset.gmod; this.render(); }));
    this.container.querySelectorAll('[data-smode]').forEach(b => b.addEventListener('click', () => { this.state.singleMode = b.dataset.smode; this.render(); }));

    if (this.state.tab === 'spatial') requestAnimationFrame(() => this.drawTissue());
  }

  drawTissue() {
    const cv = this.container.querySelector('#gbmCanvas');
    if (!cv || !this.data) return;
    const d = this.data.sections[this.state.section];
    const W = cv.clientWidth || 440, H = cv.clientHeight || 240;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0a0a09'; ctx.fillRect(0, 0, W, H);
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const [x, y] of d.bg) { if (x < xMin) xMin = x; if (x > xMax) xMax = x; if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
    const sc = Math.min((W - 30) / (xMax - xMin), (H - 22) / (yMax - yMin));
    const sx = x => W * 0.5 + (x - (xMin + xMax) * 0.5) * sc;
    const sy = y => H * 0.5 + (y - (yMin + yMax) * 0.5) * sc;
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#385856';
    for (const [x, y] of d.bg) ctx.fillRect(sx(x), sy(y), 1.35, 1.35);
    const si = this.state.model === 'C' ? 3 : 4;
    const thr = d.thresholds[this.state.model];
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#8b7ed8';
    for (const p of d.points) { if (p[2] === 0 && p[si] < thr) ctx.fillRect(sx(p[0]), sy(p[1]), 1.8, 1.8); }
    ctx.globalAlpha = 0.95; ctx.fillStyle = '#f59e0b';
    for (const p of d.points) {
      if (p[2] === 0 && p[si] >= thr) { ctx.beginPath(); ctx.arc(sx(p[0]), sy(p[1]), 2.0, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  destroy() {}
}

class DTIViewer {
  constructor(container) {
    this.container = container;
    this.p30 = null; this.p90 = null; this.banksy = null;
    this.state = { view: 'mri', mode: 'dir', depth: 58, group: -1 };
    this.load();
  }
  async load() {
    this.container.innerHTML = '<div class="v-wrap"><p class="v-sub">Loading fitted DTI tensors…</p></div>';
    try {
    const [r30, b30, r90, b90, rb] = await Promise.all([
      fetchRetry('./data/dti_PND30.json').then(r => r.json()),
      fetchRetry('./data/dti_PND30.bin').then(r => r.arrayBuffer()),
      fetchRetry('./data/dti_PND90.json').then(r => r.json()),
      fetchRetry('./data/dti_PND90.bin').then(r => r.arrayBuffer()),
      fetchRetry('./data/dti_banksy.json').then(r => r.json()),
    ]);
    r30.bytes = new Uint8Array(b30);
    r90.bytes = new Uint8Array(b90);
    this.p30 = r30; this.p90 = r90; this.banksy = rb;
    this.render();
    } catch (err) { this.container.innerHTML = '<div class="v-wrap"><p class="v-sub">DTI load error: ' + err + '</p></div>'; console.error('DTI ERR:', err); }
  }
  applyCommand(cmd) {
    if (cmd.view) this.state.view = cmd.view;
    if (cmd.mode) { this.state.view = 'mri'; this.state.mode = cmd.mode; }
    if (typeof cmd.depth === 'number') { this.state.view = 'mri'; this.state.depth = Math.max(8, Math.min(92, cmd.depth)); }
    this.render();
    return `Updated DTI viewer (${this.state.view} · ${this.state.mode} · slice ${this.state.depth}%).`;
  }
  render() {
    if (!this.p30) { this.container.innerHTML = '<div class="v-wrap"><p class="v-sub">Loading fitted DTI tensors…</p></div>'; return; }
    this.container.innerHTML = `
      <div class="v-wrap">
        <div class="seg-row cols2" style="flex:none">
          <button class="seg-btn ${this.state.view === 'mri' ? 'on' : ''}" data-dview="mri">Same mouse · Day 30 vs 89</button>
          <button class="seg-btn ${this.state.view === 'banksy' ? 'on' : ''}" data-dview="banksy">BANKSY (separate specimen)</button>
        </div>

        ${this.state.view === 'mri' ? `
          <div class="v-card">
            <div class="v-head">
              <div>
                <div class="v-title">sub-COMR202d · Coronal diffusion MRI</div>
                <div class="v-sub">OpenNeuro ds006663 v1.0.3 · Nextflow 6/6 COMPLETED · not co-registered</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
              <button class="p-btn ${this.state.mode === 'base' ? 'on' : ''}" data-dmode="base">Baseline b0</button>
              <button class="p-btn ${this.state.mode === 'fa' ? 'on' : ''}" data-dmode="fa">FA anisotropy</button>
              <button class="p-btn ${this.state.mode === 'dir' ? 'on' : ''}" data-dmode="dir">Direction (DEC)</button>
            </div>
            <div class="dti-pair">
              <div class="dti-pane"><canvas id="dtiC30" width="320" height="210"></canvas><span class="dti-lbl">Day 30</span><span class="dti-sub">29,278 vox · RMSE 0.094</span></div>
              <div class="dti-pane"><canvas id="dtiC90" width="320" height="210"></canvas><span class="dti-lbl">Day 89</span><span class="dti-sub">29,825 vox · RMSE 0.109</span></div>
            </div>
            <div class="range-row" style="margin-top:10px">
              <div class="dock-lbl">Linked coronal depth <span id="dtiDepthLbl">${this.state.depth}%</span></div>
              <input type="range" id="rngDtiDepth" min="12" max="88" value="${this.state.depth}">
            </div>
            <div class="slab-legend" style="margin-top:6px">
              ${this.state.mode === 'dir' ? '<span><i style="background:#ef4444"></i>L/R</span><span><i style="background:#22c55e"></i>A/P</span><span><i style="background:#3b82f6"></i>S/I</span>' : ''}
              <span>Common physical scale · 2 mm bar</span>
            </div>
          </div>
        ` : `
          <div class="v-card">
            <div class="v-head">
              <div>
                <div class="v-title">BANKSY spatial neighborhoods · 913 cells × 2,000 genes</div>
                <div class="v-sub">Separate public mouse seqFISH+ specimen (Eng et al. 2019) · NOT overlaid on MRI</div>
              </div>
            </div>
            <div class="v-canvas-box"><canvas id="banksyCanvas"></canvas></div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px" id="banksyPills"></div>
          </div>
        `}
      </div>
    `;

    this.container.querySelectorAll('[data-dview]').forEach(b => b.addEventListener('click', () => { this.state.view = b.dataset.dview; this.render(); }));
    this.container.querySelectorAll('[data-dmode]').forEach(b => b.addEventListener('click', () => { this.state.mode = b.dataset.dmode; this.render(); }));
    const rng = this.container.querySelector('#rngDtiDepth');
    if (rng) rng.addEventListener('input', e => {
      this.state.depth = +e.target.value;
      this.container.querySelector('#dtiDepthLbl').textContent = this.state.depth + '%';
      this.drawMRI();
    });

    if (this.state.view === 'mri') requestAnimationFrame(() => this.drawMRI());
    else requestAnimationFrame(() => this.drawBanksy());
  }

  drawMRI() {
    const pair = [this.p30, this.p90];
    const mode = this.state.mode;
    const scale = Math.min(265 / Math.max(...pair.map(e => e.xyz[0] * e.vox_mm[0])), 155 / Math.max(...pair.map(e => e.xyz[2] * e.vox_mm[2])));
    for (let h = 0; h < 2; h++) {
      const s = pair[h], c = this.container.querySelector(h ? '#dtiC90' : '#dtiC30');
      if (!c) continue;
      const ctx = c.getContext('2d'), W = c.width, H = c.height, N = s.xyz, u = s.bytes;
      const index = Math.max(0, Math.min(N[1] - 1, Math.round(s.center[1] + (this.state.depth / 100 - 0.5) * (N[1] - 1))));
      const w = N[0], l = N[2];
      const off = document.createElement('canvas'); off.width = w; off.height = l;
      const octx = off.getContext('2d'), img = octx.createImageData(w, l);
      for (let iz = 0; iz < l; iz++) for (let ix = 0; ix < w; ix++) {
        const a = 5 * ((ix * N[1] + index) * N[2] + (l - 1 - iz));
        const qa = 4 * (iz * w + ix);
        const base = clamp01((u[a] - 14) / 228), f = u[a + 1] / 255;
        const mask = !!(u[a + 2] || u[a + 3] || u[a + 4]);
        const an = Math.pow(base, 0.94), sf = clamp01(f * 1.44);
        let rgb;
        if (mode === 'dir' && mask) {
          const amp = Math.pow(sf, 0.77) * 0.82;
          rgb = [0, 1, 2].map(g => an * 0.22 + amp * Math.pow(u[a + g + 2] / 255, 1.3));
        } else if (mode === 'fa') {
          rgb = [1, 0.985, 0.95].map(g => g * (0.94 * Math.pow(sf, 0.88) + an * 0.05));
        } else {
          rgb = [0.92, 0.95, 0.98].map(g => an * g * (mode === 'dir' ? 0.14 : 0.96));
        }
        const alpha = 255 * clamp01(mode === 'fa' ? (mask ? 0.55 + sf * 0.45 : 0) : (base * 4 + 0.02) * (mask || base > 0 ? 0.95 : 0));
        img.data[qa] = 255 * clamp01(rgb[0]); img.data[qa + 1] = 255 * clamp01(rgb[1]); img.data[qa + 2] = 255 * clamp01(rgb[2]); img.data[qa + 3] = alpha;
      }
      octx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const SW = scale * w * s.vox_mm[0], SH = scale * l * s.vox_mm[2];
      const OX = W / 2 - (s.center[0] + 0.5) * scale * s.vox_mm[0];
      const OY = (H / 2 + 4) - (l - s.center[2] - 0.5) * scale * s.vox_mm[2];
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, OX, OY, SW, SH);
      ctx.strokeStyle = '#9c978f'; ctx.beginPath(); ctx.moveTo(W - 14 - 2 * scale, H - 18); ctx.lineTo(W - 14, H - 18); ctx.stroke();
      ctx.fillStyle = '#9c978f'; ctx.font = '10px monospace'; ctx.textAlign = 'right'; ctx.fillText('2 mm', W - 14, H - 7); ctx.textAlign = 'start';
    }
  }

  drawBanksy() {
    const b = this.banksy, cv = this.container.querySelector('#banksyCanvas');
    if (!b || !cv) return;
    const pal = ['#7fd4c6', '#e89d7c', '#9e9ce0', '#e3bd72', '#ca89b8', '#b5d198', '#e683a5', '#7cb3d4', '#9ba1eb', '#dcc78e'];
    const W = cv.clientWidth || 440, H = cv.clientHeight || 240;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0a0a09'; ctx.fillRect(0, 0, W, H);
    const X = b.xy.map(a => a[0]), Y = b.xy.map(a => a[1]);
    const x0 = Math.min(...X), y0 = Math.min(...Y), dx = Math.max(...X) - x0, dy = Math.max(...Y) - y0;
    const sc = Math.min((W - 36) / dx, (H - 24) / dy);
    const ox = (W - dx * sc) / 2, oy = (H - dy * sc) / 2;
    for (let i = 0; i < X.length; i++) {
      const g = b.labels[i];
      ctx.globalAlpha = (this.state.group < 0 || g === this.state.group) ? 0.9 : 0.16;
      ctx.fillStyle = pal[g % pal.length];
      ctx.beginPath(); ctx.arc(ox + (X[i] - x0) * sc, H - oy - (Y[i] - y0) * sc, this.state.group === g ? 3.2 : 2.2, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const pills = this.container.querySelector('#banksyPills');
    if (pills && !pills.childElementCount) {
      pills.innerHTML = b.tally.map((n, i) => `<button class="p-btn" data-bg="${i}" style="color:${pal[i % pal.length]}">● ${i + 1} (${n})</button>`).join('');
      pills.querySelectorAll('[data-bg]').forEach(btn => btn.addEventListener('click', () => {
        const g = +btn.dataset.bg;
        this.state.group = this.state.group === g ? -1 : g;
        this.drawBanksy();
      }));
    }
  }
  destroy() {}
}

window.GBMViewer = GBMViewer;
window.DTIViewer = DTIViewer;
})();
