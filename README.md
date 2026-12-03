# Ghost Rivals: Pick the Address, Not the Neighbors

**Would you open your restaurant next to a competitor?** An explorable explanation, built with D3, that walks you down a
street with a chef about to open their first restaurant, and tests a piece of folk wisdom against 52,268 restaurants
from the Yelp Open Dataset.

- **Live site:** https://wyllz.github.io/Final-Project-DSC106/
- **Demo video (2 min):** https://youtu.be/2-2PiFKn4Dc
- **Course:** DSC 106 (Introduction to Data Visualization), final project
- **Team:** Chu Pei, Samuel Yu, William Zhang

---

## Contents

1. [The question](#the-question)
2. [What we found](#what-we-found)
3. [The walk, stop by stop](#the-walk-stop-by-stop)
4. [How the page is built](#how-the-page-is-built)
5. [Data and methods](#data-and-methods)
6. [Limitations](#limitations)
7. [Repository layout](#repository-layout)
8. [Run it locally](#run-it-locally)
9. [Rebuild the data and figures](#rebuild-the-data-and-figures)
10. [Project history](#project-history)
11. [Credits](#credits)

---

## The question

Restaurants of the same cuisine cluster together: Chinatowns, taco strips, pizza rows. Yet everyone "knows" that a
competitor next door is bad for business. So how much does a same-cuisine rival nearby actually hurt an independent
restaurant's chances of staying open?

The obvious way to answer that from Yelp data gives a scary number. It's also wrong, because Yelp keeps listings for
restaurants that closed long ago. Count those "ghosts" as rivals and crowding looks deadly. Remove them and most of the
effect disappears, and a different, stronger warning sign shows up: the history of the address itself.

## What we found

| | Survival gap | 95% interval |
|---|---|---|
| A same-cuisine rival within 200 m, **counting every listing** (ghosts included) | 13 points lower | 11.1 to 14.4 |
| A same-cuisine rival within 200 m, **counting only rivals open at the same time** | 4.3 points lower | 2.5 to 6.1 |
| **One** restaurant had already failed at the address (vs. a fresh address) | 11.5 points lower | 8.9 to 14.1 |
| **Two or more** had already failed at the address | 18.0 points lower | 12.2 to 23.9 |

- **The raw count exaggerates competition about threefold.** Among the 13,189 independent restaurants open on
  Jan 1, 2016, those with any same-cuisine listing within 200 m were still open in 2022 at 64%, vs. 77% for those with
  none. But 44% of the counted "rivals" were ghosts: restaurants that had already closed or hadn't opened yet.
  Counting only rivals that were actually open, the gap is about 4 points.
- **What's left is local.** With ghosts removed, a rival within 50 m goes with about 8 points lower survival; within
  1.6 km it's about 1.5 points, and the interval includes zero.
- **Ghosts were measuring turnover, not competition.** The 1,538 restaurants whose only nearby "rivals" were ghosts
  survived just 53%, worse than restaurants next to a real, open rival (69%). Being surrounded by closed restaurants is
  the stronger signal.
- **The address's track record matters more.** Of the 11,461 independents that opened 2012–2017, 62% were still open in
  2022 at a fresh address, 50% where one restaurant had already failed, and 44% where two or more had.
- **Takeaway:** don't fear the neighbor; investigate the address. A storefront where restaurants keep failing probably
  has a reason (rent, foot traffic, visibility, the block itself). These are correlations, not causes, so the failures
  are a warning sign to look into, not a curse.

## The walk, stop by stop

The page follows an **and → but → therefore** structure. A chef walks a winding path as you scroll, stops at each plaza,
and comments in a speech bubble. Your choices (cuisine, guess, storefront) follow you to the end.

| Stop | Story beat | What you do | What it shows |
|---|---|---|---|
| **Trailhead** | The hook | Pick what the chef is cooking (8 cuisines) | The question: would you open next to a rival? Your cuisine follows you: on the chef's sign, as a view in Plaza 3, in the Plaza 4 storefronts and as a row at the end |
| **Plaza 1** · whiteboard | **And…** everyone says rivals hurt | Draw how survival changes with 1, 2 and 3+ rivals (the 0-rival point is given), then reveal the data | The raw count agrees with you: a 13-point gap |
| **Ghost street** | The turn | Scroll past four real storefronts; hover a ghost | Earlier restaurants rise out of each door as ghosts, using the four storefronts with the longest histories in the data |
| **Plaza 2** · awning | **But…** what's a ghost? | Step through a 3-part example | Three pho shops at one address, never open at the same time, still count as each other's "rivals" (an illustrative example) |
| **Plaza 3** · clipboard | **Therefore…** count only real rivals | Press *Remove the ghosts*, slide "nearby" from 50 m to 1.6 km, switch between all cuisines and yours | The same restaurants counted two ways; the gap drops from 13 to about 4 points and shrinks at every distance. *How we counted* explains the method |
| **Plaza 4** · cork board | So what does matter? | Play 4 rounds of *Which storefront would you lease?*, then pick the chef's own address | Real storefronts, each listing the restaurants that already failed there. In each pair one is still open and one closed; the scorecard shows the real rates (62% → 50% → 44%) |
| **End** · menu | The takeaway | Review everything; watch the video | Your guess, the raw gap, the real gap and the storefront gaps side by side. The chef opens their shop at the address you picked |

## How the page is built

**Stack:** plain HTML, CSS and JavaScript with [D3 v7](https://d3js.org/). No build step and no framework; the page
loads one 100 KB data file (`data/walk.json`).

### The walk (`js/walk.js`)
- The path is drawn as one SVG `<path>` computed from the page layout, so it winds past each plaza on whatever screen
  you use and is rebuilt when the layout changes.
- The chef stands on the path level with your scroll position. They face the direction of travel, turn toward a plaza
  when you stop beside it, and say a line that depends on what you've done so far.
- A mini-map on the right shows your progress; click a stop to jump there.
- At the end, the chef walks into their own shop, labeled with the address you picked in Plaza 4.

### The sky
The time of day is tied to the story and to scroll position: the sun sets as the ghost street begins (dusk), the moon
crosses the night while the ghosts are out, and it sets when you press *Remove the ghosts* (dawn), or at Plaza 4 if
you skip that. A new sun climbs to
midday by the chef's shop. The sun and moon travel a downward parabola, and the scene only changes when one of them
reaches the horizon. Scrolling back up runs it in reverse.

### The plazas
Each plaza has its own look (a business whiteboard, a shop awning, a clipboard, a cork board, a menu), but every chart
reads its colors from the plaza's theme, so text and gridlines stay legible on each one. Every plaza has a **Full
screen** button that keeps your progress (your drawn line, your game) and closes with Esc.

### Visual encoding
- **One color code everywhere:** blue = open / survived / real rivals; orange = closed / ghosts / every listing counted.
  Storefront-history bars in the summary use a neutral brown, since they aren't an open-vs-closed comparison.
- **Uncertainty is always shown:** 95% intervals on every share and every gap. A point resting on fewer than 30
  restaurants is hidden, and a gap needs at least 60 restaurants with a rival.
- Lines are labeled directly where possible; hovering any point, bar or column gives the exact numbers.

### Accessibility and devices
- Charts draw at real pixel size and adapt their labels on narrow screens; tested at laptop sizes and on a 375 px phone.
- `prefers-reduced-motion` turns off animation and smooth scrolling.
- Charts have ARIA labels, and buttons have text labels.

### Code map

| File | What it does |
|---|---|
| `index.html` | Page structure and copy for every stop |
| `walk.css` | Layout, plaza themes, sky, walker, game cards |
| `js/core.js` | Shared colors and helpers, the reader's story state, tooltips, full-screen handling |
| `js/main.js` | Loads `data/walk.json` and sets up every stop |
| `js/walk.js` | The path, the chef, speech bubbles, mini-map and sky |
| `js/rates.js` | Plaza 1 (draw your guess) and Plaza 3 (remove the ghosts, distance slider, cuisine switch) |
| `js/street.js` | The ghost street storefronts |
| `js/ghost.js` | Plaza 2's step-by-step ghost example |
| `js/lease.js` | Plaza 4's lease game and scorecard |
| `js/end.js` | The end plaza's summary chart and text |

## Data and methods

**Source:** the [Yelp Open Dataset](https://www.yelp.com/dataset) (January 2022 snapshot): the business file
(location, categories, open/closed flag) and the review file (dates only, used to estimate when each business was
operating). We use the 52,268 businesses tagged as restaurants.

| Term | Definition |
|---|---|
| **Independent restaurant** | A restaurant whose name appears fewer than 5 times in the whole dataset (39,852 restaurants; 23,760 with a cuisine) |
| **Cuisine** | The first match in a fixed list of 18 cuisines (Mexican, Chinese, Italian, …). The page lets readers pick 8 of them |
| **Rival** | Another restaurant with the same cuisine within a given distance (50 m to 1.6 km) |
| **Operating period** | From a restaurant's first Yelp review to its last |
| **Survival** | Yelp's open/closed flag in the January 2022 snapshot |
| **Ghost** | A same-cuisine listing nearby that wasn't operating on the comparison date: it had already closed, or hadn't opened yet |
| **Failed predecessor** | An earlier restaurant at the same street address whose last review came before the new restaurant's first review |

### Rivals, with and without ghosts
- **Who:** the 13,189 independent restaurants (with a cuisine) that were operating on January 1, 2016.
- **Every listing (naive) count:** same-cuisine restaurants ever listed within the distance.
- **Real (time-matched) count:** only same-cuisine restaurants that were also operating on January 1, 2016.
- Both counts describe **the same restaurants**, so the two lines in Plaza 3 compare directly. Distances use a local
  flat-earth projection and a grid index, computed at 50, 100, 200, 400, 800 and 1,600 m.

### Storefront history
- **Who:** the 11,461 independent restaurants that opened 2012–2017 at a usable street address.
- Addresses are normalized (suite and unit numbers removed, plus the postal code). Addresses where two restaurants
  overlapped for more than 90 days (food halls, malls, multi-storefront buildings) are left out.
- **Groups:** 0, 1, or 2+ restaurants had already failed at the address before this one opened.

### Uncertainty
Every share and every difference comes with a 95% interval (normal approximation for a proportion and for a difference
of proportions).

### The lease game's storefronts
- `data/walk.json` holds 346 real storefronts, sampled for every combination of history (0, 1, 2+ failures) and
  outcome (still open, closed), both for any cuisine and for each pickable cuisine.
- Same-name relistings are skipped, since a restaurant that reopened under its own name isn't a new tenant.
- Each practice round pairs one storefront that's still open with one that closed. Which history gets the survivor
  follows the real rates: given one of each, the address with fewer failures is the survivor 57–68% of the time,
  depending on the matchup. A replay shows storefronts you haven't seen yet.

## Limitations

- **Correlations, not causes.** Location quality, rent, neighborhood change, management and the food itself likely
  drive both clustering and closures. Failed predecessors are best read as a warning sign about a place.
- **Dates are estimates.** First and last reviews approximate when a restaurant opened and closed; quiet restaurants
  may have been open longer than their reviews suggest.
- **One snapshot.** Survival is the open/closed flag in January 2022, so it includes COVID-era closures, and the 2016
  group had about six years to close.
- **"Fresh" means no failure Yelp knows of.** A fresh address could be a new building, a former shop, or a place whose
  earlier restaurants closed before Yelp existed.
- **Two groups.** The rival numbers (open on January 1, 2016) and the storefront numbers (opened 2012–2017) come from
  different groups of restaurants, so compare their sizes roughly.
- **Coverage.** The Yelp Open Dataset covers a set of North American metro areas, not every city, and only restaurants
  listed on Yelp.
- **Independents by name.** A name appearing fewer than 5 times is a rough way to exclude chains; a few small chains
  slip through, and a few independents that share a common name are dropped.

## Repository layout

```
.
├── index.html                 the walking-path page (served by GitHub Pages)
├── walk.css
├── js/                        page scripts (see the code map above)
├── data/walk.json             everything the page loads: aggregates + lease-game storefronts
├── video_script.md            timed script for the 2-minute demo video
├── website.md                 early planning notes for the walking-path design
├── interactive/               the first interactive draft (Nov 2026), kept for reference
└── dsc106 final proposal/
    ├── proposal_charts.md     the proposal write-up and figure captions
    ├── figures/               the proposal's six static figures
    │   └── prototype/         static copies of the page's charts (from make_charts.py)
    ├── data/                  derived per-restaurant tables (see "Rebuild" below)
    └── analysis/              the Python pipeline
```

## Run it locally

The page loads its data with `fetch`, so it needs a local web server (opening `index.html` as a file won't work). From
the repository's top level:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/.

## Rebuild the data and figures

Requires Python 3 with `pandas`, `numpy` and `matplotlib`. The raw Yelp files aren't in this repository; download them
from https://www.yelp.com/dataset. Run each step from `dsc106 final proposal/`:

| Step | Script | Input → output |
|---|---|---|
| 1 | `analysis/review_spans.py` | Yelp review file → `data/business_review_spans.csv` (first and last review per business; streams the ~5 GB file) |
| 2 | `analysis/build_rivals.py` | Yelp business file + spans → `data/restaurants.csv` (rival counts at every distance, storefront history) |
| 3 | `analysis/export_walk_data.py` | `data/restaurants.csv` → `../data/walk.json` (what the page loads) |
| 4 | `analysis/make_charts.py` | `../data/walk.json` → `figures/prototype/*.png` (7 static copies of the page's charts) |

```bash
python3 analysis/review_spans.py path/to/yelp_academic_dataset_review.json data/business_review_spans.csv
python3 analysis/build_rivals.py path/to/yelp_academic_dataset_business.json data/business_review_spans.csv data
python3 analysis/export_walk_data.py data/restaurants.csv ../data
python3 analysis/make_charts.py ../data/walk.json figures/prototype
```

Steps 3 and 4 run in seconds from the files already in the repo. `analysis/export_web_data.py` is a legacy script that
only feeds the `interactive/` draft.

## Project history

| Date (2026) | Milestone |
|---|---|
| Nov 12 | **Proposal**, *"Two's a Crowd? Competition, Clusters, and Cursed Corners"*: the data pipeline and six static figures (`dsc106 final proposal/`) |
| Nov 17–18 | **First interactive draft**, *"Crowd Cuisine Competition"* (`interactive/`): draw-your-guess and lease-game prototypes |
| Nov 29 | **Walking-path prototype**: the chef, the path, plazas and full screen |
| Dec 1 | Every chart rebuilt on one group of restaurants with 95% intervals, the distance slider, plaza themes, the day-to-night sky and the chef's shop |
| Dec 2 | Plaza 4 reworked (one survivor per pair, more varied storefronts); the page moved to the repository's top level; **demo video** published |
| Dec 9 | Final deliverables due |
| Dec 10 | Final project showcase |

**An important correction along the way:** the proposal's ghost chart reported that 3 rivals looked like a 19-point
hit with every listing counted, but only a few points with ghosts removed. The first line used all independent
restaurants and the second only the 2016 group, so the two came from different groups of restaurants. The final page compares both counts on the **same** 13,189 restaurants, for 0, 1, 2
and 3+ rivals, which gives the 13 → 4.3 point result above.

## Credits

- **Data:** [Yelp Open Dataset](https://www.yelp.com/dataset), used under Yelp's dataset terms for academic purposes.
  No review text is used or published.
- **Libraries:** [D3.js v7](https://d3js.org/) for the page; pandas, NumPy and Matplotlib for the analysis.
- **Fonts:** [Fraunces](https://fonts.google.com/specimen/Fraunces) and [Caveat](https://fonts.google.com/specimen/Caveat)
  from Google Fonts.
- **Team:** Chu Pei, Samuel Yu and William Zhang, for DSC 106 at UC San Diego.
