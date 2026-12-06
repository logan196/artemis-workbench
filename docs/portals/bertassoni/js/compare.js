/* Ground-truth comparator: the deposited H&E under the 8 µm transcript map, same pixel frame.
   Both layers are pre-rendered server-side from the deposited tissue_positions + scalefactors;
   nothing is recomputed in the browser. Drag (pointer or range input) moves the divider. */
(function () {
"use strict";
document.querySelectorAll(".cmp").forEach(function (box) {
  var range = box.querySelector("input[type=range]");
  var over = box.querySelector(".over");
  if (!range || !over) return;
  function set(v) {
    v = Math.max(0, Math.min(100, v));
    box.style.setProperty("--cut", v + "%");
    range.value = v;
  }
  range.addEventListener("input", function () { set(parseFloat(range.value)); });
  var drag = false;
  function fromEvent(e) {
    var r = box.getBoundingClientRect();
    var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    set(100 * x / r.width);
  }
  box.addEventListener("pointerdown", function (e) { if (e.target === range) return; drag = true; box.setPointerCapture && box.setPointerCapture(e.pointerId); fromEvent(e); });
  box.addEventListener("pointermove", function (e) { if (drag) fromEvent(e); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { box.addEventListener(t, function () { drag = false; }); });
  set(parseFloat(range.value || 50));
});
})();
