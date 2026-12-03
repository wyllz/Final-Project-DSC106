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
  const gPath = layer.append("g"), gDecor = layer.append("g").attr("class", "decor");
  const gShop = layer.append("g").attr("class", "chef-shop"), gWalker = layer.append("g");
  const sky = document.getElementById("sky"), sunEl = sky.querySelector(".sun"), moonEl = sky.querySelector(".moon");
  let shopAt = null, shopOpen = false, skyPhase = "day", skyT = null, skyKey = "", skySlowUntil = 0;
  let X = null, Y = null, N = 0, startY = 0, endY = 0, trail = null, trailStep = 3;
  let cur = null, lastX = null, lastY = null, lastT = 0, phase = 0, amp = 0, facing = 1, lastMove = 0;
  let zone = null, bubbleKey = "", bubbleTimer = null, walker, marker;
  const narrow = () => window.innerWidth <= 860;

  const LINES = {
    start: () => (Story.cuisine ? `My own ${Story.cuisine.noun}! Now, where should I open it?` : `I'm opening a restaurant! Pick what I'm cooking.`),
    "p-guess": () => (Story.revealed ? `Ouch. Rivals really do look deadly…` : `Everyone says never open next to a rival. How bad can it be?`),
    street: () => `Wait… a lot of these places closed years ago.`,
    "p-ghost": () => `So restaurants that were never open at the same time still counted as rivals?`,
    "p-bust": () => (Story.busted ? `Only about ${Story.realDrop} points, not ${Story.rawDrop}. Ghosts were padding the count!` : `Let's count only rivals that were actually open.`),
    "p-lease": () => (Story.shop ? (Story.shop.past ? `A storefront with a past… I hope I know what I'm doing.` : `A fresh storefront. Let's go open!`)
      : `Then what should I worry about? Let me look at some leases.`),
    "p-end": () => (Story.shop ? `My own ${Story.cuisine ? Story.cuisine.noun : "restaurant"}, at ${Story.shop.addr}. We're open!`
      : `Pick the address, not the neighbors.`),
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
    const pts = [], pads = [];

    stations.forEach((st) => {
      const r = rel(st.el);
      st.r = r;
      if (nar) {
        st.lane = { l: 0, r: W };
        if (st.id === "start") { st.my = r.b - 40; pts.push([laneX0, st.my]); }
        else if (st.id === "p-end") { st.my = r.t - 44; pts.push([laneX0, st.my]); shopAt = { x: laneX0, y: st.my, dir: 1, s: 0.62 }; }
        else { st.my = r.t + Math.min(r.h * 0.45, PAD); pts.push([laneX0, r.t], [laneX0 + 4, st.my], [laneX0, r.b]); }
        return;
      }
      if (st.id === "start") {
        st.my = r.b - 40; st.lane = { l: cx - 180, r: cx + 180 }; pts.push([cx, st.my]);
      } else if (st.id === "p-end") {
        st.my = r.t - 44; st.lane = { l: cx - 200, r: cx + 200 };
        const from = pts.length ? pts[pts.length - 1][0] : cx;
        shopAt = { x: cx, y: st.my, dir: from <= cx ? 1 : -1, s: 1 };
        pts.push([cx, st.my]);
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
    if (shopAt) { shopAt.x = ex; shopAt.y = ey; }
    drawShop();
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
    plantTrees(W, H, wide, keepOut(pads, nar ? null : [sx, sy]));

    triggers.forEach((t) => { const r = rel(t.el); t.y = r.t + r.h * 0.35; });
    gWalker.raise();
    walker.g.attr("data-scale", nar ? 0.8 : 1.15);
    layoutMinimap();
  }

  // ---------- scenery: groves of trees on the open ground beside the path ----------
  // Planted from a fixed seed, so they stay put between visits and only move when the layout does. They keep clear
  // of the path, the plazas, the ghost street's shops, the text, the chef's shop and the mini-map. Greens only:
  // blue and orange belong to the data.
  const GREENS = ["#3f6b3a", "#4a7840", "#58884a", "#669654", "#74a45e", "#84b16a", "#95be79"];
  const LEAF_GREENS = ["#6c9c53", "#84b067", "#9ec275", "#b3cd84"];
  const TRUNKS = ["#7d6149", "#8a6b4e", "#97795a"];
  const LEAF = "M0,-1C.62,-.55 .62,.55 0,1C-.62,.55 -.62,-.55 0,-1Z";

  function seeded(seed) {                                       // mulberry32: a small, repeatable random generator
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Everything the trees must stay off, as page-space boxes.
  function keepOut(pads, sign) {
    const out = [];
    const box = (el, m) => { const b = rel(el); if (b.w && b.h) out.push({ l: b.l - m, r: b.r + m, t: b.t - m, b: b.b + m }); };
    stations.forEach((st) => {
      if (st.id === "start") st.el.querySelectorAll(".kicker, .byline, h1, .lede, .picker, .scroll-cue").forEach((e) => box(e, 40));
      else if (st.id === "street") st.el.querySelectorAll(".street-row .shop, .street-row .cap").forEach((e) => box(e, 14));
      else box(st.el, 30);                                      // room for the whiteboard's marker tray
    });
    content.querySelectorAll("footer.notes").forEach((e) => box(e, 16));
    pads.forEach((p) => out.push({ l: Math.min(p.x - 36, p.edge), r: Math.max(p.x + 36, p.edge), t: p.y - 36, b: p.y + 36 }));
    if (sign) out.push({ l: sign[0] - 82, r: sign[0] - 22, t: sign[1] - 40, b: sign[1] + 24 });
    if (shopAt) {
      const { x, y, dir, s } = shopAt, bx = x + dir * 22 * s, w = 252 * s;
      out.push({ l: (dir > 0 ? bx : bx - w) - 24, r: (dir > 0 ? bx + w : bx) + 24, t: y - 180 * s, b: y + 40 * s });
    }
    return out;
  }

  // The plazas, the ghost street's shops and the chef's shop: trees near these (or the path) are always kept.
  function nearBoxes() {
    const out = [];
    const box = (el) => { const b = rel(el); if (b.w && b.h) out.push(b); };
    stations.forEach((st) => {
      if (st.id === "street") st.el.querySelectorAll(".street-row .shop").forEach(box);
      else if (st.id !== "start") box(st.el);
    });
    if (shopAt) {
      const { x, y, dir, s } = shopAt, bx = x + dir * 22 * s, w = 252 * s;
      out.push({ l: dir > 0 ? bx : bx - w, r: dir > 0 ? bx + w : bx, t: y - 180 * s, b: y + 40 * s });
    }
    return out;
  }

  const TREE_NEAR = 70, TREE_FAR_KEEP = 0.25;                  // px from the path or a plaza; share kept beyond that
  function plantTrees(W, H, wide, boxes) {
    const rand = seeded(106), pick = (a) => a[Math.floor(rand() * a.length)];
    const blocked = (l, t, r, b) => boxes.some((k) => l < k.r && r > k.l && t < k.b && b > k.t);
    const offPath = (x, y, rad) => {
      for (let i = indexAtY(y - rad - wide), i1 = indexAtY(y + rad + wide); i <= i1; i++) {
        if ((X[i] - x) ** 2 + (Y[i] - y) ** 2 < (wide / 2 + rad + 12) ** 2) return false;
      }
      return true;
    };
    const fits = (x, y, r) => x - r * 1.2 > 4 && x + r * 1.2 < W - 56 && y - r * 1.45 > 8 && y + r * 1.25 < H - 8
      && !blocked(x - r * 1.2, y - r * 1.45, x + r * 1.2, y + r * 1.25) && offPath(x, y, r * 1.25);
    const trees = [], groves = [];
    for (let k = 0, tries = Math.round((W * H) / 5000); k < tries; k++) {
      const cx = rand() * W, cy = rand() * H;
      if (groves.some(([gx, gy]) => (gx - cx) ** 2 + (gy - cy) ** 2 < 150 ** 2)) continue;
      groves.push([cx, cy]);
      const want = 1 + Math.floor(rand() * 5);                  // a grove of 1 to 5
      for (let j = 0, got = 0; j < want * 4 && got < want; j++) {
        const u = rand();
        const kind = u < 0.2 ? "pine" : u < 0.34 ? "bush" : "round";
        const r = kind === "bush" ? 8 + rand() * 8 : 11 + rand() ** 1.5 * 25;
        const x = cx + (rand() - 0.5) * 140, y = cy + (rand() - 0.5) * 100;
        if (!fits(x, y, r)) continue;
        if (trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < ((t.r + r) * 0.78) ** 2)) continue;
        trees.push({ x, y, r, kind, c: pick(GREENS), trunk: pick(TRUNKS), leaves: rand() < 0.45 ? 1 + Math.floor(rand() * 3) : 0 });
        got++;
      }
    }
    // Thin to about half: keep every tree beside the path or a plaza, and only a few of those out in the open.
    const near = nearBoxes();
    const gap = (t) => {                                         // distance from the tree's edge to the path or a plaza
      let d = Infinity;
      for (let i = indexAtY(t.y - 400), i1 = indexAtY(t.y + 400); i <= i1; i += 2) d = Math.min(d, Math.hypot(X[i] - t.x, Y[i] - t.y));
      d -= wide / 2;
      near.forEach((k) => { d = Math.min(d, Math.hypot(Math.max(k.l - t.x, 0, t.x - k.r), Math.max(k.t - t.y, 0, t.y - k.b))); });
      return d - t.r;
    };
    const kept = trees.filter((t) => gap(t) < TREE_NEAR || rand() < TREE_FAR_KEEP);
    trees.length = 0; trees.push(...kept);
    const g = gDecor.insert("g", ":first-child").attr("class", "trees");
    trees.sort((a, b) => a.y + a.r - (b.y + b.r)).forEach((t) => drawTree(g, t));
    // a few small leaves on the ground and drifting down beside some trees
    trees.forEach((t) => {
      for (let k = 0; k < t.leaves; k++) {
        const a = Math.PI * (0.05 + rand() * 0.9), d = t.r * (1.2 + rand() * 0.8);
        const lx = t.x + Math.cos(a) * d * (rand() < 0.5 ? -1 : 1), ly = t.y + Math.sin(a) * d * 0.8;
        if (blocked(lx - 6, ly - 6, lx + 6, ly + 6) || !offPath(lx, ly, 6) || lx < 6 || lx > W - 60) continue;
        g.append("path").attr("class", "leaf").attr("d", LEAF).attr("fill", pick(LEAF_GREENS))
          .attr("transform", `translate(${lx.toFixed(1)},${ly.toFixed(1)}) rotate(${Math.round(rand() * 360)}) scale(${(2.8 + rand() * 2.4).toFixed(2)})`);
      }
    });
  }

  function drawTree(g, t) {
    const { x, y, r, kind, c } = t;
    const tg = g.append("g").attr("class", "tree");
    const dark = d3.color(c).darker(0.4).formatHex(), light = d3.color(c).brighter(0.6).formatHex();
    const foot = kind === "bush" ? y + r * 0.78 : y + r * 1.05;
    tg.append("ellipse").attr("cx", x + r * 0.1).attr("cy", foot).attr("rx", r * (kind === "bush" ? 1.1 : 0.72)).attr("ry", r * 0.15)
      .attr("fill", "rgba(70, 60, 40, .13)");
    if (kind !== "bush") {
      tg.append("rect").attr("x", x - r * 0.11).attr("y", y).attr("width", r * 0.22).attr("height", foot - y).attr("rx", r * 0.08)
        .attr("fill", t.trunk);
    }
    if (kind === "pine") {                                       // three stacked, softened triangles
      [[1.05, -0.3, 0.95, dark], [0.85, -0.8, 0.85, c], [0.6, -1.25, 0.72, c]].forEach(([w, top, h, fill]) => {
        const ty = y + r * top;
        tg.append("path").attr("d", `M${x},${ty}L${x + r * w},${ty + r * h}L${x - r * w},${ty + r * h}Z`)
          .attr("fill", fill).attr("stroke", fill).attr("stroke-width", r * 0.16).attr("stroke-linejoin", "round");
      });
      return;
    }
    const lobes = kind === "bush" ? [[-0.6, 0.22, 0.58], [0.6, 0.26, 0.54], [0, 0, 0.8]] : [[-0.52, 0.18, 0.62], [0.52, 0.12, 0.6], [0, 0, 0.88]];
    lobes.forEach(([dx, dy, rr], i) => tg.append("circle").attr("cx", x + dx * r).attr("cy", y + dy * r).attr("r", rr * r)
      .attr("fill", i < 2 ? dark : c));
    tg.append("circle").attr("cx", x - r * 0.28).attr("cy", y - r * 0.3).attr("r", r * 0.36).attr("fill", light).attr("opacity", 0.38);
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

  // ---------- the chef's own restaurant, at the end of the path ----------
  // Its sign shows the reader's cuisine and its plaque the address they picked in Plaza 4. Ghosts hang around
  // the window if that address had failed restaurants. It lights up when the chef arrives.
  function drawShop() {
    gShop.selectAll("*").remove();
    if (!shopAt) return;
    const { x, y, dir, s } = shopAt, W = 236, H = 156, AW = "#2f6b4f", AW2 = "#eef1e7";
    const g = gShop.append("g").attr("transform", `translate(${x + dir * 22 * s},${y + 4}) scale(${s})`);
    const x0 = dir > 0 ? 0 : -W;                                // the building sits on the far side of the chef
    g.append("rect").attr("x", x0 - 8).attr("y", -H - 12).attr("width", W + 16).attr("height", 14).attr("rx", 3).attr("fill", "#d9cfbb");
    g.append("rect").attr("x", x0).attr("y", -H).attr("width", W).attr("height", H).attr("fill", "#f3ede1").attr("stroke", "#d3c9b4");
    g.append("rect").attr("x", x0 + 18).attr("y", -H + 11).attr("width", W - 36).attr("height", 32).attr("rx", 4)
      .attr("fill", "#fffdf8").attr("stroke", AW).attr("stroke-width", 2);
    const name = Story.cuisine ? `CHEF'S ${Story.cuisine.label.toUpperCase()}` : "CHEF'S KITCHEN";
    g.append("text").attr("x", x0 + W / 2).attr("y", -H + 32).attr("text-anchor", "middle").attr("font-size", 14)
      .attr("font-weight", 800).attr("letter-spacing", "0.08em").attr("fill", AW).text(name);
    const n = 12, sw = (W + 8) / n;                             // striped, scalloped awning
    d3.range(n).forEach((k) => g.append("rect").attr("x", x0 - 4 + k * sw).attr("y", -H + 50).attr("width", sw).attr("height", 15)
      .attr("fill", k % 2 ? AW2 : AW));
    g.append("path").attr("d", d3.range(n).map((k) => `M${x0 - 4 + k * sw},${-H + 65} q${sw / 2},${sw * 0.45} ${sw},0`).join(" "))
      .attr("fill", AW);
    const doorX = dir > 0 ? x0 + 16 : x0 + W - 66, winX = dir > 0 ? x0 + 84 : x0 + 16;
    const win = g.append("rect").attr("class", "shop-window").attr("x", winX).attr("y", -H + 80).attr("width", 136).attr("height", 52)
      .attr("rx", 3).attr("stroke", "#cfc6b2");
    g.append("rect").attr("x", doorX).attr("y", -H + 80).attr("width", 50).attr("height", H - 80).attr("rx", 2).attr("fill", "#6d5b47");
    g.append("circle").attr("cx", dir > 0 ? doorX + 40 : doorX + 10).attr("cy", -40).attr("r", 2.4).attr("fill", "#efe6d4");
    const sign = g.append("g").attr("class", "shop-open-sign").attr("transform", `translate(${winX + 68},${-H + 106})`);
    sign.append("rect").attr("x", -26).attr("y", -11).attr("width", 52).attr("height", 22).attr("rx", 11).attr("fill", AW);
    sign.append("text").attr("y", 5).attr("text-anchor", "middle").attr("font-size", 12).attr("font-weight", 800)
      .attr("letter-spacing", "0.1em").attr("fill", "#fff").text("OPEN");
    const past = Story.shop ? Math.min(Story.shop.past, 3) : 0;
    d3.range(past).forEach((k) => {                             // the address's history hangs around
      const gg = g.append("g").attr("class", "shop-ghost").attr("transform", `translate(${winX + 136 * (dir > 0 ? 1 : 0) + (dir > 0 ? 16 : -16) + (k % 2) * 8 * dir},${-H + 70 + k * 26}) scale(1.5)`);
      drawGhost(gg);
    });
    const plaque = Story.shop ? `${Story.shop.addr}, ${Story.shop.city}, ${Story.shop.state}` : "Pick an address in Plaza 4";
    g.append("text").attr("class", "halo shop-plaque").attr("x", x0 + W / 2).attr("y", 22).attr("text-anchor", "middle")
      .attr("font-size", 12.5).attr("font-weight", 650).style("fill", "var(--ink2)").text(plaque);
    gShop.classed("open", shopOpen);
    win.attr("fill", null);
  }

  // ---------- the sky: day, dusk on the ghost street, dawn once the ghosts are removed ----------
  // ---------- the sky ----------
  // One clock, skyT, moves the sun and moon along an arc (up from the left horizon, over, down to the right):
  //   0-1  the day's sun, already past noon at the top of the page, sets by the time the ghost street starts -> dusk
  //   1-2  the moon crosses the night; it sets when the ghosts are removed (or at Plaza 4 at the latest) -> dawn
  //   2-2.71 a new sun rises from the left horizon (dawn), and once it's well up it's day again by the chef's shop
  // The scene only changes when a body reaches the horizon.
  function skyTarget() {
    const at = (id) => stations.find((st) => st.id === id);
    const street = at("street"), bust = at("p-bust"), lease = at("p-lease"), end = at("p-end");
    const prog = (a, b) => Math.max(0, Math.min(1, (cur - a) / Math.max(1, b - a)));
    const duskAt = street.r.t - window.innerHeight * 0.25, dawnAt = bust.r.t - 60, lastNight = lease.r.t - 60;
    if (cur < duskAt) return 0.78 + 0.22 * prog(startY, duskAt);
    const morning = (Story.busted && cur >= dawnAt) || cur >= lastNight;
    // the moon peaks over the ghost street, then hangs low in the west while the reader is in Plaza 3
    if (!morning) return 1 + d3.scaleLinear([duskAt, dawnAt, bust.r.b, lastNight], [0, 0.7, 0.8, 1]).clamp(true)(cur);
    // rise from wherever the night ended, stay low in the east (beside the road) through Plaza 4, then climb over
    // the top and end up high in the west, above the end card and right of the shop, as the chef gets there
    const from = Story.busted ? dawnAt : lastNight;
    return 2 + d3.scaleLinear([from, lease.r.b, end.r.t - 60], [0, 0.18, 0.71]).clamp(true)(cur);
  }
  function setSky(dt) {
    const target = skyTarget();
    if (skyT == null || REDUCED) skyT = target;
    else {                // ease toward the target, never faster than ~1 arc per second (slower right after the ghost toggle)
      const cap = (performance.now() < skySlowUntil ? 0.22 : 1.1) * dt / 1000;
      skyT += Math.max(-cap, Math.min(cap, (target - skyT) * (1 - Math.exp(-dt / 600))));
    }
    if (Math.abs(target - skyT) < 0.0005) skyT = target;
    const T = skyT;
    const p = T < 1 ? "day" : T < 2 ? "dusk" : T < 2.35 ? "dawn" : "day";      // dawn until the new sun is well up
    if (p !== skyPhase) {
      skyPhase = p;
      sky.dataset.phase = p;
      document.body.dataset.phase = p;
    }
    const W = window.innerWidth, H = window.innerHeight, key = `${T.toFixed(4)}|${W}|${H}`;
    if (key === skyKey) return;
    skyKey = key;
    // u: 0 = left horizon, 0.5 = top of the arc, 1 = right horizon (just below the bottom edge, so it's out of sight)
    const place = (el, u, R, glow) => {                             // glow: how far its halo reaches past its edge
      const top = H * 0.11, x = W * (-0.02 + 1.04 * u), y = top + (H + R + glow + 6 - top) * (2 * u - 1) ** 2;
      el.style.transform = `translate(${x - R}px, ${y - R}px)`;
    };
    const sunU = T < 1 ? T : T < 2 ? 1 : T - 2, moonU = T < 1 ? 0 : T < 2 ? T - 1 : 1;
    place(sunEl, sunU, 35, 92);
    place(moonEl, moonU, 29, 42);
    const high = 1 - (2 * sunU - 1) ** 2;                             // 0 on the horizon, 1 at the top
    sunEl.style.setProperty("--c", d3.interpolateRgb("#ffa96b", "#fbdc84")(Math.min(1, high * 1.8)));
    sky.style.setProperty("--low", T < 1 ? Math.max(0, (T - 0.9) / 0.1).toFixed(3) : 0);   // warm glow as the sun sets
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
    if (Story.guessDrop != null) bits.push(`guess −${Story.guessDrop}`);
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
    const street = zone && zone.id === "street";
    bubble.classList.toggle("tight", street);
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    const lane = street ? { l: x - 84, r: x + 84 } : zone ? zone.lane : { l: x - 150, r: x + 150 };
    let left = Math.max(lane.l, Math.min(lane.r - bw, x - bw / 2));
    if (shopOpen) left = shopAt.dir > 0 ? x - bw + 28 : x - 28;    // at the shop: speak from the side away from it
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
    const atShop = shopAt && cur >= endY - 3;
    if (!moving && atShop) facing = shopAt.dir;
    if (atShop !== shopOpen) {
      shopOpen = atShop; gShop.classed("open", atShop);
      walker.tag.transition().duration(300).attr("opacity", atShop ? 0 : 1);   // the shop's plaque takes over
    }
    setSky(dt);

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
      ["cuisine", "guess", "lease", "bust", "shop"].forEach((ev) => Story.on(ev, () => { updateSign(); setBubble(true); }));
      ["cuisine", "shop"].forEach((ev) => Story.on(ev, drawShop));
      Story.on("bust", () => { skySlowUntil = performance.now() + 2500; });   // let the moon visibly finish its arc
      // redraw in the same frame the page changes, so the path never lags behind the plazas
      new ResizeObserver(() => { if (!Fullscreen.isOpen()) build(); }).observe(content);
      window.addEventListener("resize", rebuildSoon);
      requestAnimationFrame(frame);
    },
  };
})();
