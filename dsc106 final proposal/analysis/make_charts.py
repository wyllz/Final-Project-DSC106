"""Static copies of the walking-path page's charts (prototype/), for the write-up, slides and the video.

Usage (from "dsc106 final proposal/", after export_walk_data.py):
  python3 analysis/make_charts.py ../prototype/data/walk.json figures/prototype

Every number comes from walk.json, the same file the page loads, so these figures always match the page.
One figure per stop on the walk:
  1_raw_count.png       Plaza 1  survival by same-cuisine rivals within 200 m, every listing counted
  2_ghosts_removed.png  Plaza 3  the same restaurants, counting only rivals that were open on Jan 1, 2016
  3_distance.png        Plaza 3  survival lost with any rival, at six distances, both counts
  4_cuisines.png        Plaza 3  the same gap at 200 m for each cuisine the reader can pick
  5_failed_before.png   Plaza 4  survival by how many restaurants had already failed at the address
  6_storefront.png      Plaza 4  one real storefront from the lease game, tenant by tenant
  7_takeaway.png        End      both findings side by side, in points of survival lost
Same rules as the page: 95% intervals everywhere, a share needs >= 30 restaurants, a gap needs >= 60 with a rival.
(The proposal's figures in figures/*.png came from an earlier version of this script; see git history.)
"""
import sys, os, json, math, textwrap
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Patch
from matplotlib.transforms import blended_transform_factory
from matplotlib.ticker import FuncFormatter

WALK, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
with open(WALK) as f:
    walk = json.load(f)
rivals, lease = walk["rivals"], walk["lease"]
YEAR, LABELS = rivals["year"], rivals["bins"]                      # 2016; "0", "1", "2", "3+"
A200 = rivals["all"]["200"]

# ---- the page's colors (prototype/js/core.js) and rules (prototype/js/rates.js) ----
SURFACE = "#fcfcfb"; INK = "#0b0b0b"; INK2 = "#52514e"; MUTED = "#6f6c66"; GRID = "#e1e0d9"; AXIS = "#c3c2b7"
BLUE = "#2a78d6"                                   # rivals that were really open / still open
ORANGE = "#eb6834"                                 # every listing, ghosts included / closed
STORE = "#8b8172"                                  # storefront history (end plaza): neutral
MIN_N, MIN_ANY = 30, 60
SOURCE = (f"Source: Yelp Open Dataset (Jan 2022 snapshot). Independent restaurant = fewer than 5 locations in the data; "
          f"rival = same primary cuisine. Whiskers are 95% intervals.")
COHORT = (f"Restaurants: the {rivals['n']:,} independents open on Jan 1, {YEAR} (judging by first and last Yelp review); "
          f"outcome = still open in Jan 2022.")

plt.rcParams.update({
    "font.family": ["Helvetica Neue", "Arial", "DejaVu Sans"],        # later fonts fill in missing glyphs (arrows)
    "font.size": 10, "text.color": INK, "axes.labelcolor": INK2,
    "axes.edgecolor": AXIS, "axes.linewidth": 0.8, "xtick.color": MUTED, "ytick.color": MUTED,
    "xtick.labelcolor": INK2, "ytick.labelcolor": INK2,
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
    "axes.spines.top": False, "axes.spines.right": False,
})


def jsround(v):
    """Math.round, so a rounded number here is the one the page prints (Python's round(12.5) is 12)."""
    return math.floor(v + 0.5)


def ci95(b):
    return 1.96 * math.sqrt(b["rate"] * (1 - b["rate"]) / b["n"])


def shown(b):
    return b is not None and b["rate"] is not None and b["n"] >= MIN_N


def gap_ok(s):
    return s["drop"] is not None and s["any"]["n"] >= MIN_ANY


pct = lambda v: f"{v:.0%}"
f1 = lambda v: f"{v:.1f}".replace("-", "−")
lost = lambda v: f"−{v:.1f}" if v >= 0 else f"+{-v:.1f}"          # points lost, written as a change
pct_fmt = FuncFormatter(lambda v, _: f"{v:.0%}")
pts_fmt = FuncFormatter(lambda v, _: f"{v:.0f}".replace("-", "−"))


def frame(ax, axis="y"):
    ax.spines["left"].set_visible(False)
    ax.tick_params(length=0)
    getattr(ax, f"{axis}axis").grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)


def titles(fig, title, subtitle, note=SOURCE):
    fig.text(0.06, 0.95, title, fontsize=15, fontweight="bold", color=INK, va="top")
    fig.text(0.06, 0.885, textwrap.fill(subtitle, 112), fontsize=10.5, color=INK2, va="top", linespacing=1.4)
    fig.text(0.06, 0.012, textwrap.fill(note, 175), fontsize=7.5, color=MUTED, va="bottom", linespacing=1.4)


def save(fig, name):
    fig.savefig(f"{OUT}/{name}.png", dpi=200)
    plt.close(fig)


def whisker(ax, x, lo, hi, color, horizontal=False, alpha=0.45, lw=3):
    xs, ys = ([lo, hi], [x, x]) if horizontal else ([x, x], [lo, hi])
    ax.plot(xs, ys, color=color, linewidth=lw, alpha=alpha, solid_capstyle="round", zorder=2)


# ---------------------------------------------------------------- survival by rivals (Plazas 1 and 3)
def rate_axes(fig):
    ax = fig.add_axes([0.09, 0.19, 0.64, 0.53])
    frame(ax)
    ax.set_xticks(range(len(LABELS)), LABELS)
    ax.set_xlim(-0.35, len(LABELS) - 0.65); ax.set_ylim(0.4, 0.9); ax.yaxis.set_major_formatter(pct_fmt)
    ax.set_xlabel("Same-cuisine rivals within 200 m", labelpad=8)
    ax.set_ylabel("Share still open in 2022")
    return ax


def series(ax, bins, color, faded=False):
    """Like the page's drawSeries: 95% interval ticks, a line, ringed dots. Faded = dashed line only."""
    ys = [b["rate"] if shown(b) else float("nan") for b in bins]
    xs = range(len(bins))
    if faded:
        ax.plot(xs, ys, color=color, linewidth=2, linestyle=(0, (5, 5)), alpha=0.45, zorder=2)
        return
    for i, b in enumerate(bins):
        if shown(b):
            whisker(ax, i, b["rate"] - ci95(b), b["rate"] + ci95(b), color)
    ax.plot(xs, ys, color=color, linewidth=2.5, zorder=3)
    ax.scatter(xs, ys, s=60, color=color, edgecolors=SURFACE, linewidths=2, zorder=4)


def end_label(ax, text, v, color, faded=False):
    x = len(LABELS) - 1 + 0.16
    ax.plot([x, x + 0.14], [v, v], color=color, linewidth=3, solid_capstyle="round", clip_on=False,
            linestyle=(0, (1.2, 1.2)) if faded else "-", alpha=0.6 if faded else 1)
    ax.text(x + 0.2, v, text, va="center", fontsize=10, fontweight="bold", color=INK, clip_on=False)


# 1. Plaza 1: the raw count
nv = A200["naive"]
fig = plt.figure(figsize=(9, 5.8))
ax = rate_axes(fig)
series(ax, nv["bins"], ORANGE)
y0, y1, bx = nv["none"]["rate"], nv["any"]["rate"], len(LABELS) - 1 + 0.32      # bracket: none vs. any rival
ax.plot([0, len(LABELS) - 1], [y0, y0], color=MUTED, linewidth=1, linestyle=(0, (3, 4)), zorder=1)
ax.text(0.15, y0 + 0.01, f"{pct(y0)} with no rival", fontsize=9.5, color=INK2, va="bottom")
ax.plot([bx - 0.08, bx, bx, bx - 0.08], [y0, y0, y1, y1], color=ORANGE, linewidth=1.8, clip_on=False)
ax.text(bx + 0.1, (y0 + y1) / 2 + 0.006, f"−{jsround(nv['drop']['d'])} points", fontsize=14, fontweight="bold",
        va="bottom", clip_on=False)
ax.text(bx + 0.1, (y0 + y1) / 2 - 0.004, f"any rival: {pct(y1)}", fontsize=9.5, color=INK2, va="top", clip_on=False)
titles(fig, "Counting every listing, a rival nearby looks costly",
       f"Independent restaurants open on Jan 1, {YEAR}, by how many same-cuisine restaurants were ever listed within "
       f"200 m. Those with any rival were still open {jsround(nv['drop']['d'])} points less often "
       f"({pct(y0)} vs. {pct(y1)}). On the page, the reader draws this line before seeing it.",
       SOURCE + " " + COHORT)
save(fig, "1_raw_count")

# 2. Plaza 3: the same restaurants with the ghosts removed
mt = A200["matched"]
fig = plt.figure(figsize=(9, 5.8))
ax = rate_axes(fig)
series(ax, nv["bins"], ORANGE, faded=True)
series(ax, mt["bins"], BLUE)
last = lambda s: [b["rate"] for b in s["bins"] if shown(b)][-1]
end_label(ax, "Every listing", last(nv), ORANGE, faded=True)
end_label(ax, f"Open in {YEAR}", last(mt), BLUE)
ax.text(0.98, 0.13, f"Gap with any rival nearby\n{jsround(nv['drop']['d'])} points → {f1(mt['drop']['d'])} points",
        transform=ax.transAxes, ha="right", va="bottom", fontsize=13, fontweight="bold", color=INK, linespacing=1.35)
ax.text(0.98, 0.115, f"95% interval {f1(mt['drop']['lo'])} to {f1(mt['drop']['hi'])}", transform=ax.transAxes,
        ha="right", va="top", fontsize=9.5, color=INK2)
titles(fig, "Remove the ghosts and most of the gap goes away",
       f"The same {rivals['n']:,} restaurants, counting only same-cuisine rivals that were open on Jan 1, {YEAR}. "
       f"{jsround(A200['ghostShare'] * 100)}% of the \"rivals\" in the raw count (dashed) were ghosts: restaurants that had "
       f"already closed or hadn't opened yet.",
       SOURCE + " " + COHORT)
save(fig, "2_ghosts_removed")

# 3. Plaza 3 side chart: the gap at six distances
RADII = rivals["radii"]
dist = lambda R: f"{R / 1000:g} km" if R >= 1000 else f"{R} m"
fig = plt.figure(figsize=(9, 5.8))
ax = fig.add_axes([0.09, 0.19, 0.68, 0.53])
frame(ax)
ax.axhline(0, color=AXIS, linewidth=1.5, zorder=1)
for key, color, name in [("naive", ORANGE, "Every listing"), ("matched", BLUE, f"Open in {YEAR}")]:
    pts = [(i, rivals["all"][str(R)][key]) for i, R in enumerate(RADII)]
    pts = [(i, s["drop"]) for i, s in pts if gap_ok(s)]          # a gap needs >= MIN_ANY restaurants with a rival
    for i, d in pts:
        whisker(ax, i, d["lo"], d["hi"], color)
    ax.plot([i for i, _ in pts], [d["d"] for _, d in pts], color=color, linewidth=2, alpha=0.55, zorder=2)
    ax.scatter([i for i, _ in pts], [d["d"] for _, d in pts], s=[90 if RADII[i] == 200 else 50 for i, _ in pts],
               color=color, edgecolors=SURFACE, linewidths=2, zorder=3)
    i200 = RADII.index(200)
    d200 = dict(pts).get(i200)
    if d200:
        ax.text(i200, d200["hi"] + 0.7, lost(d200["d"]), ha="center", va="bottom", fontsize=11, fontweight="bold",
                color=INK, zorder=5)
    li, ld = pts[-1]
    ax.plot([li + 0.18, li + 0.32], [ld["d"]] * 2, color=color, linewidth=3, solid_capstyle="round", clip_on=False)
    ax.text(li + 0.38, ld["d"], name, va="center", fontsize=10, fontweight="bold", color=INK, clip_on=False)
ax.set_xticks(range(len(RADII)), [dist(R) for R in RADII])
for t, R in zip(ax.get_xticklabels(), RADII):
    t.set_fontweight("bold" if R == 200 else "normal")
ax.set_xlim(-0.4, len(RADII) - 0.6); ax.set_ylim(-2, 27); ax.yaxis.set_major_formatter(pts_fmt)
ax.set_xlabel("How far counts as nearby", labelpad=8)
ax.set_ylabel("Survival lost with any rival (points)")
m50, m16 = rivals["all"]["50"]["matched"]["drop"], rivals["all"]["1600"]["matched"]["drop"]
titles(fig, "Closer rivals look worse, but the ghosts inflate every distance",
       f"Points of survival lost by restaurants with any same-cuisine rival nearby vs. none. Counting only rivals open on "
       f"Jan 1, {YEAR}, the gap is {f1(m50['d'])} points within 50 m, {f1(mt['drop']['d'])} within 200 m, and "
       f"{f1(m16['d'])} within 1.6 km.",
       SOURCE + " " + COHORT)
save(fig, "3_distance")

# 4. Plaza 3 "your cuisine": the 200 m gap for each cuisine the reader can pick
rows = [("All cuisines", A200)] + [(c, v["200"]) for c, v in rivals["cuisines"].items()]
head, rest = rows[0], rows[1:]
rest.sort(key=lambda r: (not gap_ok(r[1]["matched"]), -(r[1]["matched"]["drop"] or {"d": 0})["d"]))
rows = [head] + rest
fig = plt.figure(figsize=(9, 6.4))
ax = fig.add_axes([0.17, 0.17, 0.74, 0.555])
frame(ax, axis="x")
ax.axvline(0, color=AXIS, linewidth=1.5, zorder=1)
for y, (name, s) in enumerate(rows):
    for key, color, dy in [("naive", ORANGE, -0.15), ("matched", BLUE, 0.15)]:
        if not gap_ok(s[key]):
            ax.text(0.8, y + dy, f"Too few had an open rival nearby to measure ({s[key]['any']['n']})",
                    va="center", fontsize=9, color=MUTED)
            continue
        d = s[key]["drop"]
        whisker(ax, y + dy, d["lo"], d["hi"], color, horizontal=True, lw=2.5)
        ax.scatter([d["d"]], [y + dy], s=55, color=color, edgecolors=SURFACE, linewidths=2, zorder=3)
        if key == "matched":
            ax.text(d["hi"] + 0.8, y + dy, lost(d["d"]), va="center", fontsize=9.5, fontweight="bold", color=INK)
ax.set_yticks(range(len(rows)), [n for n, _ in rows], color=INK)
ax.get_yticklabels()[0].set_fontweight("bold")
ax.set_ylim(len(rows) - 0.4, -0.6)
ax.set_xlim(-12, 42); ax.xaxis.set_major_formatter(pts_fmt)
ax.set_xlabel("Survival lost with any same-cuisine rival within 200 m (points)", labelpad=6)
fig.legend(handles=[Patch(color=ORANGE, label="Every listing nearby (ghosts included)"),
                    Patch(color=BLUE, label=f"Only rivals open on Jan 1, {YEAR}")],
           loc="upper left", bbox_to_anchor=(0.055, 0.795), ncol=2, frameon=False, fontsize=9.5,
           handlelength=1.2, handletextpad=0.5, columnspacing=1.6)
titles(fig, "Every cuisine looks less crowded once the ghosts are gone",
       "The 200 m gap for each cuisine the reader can pick at the start of the walk. One cuisine means fewer restaurants "
       "and wider intervals, so small differences between cuisines don't mean much.",
       SOURCE + " " + COHORT)
save(fig, "4_cuisines")

# 5. Plaza 4 finale: survival by failures already at the address
R0, R1, R2 = lease["rates"]
y_from, y_to = lease["years"]
fig = plt.figure(figsize=(9, 5.8))
ax = fig.add_axes([0.10, 0.16, 0.84, 0.57])
frame(ax)
names = ["Fresh address", "1 failed before", "2+ failed before"]
for i, r in enumerate(lease["rates"]):
    ax.bar(i, r["rate"], width=0.55, color=BLUE, zorder=2)
    whisker(ax, i, r["rate"] - ci95(r), r["rate"] + ci95(r), INK, alpha=0.7, lw=2)
    ax.text(i - 0.245, r["rate"] - 0.025, pct(r["rate"]), ha="left", va="top", fontsize=13, fontweight="bold",
            color="#ffffff", zorder=4)
ax.set_xticks(range(3), [f"{n}\n{r['n']:,} restaurants" for n, r in zip(names, lease["rates"])])
ax.set_ylim(0, 0.9); ax.yaxis.set_major_formatter(pct_fmt)
ax.set_ylabel("Share still open in 2022")
titles(fig, "Each restaurant that failed at an address lowers the odds for the next",
       f"The {lease['n']:,} independent restaurants that opened {y_from}–{y_to}, by how many restaurants had already "
       f"failed at the same address: {pct(R0['rate'])} → {pct(R1['rate'])} → {pct(R2['rate'])}. One failure is a "
       f"gap of about {jsround(R1['drop']['d'])} points, bigger than a real rival nearby (about "
       f"{jsround(mt['drop']['d'])}).",
       SOURCE + " Food halls, malls and other addresses where restaurants overlapped are left out.")
save(fig, "5_failed_before")

# 6. One real storefront from the lease game: the one with the most failures before it
#    (ties: the newcomer is still open, so both colors show; then by address)
q = sorted(lease["rounds"], key=lambda r: (-len(r["past"]), -r["open"], r["addr"]))[0]
tenants = [dict(p, open=0, new=False) for p in q["past"]] + [dict(name=q["name"], first=q["first"], last=q["last"],
                                                                   open=q["open"], new=True)]
fig = plt.figure(figsize=(9, 5.2))
ax = fig.add_axes([0.30, 0.16, 0.62, 0.56])
frame(ax, axis="x")
for i, t in enumerate(tenants):
    ax.barh(i, max(0.08, t["last"] - t["first"]), left=t["first"], height=0.55, color=BLUE if t["open"] else ORANGE,
            zorder=2)
    if t["new"]:
        ax.text(t["last"] + 0.15, i, "still open in 2022" if t["open"] else "closed", va="center", fontsize=9.5,
                color=INK2)
ax.set_yticks(range(len(tenants)), [t["name"] for t in tenants])
for lab, t in zip(ax.get_yticklabels(), tenants):
    lab.set_color(INK if t["new"] else INK2); lab.set_fontweight("bold" if t["new"] else "normal")
ax.invert_yaxis()
lo_y, hi_y = math.floor(min(t["first"] for t in tenants)), math.ceil(max(t["last"] for t in tenants)) + 1
ax.set_xlim(lo_y - 0.3, hi_y + 0.3)
ax.set_xticks(range(lo_y, hi_y + 1, 1 if hi_y - lo_y <= 10 else 2))
ax.set_xlabel("First to last Yelp review", labelpad=6)
ax.legend(handles=[Patch(color=ORANGE, label="Closed")] + ([Patch(color=BLUE, label="Still open")] if q["open"] else []),
          loc="lower left",
          bbox_to_anchor=(-0.02, 1.0), ncol=2, frameon=False, fontsize=9.5, handlelength=1.2)
k = len(q["past"])
titles(fig, f"{q['addr']}, {q['city']}, {q['state']}",
       f"{k} restaurant{'s' if k > 1 else ''} failed at this address before {q['name']} moved in. It's one of the real "
       f"storefronts in the page's lease game, where each listing shows the restaurants that already failed there.",
       SOURCE.replace(" Whiskers are 95% intervals.", ""))
save(fig, "6_storefront")

# 7. End plaza: both findings in points of survival lost
R1d, R2d = R1["drop"], R2["drop"]
groups = [("A same-cuisine rival within 200 m (vs. none)",
           [("Every listing (ghosts included)", nv["drop"], ORANGE), (f"Only rivals open in {YEAR}", mt["drop"], BLUE)]),
          ("Restaurants that already failed at your address (vs. a fresh one)",
           [("1 failed there before", R1d, STORE), ("2 or more failed there before", R2d, STORE)])]
fig = plt.figure(figsize=(9, 5.4))
ax = fig.add_axes([0.33, 0.18, 0.58, 0.52])
frame(ax, axis="x")
ax.axvline(0, color=AXIS, linewidth=1.5, zorder=1)
heads, ticks, labels, y = [], [], [], 0
for g, items in groups:
    heads.append((y - 0.1, g.upper())); y += 0.8
    for name, d, color in items:
        ax.barh(y, d["d"], height=0.5, color=color, zorder=2)
        ax.plot([d["lo"], d["hi"]], [y, y], color=INK, linewidth=1.6, zorder=3)
        ax.plot([d["lo"]] * 2, [y - 0.15, y + 0.15], color=INK, linewidth=1.6, zorder=3)
        ax.plot([d["hi"]] * 2, [y - 0.15, y + 0.15], color=INK, linewidth=1.6, zorder=3)
        ax.text(max(d["d"], d["hi"]) + 0.6, y, f"−{jsround(d['d'])} pts", va="center", fontsize=10.5,
                fontweight="bold", color=INK)
        ticks.append(y); labels.append(name); y += 0.75
    y += 0.35
tf = blended_transform_factory(fig.transFigure, ax.transData)
for hy, text in heads:
    ax.text(0.06, hy, text, transform=tf, fontsize=8.5, fontweight="bold", color=MUTED, va="center", zorder=5,
            bbox=dict(boxstyle="square,pad=0.25", fc=SURFACE, ec="none"))             # sits over the zero line
ax.set_yticks(ticks, labels, color=INK2)
ax.set_ylim(y - 0.5, -0.5)
vals = [v for _, items in groups for _, d, _ in items for v in (d["lo"], d["hi"])]
ax.set_xlim(min(-2, min(vals)), max(25, max(vals)) + 3); ax.xaxis.set_major_formatter(pts_fmt)
ax.set_xlabel("Points of survival lost", labelpad=6)
titles(fig, "A failed restaurant at the address matters more than a rival nearby",
       f"A real rival nearby goes with about {jsround(mt['drop']['d'])} points lower survival. A restaurant that already "
       f"failed at the address: about {jsround(R1d['d'])}. Correlations, not causes.",
       SOURCE + f" The rival numbers use restaurants open on Jan 1, {YEAR}; the storefront numbers use restaurants that "
       f"opened {y_from}–{y_to}, so compare their sizes roughly.")
save(fig, "7_takeaway")

print(f"wrote 7 figures to {OUT}")
print(f"200 m gap: every listing {nv['drop']['d']}, open rivals {mt['drop']['d']} | ghosts {A200['ghostShare']}")
print(f"failed before: {[(r['label'], r['rate'], r['n']) for r in lease['rates']]}")
print(f"storefront: {q['addr']}, {q['city']} ({len(q['past'])} failed before {q['name']})")
