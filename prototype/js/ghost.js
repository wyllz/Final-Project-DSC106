// Plaza 2: "What's a ghost?" A three-step explainer on one illustrative storefront.
function GhostPlaza() {
  const root = document.getElementById("p-ghost");
  const box = root.querySelector(".chart");
  const svg = d3.select(box).append("svg").attr("role", "img")
    .attr("aria-label", "Timeline of three restaurants that occupied the same storefront one after another");
  const cap = root.querySelector(".caption");
  const dots = [...root.querySelectorAll(".step-dot")];
  const nextBtn = root.querySelector(".next");
  const shops = [
    { name: "Pho Saigon", first: 2010, last: 2013.4, open: false },
    { name: "Pho King", first: 2014, last: 2017.3, open: false },
    { name: "Pho Real", first: 2018, last: 2022.3, open: true },
  ];
  const CAPS = [
    `Here's one storefront. Three pho shops open there, <b>one after another</b>. Each moves in after the last one closed.`,
    `Count Pho King's rivals the naive way: every Vietnamese restaurant ever listed within 200 m. Both other shops count,
     so Pho King has <b class="o">2 "rivals"</b>.`,
    `But look at the years. Pho Saigon closed <i>before</i> Pho King opened, and Pho Real opened <i>after</i> it closed.
     They never competed. They're <b class="o">ghosts</b>, and Pho King's real rival count is <b class="b">0</b>.
     Two of three shops here closed, and each one "had rivals", so one busy storefront makes rivals look deadly.`,
  ];
  let step = 0, timers = [], played = false;

  function render(animate = false) {
    const { w } = chartSize(box);
    const narrow = w < 560;
    const gl = narrow ? 84 : 116, gr = narrow ? 74 : 96;
    const rowY = (i) => 46 + i * 46, h = rowY(2) + 56;
    svg.selectAll("*").remove();
    svg.attr("viewBox", [0, 0, w, h]).attr("width", w).attr("height", h);
    const x = d3.scaleLinear([2009.5, 2022.6], [gl, w - gr]);
    const mid = (d) => x((d.first + d.last) / 2);
    const T = (ms) => (animate ? dur(ms) : 0);

    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${rowY(2) + 26})`)
      .call(d3.axisBottom(x).ticks(narrow ? 5 : 8).tickFormat(d3.format("d")).tickSize(0).tickPadding(6))
      .call((g) => g.select(".domain").remove());
    svg.append("text").attr("x", gl).attr("y", 14).attr("font-size", 12).attr("fill", C.ink2)
      .text("One storefront, three Vietnamese restaurants");

    // step 3: highlight the years Pho King was open
    if (step >= 2) {
      svg.append("rect").attr("x", x(shops[1].first)).attr("width", x(shops[1].last) - x(shops[1].first))
        .attr("y", rowY(0) - 18).attr("height", rowY(2) - rowY(0) + 36).attr("rx", 6).attr("fill", C.blueSoft)
        .attr("opacity", 0).transition().duration(T(500)).attr("opacity", 0.55);
      svg.append("text").attr("x", x(shops[1].first) + 4).attr("y", rowY(2) + 20).attr("font-size", 11)
        .attr("fill", C.ink2).text("Pho King's open years");
    }

    // step 2+: arcs from Pho King to the other two
    if (step >= 1) {
      const k = shops[1];
      svg.append("g").selectAll("path").data([shops[0], shops[2]]).join("path")
        .attr("fill", "none").attr("stroke-width", 1.8)
        .attr("stroke", step >= 2 ? C.orange : C.ink).attr("stroke-dasharray", step >= 2 ? "4 4" : null)
        .attr("d", (d) => {
          const x1 = mid(k), y1 = rowY(1), x2 = mid(d), y2 = rowY(shops.indexOf(d));
          return `M${x1},${y1} Q${(x1 + x2) / 2},${(y1 + y2) / 2 - 8} ${x2},${y2}`;
        })
        .each(function () {
          if (!animate || step !== 1 || REDUCED) return;
          const len = this.getTotalLength();
          d3.select(this).attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
            .transition().duration(700).attr("stroke-dashoffset", 0).on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
        });
    }

    const row = svg.selectAll("g.shop").data(shops).join("g").attr("class", "shop");
    row.append("text").attr("x", gl - 10).attr("y", (d, i) => rowY(i) + 4.5).attr("text-anchor", "end")
      .attr("font-size", 13).attr("font-weight", (d, i) => (i === 1 ? 750 : 400)).attr("fill", C.ink).text((d) => d.name);
    const fadeOthers = (d, i) => (step >= 2 && i !== 1 ? 0.3 : 1);
    row.append("rect").attr("x", (d) => x(d.first)).attr("y", (d, i) => rowY(i) - 9).attr("height", 18).attr("rx", 4)
      .attr("fill", (d) => (d.open ? C.blue : C.orange))
      .attr("width", (d) => (animate && step === 0 ? 0 : x(d.last) - x(d.first)))
      .attr("opacity", (d, i) => (animate && step === 2 ? 1 : fadeOthers(d, i)))
      .transition().delay((d, i) => (step === 0 ? T(250 + i * 650) : 0)).duration(T(600)).ease(d3.easeCubicOut)
      .attr("width", (d) => x(d.last) - x(d.first)).attr("opacity", fadeOthers);
    row.append("text").attr("x", (d) => x(d.last) + 8).attr("y", (d, i) => rowY(i) + 4.5).attr("font-size", 11.5)
      .attr("fill", C.ink2).text((d) => (d.open ? "still open" : `closed ${yr(d.last)}`))
      .attr("opacity", animate && step === 0 ? 0 : 1)
      .transition().delay((d, i) => T(800 + i * 650)).duration(T(300)).attr("opacity", 1);

    if (step >= 2) {
      row.filter((d, i) => i !== 1).append("g")
        .attr("transform", (d, i, nodes) => `translate(${mid(d)},${rowY(shops.indexOf(d))}) scale(${animate ? 0.2 : 1.5})`)
        .attr("opacity", animate ? 0 : 1)
        .each(function () { drawGhost(d3.select(this)); })
        .transition().delay(T(300)).duration(T(500)).ease(d3.easeBackOut)
        .attr("opacity", 1).attr("transform", (d) => `translate(${mid(d)},${rowY(shops.indexOf(d))}) scale(1.5)`);
    }
  }

  function go(s, animate = true) {
    step = s;
    render(animate);
    cap.innerHTML = CAPS[s];
    dots.forEach((b, i) => b.setAttribute("aria-pressed", String(i === s)));
    nextBtn.textContent = s < 2 ? "Next →" : "↻ Replay";
  }
  function stopAuto() { timers.forEach(clearTimeout); timers = []; }
  function autoplay() {
    stopAuto();
    go(0);
    if (REDUCED) return;
    timers.push(setTimeout(() => go(1), 4200));
    timers.push(setTimeout(() => go(2), 8600));
  }

  dots.forEach((b) => b.addEventListener("click", () => { stopAuto(); go(+b.dataset.step); }));
  nextBtn.addEventListener("click", () => { stopAuto(); step < 2 ? go(step + 1) : autoplay(); });
  Story.on("arrive:p-ghost", () => { if (!played) { played = true; autoplay(); } });

  go(0, false);
  onWidthChange(box, () => render(false));
}
