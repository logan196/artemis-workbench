(() => {
'use strict';

const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => Array.from(r.querySelectorAll(q));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const WORKSPACES = [
  {
    id: 'whole-brain-3d',
    pinned: true,
    name: 'whole-brain-3d',
    sub: 'Allen MERFISH · 3.94M cells',
    time: 'live',
    status: 'pass',
    statusText: '3,938,808 indexed · 0 unmatched',
    runId: '#MERFISH-638850',
    ctx: '@allen-merfish',
    tabs: ['3D Spatial Atlas', 'Dopamine & Serotonin', 'Slab Dissection'],
    quickPrompts: [
      { label: 'Isolate Slc6a3 dopamine', cmd: 'isolate Slc6a3 dopamine' },
      { label: 'Coronal slab 6.8 mm', cmd: 'slice coronal 6.8' },
      { label: 'Co-express Slc17a7 × Slc32a1', cmd: 'coexpress Slc17a7 Slc32a1' },
      { label: 'Dim non-neuronal glia', cmd: 'dim non-neuronal' },
      { label: 'Whole brain reset', cmd: 'reset whole brain' },
    ],
    checks: [
      { name: 'S3 Allen release 20241115 join', status: 'pass', detail: '3,938,808 metadata rows matched to expression CSV · 0 unmatched cell_labels' },
      { name: 'CCFv3 coordinate bounds check', status: 'pass', detail: 'x: 0.46–10.63 mm · y: 1.39–9.27 mm · z: 0.00–15.00 mm across 59 sections' },
      { name: '4-bit gene boundary integrity', status: 'pass', detail: 'Zero/positive boundary preserved identically on all 8 genes (Slc6a3 > 0 = 234,019 any-detection cells; the canonical Dopa neurotransmitter class is 9,110 cells)' },
      { name: 'Commercial license gate', status: 'warn', detail: 'Allen Brain Cell Atlas MERFISH-C57BL6J-638850 is CC BY-NC 4.0 (non-commercial research demo)', fixLabel: 'Badge license (display only)', fixAction: 'badge_nc' },
    ],
    artifacts: [
      { name: 'data/merfish_manifest.json', meta: '39.9 KB · 34 classes · 338 subclasses', add: '+3938808', del: '-0' },
      { name: 'data/merfish_shard_0..7.bin', meta: '6.4 MB · 400,000 uniform cells (16 B/cell)', add: '+400000', del: '-0' },
      { name: 'pack_allen.py', meta: '8-stream AWS S3 packer · FNV-1a 64 exact join', add: '+194', del: '-0' },
    ],
    provenance: `Dataset: Allen Brain Cell Atlas — MERFISH-C57BL6J-638850 (release 20241115)
Source:  s3://allen-brain-cell-atlas/metadata/MERFISH-C57BL6J-638850/20241115/views/
Paper:   Yao et al., Nature 624, 317–332 (2023) · doi:10.1038/s41586-023-06812-z
License: CC BY-NC 4.0 (Allen Institute — non-commercial research use)
Join:    cell_metadata_with_cluster_annotation.csv (1.02 GB) ⋈ example_genes_all_cells_expression.csv (360 MB) -> 0 unmatched
Display: All full-atlas counts & 338 centroids computed over all 3,938,808 measured cells.
         400,000 uniformly stratified cells streamed progressively across 8 shards (50k cells/shard) for 60 fps WebGL.`,
    terminal: `$ python3 pack_allen.py --release 20241115 --workers 8
[s3]  example_genes_all_cells_expression.csv  359.8 MB  7.0s (51.1 MB/s)
[ok]  parsed 4,334,174 expression rows · 8 genes quantized (exact 0/>0 boundary)
[s3]  cell_metadata_with_cluster_annotation.csv  1018.6 MB  14.7s (69.3 MB/s)
[ok]  joined 3,938,808 measured cells · 0 of 3,938,808 metadata rows unmatched · 59 coronal sections
[ok]  computed exact centroids for 34 classes, 338 subclasses
[ok]  wrote merfish_shard_0..7.bin (6.4 MB total, progressive LOD0=50,000 cells)
[warn] license check: CC BY-NC 4.0 — badged for research demonstration`,
    messages: [
      {
        role: 'user',
        text: 'Pull the public Allen whole-mouse-brain MERFISH atlas from S3, verify the gene join, and open a tri-planar 3D spatial viewer.',
        chip: 's3://allen-brain-cell-atlas/20241115',
      },
      {
        role: 'agent',
        elapsed: '48s',
        tools: [
          { cmd: 's3.fetch metadata/MERFISH-C57BL6J-638850/20241115/views/*.csv', res: '1.38 GB · 21.7s', status: 'ok' },
          { cmd: 'join_verify.py --key cell_label --exact', res: '3,938,808 matched · 0 drop', status: 'ok' },
          { cmd: 'compute_centroids.py --levels class,subclass', res: '34 cls · 338 sub', status: 'ok' },
          { cmd: 'pack_shards.py --shards 8 --record-bytes 16', res: '400,000 live · 6.4 MB', status: 'ok' },
          { cmd: 'license_gate.py --dataset MERFISH-C57BL6J-638850', res: 'CC BY-NC 4.0 flagged', status: 'warn' },
        ],
        html: `<p>Indexed all <code>3,938,808</code> measured cells across <code>59</code> coronal sections with <code>0</code> unmatched expression joins, and loaded <code>400,000</code> uniformly stratified cells into the live WebGL viewer on the right.</p>
        <ul>
          <li><b>Tri-planar slab dissection:</b> switch Coronal (A–P), Sagittal (L–R), or Horizontal (D–V) and scrub slab thickness in real CCFv3 mm while keeping the ghost outline.</li>
          <li><b>Live composition bar:</b> recalculates neurotransmitter &amp; dual-gene proportions inside the active slab in real time.</li>
          <li><b>Direct cell-type jump:</b> search any of the 338 subclasses (or press <code>⌘K</code>) to fly to its full-atlas centroid.</li>
        </ul>`,
        flag: {
          text: 'License check: Allen MERFISH-C57BL6J-638850 is CC BY-NC 4.0 (research / non-commercial).',
          fixLabel: 'Badge license (display only)',
          fixedText: 'License badged in provenance & viewer header (CC BY-NC 4.0 · research demonstration).',
          fixed: false,
        },
        artifacts: [
          { label: 'merfish_manifest.json', add: '+3.94M', action: () => setRightTab('provenance') },
          { label: 'Coronal 6.8mm slab', add: 'view', action: () => runAgentCommand('slice coronal 6.8') },
          { label: 'Slc6a3 dopamine', add: '234k+', action: () => runAgentCommand('isolate Slc6a3 dopamine') },
          { label: 'Open fullscreen ⤢', add: '3D', action: () => toggleFullscreen(true) },
        ],
      },
    ],
    reviews: [
      { author: 'Logan Beharry', time: 'just now', text: 'Keep tri-planar slab + dual-gene mode front and center; zero neon glow.' },
    ],
  },

  {
    id: 'gbm-margin-audit',
    pinned: false,
    name: 'gbm-margin-audit',
    sub: 'GBM-Space · AT9/AT4 · 2/8 flagged',
    time: '12m',
    status: 'warn',
    statusText: '6/8 tumors ≥0.80 · 2 flagged',
    runId: '#GBM-AT9',
    ctx: '@dejong-gbm-space',
    tabs: ['Reactive Astrocyte Audit', '8-Tumor Holdout', 'Table S5 snRNA'],
    quickPrompts: [
      { label: 'Inspect AT9-FO-2 (151/321)', cmd: 'show AT9' },
      { label: 'Compare AT4-FO-2 (2/315)', cmd: 'show AT4' },
      { label: 'Open 8-tumor AUROC', cmd: 'show benchmark' },
      { label: 'Show Table S5 snRNA markers', cmd: 'show snrna' },
      { label: 'Show Heiland 2019 GSEA', cmd: 'show heiland' },
    ],
    checks: [
      { name: 'Pooled held-out AUROC (D2 neighbor model)', status: 'pass', detail: 'Reported from the original run: 0.943 pooled across 8 tumors vs transferred reference labels (C expression-only also 0.943; an earlier candidate A1 scored 0.854 and was set aside). Per-cell scores are not shipped in this public demo, so the pooled value is recorded here, not re-derivable in the browser.' },
      { name: 'Tumor-level gate (target ≥7 of 8 tumors ≥0.80)', status: 'warn', detail: 'FAILED: only 6/8 pass — AT6 = 0.75, AT9 = 0.77. High reactive-astrocyte false-malignant rate.', fixLabel: 'Inspect AT9 discordance', fixAction: 'inspect_at9' },
      { name: 'Clinical boundary guardrail', status: 'pass', detail: 'Blocked surgical margin recommendation; flagged discordant regions for pathology/CNV review' },
      { name: 'snRNA reference cross-check (Table S5)', status: 'pass', detail: 'TME astrocytes retain SLC1A2/GPC5/ADGRV1 vs malignant AC-gliosis POSTN/TNC/SERPINE1' },
    ],
    artifacts: [
      { name: 'AT9-FO-2.xenium.json', meta: '251,554 cells · 151/321 ref astrocytes discordant', add: '+151', del: '-321' },
      { name: 'AT4-FO-2.xenium.json', meta: '126,738 cells · 2/315 ref astrocytes discordant', add: '+2', del: '-315' },
      { name: 'dejong_table_s5_snrna.csv', meta: 'Nature 2026 · 92 granular states', add: '+92', del: '-0' },
      { name: 'heiland_2019_fig1c_gsea.csv', meta: 'Nat Commun 2019 · HepaCAM+ reactive astrocytes', add: '+4', del: '-0' },
    ],
    provenance: `Primary spatial + snRNA cohort: de Jong et al., Nature (2026) · doi:10.1038/s41586-026-11234-8 · BioStudies S-BIAD2898
Complementary GSEA cohort: Heiland et al., Nature Communications 10, 2541 (2019) · purified HepaCAM+ reactive astrocytes RNA-seq
Guardrail: Research demonstration on public reference cohorts only. Not Young Lab patient data; not for clinical or surgical margin decisions.`,
    terminal: `$ python3 eval_holdout_gbm.py --cohort S-BIAD2898 --target-auroc 0.80
[ok]   loaded 17 Xenium sections · 8 IDH-wt tumors · ~170k astrocyte-like cells
[ok]   pooled AUROC: A1=0.854  C=0.943  D2=0.943  (vs transferred labels; recorded run)
[FAIL] tumor-level gate: 6/8 >= 0.80 (target: 7/8)
       AT4=0.99  AT10=0.94  AT12=0.89  AT13=0.96  AT14=0.87  AT15=0.95
       AT6=0.75 [FLAG]   AT9=0.77 [FLAG]
[info] AT9-FO-2 discordance (D2 cutoff): 151 / 321 reference astrocytes (47.0%)
[info] AT4-FO-2 discordance (D2 cutoff):   2 / 315 reference astrocytes (0.6%)
[note] clinical boundary enforced: sequencing cannot set surgical resection margins`,
    messages: [
      {
        role: 'user',
        text: 'Our GBM sequencing and sections are in — where do the models disagree on reactive astrocytes vs tumor cells, and can we trust the calls across tumors?',
        chip: 'S-BIAD2898 · 8 tumors',
      },
      {
        role: 'agent',
        elapsed: '14s',
        tools: [
          { cmd: 'eval_holdout_gbm.py --model C,D2 --folds tumor', res: '6/8 pass · 2 flagged', status: 'warn' },
          { cmd: 'audit_section.py --section AT9-FO-2,AT4-FO-2', res: 'AT9: 151/321 · AT4: 2/315', status: 'warn' },
          { cmd: 'parse_table_s5.py --states AC-gliosis,TME-astro', res: 'markers + pathways', status: 'ok' },
        ],
        html: `<p>Sequencing cannot draw a surgical margin. Across the 8 public GBM-Space tumors, the pooled AUROC looks strong (<code>0.943</code>), but the tumor-level check <b>fails</b> on 2 of 8 tumors:</p>
        <ul>
          <li><code>AT9-FO-2</code>: <b>151 / 321</b> sampled reference astrocytes (47.0%) are called tumor-like by the neighbor model (AUROC <code>0.77</code>).</li>
          <li><code>AT4-FO-2</code>: only <b>2 / 315</b> (0.6%) are discordant (AUROC <code>0.99</code>).</li>
          <li>In de Jong Table S5 snRNA, both groups share <code>AQP4</code>/<code>GFAP</code>; TME astrocytes retain <code>SLC1A2</code>/<code>GPC5</code>/<code>ADGRV1</code> while malignant AC-gliosis states upregulate <code>POSTN</code>/<code>TNC</code>/<code>SERPINE1</code>.</li>
        </ul>`,
        flag: {
          text: '2 / 8 tumors failed the ≥0.80 AUROC gate (AT6: 0.75, AT9: 0.77).',
          fixLabel: 'Audit AT9 + Table S5',
          fixedText: 'Opened AT9-FO-2 discordance map & cross-checked Table S5 markers for pathology review.',
          fixed: false,
        },
        artifacts: [
          { label: 'AT9-FO-2 spatial', add: '151/321', action: () => runAgentCommand('show AT9') },
          { label: '8-tumor AUROC', add: '6/8', action: () => runAgentCommand('show benchmark') },
          { label: 'Table S5 snRNA', add: 'markers', action: () => runAgentCommand('show snrna') },
        ],
      },
    ],
    reviews: [
      { author: 'Artemis internal review', time: 'QA', text: 'Flag AT9 discordant zones for independent CNV/pathology check — never treat transferred labels as ground truth.' },
    ],
  },

  {
    id: 'dti-longitudinal-nf',
    pinned: false,
    name: 'dti-longitudinal-nf',
    sub: 'OpenNeuro ds006663 · Nextflow 6/6',
    time: '42m',
    status: 'pass',
    statusText: '6/6 Nextflow jobs passed',
    runId: '#NF-fe86d33f',
    ctx: '@ds006663-nextflow',
    tabs: ['DTI Day 30 vs 89', 'Nextflow Trace', 'BANKSY (Separate)'],
    quickPrompts: [
      { label: 'Direction (DEC) color', cmd: 'switch to direction' },
      { label: 'FA anisotropy map', cmd: 'switch to fa' },
      { label: 'Baseline b0 image', cmd: 'switch to baseline' },
      { label: 'Scrub coronal 70%', cmd: 'slice 70' },
      { label: 'Open BANKSY specimen', cmd: 'show banksy' },
    ],
    checks: [
      { name: 'IMPORT_S3 · SHA-256 verification', status: 'pass', detail: 'sub-COMR202d PND30 & PND90 NIfTI + BIDS root bval/bvec verified (4s)' },
      { name: 'CHECK_INPUTS · volume & gradient QC', status: 'pass', detail: '3 b0 + 34 weighted volumes per visit · shape [96, 60, 30] · native axis order R-I-A' },
      { name: 'FIT_DTI (PND30 & PND90) · OLS tensor fit', status: 'pass', detail: '29,278 & 29,825 fitted voxels · median log-signal RMSE 0.094 / 0.109' },
      { name: 'BANKSY · separate spatial RNA run', status: 'pass', detail: 'pybanksy 1.3.5 on separate Eng mouse seqFISH+ (913 cells × 2,000 genes → 10 groups)' },
    ],
    artifacts: [
      { name: 'out/PND30.json', meta: '843 KB · 29,278 fitted voxels · median FA 0.232', add: '+29278', del: '-0' },
      { name: 'out/PND90.json', meta: '985 KB · 29,825 fitted voxels · RMSE 0.109', add: '+29825', del: '-0' },
      { name: 'out/banksy.json', meta: '33.7 KB · 913 cells · 10 neighborhoods (separate specimen)', add: '+10', del: '-0' },
      { name: 'main.nf', meta: '6-process Nextflow DSL2 pipeline (v25.04.8)', add: '+64', del: '-0' },
    ],
    provenance: `DTI cohort: OpenNeuro ds006663 v1.0.3 (CC0) · sub-COMR202d · sessions PND30 and PND90 (same mouse, two visits, not co-registered)
Cite:     Lemmik et al., Brain Communications (2025) · doi:10.1093/braincomms/fcaf422 (per the dataset README)
Spatial RNA: Eng et al., Nature 568, 235-239 (2019) mouse seqFISH+ · doi:10.1038/s41586-019-1049-y (separate public specimen; NOT registered to MRI)
Engine: Nextflow v25.04.8 (6/6 COMPLETED: IMPORT_S3, CHECK_INPUTS, FIT_DTI PND30, FIT_DTI PND90, BANKSY, PUBLISH_RESULTS)`,
    terminal: `$ nextflow run main.nf -with-trace nextflow-trace.tsv
N E X T F L O W  ~  version 25.04.8
[fe/86d33f] process > IMPORT_S3        [100%] 1 of 1 ✔  (4.0s)
[a2/4c910b] process > CHECK_INPUTS     [100%] 1 of 1 ✔  (365ms)
[71/bb019e] process > FIT_DTI (PND30)  [100%] 1 of 1 ✔  (1.0s · 29,278 vox · RMSE 0.094)
[94/de302a] process > FIT_DTI (PND90)  [100%] 1 of 1 ✔  (1.1s · 29,825 vox · RMSE 0.109)
[c8/1094ff] process > BANKSY           [100%] 1 of 1 ✔  (5.0s · 913 cells · 10 clusters)
[3d/7f21a1] process > PUBLISH_RESULTS  [100%] 1 of 1 ✔  (114ms)
Completed cleanly — 6/6 processes succeeded.`,
    messages: [
      {
        role: 'user',
        text: 'Pull sub-COMR202d Day 30 and Day 89 diffusion scans from S3, run Nextflow QC + DTI tensor fitting, and run BANKSY on the separate mouse seqFISH+ sample.',
        chip: 's3://openneuro.org/ds006663',
      },
      {
        role: 'agent',
        elapsed: '11.6s',
        tools: [
          { cmd: 'nextflow run main.nf --subject sub-COMR202d', res: '6/6 COMPLETED', status: 'ok' },
          { cmd: 'fit_dti.py --sessions PND30,PND90 --mode OLS', res: 'RMSE 0.094 / 0.109', status: 'ok' },
          { cmd: 'run_banksy.py --lambda 0.2 --k 15 --res 0.8', res: '10 clusters (separate)', status: 'ok' },
        ],
        html: `<p>All 6 Nextflow processes completed. Both visits for <code>sub-COMR202d</code> passed volume and gradient checks (<code>3 b0 + 34 weighted</code> each) and are open side-by-side at a common 2 mm physical scale.</p>
        <ul>
          <li><code>Day 30 (PND30)</code>: 29,278 fitted voxels · median FA <code>0.232</code> · log-signal RMSE <code>0.094</code>.</li>
          <li><code>Day 89 (PND90)</code>: 29,825 fitted voxels · log-signal RMSE <code>0.109</code> (independent visits, not co-registered).</li>
          <li><code>BANKSY</code>: ran on separate public mouse seqFISH+ tissue (913 cells × 2,000 genes → 10 neighborhoods), kept separate from MRI.</li>
        </ul>`,
        artifacts: [
          { label: 'Direction (DEC)', add: 'view', action: () => runAgentCommand('switch to direction') },
          { label: 'FA anisotropy', add: 'view', action: () => runAgentCommand('switch to fa') },
          { label: 'BANKSY (separate)', add: '10 groups', action: () => runAgentCommand('show banksy') },
        ],
      },
    ],
    reviews: [],
  },
];

let activeWsId = 'whole-brain-3d';
let activeRightTab = 'viewer';
let activeViewer = null;
let atlasManifest = null;
let dtiMetaCache = null;

function getWs(id = activeWsId) { return WORKSPACES.find(w => w.id === id) || WORKSPACES[0]; }

function renderSidebar() {
  const mkItem = w => `
    <button class="ws-item st-${w.status} ${w.id === activeWsId ? 'on' : ''}" data-ws="${w.id}">
      <div class="ws-top"><span class="ws-name">${esc(w.name)}</span><span class="ws-time">${esc(w.time)}</span></div>
      <div class="ws-sub">${esc(w.sub)}</div>
    </button>
  `;
  $('#pinnedList').innerHTML = WORKSPACES.filter(w => w.pinned).map(mkItem).join('');
  $('#wsList').innerHTML = WORKSPACES.map(mkItem).join('');
  $$('[data-ws]').forEach(b => b.addEventListener('click', () => {
    selectWorkspace(b.dataset.ws);
    $('#sidebar').classList.remove('mob-open');
  }));
}

function renderCenter() {
  const ws = getWs();
  $('#mobTitle').textContent = ws.name;
  $('#compCtx').textContent = ws.ctx;
  $('#centerTabs').innerHTML = ws.tabs.map((t, i) =>
    `<button class="ctab ${i === 0 ? 'on' : ''}" data-ctab="${i}"><i class="ctab-dot ${ws.status === 'warn' && i === 0 ? 'warn' : ''}"></i>${esc(t)}</button>`
  ).join('');
  $$('[data-ctab]').forEach(b => b.addEventListener('click', () => {
    $$('[data-ctab]').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    const idx = +b.dataset.ctab;
    if (ws.id === 'whole-brain-3d') {
      if (idx === 0) runAgentCommand('reset whole brain', true);
      if (idx === 1) runAgentCommand('isolate Slc6a3 dopamine', true);
      if (idx === 2) runAgentCommand('slice coronal 6.8', true);
    } else if (ws.id === 'gbm-margin-audit') {
      if (idx === 0) runAgentCommand('show AT9', true);
      if (idx === 1) runAgentCommand('show benchmark', true);
      if (idx === 2) runAgentCommand('show snrna', true);
    } else if (ws.id === 'dti-longitudinal-nf') {
      if (idx === 0) runAgentCommand('switch to direction', true);
      if (idx === 1) setRightTab('checks');
      if (idx === 2) runAgentCommand('show banksy', true);
    }
  }));

  $('#quickPrompts').innerHTML = ws.quickPrompts.map((p, i) =>
    `<button class="qchip" data-qidx="${i}">${esc(p.label)}</button>`
  ).join('');
  $$('[data-qidx]').forEach(b => b.addEventListener('click', () => {
    runAgentCommand(ws.quickPrompts[+b.dataset.qidx].cmd);
  }));

  renderThread();
}

function renderThread() {
  const ws = getWs();
  const root = $('#threadContent');
  root.innerHTML = '';

  ws.messages.forEach((m, mIdx) => {
    if (m.role === 'user') {
      const el = document.createElement('div');
      el.className = 'msg-user';
      el.innerHTML = `${esc(m.text)}${m.chip ? `<span class="attach-chip"><i class="ch-dot"></i>${esc(m.chip)}</span>` : ''}`;
      root.appendChild(el);
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'msg-agent';

    if (m.tools && m.tools.length) {
      const tbox = document.createElement('div');
      tbox.className = 'tools-box';
      tbox.innerHTML = `
        <button class="tools-toggle" type="button"><span class="chev">▸</span> ${m.tools.length} tool call${m.tools.length > 1 ? 's' : ''}</button>
        <div class="tools-list">
          ${m.tools.map(t => `<div class="tool-row ${t.status || ''}"><span class="t-cmd">$ ${esc(t.cmd)}</span><span class="t-res">${esc(t.res)}</span></div>`).join('')}
        </div>
      `;
      tbox.querySelector('.tools-toggle').addEventListener('click', () => tbox.classList.toggle('open'));
      wrap.appendChild(tbox);
    }

    const body = document.createElement('div');
    body.innerHTML = m.html;
    wrap.appendChild(body);

    if (m.flag) {
      const fb = document.createElement('div');
      fb.className = 'flag-bar' + (m.flag.fixed ? ' fixed' : '');
      fb.innerHTML = `<span>${esc(m.flag.fixed ? m.flag.fixedText : m.flag.text)}</span>${m.flag.fixed ? '' : `<button class="btn-fix" type="button">${esc(m.flag.fixLabel)}</button>`}`;
      const btn = fb.querySelector('.btn-fix');
      if (btn) btn.addEventListener('click', () => {
        m.flag.fixed = true;
        if (ws.id === 'gbm-margin-audit') {
          runAgentCommand('show AT9');
        } else if (ws.id === 'whole-brain-3d') {
          appendTerminal('[ok]  License notice CC BY-NC 4.0 acknowledged & badged in header + provenance.');
          ws.checks[3].status = 'pass';
          ws.checks[3].detail = 'Badged: Allen Brain Cell Atlas MERFISH-C57BL6J-638850 (CC BY-NC 4.0 research demo)';
          renderRightMeta();
        }
        renderThread();
      });
      wrap.appendChild(fb);
    }

    if (m.artifacts && m.artifacts.length) {
      const strip = document.createElement('div');
      strip.className = 'artifact-strip';
      if (m.elapsed) {
        const tm = document.createElement('span');
        tm.className = 'turn-time';
        tm.textContent = m.elapsed;
        strip.appendChild(tm);
      }
      m.artifacts.forEach(a => {
        const p = document.createElement('button');
        p.type = 'button';
        p.className = 'art-pill';
        p.innerHTML = `<span>${esc(a.label)}</span>${a.add ? `<span class="add">${esc(a.add)}</span>` : ''}`;
        if (a.action) p.addEventListener('click', a.action);
        strip.appendChild(p);
      });
      wrap.appendChild(strip);
    }
    root.appendChild(wrap);
  });

  // Inline Scientist Review box (Conductor comment UX)
  const rbox = document.createElement('div');
  rbox.className = 'review-box';
  rbox.innerHTML = `
    <div class="dock-lbl">Scientist review notes <span>${ws.reviews.length}</span></div>
    <div class="review-list">
      ${ws.reviews.map(r => `<div class="review-note"><small>${esc(r.author)} · ${esc(r.time)}</small>${esc(r.text)}</div>`).join('')}
    </div>
    <form class="review-form">
      <input type="text" placeholder="Add review note on this run (⌘↩)…" autocomplete="off">
      <button type="submit">Add comment</button>
    </form>
  `;
  rbox.querySelector('.review-form').addEventListener('submit', e => {
    e.preventDefault();
    const inp = rbox.querySelector('input');
    const txt = inp.value.trim();
    if (!txt) return;
    ws.reviews.push({ author: 'Logan Beharry', time: 'just now', text: txt });
    appendTerminal(`[review] comment added to ${ws.name}: "${txt}"`);
    renderThread();
  });
  root.appendChild(rbox);

  const sc = $('#threadScroll');
  sc.scrollTop = sc.scrollHeight;
}

function renderRightMeta() {
  const _rb = $('#btnRunChecks');
  if (_rb) { _rb.textContent = activeWsId === 'whole-brain-3d' ? '▶ Run live' : '▶ Replay log'; _rb.title = activeWsId === 'whole-brain-3d' ? 'Recomputes checks in your browser from the shipped shards' : 'Replays the recorded check log from the original run'; }
  const ws = getWs();
  const warnCount = ws.checks.filter(c => c.status !== 'pass').length;
  const passCount = ws.checks.filter(c => c.status === 'pass').length;
  $('#rpStatus').innerHTML = `
    <span class="st-runid">${esc(ws.runId)}</span>
    <span class="st-badge ${warnCount ? 'warn' : 'pass'}">${warnCount ? '▲' : '✓'} ${esc(ws.statusText)}</span>
  `;
  $('#checksCnt').textContent = `${passCount}/${ws.checks.length}`;
  $('#termBody').textContent = ws.terminal;
  $('#termPreview').textContent = ws.id === 'dti-longitudinal-nf' ? 'nextflow v25.04.8' : 'python3 · verification';

  // Render Checks panel
  $('#rtabChecks').innerHTML = `<div class="list-pad">${ws.checks.map((c, idx) => `
    <div class="chk-item ${c.status}">
      <div><b>${esc(c.name)}</b><p>${esc(c.detail)}</p></div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px">
        <span class="chk-badge ${c.status}">${c.status === 'pass' ? (c.live ? 'verified live' : 'recorded') : (c.status === 'fail' ? 'failed' : 'flagged')}</span>
        ${c.fixLabel && c.status === 'warn' ? `<button class="btn-fix" data-chkfix="${idx}">${esc(c.fixLabel)}</button>` : ''}
      </div>
    </div>
  `).join('')}</div>`;
  $$('[data-chkfix]').forEach(b => b.addEventListener('click', () => {
    const c = ws.checks[+b.dataset.chkfix];
    if (c.fixAction === 'inspect_at9') { setRightTab('viewer'); runAgentCommand('show AT9'); }
    else if (c.fixAction === 'badge_nc') { c.status = 'pass'; appendTerminal('[ok]  CC BY-NC 4.0 badge verified.'); renderRightMeta(); }
  }));

  // Render Artifacts panel
  let nfBlock = '';
  if (ws.id === 'dti-longitudinal-nf' && dtiMetaCache?.main_nf) {
    nfBlock = `<div class="dock-lbl" style="margin-top:6px">main.nf (Nextflow DSL2)</div><div class="diff-block">${esc(dtiMetaCache.main_nf)}</div>`;
  }
  $('#rtabFiles').innerHTML = `<div class="list-pad">${ws.artifacts.map(a => `
    <div class="chk-item">
      <div><b>${esc(a.name)}</b><p>${esc(a.meta)}</p></div>
      <div style="font:500 11px/1 var(--mono);display:flex;gap:6px"><span class="diff-add">${esc(a.add)}</span><span class="diff-del">${esc(a.del)}</span></div>
    </div>
  `).join('')}${nfBlock}</div>`;

  // Render Provenance panel
  $('#rtabProvenance').innerHTML = `<div class="list-pad"><div class="diff-block" style="white-space:pre-wrap">${esc(ws.provenance)}</div></div>`;
}

function mountViewer() {
  const container = $('#rtabViewer');
  if (activeViewer && activeViewer.destroy) activeViewer.destroy();
  container.innerHTML = '';
  if (activeWsId === 'whole-brain-3d') {
    activeViewer = new window.ArtemisAtlas3D(container, {
      onManifest: m => { atlasManifest = m; }
    });
    window.artemisAtlas = activeViewer;
  } else if (activeWsId === 'gbm-margin-audit') {
    activeViewer = new window.GBMViewer(container);
  } else if (activeWsId === 'dti-longitudinal-nf') {
    activeViewer = new window.DTIViewer(container);
    if (!dtiMetaCache) {
      fetch('./data/dti_meta.json').then(r => r.json()).then(d => { dtiMetaCache = d; if (activeWsId === 'dti-longitudinal-nf') renderRightMeta(); }).catch(() => {});
    }
  }
}

function setRightTab(tab) {
  activeRightTab = tab;
  $$('.rp-tab').forEach(b => b.classList.toggle('on', b.dataset.rtab === tab));
  $$('.rtab-panel').forEach(p => p.classList.remove('on'));
  const map = { viewer: '#rtabViewer', checks: '#rtabChecks', files: '#rtabFiles', provenance: '#rtabProvenance' };
  $(map[tab])?.classList.add('on');
}

function appendTerminal(line) {
  const ws = getWs();
  ws.terminal += '\n' + line;
  const tb = $('#termBody');
  tb.textContent = ws.terminal;
  tb.scrollTop = tb.scrollHeight;
}

function selectWorkspace(id) {
  if (!WORKSPACES.find(w => w.id === id)) return;
  activeWsId = id;
  renderSidebar();
  renderCenter();
  renderRightMeta();
  mountViewer();
  setRightTab('viewer');
}

function toggleFullscreen(force) {
  const app = $('#app');
  const on = typeof force === 'boolean' ? force : !app.classList.contains('fullscreen-viewer');
  app.classList.toggle('fullscreen-viewer', on);
  $('#fsTopBar').classList.toggle('hidden', !on);
  $('#btnExpandViewer').textContent = on ? '⤡ Workbench' : '⤢ Expand';
  if (on) {
    setRightTab('viewer');
    if (activeWsId !== 'whole-brain-3d') selectWorkspace('whole-brain-3d');
  }
}

function runAgentCommand(raw, silent = false) {
  const ws = getWs();
  const txt = raw.trim();
  if (!txt) return;
  const low = txt.toLowerCase();

  let toolCmd = '', toolRes = 'ok', reply = '';

  // Cross-workspace routing if user names another workspace
  if (/\b(at[469]|gbm|astrocyte|benchmark|snrna|heiland)\b/.test(low) && activeWsId !== 'gbm-margin-audit') {
    selectWorkspace('gbm-margin-audit');
  } else if (/\b(dti|pnd30|pnd90|banksy|nextflow|fa\b|baseline|direction)\b/.test(low) && activeWsId !== 'dti-longitudinal-nf') {
    selectWorkspace('dti-longitudinal-nf');
  } else if (/\b(slc\w+|tac2|dopamine|serotonin|coronal|sagittal|horizontal|whole brain|merfish|3d|glia|non-neuronal)\b/.test(low) && activeWsId !== 'whole-brain-3d') {
    selectWorkspace('whole-brain-3d');
  }

  const cur = getWs();
  setRightTab('viewer');

  if (cur.id === 'whole-brain-3d' && activeViewer) {
    if (/fullscreen|full screen|expand/.test(low)) {
      toggleFullscreen(true);
      toolCmd = 'viewport.expand --mode atlas3d';
      toolRes = 'fullscreen active';
      reply = 'Expanded the 3D Whole-Brain Spatial Instrument to full screen.';
    } else if (/coexpress|dual|×|and/.test(low) && /slc|glut|gaba|dopa|sero/.test(low)) {
      toolCmd = 'atlas3d.coexpress --geneA Slc17a7 --geneB Slc32a1 --slab 2.4mm';
      toolRes = activeViewer.applyCommand({ preset: 'dual' });
      reply = 'Switched to dual-gene co-expression: <code>Slc17a7</code> (coral) vs <code>Slc32a1</code> (emerald), with co-expressing cells in warm gold inside a 2.4 mm coronal slab.';
    } else if (/slc6a3|dopa/.test(low)) {
      toolCmd = 'atlas3d.gene --symbol Slc6a3 --threshold ">0"';
      toolRes = activeViewer.applyCommand({ preset: 'dopa' });
      reply = 'Isolated <code>Slc6a3</code>+ dopaminergic cells (<code>234,019</code> measured cells >0 log2 across the full atlas), dimming non-expressing background to ghost outline.';
    } else if (/slc6a4|sero/.test(low)) {
      toolCmd = 'atlas3d.gene --symbol Slc6a4 --threshold ">0"';
      toolRes = activeViewer.applyCommand({ mode: 'gene', geneA: 7 });
      reply = 'Highlighted <code>Slc6a4</code>+ serotonergic cells (<code>211,234</code> measured positive cells in full atlas).';
    } else if (/slc17a7|glut/.test(low)) {
      toolCmd = 'atlas3d.gene --symbol Slc17a7 --threshold ">0"';
      toolRes = activeViewer.applyCommand({ mode: 'gene', geneA: 4 });
      reply = 'Highlighted <code>Slc17a7</code>+ cortical glutamatergic cells (<code>2,609,410</code> positive cells in full atlas).';
    } else if (/slc32a1|gaba/.test(low)) {
      toolCmd = 'atlas3d.gene --symbol Slc32a1 --threshold ">0"';
      toolRes = activeViewer.applyCommand({ mode: 'gene', geneA: 1 });
      reply = 'Highlighted <code>Slc32a1</code>+ GABAergic inhibitory cells (<code>2,217,259</code> positive cells in full atlas).';
    } else if (/sagittal/.test(low)) {
      const num = parseFloat((low.match(/(\d+(?:\.\d+)?)/) || [])[1] || '5.5');
      toolCmd = `atlas3d.slice --axis sagittal --pos ${num}mm --width 1.6mm`;
      toolRes = activeViewer.applyCommand({ axis: 'x', pos: num, width: 1.6 });
      reply = `Cut a <code>1.6 mm</code> sagittal slab centered at <code>${num} mm</code> (L–R). Live composition bar updated.`;
    } else if (/horizontal/.test(low)) {
      const num = parseFloat((low.match(/(\d+(?:\.\d+)?)/) || [])[1] || '5.2');
      toolCmd = `atlas3d.slice --axis horizontal --pos ${num}mm --width 1.6mm`;
      toolRes = activeViewer.applyCommand({ axis: 'y', pos: num, width: 1.6 });
      reply = `Cut a <code>1.6 mm</code> horizontal slab at <code>${num} mm</code> (D–V).`;
    } else if (/coronal|slice/.test(low)) {
      const num = parseFloat((low.match(/(\d+(?:\.\d+)?)/) || [])[1] || '6.8');
      toolCmd = `atlas3d.slice --axis coronal --pos ${num}mm --width 1.8mm`;
      toolRes = activeViewer.applyCommand({ axis: 'z', pos: num, width: 1.8 });
      reply = `Dissected a <code>1.8 mm</code> coronal slab at <code>${num} mm</code> A–P with ghost outline retained.`;
    } else if (/dim|hide|non-neuronal|glia/.test(low)) {
      toolCmd = 'atlas3d.filter --dim-non-neuronal true';
      toolRes = activeViewer.applyCommand({ mode: 'nt', hideNonNeuronal: true });
      reply = 'Dimmed non-neuronal glia (<code>1,684,596</code> cells) to isolate neuronal neurotransmitter networks.';
    } else if (/reset|whole/.test(low)) {
      toolCmd = 'atlas3d.reset --preset whole';
      toolRes = activeViewer.applyCommand({ preset: 'whole' });
      reply = 'Reset to full 59-section whole-mouse-brain view colored by official WMB neurotransmitter taxonomy.';
    } else {
      toolCmd = `atlas3d.search --query "${txt}"`;
      toolRes = activeViewer.applyCommand({ focusQuery: txt });
      reply = /no |not /i.test(String(toolRes))
        ? `No subclass or class matched <code>${esc(txt)}</code> — no action taken. Try: ` + cur.quickPrompts.map(p => '<code>' + esc(p.label) + '</code>').join(' · ') + '.'
        : `Queried 338 subclasses and 34 classes for <code>${esc(txt)}</code>. ${esc(toolRes)}`;
    }
  } else if (cur.id === 'gbm-margin-audit' && activeViewer) {
    if (/at4/.test(low)) {
      toolCmd = 'gbm.inspect --section AT4-FO-2 --model D2';
      toolRes = activeViewer.applyCommand({ section: 'AT4-FO-2', tab: 'spatial' });
      reply = 'Opened <code>AT4-FO-2</code>: only <code>2 / 315</code> (0.6%) reference astrocytes called tumor-like (held-out AUROC <code>0.99</code>).';
    } else if (/at6/.test(low)) {
      toolCmd = 'gbm.inspect --section AT6-FO-4 --model D2';
      toolRes = activeViewer.applyCommand({ section: 'AT6-FO-4', tab: 'spatial' });
      reply = 'Opened <code>AT6-FO-4</code>: <code>16 / 37</code> reference astrocytes discordant (held-out AUROC <code>0.75</code> — below 0.80 gate).';
    } else if (/bench|auroc|compare/.test(low)) {
      toolCmd = 'gbm.benchmark --metric auroc --gate 0.80';
      toolRes = activeViewer.applyCommand({ tab: 'bench' });
      reply = 'Opened the 8-tumor held-out AUROC benchmark: <code>0.943</code> pooled (recorded from the original run; a third candidate A1 scored <code>0.854</code>), but only <code>6/8</code> clear the <code>0.80</code> tumor gate (AT6 and AT9 fail).';
    } else if (/heiland|gsea/.test(low)) {
      toolCmd = 'gbm.gsea --study heiland2019';
      toolRes = activeViewer.applyCommand({ tab: 'single', singleMode: 'heiland' });
      reply = 'Loaded Heiland et al. 2019 GSEA on purified HepaCAM+ reactive astrocytes (<code>IFN-γ ES 0.89, FDR 0.0021</code>; <code>IL6-JAK-STAT3 ES 0.72, FDR 0.012</code>).';
    } else if (/snrna|marker|pathway|table/.test(low)) {
      toolCmd = 'gbm.snrna --table S5 --states AC-gliosis,TME-astro';
      toolRes = activeViewer.applyCommand({ tab: 'single', singleMode: 'markers' });
      reply = 'Opened de Jong Table S5 snRNA markers contrasting malignant AC-gliosis vs non-malignant inflammatory astrocytes.';
    } else {
      toolCmd = 'agent.parse --input "' + txt.slice(0, 48) + '"';
      toolRes = 'unrecognized';
      reply = 'I did not recognize that in this recorded demo — no action taken. Try: ' + cur.quickPrompts.map(p => '<code>' + esc(p.label) + '</code>').join(' · ') + '.';
    }
  } else if (cur.id === 'dti-longitudinal-nf' && activeViewer) {
    if (/banksy/.test(low)) {
      toolCmd = 'dti.view --panel banksy --specimen seqfish-separate';
      toolRes = activeViewer.applyCommand({ view: 'banksy' });
      reply = 'Opened the separate mouse seqFISH+ BANKSY map (913 cells × 2,000 genes → 10 neighborhoods; separate specimen, not overlaid on MRI).';
    } else if (/\bfa\b|aniso/.test(low)) {
      toolCmd = 'dti.mode --contrast FA';
      toolRes = activeViewer.applyCommand({ mode: 'fa' });
      reply = 'Switched linked Day 30 vs Day 89 coronal scans to Fractional Anisotropy (FA).';
    } else if (/base|b0/.test(low)) {
      toolCmd = 'dti.mode --contrast b0';
      toolRes = activeViewer.applyCommand({ mode: 'base' });
      reply = 'Switched linked coronal scans to Baseline b0 structural contrast.';
    } else if (/slice|\d+/.test(low)) {
      const pct = parseInt((low.match(/(\d+)/) || [])[1] || '68', 10);
      toolCmd = `dti.scrub --coronal-depth ${pct}%`;
      toolRes = activeViewer.applyCommand({ depth: pct });
      reply = `Moved linked Day 30 and Day 89 coronal slices to <code>${pct}%</code> relative depth.`;
    } else {
      toolCmd = 'agent.parse --input "' + txt.slice(0, 48) + '"';
      toolRes = 'unrecognized';
      reply = 'I did not recognize that in this recorded demo — no action taken. Try: ' + cur.quickPrompts.map(p => '<code>' + esc(p.label) + '</code>').join(' · ') + '.';
    }
  }

  appendTerminal(`$ ${toolCmd}\n[ok]  ${toolRes}`);
  if (!silent) {
    cur.messages.push({ role: 'user', text: txt });
    cur.messages.push({
      role: 'agent',
      elapsed: '0.2s',
      tools: [{ cmd: toolCmd, res: toolRes, status: 'ok' }],
      html: `<p>${reply}</p>`,
    });
    renderThread();
  }
}

// Command palette (⌘K)
function openCmdModal() {
  $('#cmdModal').classList.remove('hidden');
  const inp = $('#cmdInput');
  inp.value = '';
  renderCmdResults('');
  inp.focus();
}
function closeCmdModal() { $('#cmdModal').classList.add('hidden'); }
function renderCmdResults(q) {
  const low = q.trim().toLowerCase();
  const items = [];
  WORKSPACES.forEach(w => {
    if (!low || w.name.includes(low) || w.sub.toLowerCase().includes(low)) {
      items.push({ title: w.name, meta: 'Workspace · ' + w.sub, run: () => selectWorkspace(w.id) });
    }
  });
  if (atlasManifest) {
    atlasManifest.genes.forEach((g, idx) => {
      if (!low || g.name.toLowerCase().includes(low)) {
        items.push({ title: `${g.name} (gene expression)`, meta: `${g.positive_cells.toLocaleString()} + cells`, run: () => {
          if (activeWsId !== 'whole-brain-3d') selectWorkspace('whole-brain-3d');
          setTimeout(() => activeViewer?.applyCommand({ mode: 'gene', geneA: idx }), 80);
        }});
      }
    });
    if (low.length >= 2) {
      atlasManifest.subclasses.forEach((s, idx) => {
        if (s.name.toLowerCase().includes(low)) {
          items.push({ title: s.name, meta: `Subclass · ${s.count.toLocaleString()} cells`, run: () => {
            if (activeWsId !== 'whole-brain-3d') selectWorkspace('whole-brain-3d');
            setTimeout(() => activeViewer?.focusPopulation('subclass', idx), 80);
          }});
        }
      });
    }
  }
  const box = $('#cmdResults');
  box.innerHTML = items.slice(0, 14).map((it, i) => `<button class="cmd-row" data-ci="${i}"><b>${esc(it.title)}</b><small>${esc(it.meta)}</small></button>`).join('');
  box.querySelectorAll('.cmd-row').forEach(b => b.addEventListener('click', () => {
    items[+b.dataset.ci].run();
    closeCmdModal();
  }));
}

// Wire global controls
$('#composer').addEventListener('submit', e => {
  e.preventDefault();
  const inp = $('#promptInput');
  const v = inp.value.trim();
  if (!v) return;
  inp.value = '';
  runAgentCommand(v);
});
$('#btnAttachChip').addEventListener('click', () => {
  const inp = $('#promptInput');
  inp.value = (inp.value ? inp.value + ' ' : '') + getWs().ctx + ' ';
  inp.focus();
});
$$('.rp-tab').forEach(b => b.addEventListener('click', () => setRightTab(b.dataset.rtab)));
$('#btnExpandViewer').addEventListener('click', () => toggleFullscreen());
$('#btnExitFullscreen').addEventListener('click', () => toggleFullscreen(false));
$('#btnFullscreenFromSb').addEventListener('click', () => toggleFullscreen(true));
$('#btnCollapseSb').addEventListener('click', () => $('#app').classList.toggle('sb-collapsed'));
$('#btnToggleTerm').addEventListener('click', () => $('#termDrawer').classList.toggle('collapsed'));
async function verifyAtlasLive(ws) {
  // Real checks: re-read the manifest and every shard in this browser and recompute.
  const t0 = performance.now();
  const man = await (await fetch('./data/merfish_manifest.json', { cache: 'no-store' })).json();
  const out = [];
  const sum = a => a.reduce((x, y) => x + y.count, 0);
  const tot = man.total_measured_cells;
  out.push({ name: 'Manifest counts reconcile', ok: sum(man.neurotransmitters) === tot && sum(man.classes) === tot && sum(man.subclasses) === tot,
    detail: `neurotransmitter, class and subclass counts each sum to ${tot.toLocaleString()} (computed now)` });
  const nG = man.genes.length, nC = man.classes.length, nS = man.subclasses.length, nN = man.neurotransmitters.length;
  let n = 0, bad = 0, oob = 0; const ntc = new Array(nN).fill(0), gpos = new Array(nG).fill(0);
  const b = man.bounds_mm, sh = [];
  for (const f of man.shards) {
    const buf = await (await fetch('./data/' + f.file, { cache: 'no-store' })).arrayBuffer();
    const dv = new DataView(buf); sh.push(buf.byteLength === f.bytes && buf.byteLength / man.record_bytes === f.count);
    for (let o = 0; o < buf.byteLength; o += man.record_bytes) {
      n++; const nt = dv.getUint8(o + 6), c = dv.getUint8(o + 7), sub = dv.getUint16(o + 8, true), g = dv.getUint32(o + 12, true);
      if (nt >= nN || c >= nC || sub >= nS) bad++; else ntc[nt]++;
      for (let k = 0; k < nG; k++) if (((g >>> (4 * k)) & 15) > 0) gpos[k]++;
    }
  }
  out.push({ name: 'Shard integrity', ok: sh.every(Boolean) && n === man.rendered_cells && bad === 0,
    detail: `${man.shards.length} shards, ${n.toLocaleString()} records, ${bad} invalid class/subclass/neurotransmitter indices; byte sizes match the manifest` });
  let worst = 0, wname = '';
  man.neurotransmitters.forEach((x, k) => {
    const p = x.count / tot, e = p * n, sd = Math.sqrt(n * p * (1 - p)) || 1; const z = Math.abs(ntc[k] - e) / Math.max(sd, 1);
    if (z > worst) { worst = z; wname = x.name; }
  });
  out.push({ name: 'Sample is representative of the full atlas', ok: worst < 4,
    detail: `neurotransmitter mix in the ${n.toLocaleString()}-cell sample vs ${tot.toLocaleString()} cells: worst deviation ${worst.toFixed(1)} sd (${wname}); pass if under 4 sd` });
  let gw = 0, gn = '';
  man.genes.forEach((x, k) => { const p = x.positive_cells / tot, sd = Math.sqrt(n * p * (1 - p)) || 1; const z = Math.abs(gpos[k] - p * n) / sd; if (z > gw) { gw = z; gn = x.name; } });
  out.push({ name: 'Gene positivity matches full data', ok: gw < 4,
    detail: `fraction of cells with expression > 0 for all ${nG} genes, sample vs full: worst ${gw.toFixed(1)} sd (${gn}); ${man.genes.map((x, k) => x.name + ' ' + gpos[k].toLocaleString()).join(', ')}` });
  return { out, n, ms: performance.now() - t0 };
}
$('#btnRunChecks').addEventListener('click', async () => {
  const ws = getWs();
  if (ws.id !== 'whole-brain-3d') {
    appendTerminal(`$ artemis verify --workspace ${ws.name}\n[note] checks for this workspace are recorded from the original run. They are not recomputed in the browser.`);
    return;
  }
  appendTerminal(`$ artemis verify --workspace ${ws.name}  # recomputed in this browser from the shipped shards`);
  try {
    const r = await verifyAtlasLive(ws);
    r.out.forEach(c => appendTerminal(`[${c.ok ? 'ok' : 'FAIL'}]  ${c.name}: ${c.detail}`));
    const keep = ws.checks.filter(c => !c.live);
    ws.checks = r.out.map(c => ({ name: c.name, status: c.ok ? 'pass' : 'fail', detail: c.detail + ' · verified live', live: true })).concat(keep);
    appendTerminal(`[done] ${r.out.filter(c => c.ok).length}/${r.out.length} live checks passed in ${(r.ms / 1000).toFixed(1)} s`);
    renderRightMeta(); setRightTab('checks');
  } catch (e) { appendTerminal('[FAIL] verification could not run: ' + e.message); }
});
$('#btnHome').addEventListener('click', () => selectWorkspace('whole-brain-3d'));
$('#btnNewRun').addEventListener('click', () => { $('#promptInput').focus(); });
$('#btnQuickSearch').addEventListener('click', openCmdModal);
$('#cmdModal').addEventListener('click', e => { if (e.target === $('#cmdModal')) closeCmdModal(); });
$('#cmdInput').addEventListener('input', e => renderCmdResults(e.target.value));
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdModal(); }
  if (e.key === 'Escape') { closeCmdModal(); }
});

// Mobile pane switching
$('#mobMenuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('mob-open'));
$$('.mob-tab').forEach(b => b.addEventListener('click', () => {
  $$('.mob-tab').forEach(x => x.classList.remove('on'));
  b.classList.add('on');
  $('#app').classList.toggle('mob-agent', b.dataset.pane === 'agent');
  $('#app').classList.toggle('mob-viewer', b.dataset.pane === 'viewer');
}));
$('#app').classList.add('mob-viewer');
if (window.innerWidth <= 920) $('#termDrawer').classList.add('collapsed');

// Boot
const params = new URLSearchParams(location.search);
selectWorkspace(params.get('ws') || 'whole-brain-3d');
if (params.get('view') === 'atlas') toggleFullscreen(true);
if (params.get('run') === 'checks') setTimeout(() => $('#btnRunChecks').click(), 1500);

window.qaWorkbench = () => ({
  workspace: activeWsId,
  rightTab: activeRightTab,
  fullscreen: $('#app').classList.contains('fullscreen-viewer'),
  atlasLoaded: activeViewer && activeViewer.loaded ? activeViewer.loaded : 0,
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth,
});
})();
