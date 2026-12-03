// Plaza 4: "Which storefront would you lease?" Four rounds of two real storefronts with different histories, where
// one restaurant is still open and the other closed, then the reader picks the address for the chef's own restaurant.
// Storefronts come from the reader's cuisine when there are enough of them, and a replay shows ones not seen yet.
function LeasePlaza(lease) {
  const PRACTICE = 4;
  const root = document.getElementById("p-lease");
  const body = root.querySelector(".lease-body");
  const pips = d3.select(root.querySelector(".pips"));
  const scoreEl = root.querySelector(".score");
  const adjEl = root.querySelector(".cuisine-adj");
  const bucket = (r) => Math.min(r.past.length, 2);
  const HIST = ["a fresh address", "an address where one restaurant had already failed",
    "an address where two or more had already failed"];
  const PHRASE = { Burgers: "burger joint", Pizza: "pizza place", "Sushi Bars": "sushi bar", Barbeque: "barbecue joint" };
  const kind = (r) => (r.cuisine ? PHRASE[r.cuisine] || `${r.cuisine} restaurant` : "restaurant");
  const an = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");
  const chefNoun = () => (Story.cuisine ? Story.cuisine.noun : "restaurant");
  let rounds, idx, results, slots, redraw = () => {};
  const seen = new Set();                                   // storefronts shown this visit
  const id = (r) => `${r.addr}|${r.name}`;

  function pool() {
    const c = Story.cuisine;
    if (c) {
      const mine = lease.rounds.filter((r) => r.cuisine === c.key);
      const enough = [0, 1, 2].every((b) => [0, 1].every((o) => mine.filter((r) => bucket(r) === b && r.open === o).length >= 4));
      if (enough) { adjEl.textContent = `${c.noun}s`; return mine; }
    }
    adjEl.textContent = "restaurants";
    return lease.rounds;
  }

  // Given one survivor and one closure, how often the address with fewer failures (history a) is the survivor,
  // going by the real rates. Fresh vs. 1 failure: about 62%; fresh vs. 2+: 68%; 1 vs. 2+: 57%.
  function lowerWins(a, b) {
    const p = lease.rates[a].rate, q = lease.rates[b].rate;
    return (p * (1 - q)) / (p * (1 - q) + q * (1 - p));
  }

  function newGame() {
    const P = pool(), used = new Set();
    // a random storefront with history b (0, 1, 2+ failures) and outcome open (1, 0, or null for either), unseen first
    const take = (b, open) => {
      const ok = (r) => bucket(r) === b && (open == null || r.open === open) && !used.has(id(r));
      const cand = P.filter(ok), unseen = cand.filter((r) => !seen.has(id(r)));
      const list = unseen.length ? unseen : cand.length ? cand : lease.rounds.filter(ok);
      const r = list[Math.floor(Math.random() * list.length)];
      used.add(id(r)); seen.add(id(r));
      return r;
    };
    // every kind of matchup once, plus one more, in random order; exactly one of each pair is still open
    const kinds = [[0, 1], [0, 2], [1, 2]];
    const combos = d3.shuffle([...kinds, kinds[Math.floor(Math.random() * kinds.length)]]);
    rounds = combos.map(([a, b]) => {
      const win = Math.random() < lowerWins(a, b);
      return { own: false, opts: d3.shuffle([take(a, win ? 1 : 0), take(b, win ? 0 : 1)]) };
    });
    // the chef's own pick: a fresh address vs. one where restaurants already failed (its future isn't known yet)
    rounds.push({ own: true, opts: d3.shuffle([take(0, null), take(Math.random() < 0.5 ? 1 : 2, null)]) });
    // every timeline in the game gets the same number of rows, so the plaza stays one size
    slots = Math.max(3, d3.max(rounds, (q) => d3.max(q.opts, (r) => r.past.length)) + 1);
    idx = 0; results = [];
    renderRound();
  }

  function renderPips() {
    pips.selectAll(".pip").data(d3.range(rounds.length)).join("div")
      .attr("class", (i) => {
        const res = results[i];
        const state = res ? (res.own ? " done" : res.open ? " win" : " lose") : i === idx ? " now" : "";
        return "pip" + (rounds[i].own ? " own" : "") + state;
      })
      .attr("title", (i) => (rounds[i].own ? "The chef's own address" : results[i] ? (results[i].open ? "Your pick is still open" : "Your pick closed") : ""));
    const played = results.filter((r) => !r.own);
    scoreEl.textContent = `Your picks still open: ${played.filter((r) => r.open).length} of ${played.length}`;
  }

  // One "For lease" flyer: the address, the restaurants that already failed there, and who moves in next.
  function listing(board, r, own, onPick) {
    const card = board.append("div").attr("class", "listing");
    card.append("div").attr("class", "for-lease").text("FOR LEASE");
    card.append("div").attr("class", "addr").text(r.addr);
    card.append("div").attr("class", "city").text(`${r.city}, ${r.state}`);
    const haunt = card.append("div").attr("class", "haunt");
    if (r.past.length) {
      haunt.html(d3.range(Math.min(r.past.length, 6)).map(() => ghostIconHTML(18)).join("") +
        `<span>${r.past.length} restaurant${r.past.length > 1 ? "s" : ""} already failed here</span>`);
    } else {
      haunt.html(`<span>No restaurant has failed here (that Yelp knows of)</span>`);
    }
    const chartBox = card.append("div").attr("class", "chart").node();
    card.append("div").attr("class", "mover").text(own ? `The chef's ${chefNoun()} would move in now.`
      : `${r.name}, ${an(kind(r))} ${kind(r)}, moves in around ${yr(r.first)}.`);
    const rate = lease.rates[bucket(r)];
    card.append("div").attr("class", "fate").html(own
      ? `<b>${pct(rate.rate)}</b> of restaurants at addresses like this were still open in 2022`
      : r.open ? "<b>Still open in 2022</b>" : `<b>Closed in ${yr(r.last)}</b>`);
    const btn = card.append("button").attr("class", "btn pick").text(own ? "Open here" : "Lease this one").on("click", onPick);
    let revealed = false;

    function draw(animate) {
      const T = themeOf(chartBox);
      const rows = [...r.past.map((p) => ({ ...p, past: true })), ...(own ? [] : [{ name: r.name, first: r.first, last: r.last, past: false }])];
      const w = Math.max(220, Math.floor(chartBox.clientWidth));
      const lw = Math.round(Math.max(84, Math.min(112, w * 0.3))), rh = 24, h = slots * rh + 24, xr = w - 44;
      const top = (slots - rows.length) * rh;                  // rows sit on the axis; empty rows stay above them
      const lo = d3.min([...rows.map((d) => d.first), own ? 2015 : r.first - 1]);
      const x = d3.scaleLinear([lo - 0.3, 2022.4], [lw, xr]);
      let years = x.ticks(Math.max(2, Math.floor((xr - lw) / 46)));   // about one year label per 46 px
      while (years.length > Math.floor((xr - lw) / 40) + 1) years = years.filter((_, i) => i % 2 === 0);
      const svg = d3.select(chartBox).selectAll("svg").data([0]).join("svg");
      svg.selectAll("*").remove();
      svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
      svg.append("g").attr("class", "grid").attr("transform", `translate(0,${slots * rh})`)
        .call(d3.axisBottom(x).tickValues(years).tickFormat("").tickSize(-slots * rh));
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${slots * rh + 2})`)
        .call(d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")).tickSize(0).tickPadding(7))
        .call((g) => g.select(".domain").remove());
      if (!r.past.length) {
        svg.append("text").attr("x", (lw + x.range()[1]) / 2).attr("y", (own ? slots * rh : top) / 2 + 4)
          .attr("text-anchor", "middle").attr("font-size", 12.5).attr("fill", T.muted).text("No earlier restaurants here");
      }
      const g = svg.selectAll("g.row").data(rows).join("g").attr("class", "row").attr("transform", (d, i) => `translate(0,${top + i * rh})`);
      g.append("text").attr("x", lw - 8).attr("y", rh / 2 + 4).attr("text-anchor", "end").attr("font-size", 12.5)
        .attr("font-weight", (d) => (d.past ? 400 : 750)).attr("fill", (d) => (d.past ? T.ink2 : T.ink))
        .text((d) => d.name).each(function (d) {                // shorten names to fit the label column
          let t = d.name;
          while (t.length > 3 && this.getComputedTextLength() > lw - 14) { t = t.slice(0, -1); this.textContent = `${t.trimEnd()}…`; }
        })
        .append("title").text((d) => d.name);
      g.filter((d) => d.past).append("rect").attr("x", (d) => x(d.first)).attr("y", 5).attr("height", rh - 10).attr("rx", 4)
        .attr("fill", C.orange).attr("width", (d) => Math.max(4, x(d.last) - x(d.first)))
        .on("pointermove", (e, d) => showTip(e, `<b>${d.name}</b><br><span class="t-sub">${yr(d.first)} – closed ${yr(d.last)}</span>`))
        .on("pointerleave", hideTip);
      if (own) return;
      const nb = g.filter((d) => !d.past);
      const startW = Math.max(6, x(Math.min(r.first + 0.6, 2022)) - x(r.first));
      if (!revealed) {
        nb.append("rect").attr("x", x(r.first)).attr("y", 5).attr("height", rh - 10).attr("rx", 4).attr("width", startW)
          .attr("fill", C.blueSoft).attr("stroke", C.blue).attr("stroke-dasharray", "3 3").attr("class", "pulse");
        nb.append("text").attr("x", x(r.first) + startW + 7).attr("y", rh / 2 + 5).attr("font-size", 14).attr("font-weight", 800)
          .attr("fill", T.ink).text("?").attr("class", "pulse");
      } else {
        const end = r.open ? 2022.1 : r.last, fullW = Math.max(4, x(end) - x(r.first));
        nb.append("rect").attr("x", x(r.first)).attr("y", 5).attr("height", rh - 10).attr("rx", 4)
          .attr("fill", r.open ? C.blue : C.orange).attr("width", animate ? startW : fullW)
          .transition().duration(animate ? dur(900) : 0).ease(d3.easeCubicOut).attr("width", fullW);
        nb.append("text").attr("y", rh / 2 + 4).attr("font-size", 12).attr("font-weight", 650).attr("fill", T.ink)
          .text(r.open ? "open" : "closed").attr("x", (animate ? x(r.first) + startW : x(end)) + 6)
          .transition().duration(animate ? dur(900) : 0).attr("x", x(end) + 6);
      }
    }
    draw(false);
    return {
      draw,
      reveal(mine) {
        revealed = true;
        card.classed("picked", mine).classed("passed", !mine);
        btn.property("disabled", true);
        draw(true);
      },
    };
  }

  function renderRound() {
    const q = rounds[idx];
    let answered = false;
    renderPips();
    body.innerHTML = "";
    const wrap = d3.select(body).append("div").attr("class", "lease-round" + (q.own ? " own" : ""));
    wrap.append("div").attr("class", "round-kicker")
      .text(q.own ? `Your turn · an address for the chef's own ${chefNoun()}` : `Round ${idx + 1} of ${PRACTICE}`);
    const board = wrap.append("div").attr("class", "listings");
    const cards = q.opts.map((r, k) => listing(board, r, q.own, () => pick(k)));
    // The verdict is laid out (hidden) from the start, so choosing doesn't change the plaza's height.
    const slot = wrap.append("div").attr("class", "lease-answer");
    slot.append("div").attr("class", "ask").text(q.own ? "Where does the chef open? Pick one." : "Which one would you lease? Pick one.");
    const result = slot.append("div").attr("class", "lease-result");
    const longer = verdictHTML(0).length >= verdictHTML(1).length ? 0 : 1;
    const verdict = result.append("div").attr("class", "verdict").html(verdictHTML(longer));
    const next = result.append("div").attr("class", "lease-actions").append("button").attr("class", "btn")
      .text(q.own ? "See the scorecard →" : idx + 1 < PRACTICE ? "Next pair →" : "Your turn →")
      .on("click", () => { idx++; idx < rounds.length ? renderRound() : showFinale(); });

    function verdictHTML(k) {
      const me = q.opts[k], other = q.opts[1 - k], rm = lease.rates[bucket(me)], ro = lease.rates[bucket(other)];
      const odds = `Of ${comma(rm.n)} restaurants that opened at ${HIST[bucket(me)]} (2012–2017), <b>${pct(rm.rate)}</b>
        were still open in 2022, vs. <b>${pct(ro.rate)}</b> at ${HIST[bucket(other)]}.`;
      if (q.own) return `<b>The chef is opening at ${me.addr}.</b> ${odds}`;
      const fate = (r) => (r.open ? "is still open" : `closed in ${yr(r.last)}`);
      return `<b>${me.open ? "Your pick made it." : "Your pick closed."}</b> ${me.name} ${fate(me)}; ${other.name} ${fate(other)}. ${odds}`;
    }

    function pick(k) {
      if (answered) return;
      answered = true;
      const me = q.opts[k], other = q.opts[1 - k];
      cards.forEach((c, j) => c.reveal(j === k));
      wrap.classed("answered", true);
      verdict.html(verdictHTML(k));
      if (q.own) {
        results.push({ own: true, bucket: bucket(me) });
        Story.shop = { addr: me.addr, city: me.city, state: me.state, past: me.past.length, rate: lease.rates[bucket(me)].rate };
        Story.emit("shop");
      } else {
        results.push({ open: !!me.open, bucket: bucket(me), safer: bucket(me) < bucket(other) });
      }
      renderPips();
      next.node().focus({ preventScroll: true });                // the clicked button just disappeared
    }
    redraw = () => cards.forEach((c) => c.draw(false));
  }

  // Scorecard: the real rates by storefront history, with the reader's picks dropped on top.
  function showFinale() {
    const played = results.filter((r) => !r.own), own = results.find((r) => r.own);
    const score = played.filter((r) => r.open).length, safer = played.filter((r) => r.safer).length;
    Story.lease = { score, total: played.length, safer };
    Story.emit("lease");
    renderPips();
    const roundH = body.offsetHeight;
    body.innerHTML = "";
    const sheet = d3.select(body).append("div").attr("class", "sheet");
    sheet.append("h3").text(`${score} of your ${played.length} picks are still open.`);
    sheet.append("p").attr("class", "sub").html(`You picked the address with fewer failed restaurants in <b>${safer} of
      ${played.length}</b> rounds. Here's what all ${comma(lease.n)} independents that opened in 2012–2017 say. Dots are your
      picks (blue: still open, orange: closed)${own ? `. The house marks the chef's address` : ""}.`);
    const chartBox = sheet.append("div").attr("class", "chart").node();
    const [r0, r1, r2] = lease.rates;
    sheet.append("div").attr("class", "readout").html(`Each restaurant that already failed at an address goes with lower
      odds for the next one: <b>${pct(r0.rate)}</b> → <b>${pct(r1.rate)}</b> → <b>${pct(r2.rate)}</b>. One failure is a gap of
      about <b>${Math.round(r1.drop.d)} points</b>, bigger than a real rival nearby (about ${Story.realDrop}).`);
    sheet.append("div").attr("class", "controls").append("button").attr("class", "btn secondary").text("Play again")
      .on("click", () => { newGame(); Walk.refit(root); });
    const room = roundH - body.offsetHeight;                     // fill the room the rounds took, within limits

    function drawFinale(animate) {
      const T = themeOf(chartBox);
      const size = chartSize(chartBox, { aspect: 0.4, min: 240, max: 340 });
      const { w } = size, h = size.fs ? size.h : Math.round(Math.max(240, Math.min(340, room)));
      const m = { t: 30, r: 16, b: 40, l: 50 };
      const svg = d3.select(chartBox).selectAll("svg").data([0]).join("svg");
      svg.selectAll("*").remove();
      svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
      const labels = ["Fresh address", "1 failed before", "2+ failed before"];
      const x = d3.scaleBand(labels, [m.l, w - m.r]).padding(0.42);
      const y = d3.scaleLinear([0, 0.9], [h - m.b, m.t]);
      svg.append("g").attr("class", "grid").attr("transform", `translate(${m.l},0)`)
        .call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)).tickFormat(""));
      svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
        .call(d3.axisLeft(y).ticks(4).tickFormat(pct).tickSize(0).tickPadding(8)).call((g) => g.select(".domain").remove());
      svg.append("g").attr("class", "axis").attr("transform", `translate(0,${h - m.b})`)
        .call(d3.axisBottom(x).tickSize(0).tickPadding(10)).call((g) => g.select(".domain").attr("stroke", T.axis));
      svg.append("text").attr("class", "axis-title").attr("x", 4).attr("y", 16).text("Share still open in 2022");
      const Tm = (ms) => (animate ? dur(ms) : 0);
      const barPath = (d, i, frac) => {                        // 4px rounded top, square at the baseline
        const x0 = x(labels[i]), bw = x.bandwidth(), y0 = y(0), y1 = y(d.rate * frac), r = Math.min(4, y0 - y1);
        return `M${x0},${y0}V${y1 + r}Q${x0},${y1} ${x0 + r},${y1}H${x0 + bw - r}Q${x0 + bw},${y1} ${x0 + bw},${y1 + r}V${y0}Z`;
      };
      svg.selectAll("path.bar").data(lease.rates).join("path").attr("class", "bar").attr("fill", C.blue)
        .attr("d", (d, i) => barPath(d, i, animate ? 0 : 1))
        .on("pointermove", (e, d) => showTip(e, `<b>${pct(d.rate)}</b> still open <span class="t-sub">(±${Math.round(ci95(d) * 100)} pts)</span>
          <br><span class="t-sub">${comma(d.n)} restaurants</span>`))
        .on("pointerleave", hideTip)
        .transition().delay((d, i) => Tm(i * 220)).duration(Tm(800)).ease(d3.easeCubicOut)
        .attrTween("d", (d, i) => (t) => barPath(d, i, animate ? t : 1));
      const cx = (i) => x(labels[i]) + x.bandwidth() / 2;
      svg.selectAll("line.ci").data(lease.rates).join("line").attr("class", "ci")
        .attr("x1", (d, i) => cx(i)).attr("x2", (d, i) => cx(i)).attr("y1", (d) => y(d.rate - ci95(d))).attr("y2", (d) => y(d.rate + ci95(d)))
        .attr("stroke", T.ink).attr("stroke-width", 2).attr("stroke-linecap", "round").attr("opacity", animate ? 0 : 0.7)
        .transition().delay(Tm(900)).attr("opacity", 0.7);
      svg.selectAll("text.val").data(lease.rates).join("text").attr("class", "val")
        .attr("x", (d, i) => cx(i) + 8).attr("y", (d) => y(d.rate) + 20).attr("font-size", 15).attr("font-weight", 800)
        .attr("fill", "#fff").attr("opacity", animate ? 0 : 1).text((d) => pct(d.rate))
        .transition().delay((d, i) => Tm(600 + i * 220)).attr("opacity", 1);
      const stack = [0, 0, 0], totals = [0, 1, 2].map((b) => played.filter((r) => r.bucket === b).length);
      const dotY = (d) => y(lease.rates[d.bucket].rate + ci95(lease.rates[d.bucket])) - 16;
      svg.selectAll("circle.me").data(played).join("circle").attr("class", "me")
        .attr("cx", (d) => cx(d.bucket) + (stack[d.bucket]++ - (totals[d.bucket] - 1) / 2) * 20)
        .attr("r", 7).attr("fill", (d) => (d.open ? C.blue : C.orange)).attr("stroke", T.surface).attr("stroke-width", 2)
        .attr("cy", animate ? -20 : dotY)
        .transition().delay((d, i) => Tm(1200 + i * 180)).duration(Tm(650)).ease(d3.easeBounceOut).attr("cy", dotY);
      if (own) {                                              // the chef's address: a little house
        const rr = lease.rates[own.bucket];
        const hx = cx(own.bucket), hy = y(rr.rate + ci95(rr)) - (totals[own.bucket] ? 34 : 10);
        const house = svg.append("g").attr("transform", `translate(${hx},${hy})`).attr("opacity", animate ? 0 : 1);
        house.append("path").attr("d", "M-9,0V-9L0,-17L9,-9V0Z").attr("fill", T.ink);
        house.append("rect").attr("x", -2.5).attr("y", -6).attr("width", 5).attr("height", 6).attr("fill", T.surface);
        house.append("text").attr("x", 13).attr("y", -4).attr("font-size", 12).attr("font-weight", 700).attr("fill", T.ink).text("chef");
        if (animate) house.transition().delay(Tm(2000)).duration(Tm(400)).attr("opacity", 1);
      }
    }
    drawFinale(true);
    redraw = () => drawFinale(false);
  }

  Story.on("cuisine", () => { if (!results || results.length === 0) { newGame(); Walk.refit(root); } });
  newGame();
  onWidthChange(body, () => redraw());
}
