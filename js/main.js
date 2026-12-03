// Load the data, set up every station, then start the walk.
(async function () {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";   // a reload starts back at the trailhead
  let walk;
  try {
    walk = await d3.json(`${DATA_DIR}walk.json`);
  } catch (err) {
    document.querySelector(".scroll-cue").innerHTML =
      `Couldn't load the data (${err.message}). Serve the project folder with a local web server, not file://.`;
    return;
  }
  const at200 = walk.rivals.all["200"];
  Story.rawDrop = Math.round(at200.naive.drop.d);
  Story.realDrop = Math.round(at200.matched.drop.d);

  const chips = d3.select(".chips").selectAll("button").data(CUISINES).join("button")
    .attr("class", "chip").attr("aria-pressed", "false").text((d) => d.label)
    .on("click", (e, d) => {
      Story.cuisine = d;
      chips.attr("aria-pressed", (c) => String(c === d));
      Story.emit("cuisine");
    });

  GuessPlaza(walk.rivals);
  const rows = GhostStreet(walk.lease);
  GhostPlaza();
  BustPlaza(walk.rivals);
  LeasePlaza(walk.lease);
  EndPlaza(walk);
  rows.forEach((r) => Walk.addTrigger(r.el, r.reveal));
  Walk.start();
})();
