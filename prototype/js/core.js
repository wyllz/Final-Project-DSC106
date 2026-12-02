// Shared tokens, helpers, the reader's story state, and full-screen handling.
const C = {
  ink: "#0b0b0b", ink2: "#52514e", muted: "#6f6c66", grid: "#e1e0d9", axis: "#c3c2b7",
  surface: "#fcfcfb", blue: "#2a78d6", orange: "#eb6834", blueSoft: "#cde2fb", orangeSoft: "#fbe3d8",
  stone: "#e9e3d4", stoneEdge: "#d6cdb7", shirt: "#3d3a36", skin: "#f3d2b3",
};
const DATA_DIR = "data/";
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dur = (ms) => (REDUCED ? 0 : ms);

const yr = (v) => Math.floor(v);
const pct = d3.format(".0%");
const comma = d3.format(",");
const ptsOf = (a, b) => Math.round((a - b) * 100);         // drop from a to b, in percentage points

// Cuisines the reader can pick. walk.json has rival numbers and enough real storefronts for each one.
const CUISINES = [
  { key: "Pizza", label: "Pizza", noun: "pizza place", adj: "pizza" },
  { key: "Mexican", label: "Mexican", noun: "Mexican restaurant", adj: "Mexican" },
  { key: "Italian", label: "Italian", noun: "Italian restaurant", adj: "Italian" },
  { key: "Japanese", label: "Japanese", noun: "Japanese restaurant", adj: "Japanese" },
  { key: "Chinese", label: "Chinese", noun: "Chinese restaurant", adj: "Chinese" },
  { key: "Burgers", label: "Burgers", noun: "burger joint", adj: "burger" },
  { key: "Seafood", label: "Seafood", noun: "seafood spot", adj: "seafood" },
  { key: "Thai", label: "Thai", noun: "Thai restaurant", adj: "Thai" },
];

// What the reader has done so far. Plazas write to it; the walker, bubble and end plaza read it.
const Story = {
  cuisine: null,        // one of CUISINES
  guess: null,          // the reader's drawn line (rates for 0, 1, 2, 3+ rivals) once revealed
  guessDrop: null,      // survival the reader thinks any rival costs, in points
  revealed: false,      // Plaza 1 data shown
  busted: false,        // Plaza 3 ghosts removed
  lease: null,          // { score, total, safer }
  shop: null,           // the address the reader picked for the chef: { addr, city, state, past, rate }
  _ls: {},
  on(ev, fn) { (this._ls[ev] ||= []).push(fn); },
  emit(ev, ...a) { (this._ls[ev] || []).forEach((fn) => fn(...a)); },
};

// ---- ghost glyph ----
const GHOST_PATH = "M-6,7 L-6,-1 A6,6 0 0 1 6,-1 L6,7 L4,5 L2,7 L0,5 L-2,7 L-4,5 Z";
function drawGhost(g, { fill = "#fff", stroke = C.orange } = {}) {
  g.append("path").attr("d", GHOST_PATH).attr("fill", fill).attr("stroke", stroke)
    .attr("stroke-width", 1.4).attr("stroke-linejoin", "round").attr("vector-effect", "non-scaling-stroke");
  g.append("circle").attr("cx", -2.2).attr("cy", -0.8).attr("r", 1.1).attr("fill", stroke);
  g.append("circle").attr("cx", 2.2).attr("cy", -0.8).attr("r", 1.1).attr("fill", stroke);
  return g;
}
function ghostIconHTML(size = 18) {
  return `<svg viewBox="-8 -8 16 17" width="${size}" height="${size}" style="display:inline-block;vertical-align:-3px">
    <path d="${GHOST_PATH}" fill="#fff" stroke="${C.orange}" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="-2.2" cy="-0.8" r="1.1" fill="${C.orange}"/><circle cx="2.2" cy="-0.8" r="1.1" fill="${C.orange}"/></svg>`;
}

// ---- tooltip ----
const tooltip = d3.select("body").append("div").attr("class", "tooltip");
function showTip(event, html) {
  tooltip.html(html).style("opacity", 1);
  const pad = 14, w = tooltip.node().offsetWidth, h = tooltip.node().offsetHeight;
  let x = event.clientX + pad, y = event.clientY + pad;
  if (x + w > window.innerWidth - 8) x = event.clientX - w - pad;
  if (y + h > window.innerHeight - 8) y = event.clientY - h - pad;
  tooltip.style("left", `${x}px`).style("top", `${y}px`);
}
function hideTip() { tooltip.style("opacity", 0); }

// ---- colors of the plaza a chart sits in (each plaza has its own look), read from its CSS variables ----
function themeOf(el) {
  const cs = getComputedStyle(el);
  const v = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
  return { ink: v("--ink", C.ink), ink2: v("--ink2", C.ink2), muted: v("--muted", C.muted), grid: v("--grid", C.grid),
    axis: v("--axis", C.axis), surface: v("--surface", C.surface) };
}

// ---- responsive sizing: charts draw at real pixel size, so text stays the same size everywhere ----
function inFullscreen(el) { return !!el.closest("#fs-overlay"); }
function chartSize(el, { aspect = 0.5, min = 260, max = 460 } = {}) {
  const w = Math.max(280, Math.floor(el.clientWidth));
  const fs = inFullscreen(el);
  const cap = fs ? Math.max(340, window.innerHeight - 250) : max;
  const h = Math.round(Math.max(min, Math.min(cap, w * aspect)));
  return { w, h, fs };
}
// Re-render when the container's width changes (window resize, entering/leaving full screen).
function onWidthChange(el, fn) {
  let last = 0;
  new ResizeObserver((entries) => {
    const w = Math.round(entries[0].contentRect.width);
    if (w && w !== last) { const first = last === 0; last = w; if (!first) fn(); }
  }).observe(el);
}

// ---- full screen: move the plaza's live stage into an overlay, so all its state comes along ----
const Fullscreen = (() => {
  const overlay = document.getElementById("fs-overlay");
  const body = overlay.querySelector(".fs-body");
  const frame = overlay.querySelector(".fs-frame");
  const title = overlay.querySelector(".fs-title");
  const closeBtn = overlay.querySelector(".fs-close");
  let stage = null, placeholder = null, opener = null, scrollY = 0;

  function open(plaza, btn) {
    if (stage) close();
    stage = plaza.querySelector(".stage");
    opener = btn;
    scrollY = window.scrollY;
    placeholder = document.createElement("div");
    placeholder.style.height = `${stage.offsetHeight}px`;          // keep the page (and path) from jumping
    stage.replaceWith(placeholder);
    body.appendChild(stage);
    title.textContent = plaza.querySelector("h2").textContent;
    frame.dataset.theme = plaza.dataset.theme || "";               // the overlay wears the plaza's look
    overlay.hidden = false;
    document.body.classList.add("fs-open");
    closeBtn.focus();
    Story.emit("fullscreen", true);
  }
  function close() {
    if (!stage) return;
    placeholder.replaceWith(stage);
    overlay.hidden = true;
    document.body.classList.remove("fs-open");
    stage = placeholder = null;
    window.scrollTo({ top: scrollY, behavior: "instant" });
    if (opener) opener.focus();
    Story.emit("fullscreen", false);
  }
  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  document.querySelectorAll(".plaza .fs-btn").forEach((btn) =>
    btn.addEventListener("click", () => open(btn.closest(".plaza"), btn)));
  return { open, close, isOpen: () => !!stage };
})();
