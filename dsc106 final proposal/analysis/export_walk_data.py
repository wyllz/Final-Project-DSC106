"""Export the data for the walking-path page (prototype/) as one small JSON file.

Usage (from "dsc106 final proposal/"):
  python3 analysis/export_walk_data.py data/restaurants.csv ../prototype/data

Writes walk.json:
  rivals   survival by same-cuisine rivals (0, 1, 2, 3+) at six distances, for ONE group of restaurants:
           independents that were operating on Jan 1, 2016. Each distance has two counts:
             naive    every same-cuisine restaurant ever listed nearby (ghosts included)
             matched  only those that were also operating on Jan 1, 2016
           Both counts describe the same restaurants, so the two lines can be compared directly.
           "all" = every cuisine; "cuisines" = the eight the reader can pick.
  lease    survival by how many restaurants had already failed at the address (opened 2012-2017),
           plus real storefronts for the lease game, sampled per cuisine.
Every survival difference comes with a 95% interval (normal approximation for a difference of proportions).
"""
import sys, json, math
import pandas as pd

CSV, OUT = sys.argv[1], sys.argv[2]
YEAR = 2016
RADII = [50, 100, 200, 400, 800, 1600]
PICKABLE = ["Pizza", "Mexican", "Italian", "Japanese", "Chinese", "Burgers", "Seafood", "Thai"]

r = pd.read_csv(CSV, parse_dates=["first_review", "last_review"])
ind = r[(~r.chain) & r.cuisine.notna()]
cohort = ind[ind[f"rivals_200_{YEAR}"] >= 0]          # operating on Jan 1 2016 (same rows at every radius)


def rate(s):
    return {"rate": round(float(s.mean()), 4) if len(s) else None, "n": int(len(s))}


def diff(a, b):
    """Survival of a minus survival of b, in percentage points, with a 95% interval."""
    if len(a) < 2 or len(b) < 2:
        return None
    p, q = a.mean(), b.mean()
    d, se = p - q, math.sqrt(p * (1 - p) / len(a) + q * (1 - q) / len(b))
    return {"d": round(100 * d, 1), "lo": round(100 * (d - 1.96 * se), 1), "hi": round(100 * (d + 1.96 * se), 1)}


def summarize(df, col):
    k = df[col].clip(upper=3)
    none, anyr = df.is_open[df[col] == 0], df.is_open[df[col] >= 1]
    return {"bins": [rate(df.is_open[k == i]) for i in range(4)], "none": rate(none), "any": rate(anyr),
            "drop": diff(none, anyr)}


def scope(df):
    out = {}
    for R in RADII:
        raw, live = f"rivals_{R}", f"rivals_{R}_{YEAR}"
        tot, open_ = int(df[raw].sum()), int(df[live].sum())
        out[str(R)] = {
            "naive": summarize(df, raw), "matched": summarize(df, live),
            "ghostShare": round((tot - open_) / tot, 3) if tot else None,         # share of counted rivals that were ghosts
            "onlyGhosts": rate(df.is_open[(df[raw] > 0) & (df[live] == 0)]),    # restaurants whose only "rivals" were ghosts
        }
    return out


rivals = {"year": YEAR, "n": int(len(cohort)), "bins": ["0", "1", "2", "3+"], "radii": RADII,
          "all": scope(cohort), "cuisines": {c: scope(cohort[cohort.cuisine == c]) for c in PICKABLE}}

# ---------- storefront history ----------
indall = r[~r.chain]
pool = indall[(indall.first_review >= "2012-01-01") & (indall.first_review <= "2017-12-31")
              & ~indall.multi_tenant_site & indall.site.notna()].copy()
pool["bucket"] = pool.prior_failed.clip(upper=2)
fresh = pool.is_open[pool.bucket == 0]
rates = []
for b, label in enumerate(["0", "1", "2+"]):
    s = pool.is_open[pool.bucket == b]
    rates.append({"label": label, **rate(s), "drop": diff(fresh, s) if b else None})


def year(t):
    return round(t.year + (t.dayofyear - 1) / 365.25, 2)


by_site = {s: g.sort_values("first_review") for s, g in r[r.site.isin(pool.site)].groupby("site")}
rounds, seen = [], set()


def add(rows):
    for row in rows.itertuples():
        if (row.site, row.name) in seen:
            continue
        seen.add((row.site, row.name))
        hist = by_site[row.site]
        before = hist[hist.last_review < row.first_review]          # tenants that had already closed
        if (before.name == row.name).any():                         # same name came back: a relisting, not a new tenant
            continue
        rounds.append({
            "addr": row.address, "city": row.city, "state": row.state,
            "past": [{"name": h.name, "first": year(h.first_review), "last": year(h.last_review)} for h in before.itertuples()],
            "name": row.name, "cuisine": row.cuisine if isinstance(row.cuisine, str) else None,
            "first": year(row.first_review), "last": year(row.last_review), "open": int(row.is_open),
        })


for b in range(3):                                                    # any cuisine
    s = pool[pool.bucket == b]
    add(s.sample(min(14, len(s)), random_state=106 + b))
for c in PICKABLE:                                                    # enough of each cuisine for its own game
    for b in range(3):
        s = pool[(pool.cuisine == c) & (pool.bucket == b)]
        add(s.sample(min(7, len(s)), random_state=206 + b))

walk = {"rivals": rivals, "lease": {"n": int(len(pool)), "years": [2012, 2017], "rates": rates, "rounds": rounds}}
with open(f"{OUT}/walk.json", "w") as f:
    json.dump(walk, f, separators=(",", ":"), ensure_ascii=False)

a = rivals["all"]["200"]
print("cohort", rivals["n"], "| 200 m any-vs-none: raw", a["naive"]["drop"], "open", a["matched"]["drop"],
      "| ghosts", a["ghostShare"], "| only-ghost", a["onlyGhosts"])
print("lease", [(x["label"], x["rate"], x["n"], x["drop"]) for x in rates], "| rounds", len(rounds))
print("per cuisine rounds:", {c: [sum(1 for q in rounds if q["cuisine"] == c and min(len(q["past"]), 2) == b) for b in range(3)] for c in PICKABLE})
