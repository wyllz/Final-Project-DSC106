// End plaza: everything the reader did on the walk, side by side. Units: percentage points of survival lost,
// each with its 95% interval. Rivals: any same-cuisine rival within 200 m vs. none (restaurants open in 2016).
// Storefronts: one or more earlier failures at the address vs. a fresh address (restaurants that opened 2012-2017).
function EndPlaza(walk) {
  const root = document.getElementById("p-end");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Survival points lost: a rival nearby versus failed restaurants at the same address");
  const head = root.querySelector(".headline");
  const text = root.querySelector(".end-text");
  const all = walk.rivals.all["200"], rates = walk.lease.rates;
  const raw = all.naive.drop, open = all.matched.drop, t1 = rates[1].drop, t2 = rates[2].drop;
  const STORE = "#8b8172";                                    // neutral: storefront history isn't open/closed
  const mine = () => (Story.cuisine ? walk.rivals.cuisines[Story.cuisine.key]["200"].matched : null);

  head.innerHTML = `A real rival nearby: about <b>${Math.round(open.d)} points</b> of survival.
    A restaurant that already failed at your address: about <b>${Math.round(t1.d)}</b>.`;

  function render() {
    const T = themeOf(box);
    const { w } = chartSize(box);
    const narrow = w < 560, labelW = narrow ? 0 : 250;
    const m = mine(), c = Story.cuisine;
    const rows = [{ group: narrow ? "A rival within 200 m" : "A same-cuisine rival within 200 m (vs. none)" }];
    if (Story.guessDrop != null) rows.push({ label: "Your guess", d: { d: Story.guessDrop }, kind: "guess" });
    rows.push({ label: "Every listing (ghosts included)", d: raw, color: C.orange });
    rows.push({ label: "Only rivals open in 2016", d: open, color: C.blue });
    if (c) rows.push(m.any.n >= MIN_ANY ? { label: `${c.label} only, open rivals`, d: m.drop, color: C.blue, light: true }
      : { label: `${c.label} only`, note: narrow ? `Too few to measure (${m.any.n} with a rival)`
        : `Too few ${c.noun}s had an open rival nearby to measure (${m.any.n})` });
    rows.push({ group: narrow ? "Failures at your address" : "Restaurants that already failed at your address (vs. a fresh one)" });
    rows.push({ label: "1 failed there before", d: t1, color: STORE });
    rows.push({ label: "2 or more failed there before", d: t2, color: STORE });

    let yy = 0;
    rows.forEach((d, i) => {
      if (d.group) { if (i > 0) yy += 16; d.y = yy; yy += 28; } else { d.y = yy; yy += narrow ? 46 : 34; }
    });
    const axisY = yy + 2, h = yy + 40;                      // the axis title gets its own line under the ticks
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
    const vals = rows.filter((d) => d.d).flatMap((d) => [d.d.d, d.d.lo ?? d.d.d, d.d.hi ?? d.d.d]);
    const lo = Math.min(-2, d3.min(vals)), hi = Math.max(25, d3.max(vals));
    const x = d3.scaleLinear([lo, hi], [labelW, w - 64]).nice();
    const x0 = x(0);

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${axisY})`)
      .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickSize(-(axisY - 26)).tickFormat(""));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${axisY + 2})`)
      .call(d3.axisBottom(x).ticks(narrow ? 4 : 6).tickSize(0).tickPadding(4).tickFormat((v) => (v === 0 ? "0" : `${v}`)))
      .call((g) => g.select(".domain").remove());
    svg.append("line").attr("x1", x0).attr("x2", x0).attr("y1", 26).attr("y2", axisY).attr("stroke", T.axis).attr("stroke-width", 1.5);

    rows.forEach((d) => {
      if (d.group) {
        svg.append("text").attr("x", 0).attr("y", d.y + 14).attr("font-size", 12).attr("font-weight", 700)
          .attr("letter-spacing", "0.05em").attr("fill", T.muted).text(d.group.toUpperCase());
        return;
      }
      const by = narrow ? d.y + 22 : d.y + 6, bh = 16;
      svg.append("text").attr("x", narrow ? 0 : labelW - 12).attr("y", narrow ? d.y + 14 : by + 12.5)
        .attr("text-anchor", narrow ? "start" : "end").attr("font-size", 13).attr("fill", T.ink2).text(d.label);
      if (d.note) {
        svg.append("text").attr("x", narrow ? 0 : x0 + 8).attr("y", by + 12.5).attr("font-size", 12.5).attr("fill", T.muted).text(d.note);
        return;
      }
      const v = d.d.d, a = Math.min(x0, x(v)), b = Math.max(x0, x(v)), r = Math.min(4, (b - a) / 2);
      const bar = v >= 0
        ? `M${a},${by}H${b - r}Q${b},${by} ${b},${by + r}V${by + bh - r}Q${b},${by + bh} ${b - r},${by + bh}H${a}Z`
        : `M${b},${by}H${a + r}Q${a},${by} ${a},${by + r}V${by + bh - r}Q${a},${by + bh} ${a + r},${by + bh}H${b}Z`;
      const p = svg.append("path").attr("d", bar);
      if (d.kind === "guess") p.attr("fill", "none").attr("stroke", T.ink).attr("stroke-width", 1.6).attr("stroke-dasharray", "2 3");
      else p.attr("fill", d.color).attr("opacity", d.light ? 0.55 : 1);
      let end = b;
      if (d.d.lo != null) {                                   // 95% interval
        const l = x(d.d.lo), rr = x(d.d.hi), cy = by + bh / 2;
        svg.append("line").attr("x1", l).attr("x2", rr).attr("y1", cy).attr("y2", cy).attr("stroke", T.ink).attr("stroke-width", 1.6);
        [l, rr].forEach((xx) => svg.append("line").attr("x1", xx).attr("x2", xx).attr("y1", cy - 5).attr("y2", cy + 5)
          .attr("stroke", T.ink).attr("stroke-width", 1.6));
        end = Math.max(end, rr);
      }
      svg.append("text").attr("x", end + 8).attr("y", by + 12.5).attr("font-size", 13).attr("font-weight", 750)
        .attr("fill", T.ink).text(v >= 0 ? `−${Math.round(v)} pts` : `+${Math.round(-v)} pts`);
      svg.append("rect").attr("x", 0).attr("y", d.y).attr("width", w).attr("height", narrow ? 44 : 32).attr("fill", "transparent")
        .on("pointermove", (e) => showTip(e, `<b>${d.label}</b><br>${v >= 0 ? `${fmt1(v)} points lower survival` : `${fmt1(-v)} points higher survival`}
          ${d.d.lo != null ? `<br><span class="t-sub">95% interval: ${fmt1(d.d.lo)} to ${fmt1(d.d.hi)}</span>` : ""}`))
        .on("pointerleave", hideTip);
    });
    svg.append("text").attr("x", (x.range()[0] + x.range()[1]) / 2).attr("y", h - 3).attr("text-anchor", "middle").attr("font-size", 11.5)
      .attr("fill", T.muted).text("points of survival lost");
  }

  function writeText() {
    const c = Story.cuisine, m = mine();
    const noun = c ? `your ${c.noun}` : "your restaurant";
    const ghosts = Math.round(all.ghostShare * 100);
    const bits = [];
    if (Story.guessDrop != null) {
      bits.push(`You guessed a rival nearby would cost ${noun} about <b>${Story.guessDrop} points</b> of survival.`);
    }
    bits.push(`The raw count said ${Math.round(raw.d)}, but ${ghosts}% of those "rivals" were ghosts. Counting only rivals that
      were open, the gap is about <b>${Math.round(open.d)} points</b>.`);
    if (c && m.any.n >= MIN_ANY) bits.push(`For ${c.noun}s alone it's ${fmt1(m.drop.d)}, give or take a lot
      (${fmt1(m.drop.lo)} to ${fmt1(m.drop.hi)}).`);
    const p1 = bits.join(" ");
    const shop = Story.shop;
    const p2 = shop ? `The chef opened at <b>${shop.addr}</b> in ${shop.city}, ${shop.state}, ${shop.past
      ? `where ${shop.past === 1 ? "one restaurant" : `${shop.past} restaurants`} had already failed. Only ${pct(shop.rate)} of restaurants at addresses like that were still open in 2022`
      : `a fresh storefront. ${pct(shop.rate)} of restaurants at addresses like that were still open in 2022`}.` : "";
    text.innerHTML = `<p>${p1}</p><p>${p2} So would you open next to a rival? It isn't nothing, but it's about a third of what
      the raw data suggests. A storefront where restaurants keep failing is the bigger warning sign: check the address's
      history before you sign.</p>
      <p class="note">Correlations, not causes. The rival numbers and the storefront numbers come from different groups of
      restaurants (open on Jan 1, 2016 vs. opened 2012–2017), so compare their sizes roughly.</p>`;
  }

  root.querySelector(".again").addEventListener("click", () => {
    Fullscreen.close();
    window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
  });
  ["guess", "lease", "cuisine", "shop"].forEach((ev) => Story.on(ev, () => { render(); writeText(); }));
  render();
  writeText();
  onWidthChange(box, render);
}
