// Plaza 1 (draw your guess) and Plaza 3 (bust the ghosts) share one chart frame:
// x = same-cuisine rivals within 200 m, y = share of restaurants still open in 2022.
const ci95 = (d) => 1.96 * Math.sqrt((d.rate * (1 - d.rate)) / d.n);
const rivalWord = (l) => `${l} rival${l === "1" ? "" : "s"}`;

function rateFrame(svg, data, w, h) {
  svg.selectAll("*").remove();
  svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
  const narrow = w < 560, tiny = w < 420;
  const m = { t: 34, r: tiny ? 62 : narrow ? 92 : 156, b: 54, l: tiny ? 38 : 46 };
  const x = d3.scalePoint(data.labels, [m.l, w - m.r]).padding(0.3);
  const y = d3.scaleLinear([0.3, 0.9], [h - m.b, m.t]);
  const xs = data.labels.map((l) => x(l));
  svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(6).tickSize(-(w - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat(pct).tickSize(0).tickPadding(8))
    .call((g) => g.select(".domain").remove());
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(10))
    .call((g) => g.select(".domain").attr("stroke", C.axis))
    .call((g) => { if (tiny) g.selectAll("text").style("font-size", "10px"); });
  svg.append("text").attr("class", "axis-title").attr("x", (m.l + w - m.r) / 2).attr("y", h - 12)
    .attr("text-anchor", "middle").text("Same-cuisine restaurants within 200 m");
  svg.append("text").attr("class", "axis-title").attr("x", 4).attr("y", 16).text("Share still open in 2022");
  const line = d3.line().defined((d) => d != null).x((d, i) => xs[i]).y((d) => y(d));
  return { m, x, y, xs, line, narrow, w, h, labels: data.labels };
}

// One data series: 95% interval ticks, a 2.5px line, ringed dots, and big invisible hover targets.
function drawSeries(g, F, series, color, { faded = false } = {}) {
  const vals = series.map((d) => d.rate);
  const s = g.append("g");
  const ci = s.append("g").attr("opacity", faded ? 0 : 0.4).selectAll("line").data(series).join("line")
    .attr("x1", (d, i) => F.xs[i]).attr("x2", (d, i) => F.xs[i])
    .attr("y1", (d) => F.y(d.rate - ci95(d))).attr("y2", (d) => F.y(d.rate + ci95(d)))
    .attr("stroke", color).attr("stroke-width", 3).attr("stroke-linecap", "round");
  const path = s.append("path").attr("d", F.line(vals)).attr("fill", "none").attr("stroke", color)
    .attr("stroke-width", faded ? 2 : 2.5).attr("stroke-dasharray", faded ? "5 5" : null).attr("opacity", faded ? 0.4 : 1);
  const dots = s.append("g").selectAll("circle").data(series).join("circle")
    .attr("cx", (d, i) => F.xs[i]).attr("cy", (d) => F.y(d.rate)).attr("r", faded ? 0 : 5)
    .attr("fill", color).attr("stroke", C.surface).attr("stroke-width", 2);
  if (!faded) {
    s.append("g").selectAll("circle").data(series).join("circle")
      .attr("cx", (d, i) => F.xs[i]).attr("cy", (d) => F.y(d.rate)).attr("r", 16).attr("fill", "transparent")
      .on("pointermove", (e, d) => {
        const i = series.indexOf(d);
        showTip(e, `<b>${rivalWord(F.labels[i])} nearby</b><br>${pct(d.rate)} still open
          <span class="t-sub">(±${Math.round(ci95(d) * 100)} pts)</span><br><span class="t-sub">${comma(d.n)} restaurants</span>`);
      })
      .on("pointerleave", hideTip);
  }
  return { s, path, dots, ci, vals };
}

// Direct labels at the right end of each line, nudged apart so they never overlap.
function endLabels(g, F, items) {
  const n = F.xs.length, x0 = F.xs[n - 1] + 12;
  const placed = items.map((d) => ({ ...d, y: F.y(d.v) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < placed.length; i++) placed[i].y = Math.max(placed[i].y, placed[i - 1].y + 17);
  const lg = g.append("g");
  placed.forEach((d) => {
    lg.append("line").attr("x1", x0).attr("x2", x0 + 14).attr("y1", d.y).attr("y2", d.y)
      .attr("stroke", d.color).attr("stroke-width", d.dotted ? 2.5 : 3)
      .attr("stroke-dasharray", d.dotted ? "1 4" : null).attr("stroke-linecap", "round");
    lg.append("text").attr("class", "halo").attr("x", x0 + 19).attr("y", d.y + 4)
      .attr("font-size", F.narrow ? 11 : 12.5).attr("font-weight", 650).attr("fill", C.ink)
      .text(F.narrow ? d.short || d.text : d.text);
  });
  return lg;
}

// Bracket showing the drop from 0 to 3 rivals.
function drawBracket(g, F, vals, color) {
  const bx = F.xs[3] + 20, y0 = F.y(vals[0]), y3 = F.y(vals[3]);
  const drop = ptsOf(vals[0], vals[3]);
  const b = g.append("g");
  b.append("line").attr("x1", F.xs[0]).attr("x2", bx).attr("y1", y0).attr("y2", y0)
    .attr("stroke", C.muted).attr("stroke-dasharray", "3 3");
  b.append("path").attr("d", `M${bx - 6},${y0}H${bx}V${y3}H${bx - 6}`).attr("fill", "none")
    .attr("stroke", color).attr("stroke-width", 1.8);
  const top = Math.min(y0, y3);
  b.append("text").attr("class", "halo").attr("x", bx + 6).attr("y", top - 24).attr("font-size", 14)
    .attr("font-weight", 800).attr("fill", C.ink).text(`−${drop} points`);
  b.append("text").attr("class", "halo").attr("x", bx + 6).attr("y", top - 9).attr("font-size", 11.5)
    .attr("fill", C.ink2).text("from 0 to 3 rivals");
  return b;
}

function drawGuessLine(g, F, guess) {
  const gg = g.append("g");
  gg.append("path").attr("d", F.line(guess)).attr("fill", "none").attr("stroke", C.ink).attr("stroke-width", 2.5)
    .attr("stroke-dasharray", "1 6").attr("stroke-linecap", "round");
  gg.selectAll("circle").data(guess.map((v, i) => ({ v, i })).filter((d) => d.v != null)).join("circle")
    .attr("cx", (d) => F.xs[d.i]).attr("cy", (d) => F.y(d.v)).attr("r", 4.5)
    .attr("fill", C.ink).attr("stroke", C.surface).attr("stroke-width", 2);
  return gg;
}

// ------------------------------------------------------------------ Plaza 1
function GuessPlaza(data) {
  const root = document.getElementById("p-guess");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Draw your guess of restaurant survival as the number of nearby rivals grows");
  const revealBtn = root.querySelector(".reveal"), resetBtn = root.querySelector(".reset");
  const readout = d3.select(root.querySelector(".readout"));
  const n = data.labels.length;
  const naive = data.naive.map((d) => d.rate);
  const guess = new Array(n).fill(null);
  guess[0] = naive[0];
  let revealed = false, touched = false, F, layers;

  function render(animate = false) {
    const { w, h } = chartSize(box, { aspect: 0.5, min: 300, max: 470 });
    F = rateFrame(svg, data, w, h);
    const g = svg.append("g");
    layers = { hint: g.append("g"), truth: g.append("g"), guess: g.append("g"), labels: g.append("g") };
    layers.labels.append("text").attr("class", "halo anchor").attr("x", F.xs[0] + 10).attr("y", F.y(naive[0]) + 22)
      .attr("font-size", 12.5).attr("fill", C.ink2).text(`${pct(naive[0])} with no rival`);
    if (!touched) drawHint();
    if (revealed) {
      const s = drawSeries(layers.truth, F, data.naive, C.orange);
      const br = drawBracket(layers.truth, F, naive, C.orange);
      if (animate && !REDUCED) {
        const len = s.path.node().getTotalLength();
        s.path.attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
          .transition().duration(1400).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0)
          .on("end", () => s.path.attr("stroke-dasharray", null));
        s.dots.attr("r", 0).transition().delay((d, i) => i * 180).duration(300).attr("r", 5);
        s.ci.attr("opacity", 0).transition().delay(1300).duration(500).attr("opacity", 1);
        br.attr("opacity", 0).transition().delay(1200).duration(500).attr("opacity", 1);
      }
    }
    updateGuess();
    if (!revealed) {
      g.append("rect").attr("x", F.m.l).attr("y", F.m.t).attr("width", F.w - F.m.l - F.m.r)
        .attr("height", F.h - F.m.t - F.m.b).attr("fill", "transparent")
        .style("cursor", "crosshair").style("touch-action", "none")
        .on("pointerdown", (e) => { drawing = true; e.target.setPointerCapture(e.pointerId); paint(e); })
        .on("pointermove", (e) => { if (drawing) paint(e); })
        .on("pointerup", (e) => { if (drawing) paint(e); drawing = false; last = null; })
        .on("pointercancel", () => { drawing = false; last = null; });
    }
  }

  function drawHint() {
    const cx = (F.xs[1] + F.xs[n - 1]) / 2;
    layers.hint.append("rect").attr("x", F.xs[0] + 18).attr("y", F.m.t).attr("width", F.w - F.m.r - F.xs[0] - 18)
      .attr("height", F.h - F.m.t - F.m.b).attr("rx", 10).attr("fill", C.surface).attr("stroke", C.axis)
      .attr("stroke-dasharray", "4 4");
    layers.hint.append("text").attr("x", cx).attr("y", F.y(0.8)).attr("text-anchor", "middle")
      .attr("fill", C.ink).attr("font-weight", 700).attr("font-size", F.narrow ? 13 : 16)
      .text(F.w < 420 ? "✎ Drag here to draw" : "✎  Drag across here to draw your guess");
    if (F.w >= 420) layers.hint.append("text").attr("x", cx).attr("y", F.y(0.8) + 22).attr("text-anchor", "middle")
      .attr("fill", C.ink2).attr("font-size", 13).text("How many survive as rivals pile up nearby?");
  }

  function updateGuess() {
    layers.guess.selectAll("*").remove();
    layers.labels.selectAll(".end").remove();
    drawGuessLine(layers.guess, F, guess);
    const items = [];
    if (revealed) items.push({ text: "Raw data", v: naive[n - 1], color: C.orange });
    if (guess[n - 1] != null) items.push({ text: "Your guess", short: "You", v: guess[n - 1], color: C.ink, dotted: true });
    endLabels(layers.labels, F, items).attr("class", "end");
    const done = guess.every((v) => v != null);
    revealBtn.disabled = !done || revealed;
    if (!revealed) readout.html(done ? "Happy with it? Hit <b>Show me the data</b>." : "");
  }

  let drawing = false, last = null;
  function paint(event) {
    const [px, py] = d3.pointer(event, svg.node());
    const i = Math.max(1, d3.minIndex(F.xs, (v) => Math.abs(v - px)));
    const v = Math.max(0.3, Math.min(0.9, F.y.invert(py)));
    if (last && last.i !== i) {                        // fill skipped columns when dragging fast
      const [a, b] = last.i < i ? [last, { i, v }] : [{ i, v }, last];
      for (let k = Math.max(1, a.i); k <= b.i; k++) guess[k] = a.v + ((b.v - a.v) * (k - a.i)) / (b.i - a.i);
    } else guess[i] = v;
    last = { i, v };
    if (!touched) { touched = true; layers.hint.transition().duration(dur(300)).attr("opacity", 0).remove(); }
    updateGuess();
  }

  revealBtn.addEventListener("click", () => {
    revealed = true;
    render(true);
    const yours = ptsOf(guess[0], guess[3]), real = ptsOf(naive[0], naive[3]);
    const verdict = Math.abs(yours - real) < 5 ? "Sharp instinct." : yours < real ? "Worse than you feared." : "Not as bad as you feared.";
    readout.html(`You drew survival falling <b>${yours} points</b> by the time 3 rivals are nearby. The raw data falls
      <b>${real} points</b>, from ${pct(naive[0])} to ${pct(naive[3])}. ${verdict}
      <span class="soft">So far the common wisdom holds: rivals look deadly. Keep walking.</span>`);
    Story.guess = guess.slice();
    Story.revealed = true;
    Story.emit("guess");
  });
  resetBtn.addEventListener("click", () => {
    guess.fill(null); guess[0] = naive[0];
    revealed = touched = false;
    readout.html("");
    render();
    Story.guess = null; Story.revealed = false;
    Story.emit("guess");
  });

  render();
  onWidthChange(box, () => render());
}

// ------------------------------------------------------------------ Plaza 3
function BustPlaza(data) {
  const root = document.getElementById("p-bust");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Survival by number of nearby rivals, with and without ghost rivals");
  const toggle = root.querySelector(".toggle");
  const readout = d3.select(root.querySelector(".readout"));
  const n = data.labels.length;
  const naive = data.naive.map((d) => d.rate), matched = data.matched.map((d) => d.rate);
  const naiveDrop = ptsOf(naive[0], naive[3]), realDrop = ptsOf(matched[0], matched[3]);
  let busted = false;

  function render(animate = false) {
    const { w, h } = chartSize(box, { aspect: 0.5, min: 300, max: 470 });
    const F = rateFrame(svg, data, w, h);
    const g = svg.append("g"), ghosts = svg.append("g");
    const items = [];
    if (busted) {
      drawSeries(g, F, data.naive, C.orange, { faded: true });
      const s = drawSeries(g, F, data.matched, C.blue);
      const br = drawBracket(g, F, matched, C.blue);
      items.push({ text: "Raw count", short: "Raw", v: naive[n - 1], color: C.orange });
      items.push({ text: "Ghosts removed", short: "No ghosts", v: matched[n - 1], color: C.blue });
      if (animate && !REDUCED) {
        s.path.attr("d", F.line(naive)).transition().duration(1300).ease(d3.easeCubicInOut).attr("d", F.line(matched));
        s.dots.attr("cy", (d, i) => F.y(naive[i])).transition().duration(1300).ease(d3.easeCubicInOut).attr("cy", (d) => F.y(d.rate));
        s.ci.attr("opacity", 0).transition().delay(1200).duration(400).attr("opacity", 1);
        br.attr("opacity", 0).transition().delay(1100).duration(400).attr("opacity", 1);
        releaseGhosts(ghosts, F);
      }
    } else {
      const s = drawSeries(g, F, data.naive, C.orange);
      drawBracket(g, F, naive, C.orange);
      items.push({ text: "Raw count", short: "Raw", v: naive[n - 1], color: C.orange });
      if (animate && !REDUCED) s.s.attr("opacity", 0).transition().duration(600).attr("opacity", 1);
    }
    if (Story.guess) {
      drawGuessLine(g, F, Story.guess);
      items.push({ text: "Your guess", short: "You", v: Story.guess[n - 1], color: C.ink, dotted: true });
    }
    endLabels(g, F, items);
  }

  // Little ghosts float up off the raw line as it collapses.
  function releaseGhosts(layer, F) {
    naive.forEach((v, i) => {
      if (i === 0) return;
      d3.range(3).forEach((k) => {
        const x0 = F.xs[i] + (k - 1) * 12, y0 = F.y(v);
        const gg = layer.append("g").attr("transform", `translate(${x0},${y0}) scale(0.1)`);
        drawGhost(gg);
        gg.transition().delay(i * 90 + k * 140).duration(250).attr("transform", `translate(${x0},${y0 - 6}) scale(1.6)`)
          .transition().duration(1500).ease(d3.easeCubicOut)
          .attr("transform", `translate(${x0 + (Math.random() - 0.5) * 60},${y0 - 140 - Math.random() * 60}) scale(1.6)`)
          .style("opacity", 0).remove();
      });
    });
  }

  function updateText() {
    toggle.textContent = busted ? "Bring the ghosts back" : "Remove the ghosts";
    toggle.className = busted ? "btn secondary toggle" : "btn orange toggle";
    if (busted) {
      readout.html(`Count only rivals that were <b>open at the same time</b> and survival barely moves:
        ${pct(matched[0])} with no rival, ${pct(matched[3])} with 3. That's about <b>${realDrop} points</b>, down from
        ${naiveDrop}. Most of the scary drop was restaurants <i>replacing</i> each other in the same storefronts, not competing.
        <br><span class="soft">Why does the blue line sit higher? It follows a different group: the ${comma(data.n_cohort)}
        restaurants open on Jan 1, 2016. They had already survived a while, so their rates run higher. Compare the drops,
        not the heights. The 95% interval ticks widen on the right because few restaurants have 6+ live rivals.</span>`);
    } else {
      readout.html(`With ghosts included, every restaurant ever listed nearby counts as a rival, and survival drops
        <b>${naiveDrop} points</b> from 0 to 3 rivals. Press <b>Remove the ghosts</b>.`);
    }
  }

  toggle.addEventListener("click", () => {
    busted = !busted;
    Story.busted = busted;
    render(true);
    updateText();
    Story.emit("bust");
  });
  Story.on("guess", () => render());

  render();
  updateText();
  onWidthChange(box, () => render());
}
