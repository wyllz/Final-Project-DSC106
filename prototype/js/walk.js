// The walk: a winding path built from where the stations actually sit on the page, a chef who walks it as
// you scroll, a speech bubble, and a mini-map. The walker stands at the point of the path level with
// ANCHOR (60%) of the viewport, so scrolling moves them forward and they stop when you stop.
const Walk = (() => {
  const ANCHOR = 0.6;
  const PAD = 300;      // the walkway meets each plaza at most this far below its top, so a plaza growing at the bottom never moves it
  const world = document.getElementById("world");
  const content = world.querySelector(".content");
  const layer = d3.select("#path-layer");
  const bubble = document.getElementById("bubble");
  const bubbleText = bubble.querySelector("span");
  const stations = [...document.querySelectorAll(".station")].map((el) => ({
    el, id: el.id, side: el.dataset.side, title: el.dataset.title, arrived: false,
  }));
  const triggers = [];
  const gPath = layer.append("g"), gDecor = layer.append("g"), gWalker = layer.append("g");
  let X = null, Y = null, N = 0, startY = 0, endY = 0, trail = null, trailStep = 3;
  let cur = null, lastX = null, lastY = null, lastT = 0, phase = 0, amp = 0, facing = 1, lastMove = 0;
  let zone = null, bubbleKey = "", bubbleTimer = null, walker, marker;
  const narrow = () => window.innerWidth <= 860;

  const LINES = {
    start: () => (Story.cuisine ? `My own ${Story.cuisine.noun}! Now, where should I open it?` : `I'm opening a restaurant! Pick what I'm cooking.`),
    "p-guess": () => (Story.revealed ? `Ouch. Rivals really do look deadly…` : `Everyone says never open next to a rival. How bad can it be?`),
    street: () => `Wait… a lot of these places closed years ago.`,
    "p-ghost": () => `So restaurants that were never open at the same time still counted as rivals?`,
    "p-bust": () => (Story.busted ? `Only about ${Story.realDrop} points. The "rivals" were mostly ghosts!` : `Let's count only rivals that were actually open.`),
    "p-lease": () => (Story.lease ? `${Story.lease.score} of 5. The storefront's past matters more than the neighbors.` : `Then what should I worry about? Let me check some leases.`),
    "p-end": () => `Pick the address, not the neighbors.`,
  };

  function rel(el) {
    const wr = world.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { t: r.top - wr.top, b: r.bottom - wr.top, l: r.left - wr.left, r: r.right - wr.left, h: r.height, w: r.width };
  }

  // ---------- build the path from the page layout ----------
  function build() {
    const W = world.clientWidth, H = content.offsetHeight;
    layer.attr("width", W).attr("height", H).style("height", `${H}px`);
    const cr = rel(content), cs = getComputedStyle(content);
    const inner = { l: cr.l + parseFloat(cs.paddingLeft), r: cr.r - parseFloat(cs.paddingRight) };
    const cx = (inner.l + inner.r) / 2;
    const nar = narrow();
    const laneX0 = cr.l + parseFloat(cs.paddingLeft) / 2;      // small screens: a thin lane on the left
    const pts = [], pads = [], trees = [];

    stations.forEach((st) => {
      const r = rel(st.el);
      st.r = r;
      if (nar) {
        st.lane = { l: 0, r: W };
        if (st.id === "start") { st.my = r.b - 40; pts.push([laneX0, st.my]); }
        else if (st.id === "p-end") { st.my = r.t - 44; pts.push([laneX0, st.my]); }
        else { st.my = r.t + Math.min(r.h * 0.45, PAD); pts.push([laneX0, r.t], [laneX0 + 4, st.my], [laneX0, r.b]); }
        return;
      }
      if (st.id === "start") {
        st.my = r.b - 40; st.lane = { l: cx - 180, r: cx + 180 }; pts.push([cx, st.my]);
      } else if (st.id === "p-end") {
        st.my = r.t - 44; st.lane = { l: cx - 200, r: cx + 200 }; pts.push([cx, st.my]);
      } else if (st.side === "center") {                        // ghost street: straight down the middle
        st.my = (r.t + r.b) / 2; st.lane = { l: cx - 150, r: cx + 150 }; pts.push([cx, r.t], [cx, r.b]);
      } else {
        const left = st.side === "left";
        const laneL = left ? r.r : inner.l, laneR = left ? inner.r : r.l;
        const laneX = (laneL + laneR) / 2;
        const edgeX = left ? r.r + 46 : r.l - 46;
        st.my = r.t + Math.min(r.h * 0.45, PAD);
        st.lane = { l: laneL + 8, r: laneR - 8 };
        pts.push([laneX, r.t - 30], [edgeX, st.my], [laneX, r.b + 30]);
        pads.push({ x: edgeX, y: st.my, edge: left ? r.r : r.l });
        if (laneR - laneL > 240) {
          const tx = left ? laneR - 40 : laneL + 40;
          trees.push([tx, r.t + r.h * 0.12, 20], [tx + (left ? -26 : 26), r.t + r.h * 0.2, 14], [tx, r.t + r.h * 0.86, 18]);
        }
      }
    });
    for (let i = 1; i < pts.length; i++) pts[i][1] = Math.max(pts[i][1], pts[i - 1][1] + 1);   // y must keep increasing
    startY = pts[0][1]; endY = pts[pts.length - 1][1];

    // draw
    gPath.selectAll("*").remove(); gDecor.selectAll("*").remove();
    const d = d3.line().curve(d3.curveMonotoneY)(pts);
    const wide = nar ? 18 : 34;
    pads.forEach((p) => {                                       // short walkway from path to each plaza
      gPath.append("line").attr("x1", p.x).attr("x2", p.edge).attr("y1", p.y).attr("y2", p.y)
        .attr("stroke", C.stoneEdge).attr("stroke-width", 30);
      gPath.append("line").attr("x1", p.x).attr("x2", p.edge).attr("y1", p.y).attr("y2", p.y)
        .attr("stroke", C.stone).attr("stroke-width", 24);
    });
    gPath.append("path").attr("d", d).attr("fill", "none").attr("stroke", C.stoneEdge).attr("stroke-width", wide + 4).attr("stroke-linecap", "round");
    gPath.append("path").attr("d", d).attr("fill", "none").attr("stroke", C.stone).attr("stroke-width", wide).attr("stroke-linecap", "round");
    pads.forEach((p) => gPath.append("circle").attr("cx", p.x).attr("cy", p.y).attr("r", 30)
      .attr("fill", C.stone).attr("stroke", C.stoneEdge).attr("stroke-width", 2));
    trail = gPath.append("path").attr("d", d).attr("fill", "none").attr("stroke", "#cfc3a6")
      .attr("stroke-width", nar ? 3 : 4).attr("stroke-linecap", "round");
    gPath.append("path").attr("d", d).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 2.5)
      .attr("stroke-dasharray", "1 16").attr("stroke-linecap", "round").attr("opacity", 0.9);
    // start sign and finish flag
    const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
    const flag = gDecor.append("g").attr("transform", `translate(${ex + (nar ? 14 : 34)},${ey})`);
    flag.append("line").attr("y1", 0).attr("y2", -46).attr("stroke", "#8b8172").attr("stroke-width", 2.5);
    flag.append("path").attr("d", "M0,-46 L24,-39 L0,-32 Z").attr("fill", C.ink);
    trees.forEach(([x, y, r]) => {
      gDecor.append("rect").attr("x", x - 2.5).attr("y", y).attr("width", 5).attr("height", r * 0.9).attr("rx", 2).attr("fill", "#b9ad95");
      gDecor.append("circle").attr("cx", x).attr("cy", y).attr("r", r).attr("fill", "#dde3cf").attr("stroke", "#c5cfb4").attr("stroke-width", 1.5);
    });
    if (!nar) {
      const sg = gDecor.append("g").attr("transform", `translate(${sx - 74},${sy - 6})`);
      sg.append("line").attr("x1", 22).attr("x2", 22).attr("y1", -8).attr("y2", 22).attr("stroke", "#8b8172").attr("stroke-width", 2.5);
      sg.append("rect").attr("x", 0).attr("y", -26).attr("width", 44).attr("height", 20).attr("rx", 3).attr("fill", C.surface).attr("stroke", C.stoneEdge);
      sg.append("text").attr("x", 22).attr("y", -12).attr("text-anchor", "middle").attr("font-size", 10.5)
        .attr("font-weight", 800).attr("letter-spacing", "0.08em").attr("fill", C.ink2).text("START");
    }

    // sample the path so we can find the point at any height quickly
    const node = trail.node(), L = node.getTotalLength();
    N = Math.max(2, Math.ceil(L / 3));
    trailStep = L / (N - 1);
    X = new Float32Array(N); Y = new Float32Array(N);
    for (let i = 0; i < N; i++) { const p = node.getPointAtLength(i * trailStep); X[i] = p.x; Y[i] = p.y; }
    trail.attr("stroke-dasharray", `0 ${L + 10}`);

    triggers.forEach((t) => { const r = rel(t.el); t.y = r.t + r.h * 0.35; });
    gWalker.raise();
    walker.g.attr("data-scale", nar ? 0.8 : 1.15);
    layoutMinimap();
  }

  function indexAtY(y) {
    if (y <= Y[0]) return 0;
    if (y >= Y[N - 1]) return N - 1;
    let lo = 0, hi = N - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (Y[m] < y) lo = m + 1; else hi = m; }
    return lo;
  }
  function pointAtY(y) {
    const i = indexAtY(y);
    if (i === 0) return [X[0], Y[0], 0];
    const j = i - 1, t = (y - Y[j]) / (Y[i] - Y[j] || 1);
    return [X[j] + (X[i] - X[j]) * t, y, (j + t) * trailStep];
  }

  // ---------- the chef ----------
  function buildWalker() {
    const g = gWalker.append("g").attr("class", "walker");
    g.append("ellipse").attr("cy", 1).attr("rx", 13).attr("ry", 3.5).attr("fill", "rgba(0,0,0,0.14)");
    const body = g.append("g");
    const limb = (x, y, len, color, width) => body.append("g").attr("transform", `translate(${x},${y})`).append("line")
      .attr("x2", 0).attr("y2", len).attr("stroke", color).attr("stroke-width", width).attr("stroke-linecap", "round");
    const armBack = limb(-1, -33, 13, "#2b2926", 3.5);
    const legB = limb(-2.5, -17, 16, "#2b2926", 4.2);
    const legF = limb(2.5, -17, 16, C.ink, 4.2);
    body.append("rect").attr("x", -8).attr("y", -38).attr("width", 16).attr("height", 22).attr("rx", 7).attr("fill", C.shirt);
    body.append("rect").attr("x", -6).attr("y", -31).attr("width", 12).attr("height", 14).attr("rx", 3).attr("fill", "#fff").attr("stroke", "#d9d4c8");
    body.append("circle").attr("cy", -46).attr("r", 8).attr("fill", C.skin).attr("stroke", "#c79f80");
    body.append("circle").attr("cx", 3.6).attr("cy", -47).attr("r", 1.2).attr("fill", C.ink);
    [[-4, -59, 4.5], [4, -59, 4.5], [0, -61.5, 5.2]].forEach(([x, y, r]) =>
      body.append("circle").attr("cx", x).attr("cy", y).attr("r", r).attr("fill", "#fff").attr("stroke", "#d9d4c8"));
    body.append("rect").attr("x", -6.5).attr("y", -57).attr("width", 13).attr("height", 5).attr("rx", 1.5).attr("fill", "#fff").attr("stroke", "#d9d4c8");
    body.append("line").attr("x1", 1).attr("y1", -33).attr("x2", 9).attr("y2", -27).attr("stroke", C.shirt).attr("stroke-width", 3.5).attr("stroke-linecap", "round");
    body.append("circle").attr("cx", 9.5).attr("cy", -26.5).attr("r", 2.2).attr("fill", C.skin);
    // the sign stays readable whichever way the chef faces, so it sits outside the flipped body
    const sign = g.append("g");
    sign.append("line").attr("y1", -22).attr("y2", -76).attr("stroke", "#8b8172").attr("stroke-width", 2);
    const board = sign.append("rect").attr("y", -92).attr("height", 18).attr("rx", 3).attr("fill", C.surface).attr("stroke", C.ink).attr("stroke-width", 1.4);
    const label = sign.append("text").attr("y", -79).attr("text-anchor", "middle").attr("font-size", 10.5)
      .attr("font-weight", 800).attr("letter-spacing", "0.06em").attr("fill", C.ink);
    const tag = g.append("text").attr("class", "halo").attr("y", 18).attr("text-anchor", "middle")
      .attr("font-size", 11).attr("font-weight", 650).attr("fill", C.ink2);
    return { g, body, armBack, legB, legF, sign, board, label, tag };
  }

  function updateSign() {
    walker.label.text(Story.cuisine ? Story.cuisine.label.toUpperCase() : "?");
    const tw = walker.label.node().getComputedTextLength();
    walker.board.attr("x", -(tw / 2 + 7)).attr("width", tw + 14);
    const bits = [];
    if (Story.guess) bits.push(`guess −${ptsOf(Story.guess[0], Story.guess[3])}`);
    if (Story.lease) bits.push(`leases ${Story.lease.score}/${Story.lease.total}`);
    walker.tag.text(bits.join(" · "));
  }

  // ---------- speech bubble ----------
  function setBubble(force) {
    const key = zone ? zone.id : "start";
    const txt = (LINES[key] || LINES.start)();
    if (!force && key + txt === bubbleKey) return;
    bubbleKey = key + txt;
    bubble.classList.add("swap");
    setTimeout(() => { bubbleText.textContent = txt; bubble.classList.remove("swap"); }, bubbleText.textContent ? 180 : 0);
    bubble.classList.add("show");
    clearTimeout(bubbleTimer);
    if (narrow()) bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 5000);
  }
  function placeBubble(x, y, scale) {
    if (narrow()) return;
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const lane = zone ? zone.lane : { l: x - 150, r: x + 150 };
    const left = Math.max(lane.l, Math.min(lane.r - bw, x - bw / 2));
    bubble.style.transform = `translate(${left}px, ${y - 100 * scale - bh}px)`;
  }

  // ---------- mini-map ----------
  function buildMinimap() {
    const nav = d3.select("#minimap");
    const ol = nav.append("ol");
    ol.append("div").attr("class", "rail");
    marker = ol.append("div").attr("class", "marker");
    stations.forEach((st) => {
      st.li = ol.append("li");
      st.li.append("button").attr("aria-label", `Go to ${st.title}`).on("click", () => goTo(st));
      st.li.append("span").attr("class", "lbl").text(st.title);
    });
  }
  function layoutMinimap() {
    stations.forEach((st) => { st.dotY = st.li.node().offsetTop + st.li.node().offsetHeight / 2; });
  }
  function goTo(st) {
    Fullscreen.close();
    const top = st.id === "start" ? 0 : st.my - window.innerHeight * ANCHOR + (world.getBoundingClientRect().top + window.scrollY);
    window.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? "auto" : "smooth" });
  }
  function updateMinimap(y) {
    let i = 0;
    while (i < stations.length - 1 && stations[i + 1].my <= y) i++;
    const a = stations[i], b = stations[Math.min(i + 1, stations.length - 1)];
    const f = b === a ? 0 : Math.max(0, Math.min(1, (y - a.my) / (b.my - a.my)));
    marker.style("top", `${a.dotY + (b.dotY - a.dotY) * f}px`);
    stations.forEach((st, k) => { st.li.classed("done", y >= st.my - 2).classed("here", k === i); });
  }

  // ---------- every frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (!X || Fullscreen.isOpen()) return;
    const wr = world.getBoundingClientRect();
    const target = Math.max(startY, Math.min(endY, -wr.top + window.innerHeight * ANCHOR));
    if (cur == null) cur = target;
    const dt = Math.min(1000, now - (lastT || now));               // time-based easing: same speed at any frame rate
    lastT = now;
    cur += (target - cur) * (REDUCED ? 1 : 1 - Math.exp(-dt / 110));
    if (Math.abs(target - cur) < 0.3) cur = target;
    const [x, y, len] = pointAtY(cur);
    if (lastX == null) { lastX = x; lastY = y; }
    const dx = x - lastX, dist = Math.hypot(dx, y - lastY);
    lastX = x; lastY = y;
    if (dist > 0.2) { lastMove = now; phase += dist * 0.13; if (Math.abs(dx) > 0.3) facing = dx > 0 ? 1 : -1; }
    const moving = now - lastMove < 140;
    amp += ((moving && !REDUCED ? 1 : 0) - amp) * 0.2;

    // zone = the last station whose top we've walked past
    let z = stations[0];
    stations.forEach((st) => { if (cur >= st.r.t - 60) z = st; });
    if (z !== zone) {
      zone = z;
      stations.forEach((st) => st.el.classList.toggle("here", st === zone && st.el.classList.contains("plaza")));
    }
    // standing still at a plaza: turn to face it
    if (!moving && zone && (zone.side === "left" || zone.side === "right") && cur > zone.r.t && cur < zone.r.b) facing = zone.side === "left" ? -1 : 1;

    stations.forEach((st) => {
      if (!st.arrived && cur >= st.r.t + 40) { st.arrived = true; Story.emit(`arrive:${st.id}`); }
    });
    triggers.forEach((t) => { if (!t.fired && cur >= t.y) { t.fired = true; t.fn(); } });

    const scale = +walker.g.attr("data-scale") || 1;
    const bob = moving ? Math.abs(Math.sin(phase)) * -1.6 * amp : 0;
    walker.g.attr("transform", `translate(${x},${y + bob}) scale(${scale})`);
    walker.body.attr("transform", `scale(${facing},1)`);
    // keep the sign on screen when the path hugs the page edge (small screens)
    const half = (+walker.board.attr("width") || 0) / 2, W = world.clientWidth;
    const sx = Math.max((4 - x) / scale + half, Math.min((W - 4 - x) / scale - half, facing * 9.5));
    walker.sign.attr("transform", `translate(${sx},0)`);
    const a = Math.sin(phase) * 30 * amp;
    walker.legF.attr("transform", `rotate(${a})`);
    walker.legB.attr("transform", `rotate(${-a})`);
    walker.armBack.attr("transform", `rotate(${a * 0.8})`);
    trail.attr("stroke-dasharray", `${len} ${1e6}`);

    setBubble(false);
    placeBubble(x, y, scale);
    updateMinimap(cur);
  }

  let pending = null;
  function rebuildSoon() { clearTimeout(pending); pending = setTimeout(build, 120); }

  // ---------- plazas only grow ----------
  // Answering a question or stepping through a game changes how tall a plaza's content is. If the plaza followed
  // it up and down, every station below would shift and the path would be redrawn on every click. So each stage
  // keeps the tallest height it has had at this width; it starts over only when the width changes (text and
  // charts reflow) or a game restarts (refit).
  const refits = new Map();
  function holdHeights() {
    document.querySelectorAll(".plaza .stage").forEach((stage) => {
      let w = 0, max = 0;
      const height = () => Math.ceil(stage.getBoundingClientRect().height);   // round up: text can be fractions of a pixel tall
      const set = (h) => { max = h; stage.style.minHeight = `${h}px`; };
      const fit = () => { if (inFullscreen(stage)) return; stage.style.minHeight = ""; set(height()); };
      const refit = () => { fit(); requestAnimationFrame(() => requestAnimationFrame(fit)); };  // again once charts redraw
      refits.set(stage, refit);
      new ResizeObserver(() => {
        if (inFullscreen(stage)) { w = 0; return; }                // sized for the overlay: measure again on return
        if (stage.clientWidth !== w) { w = stage.clientWidth; refit(); }
        else if (height() > max) set(height());
      }).observe(stage);
    });
  }

  return {
    addTrigger(el, fn) { triggers.push({ el, fn, fired: false, y: Infinity }); },
    // let a plaza shrink back to fit its content (call when its content starts over, like "Play again")
    refit(el) { const stage = el.closest(".plaza")?.querySelector(".stage"); refits.get(stage)?.(); },
    start() {
      walker = buildWalker();
      buildMinimap();
      updateSign();
      holdHeights();
      build();
      ["cuisine", "guess", "lease", "bust"].forEach((ev) => Story.on(ev, () => { updateSign(); setBubble(true); }));
      // redraw in the same frame the page changes, so the path never lags behind the plazas
      new ResizeObserver(() => { if (!Fullscreen.isOpen()) build(); }).observe(content);
      window.addEventListener("resize", rebuildSoon);
      requestAnimationFrame(frame);
    },
  };
})();
