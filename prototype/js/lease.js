// Plaza 4: "Would you sign the lease?" Five real storefronts, picked from the reader's cuisine when possible.
function LeasePlaza(data) {
  const ROUNDS = 5;
  const root = document.getElementById("p-lease");
  const body = root.querySelector(".lease-body");
  const pips = d3.select(root.querySelector(".pips"));
  const scoreEl = root.querySelector(".score");
  const adjEl = root.querySelector(".cuisine-adj");
  const bucket = (r) => (r.past.length === 0 ? 0 : r.past.length === 1 ? 1 : 2);
  let deck, idx, results, answered, slots, redraw = () => {};

  function pool() {
    const c = Story.cuisine;
    const mine = c ? data.rounds.filter((r) => r.cuisine === c.key) : [];
    const ok = mine.filter((r) => r.past.length === 0).length >= 1 && mine.filter((r) => r.past.length > 0).length >= ROUNDS - 1;
    adjEl.textContent = ok ? `${c.adj} ` : "";
    return ok ? mine : data.rounds;
  }

  function newGame() {
    const shuffled = d3.shuffle(pool().slice());
    const fresh = shuffled.filter((r) => r.past.length === 0);
    const haunted = shuffled.filter((r) => r.past.length > 0);
    deck = d3.shuffle([fresh[0], ...haunted.slice(0, ROUNDS - 1)]);
    // every round's timeline gets the same number of rows, so the card stays one size for the whole game
    slots = Math.max(3, d3.max(deck, (r) => r.past.length) + 1);
    idx = 0; results = [];
    renderRound();
  }

  function renderPips() {
    pips.selectAll(".pip").data(d3.range(ROUNDS)).join("div")
      .attr("class", (i) => "pip" + (i < results.length ? (results[i].correct ? " win" : " lose") : i === idx ? " now" : ""))
      .attr("title", (i) => (i < results.length ? (results[i].correct ? "Called it" : "Missed") : ""));
    scoreEl.textContent = `Score: ${results.filter((r) => r.correct).length} / ${results.length}`;
  }

  function renderRound() {
    const r = deck[idx];
    answered = false;
    renderPips();
    body.innerHTML = "";
    const card = d3.select(body).append("div").attr("class", "lease-card");
    card.append("div").attr("class", "kicker").text(`Round ${idx + 1} of ${ROUNDS} · ${r.city}, ${r.state}`);
    card.append("div").attr("class", "addr").text(r.addr);
    const haunt = card.append("div").attr("class", "haunt");
    if (r.past.length) {
      haunt.html(d3.range(Math.min(r.past.length, 8)).map(() => ghostIconHTML(20)).join("") +
        `<span>${r.past.length} restaurant${r.past.length > 1 ? "s have" : " has"} already died at this address</span>`);
    } else {
      haunt.html(`<span>A fresh storefront: no restaurant has failed here before (that Yelp knows of).</span>`);
    }
    const chartBox = card.append("div").attr("class", "chart").node();

    const PHRASE = { Burgers: "burger joint", Pizza: "pizza place", "Sushi Bars": "sushi bar", Barbeque: "barbecue joint" };
    const cuisine = r.cuisine ? PHRASE[r.cuisine] || `${r.cuisine} restaurant` : "restaurant";
    const article = /^[AEIOU]/i.test(cuisine) ? "an" : "a";
    card.append("div").attr("class", "lease-q")
      .text(`${r.name}, ${article} ${cuisine}, moves in around ${yr(r.first)}. Will it still be open in 2022?`);
    // The answer and the result share one spot: the result is laid out (hidden) from the start, so the card is
    // already as tall as it will get, and answering swaps the buttons for the result without moving anything.
    const slot = card.append("div").attr("class", "lease-answer");
    const actions = slot.append("div").attr("class", "lease-actions ask");
    actions.append("button").attr("class", "btn blue").text("It'll survive").on("click", () => answer(true));
    actions.append("button").attr("class", "btn orange").text("It's doomed").on("click", () => answer(false));
    const result = slot.append("div").attr("class", "lease-result");
    const verdict = result.append("div").attr("class", "verdict").html(verdictHTML(true));
    const next = result.append("div").attr("class", "lease-actions").append("button").attr("class", "btn")
      .text(idx + 1 < ROUNDS ? "Next storefront →" : "See what the street remembers →")
      .on("click", () => { idx++; idx < ROUNDS ? renderRound() : showFinale(); });

    function verdictHTML(correct) {
      const rate = data.rates[bucket(r)];
      const who = bucket(r) === 0 ? "at a fresh address" : bucket(r) === 1 ? "after exactly one failed tenant" : "after two or more failed tenants";
      return `<span class="${correct ? "hit" : "miss"}">${correct ? "Called it." : "Nope."}</span>
        ${r.name} ${r.open ? "is still open" : `closed in ${yr(r.last)}`}.
        Across <b>${comma(rate.n)}</b> independent restaurants that opened ${who}, <b>${pct(rate.rate)}</b> survived.`;
    }

    function drawTimeline(animate) {
      const rows = [...r.past.map((p) => ({ ...p, past: true })), { name: r.name, first: r.first, last: r.last, past: false }];
      const { w } = chartSize(chartBox);
      const narrow = w < 560, lw = narrow ? 120 : 220, rh = 30, h = slots * rh + 30;
      const top = (slots - rows.length) * rh;                     // rows sit on the axis; empty rows stay above them
      const x = d3.scaleLinear([Math.min(d3.min(rows, (d) => d.first), r.first - 1) - 0.3, 2022.4], [lw, w - (narrow ? 64 : 80)]);
      const svg = d3.select(chartBox).selectAll("svg").data([0]).join("svg").style("margin-top", "6px");
      svg.selectAll("*").remove();
      svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
      svg.append("g").attr("class", "grid").attr("transform", `translate(0,${slots * rh})`)
        .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickFormat("").tickSize(-slots * rh));
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${slots * rh + 2})`)
        .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickFormat(d3.format("d")).tickSize(0).tickPadding(8))
        .call((g) => g.select(".domain").remove());
      const maxChars = narrow ? 14 : 24;
      if (!r.past.length) {
        svg.append("text").attr("x", (lw + x.range()[1]) / 2).attr("y", top / 2 + 4).attr("text-anchor", "middle")
          .attr("font-size", 12.5).attr("fill", C.muted).text("No earlier restaurants at this address");
      }
      const g = svg.selectAll("g.row").data(rows).join("g").attr("class", "row").attr("transform", (d, i) => `translate(0,${top + i * rh})`);
      g.append("text").attr("x", lw - 10).attr("y", rh / 2 + 4).attr("text-anchor", "end").attr("font-size", 13)
        .attr("font-weight", (d) => (d.past ? 400 : 750)).attr("fill", (d) => (d.past ? C.ink2 : C.ink))
        .text((d) => (d.past ? "" : "NEW: ") + (d.name.length > maxChars ? d.name.slice(0, maxChars - 1) + "…" : d.name));
      g.filter((d) => d.past).append("rect").attr("x", (d) => x(d.first)).attr("y", 6).attr("height", rh - 12).attr("rx", 4)
        .attr("fill", C.orange).attr("width", animate ? 0 : (d) => Math.max(4, x(d.last) - x(d.first)))
        .on("pointermove", (e, d) => showTip(e, `<b>${d.name}</b><br><span class="t-sub">${yr(d.first)} – closed ${yr(d.last)} (${(d.last - d.first).toFixed(1)} yrs)</span>`))
        .on("pointerleave", hideTip)
        .transition().delay((d, i) => dur(i * 250)).duration(animate ? dur(500) : 0).attr("width", (d) => Math.max(4, x(d.last) - x(d.first)));
      const nb = g.filter((d) => !d.past);
      const end = r.open ? 2022.1 : r.last;
      if (!answered) {
        nb.append("rect").attr("x", x(r.first)).attr("y", 6).attr("height", rh - 12).attr("rx", 4)
          .attr("width", Math.max(6, x(Math.min(r.first + 0.6, 2022)) - x(r.first))).attr("fill", C.blueSoft)
          .attr("stroke", C.blue).attr("stroke-dasharray", "3 3").attr("class", "pulse");
        nb.append("text").attr("x", x(Math.min(r.first + 0.6, 2022)) + 8).attr("y", rh / 2 + 5)
          .attr("font-size", 15).attr("font-weight", 800).attr("fill", C.ink).text("?").attr("class", "pulse");
      } else {
        const startW = Math.max(6, x(Math.min(r.first + 0.6, 2022)) - x(r.first));
        nb.append("rect").attr("x", x(r.first)).attr("y", 6).attr("height", rh - 12).attr("rx", 4)
          .attr("fill", r.open ? C.blue : C.orange).attr("width", animate ? startW : Math.max(4, x(end) - x(r.first)))
          .transition().duration(animate ? dur(1000) : 0).ease(d3.easeCubicOut).attr("width", Math.max(4, x(end) - x(r.first)));
        nb.append("text").attr("y", rh / 2 + 4).attr("font-size", 12).attr("font-weight", 650).attr("fill", C.ink)
          .text(r.open ? "still open" : `closed ${yr(r.last)}`)
          .attr("x", animate ? x(r.first) + startW + 8 : x(end) + 8)
          .transition().duration(animate ? dur(1000) : 0).attr("x", x(end) + 8);
      }
    }

    function answer(saysSurvive) {
      if (answered) return;
      answered = true;
      actions.selectAll("button").property("disabled", true);
      const correct = saysSurvive === !!r.open;
      results.push({ correct, bucket: bucket(r), open: r.open });
      drawTimeline(true);
      verdict.html(verdictHTML(correct));
      card.classed("answered", true);
      next.node().focus({ preventScroll: true });                // the clicked button just disappeared
      renderPips();
    }

    drawTimeline(true);
    redraw = () => drawTimeline(false);
  }

  // Finale: the real rates by storefront history, with the reader's five storefronts dropped on top.
  function showFinale() {
    renderPips();
    const score = results.filter((r) => r.correct).length;
    Story.lease = { score, total: ROUNDS };
    Story.emit("lease");
    const roundH = body.offsetHeight;
    body.innerHTML = "";
    const fin = d3.select(body);
    fin.append("h3").style("margin", "0 0 4px").text(`You called ${score} of ${ROUNDS} storefronts.`);
    fin.append("p").attr("class", "sub").text(
      "Here's what all 11,461 independent restaurants that opened in 2012–2017 tell us. Each dot is one of your storefronts: blue if it survived, orange if it closed.");
    const chartBox = fin.append("div").attr("class", "chart").node();
    fin.append("div").attr("class", "readout").html(
      `Each failed tenant before you goes with roughly <b>6–12 points</b> lower odds for the next restaurant. That's a bigger gap than
       the real rival effect (about 2 points).`);
    fin.append("div").attr("class", "controls").append("button").attr("class", "btn secondary").text("Play again")
      .on("click", () => { newGame(); Walk.refit(root); });
    // size the chart to the room the rounds already took, so the plaza doesn't grow at the end (within limits)
    const room = roundH - body.offsetHeight;

    function drawFinale(animate) {
      const size = chartSize(chartBox, { aspect: 0.4, min: 260, max: 360 });
      const { w } = size, h = size.fs ? size.h : Math.round(Math.max(240, Math.min(360, room)));
      const m = { t: 40, r: 16, b: 46, l: 50 };
      const svg = d3.select(chartBox).selectAll("svg").data([0]).join("svg");
      svg.selectAll("*").remove();
      svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
      const labels = ["Fresh address", "1 failed tenant", "2+ failed tenants"];
      const x = d3.scaleBand(labels, [m.l, w - m.r]).padding(0.38);
      const y = d3.scaleLinear([0, 0.8], [h - m.b, m.t]);
      svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
        .call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)).tickFormat(""));
      svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
        .call(d3.axisLeft(y).ticks(4).tickFormat(pct).tickSize(0).tickPadding(8)).call((g) => g.select(".domain").remove());
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
        .call(d3.axisBottom(x).tickSize(0).tickPadding(10)).call((g) => g.select(".domain").attr("stroke", C.axis));
      svg.append("text").attr("class", "axis-title").attr("x", 4).attr("y", 16).text("Share still open in 2022");
      const T = (ms) => (animate ? dur(ms) : 0);
      // bars: 4px rounded top, square at the baseline
      const barPath = (d, i, frac) => {
        const x0 = x(labels[i]), bw = x.bandwidth(), y0 = y(0), y1 = y(d.rate * frac), r = Math.min(4, y0 - y1);
        return `M${x0},${y0}V${y1 + r}Q${x0},${y1} ${x0 + r},${y1}H${x0 + bw - r}Q${x0 + bw},${y1} ${x0 + bw},${y1 + r}V${y0}Z`;
      };
      svg.selectAll("path.bar").data(data.rates).join("path").attr("class", "bar").attr("fill", C.blue)
        .attr("d", (d, i) => barPath(d, i, animate ? 0 : 1))
        .on("pointermove", (e, d) => showTip(e, `<b>${pct(d.rate)}</b> still open<br><span class="t-sub">${comma(d.n)} restaurants</span>`))
        .on("pointerleave", hideTip)
        .transition().delay((d, i) => T(i * 250)).duration(T(900)).ease(d3.easeCubicOut)
        .attrTween("d", (d, i) => (t) => barPath(d, i, animate ? t : 1));
      svg.selectAll("text.val").data(data.rates).join("text").attr("class", "val halo")
        .attr("x", (d, i) => x(labels[i]) + x.bandwidth() / 2).attr("y", (d) => y(d.rate) - 10)
        .attr("text-anchor", "middle").attr("font-size", 17).attr("font-weight", 800).attr("fill", C.ink)
        .attr("opacity", animate ? 0 : 1).text((d) => pct(d.rate))
        .transition().delay((d, i) => T(600 + i * 250)).attr("opacity", 1);
      const stack = [0, 0, 0], totals = [0, 1, 2].map((b) => results.filter((r) => r.bucket === b).length);
      svg.selectAll("circle.me").data(results).join("circle").attr("class", "me")
        .attr("cx", (d) => x(labels[d.bucket]) + x.bandwidth() / 2 + (stack[d.bucket]++ - (totals[d.bucket] - 1) / 2) * 20)
        .attr("r", 7).attr("fill", (d) => (d.open ? C.blue : C.orange)).attr("stroke", C.surface).attr("stroke-width", 2)
        .attr("cy", animate ? -20 : (d) => y(data.rates[d.bucket].rate) - 36)
        .transition().delay((d, i) => T(1400 + i * 200)).duration(T(700)).ease(d3.easeBounceOut)
        .attr("cy", (d) => y(data.rates[d.bucket].rate) - 36);
    }
    drawFinale(true);
    redraw = () => drawFinale(false);
  }

  Story.on("cuisine", () => { if (!results || results.length === 0) newGame(); });
  newGame();
  onWidthChange(body, () => redraw());
}
