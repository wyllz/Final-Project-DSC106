// Load the data, set up every station, then start the walk.
(async function () {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";   // a reload starts back at the trailhead
  let guessData, leaseData;
  try {
    [guessData, leaseData] = await Promise.all([d3.json(`${DATA_DIR}guess.json`), d3.json(`${DATA_DIR}lease.json`)]);
  } catch (err) {
    document.querySelector(".scroll-cue").innerHTML =
      `Couldn't load the data (${err.message}). Serve the project folder with a local web server, not file://.`;
    return;
  }
  Story.realDrop = ptsOf(guessData.matched[0].rate, guessData.matched[3].rate);

  const chips = d3.select(".chips").selectAll("button").data(CUISINES).join("button")
    .attr("class", "chip").attr("aria-pressed", "false").text((d) => d.label)
    .on("click", (e, d) => {
      Story.cuisine = d;
      chips.attr("aria-pressed", (c) => String(c === d));
      Story.emit("cuisine");
    });

  GuessPlaza(guessData);
  const rows = GhostStreet(leaseData);
  GhostPlaza();
  BustPlaza(guessData);
  LeasePlaza(leaseData);
  EndPlaza(guessData, leaseData);
  rows.forEach((r) => Walk.addTrigger(r.el, r.reveal));
  Walk.start();
})();
