// End plaza: everything the reader did on the walk, side by side. Units: percentage points of survival lost.
function EndPlaza(guessData, leaseData) {
  const root = document.getElementById("p-end");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Survival points lost: rivals nearby versus failed restaurants at the same address");
  const head = root.querySelector(".headline");
  const text = root.querySelector(".end-text");
  const nv = guessData.naive.map((d) => d.rate), mt = guessData.matched.map((d) => d.rate);
  const lr = leaseData.rates.map((d) => d.rate);
  const naiveDrop = ptsOf(nv[0], nv[3]), realDrop = ptsOf(mt[0], mt[3]);
  const t1 = ptsOf(lr[0], lr[1]), t2 = ptsOf(lr[0], lr[2]);

  head.innerHTML = `A real rival nearby: about <b>${realDrop} points</b> of survival.
    A failed restaurant already in your storefront: about <b>${t1}</b>.`;

  function render() {
    const { w } = chartSize(box);
    const narrow = w < 560;
    const g0 = Story.guess ? ptsOf(Story.guess[0], Story.guess[3]) : null;
    const rows = [
      { group: "Rivals within 200 m (0 vs. 3 rivals)" },
      { label: "Your guess", v: g0, kind: "guess" },
      { label: "Raw count, ghosts included", v: naiveDrop, color: C.orange },
      { label: "Only rivals open at the same time", v: realDrop, color: C.blue },
      { group: "Your storefront's history (vs. a fresh address)" },
      { label: "1 restaurant already failed there", v: t1, color: C.ink },
      { label: "2 or more already failed there", v: t2, color: C.ink },
    ];
    let yy = 0;
    rows.forEach((d, i) => {
      if (d.group) { if (i > 0) yy += 18; d.y = yy; yy += 26; } else { d.y = yy; yy += 44; }
    });
    const h = yy + 4;
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
    const maxV = d3.max([25, naiveDrop, t2, g0 || 0]);
    const x = d3.scaleLinear([0, maxV], [0, w - (narrow ? 70 : 90)]);

    // light vertical guides every 5 points
    svg.append("g").selectAll("line").data(d3.range(5, maxV + 0.1, 5)).join("line")
      .attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", 30).attr("y2", h - 4).attr("stroke", C.grid);

    rows.forEach((d) => {
      if (d.group) {
        svg.append("text").attr("x", 0).attr("y", d.y + 12).attr("font-size", 11.5).attr("font-weight", 700)
          .attr("letter-spacing", "0.06em").attr("fill", C.muted).text(d.group.toUpperCase());
        return;
      }
      const ty = d.y + 13, by = d.y + 20, bh = 14;
      svg.append("text").attr("x", 0).attr("y", ty).attr("font-size", 13).attr("fill", C.ink2).text(d.label);
      if (d.v == null) {
        svg.append("text").attr("x", 0).attr("y", by + 11).attr("font-size", 12.5).attr("fill", C.muted)
          .text("Draw your guess in Plaza 1 to see it here");
        return;
      }
      const bw = Math.max(0, x(Math.max(0, d.v))), r = Math.min(4, bw / 2);
      const bar = `M0,${by}H${bw - r}Q${bw},${by} ${bw},${by + r}V${by + bh - r}Q${bw},${by + bh} ${bw - r},${by + bh}H0Z`;
      if (d.kind === "guess") {
        svg.append("path").attr("d", bar).attr("fill", C.surface).attr("stroke", C.ink).attr("stroke-width", 1.6)
          .attr("stroke-dasharray", "2 3");
      } else {
        svg.append("path").attr("d", bar).attr("fill", d.color);
      }
      svg.append("text").attr("x", bw + 8).attr("y", by + 11.5).attr("font-size", 13).attr("font-weight", 750)
        .attr("fill", C.ink).text(d.v >= 0 ? `−${d.v} pts` : `+${-d.v} pts (you guessed rivals help)`);
    });
  }

  function writeText() {
    const c = Story.cuisine;
    const noun = c ? `your ${c.noun}` : "your restaurant";
    const bits = [];
    if (Story.guess) {
      const g0 = ptsOf(Story.guess[0], Story.guess[3]);
      bits.push(`You guessed 3 nearby rivals would cost ${noun} <b>${g0} points</b> of survival. The raw data agreed with you
        (${naiveDrop} points), until we noticed most of those rivals were ghosts. Counted properly, they cost about ${realDrop}.`);
    } else {
      bits.push(`The raw data said 3 nearby rivals cost ${noun} ${naiveDrop} points of survival, until we noticed most of
        those rivals were ghosts. Counted properly, they cost about ${realDrop}.`);
    }
    if (Story.lease) bits.push(`In the lease game you called <b>${Story.lease.score} of ${Story.lease.total}</b> storefronts.`);
    bits.push(`The ghosts that matter aren't your rivals' old listings. They're the restaurants that already failed in
      <i>your</i> storefront. So would you open next to a rival? In this data, it barely matters. Check the address's history instead.`);
    text.innerHTML = `<p>${bits.slice(0, 2).join(" ")}</p><p>${bits.slice(2).join(" ")}</p>
      <p class="note">Correlations, not causes. The rival numbers and the storefront numbers come from different groups of
      restaurants (open on Jan 1, 2016 vs. opened 2012–2017), so compare their sizes roughly.</p>`;
  }

  root.querySelector(".again").addEventListener("click", () => {
    Fullscreen.close();
    window.scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
  });
  ["guess", "lease", "cuisine"].forEach((ev) => Story.on(ev, () => { render(); writeText(); }));
  render();
  writeText();
  onWidthChange(box, render);
}
