/* Vitessce 4.1.2 explorer (jsDelivr ESM, React 18.3.1), mounted on demand. Reads one AnnData-Zarr store; nothing is computed in the browser. */
(function () {
"use strict";
var CFG = JSON.parse(document.getElementById("vit-config").textContent);
var CDN = "https://cdn.jsdelivr.net/npm/", VER = "4.1.2", REACT = "18.3.1", mods = null, root = null;
var host = document.getElementById("vit"), st = document.getElementById("vstatus"), state = { layer: CFG.defaultLayer, gene: null };
function say(t) { if (st) st.textContent = t; }
function rgb(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function build(narrow) {
  var url = new URL(CFG.zarr, location.href).href, L = CFG.layers;
  var sets = Object.keys(L).map(function (k) { return { name: L[k].group, path: L[k].path }; });
  var setColor = []; Object.keys(L).forEach(function (k) { Object.keys(L[k].colors).forEach(function (c) { setColor.push({ path: [L[k].group, c], color: rgb(L[k].colors[c]) }); }); });
  var lay = L[state.layer], sel = Object.keys(lay.colors).map(function (c) { return [lay.group, c]; });
  var sc = { dataset: "A", obsType: "A", embeddingType: "A", obsSetSelection: "A", obsSetColor: "A", embeddingObsRadiusMode: "A", embeddingObsRadius: "A", embeddingZoom: "A", embeddingTargetX: "A", embeddingTargetY: "A",
    featureType: "g", featureValueType: "g", featureSelection: "g", obsColorEncoding: "g", featureValueColormap: "g", featureValueColormapRange: "g", embeddingObsSetLabelsVisible: "A" };
  var title = state.gene ? (state.gene + " (log-normalised)") : lay.group;
  var layout = narrow ? [
    { component: "scatterplot", x: 0, y: 0, w: 12, h: 7, coordinationScopes: sc, props: { title: title } },
    { component: "obsSets", x: 0, y: 7, w: 12, h: 4, coordinationScopes: sc },
    { component: "featureList", x: 0, y: 11, w: 12, h: 3, coordinationScopes: sc } ] : [
    { component: "scatterplot", x: 0, y: 0, w: 8, h: 9, coordinationScopes: sc, props: { title: title } },
    { component: "obsSets", x: 8, y: 0, w: 4, h: 5, coordinationScopes: sc },
    { component: "featureList", x: 8, y: 5, w: 4, h: 4, coordinationScopes: sc } ];
  return { version: "1.0.16", name: CFG.name, description: CFG.description, initStrategy: "auto",
    datasets: [{ uid: "A", name: CFG.name, files: [
      { fileType: "obsEmbedding.anndata.zarr", url: url, coordinationValues: { obsType: "cell", embeddingType: "tissue" }, options: { path: "obsm/spatial", dims: [0, 1] } },
      { fileType: "obsSets.anndata.zarr", url: url, coordinationValues: { obsType: "cell" }, options: sets },
      { fileType: "obsFeatureMatrix.anndata.zarr", url: url, coordinationValues: { obsType: "cell", featureType: "gene", featureValueType: "expression" }, options: { path: "X" } } ] }],
    coordinationSpace: { dataset: { A: "A" }, obsType: { A: "cell" }, embeddingType: { A: "tissue" }, featureType: { g: "gene" }, featureValueType: { g: "expression" },
      featureSelection: { g: state.gene ? [state.gene] : null }, obsColorEncoding: { g: state.gene ? "geneSelection" : "cellSetSelection" }, featureValueColormap: { g: "viridis" }, featureValueColormapRange: { g: [0, 0.8] },
      obsSetSelection: { A: sel }, obsSetColor: { A: setColor }, embeddingObsRadiusMode: { A: "manual" }, embeddingObsRadius: { A: CFG.radius || 4 }, embeddingObsSetLabelsVisible: { A: false },
      embeddingZoom: { A: null }, embeddingTargetX: { A: null }, embeddingTargetY: { A: null } },
    layout: layout };
}
function load() { if (!mods) mods = Promise.all([import(CDN + "react@" + REACT + "/+esm"), import(CDN + "react-dom@" + REACT + "/client/+esm"), import(CDN + "vitessce@" + VER + "/dist/index.min.js")]).catch(function (e) { mods = null; throw e; }); return mods; }
var tok = 0;
function render() {
  var narrow = host.clientWidth < 760, h = narrow ? 1150 : 760, my = ++tok; host.style.height = h + "px";
  say("loading " + CFG.cells.toLocaleString() + " cells into Vitessce...");
  load().then(function (m) {
    var React = m[0].default || m[0], RD = m[1].default || m[1], V = m[2];
    if (!root) { host.innerHTML = ""; root = RD.createRoot(host); }
    root.render(React.createElement(V.Vitessce, { key: state.layer + "|" + (state.gene || "") + (narrow ? "n" : "w"), config: build(narrow), height: h, theme: "light", uid: "artemis-" + state.layer + (state.gene || "") }));
    var t0 = Date.now(), calm = 0, iv = setInterval(function () { if (my !== tok) { clearInterval(iv); return; } if (/Loading/.test(host.innerText)) calm = 0; else calm++; if (calm >= 2 || (Date.now() - t0) > 15000) { clearInterval(iv); host.setAttribute("data-drawn", "1"); say("drawn: " + CFG.cells.toLocaleString() + " cells. Scroll to zoom, drag to pan, click a set to show or hide it, pick a gene to colour by expression."); } }, 1000);
  }).catch(function (e) { say("the explorer could not load (" + (e && e.message || e) + "). Check your connection and reload."); });
}
document.querySelectorAll("[data-vlayer]").forEach(function (b) { b.addEventListener("click", function () { state.layer = b.dataset.vlayer; state.gene = null; mark(); render(); }); });
document.querySelectorAll("[data-vgene]").forEach(function (b) { b.addEventListener("click", function () { state.gene = b.dataset.vgene; mark(); render(); }); });
function mark() { document.querySelectorAll("[data-vlayer]").forEach(function (b) { b.classList.toggle("on", !state.gene && b.dataset.vlayer === state.layer); }); document.querySelectorAll("[data-vgene]").forEach(function (b) { b.classList.toggle("on", state.gene === b.dataset.vgene); }); }
var go = document.getElementById("vgo"); if (go) go.addEventListener("click", function () { document.getElementById("vchips").hidden = false; mark(); render(); });
})();
