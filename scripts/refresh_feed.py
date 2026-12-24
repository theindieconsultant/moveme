"""Build data/monie-feed.json for the Monie chat.

Merges the static facts in data/monie-base.json with live pulls (weekly):
  - Indeed Hiring Lab Job Postings Index by state (CC BY 4.0)
  - CDC/NCHS marriage and divorce rates by state (latest year in the PDFs)
  - Census Business Formation Statistics, business applications by state
  - BEA Regional Price Parities by state (all items, U.S. = 100), read through FRED's public CSVs
  - Zillow Observed Rent Index (ZORI), typical rent in the 100 largest metros (credit: Zillow Research)
  - Census ACS table B12002 (sex by marital status by age): who's single at each age, by state and in the 100 largest metros
and a watcher over the article sources (WalletHub, SmartAsset, The Knot ...)
that flags when a page publishes a new edition, so a person can update the Sheet.

Run locally or from the GitHub Action (.github/workflows/refresh-monie.yml).
"""
import csv
import hashlib
import io
import json
import re
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEED = "https://raw.githubusercontent.com/hiring-lab/job_postings_tracker/master/US/state_job_postings_us.csv"
NAMES = {
    "al": "Alabama", "ak": "Alaska", "az": "Arizona", "ar": "Arkansas", "ca": "California", "co": "Colorado",
    "ct": "Connecticut", "de": "Delaware", "dc": "District of Columbia", "fl": "Florida", "ga": "Georgia",
    "hi": "Hawaii", "id": "Idaho", "il": "Illinois", "in": "Indiana", "ia": "Iowa", "ks": "Kansas",
    "ky": "Kentucky", "la": "Louisiana", "me": "Maine", "md": "Maryland", "ma": "Massachusetts",
    "mi": "Michigan", "mn": "Minnesota", "ms": "Mississippi", "mo": "Missouri", "mt": "Montana",
    "ne": "Nebraska", "nv": "Nevada", "nh": "New Hampshire", "nj": "New Jersey", "nm": "New Mexico",
    "ny": "New York", "nc": "North Carolina", "nd": "North Dakota", "oh": "Ohio", "ok": "Oklahoma",
    "or": "Oregon", "pa": "Pennsylvania", "ri": "Rhode Island", "sc": "South Carolina", "sd": "South Dakota",
    "tn": "Tennessee", "tx": "Texas", "ut": "Utah", "vt": "Vermont", "va": "Virginia", "wa": "Washington",
    "wv": "West Virginia", "wi": "Wisconsin", "wy": "Wyoming",
}


def indeed_live():
    with urllib.request.urlopen(INDEED, timeout=60) as r:
        rows = list(csv.DictReader(io.TextIOWrapper(r, encoding="utf-8")))
    last = max(x["date"] for x in rows)
    ago = (date.fromisoformat(last) - timedelta(days=364)).isoformat()
    cur = {x["state"]: float(x["indeed_job_postings_index"]) for x in rows if x["date"] == last}
    prev = {x["state"]: float(x["indeed_job_postings_index"]) for x in rows if x["date"] == ago}
    states = [
        {"state": NAMES.get(s, s.upper()), "code": s.upper(), "index": round(v, 1),
         "vsYearAgo": round(v - prev[s], 1) if s in prev else None}
        for s, v in sorted(cur.items(), key=lambda kv: -kv[1])
    ]
    return {
        "label": "Job postings vs. Feb 1, 2020 (100 = pre-pandemic level)",
        "asOf": last,
        "source": ["Indeed Hiring Lab Job Postings Index", "https://github.com/hiring-lab/job_postings_tracker"],
        "license": "CC BY 4.0: credit Indeed Hiring Lab",
        "states": states,
    }


UA = {"User-Agent": "Mozilla/5.0 (MoveMe data feed; +https://theindieconsultant.github.io/moveme/)"}
CDC_MARRIAGE = "https://www.cdc.gov/nchs/data/dvs/marriage-divorce/state-marriage-rates-90-95-00-{yy}.pdf"
CDC_DIVORCE = "https://www.cdc.gov/nchs/data/dvs/marriage-divorce/state-divorce-rates-90-95-00-{yy}.pdf"
BFS = "https://www.census.gov/econ/bfs/csv/bfs_monthly.csv"
WATCH = [
    ["dates", "WalletHub: Best Places for Valentine's Day 2026", "https://wallethub.com/edu/best-and-worst-cities-for-valentines-day/10056"],
    ["singles", "SmartAsset: Where Most People Are Single or Married, 2026", "https://smartasset.com/data-studies/single-married-2026"],
    ["singles", "WalletHub: Best & Worst Cities for Singles 2026", "https://wallethub.com/edu/best-worst-cities-for-singles/9015"],
    ["married", "The Knot: average wedding cost", "https://www.theknot.com/content/most-expensive-weddings-and-cheapest-weddings"],
    ["married", "Self: wedding costs by state", "https://www.self.inc/info/average-wedding-costs/"],
    ["hiring", "BLS: job openings rates by state, 2025", "https://www.bls.gov/opub/ted/2026/job-openings-rate-5-5-percent-in-georgia-5-4-percent-in-alaska-during-2025.htm"],
    ["business", "WalletHub: Best Large Cities to Start a Business 2026", "https://wallethub.com/edu/best-cities-to-start-a-business/2281"],
    ["fortune500", "Fortune: Texas leads Fortune 500 HQs, 2026", "https://fortune.com/2026/06/03/which-state-has-the-most-fortune-500-companies-texas-2026/"],
    ["business", "LendingTree: business applications study", "https://www.lendingtree.com/business/small/starting-business-study/"],
]


def get(url, timeout=60):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read(), dict(r.headers)


def cdc_rates(tmpl):
    """Return (year, {state: rate or None}) from the newest CDC state table that exists."""
    from pypdf import PdfReader
    this = date.today().year
    for y in range(this, this - 4, -1):
        try:
            raw, _ = get(tmpl.format(yy=str(y)[2:]))
        except Exception:
            continue
        text = "\n".join(pg.extract_text() or "" for pg in PdfReader(io.BytesIO(raw)).pages)
        out = {}
        for name in sorted(set(NAMES.values()), key=len, reverse=True):
            m = re.search(r"(?m)^\s*" + re.escape(name) + r"\s*\d?\s+(---|\d+(?:\.\d+)?)", text)
            if m and name not in out:
                out[name] = None if m.group(1) == "---" else float(m.group(1))
        if len(out) >= 45:
            return y, out
    raise RuntimeError("no CDC table parsed")


def cdc_live():
    my, mar = cdc_rates(CDC_MARRIAGE)
    dy, div = cdc_rates(CDC_DIVORCE)
    rows = [{"state": s, "marriageRate": mar.get(s), "divorceRate": div.get(s)} for s in sorted(mar, key=lambda k: -(mar[k] or 0))]
    return {
        "label": "Marriages and divorces per 1,000 residents (counted in the state where they happen)",
        "asOf": str(my), "divorceYear": str(dy),
        "source": ["CDC/NCHS National Vital Statistics System", "https://www.cdc.gov/nchs/nvss/marriage-divorce.htm"],
        "states": rows,
    }


def bfs_live():
    raw, _ = get(BFS, timeout=120)
    rdr = csv.DictReader(io.StringIO(raw.decode("utf-8", "replace")))
    cols = {c.lower().strip(): c for c in rdr.fieldnames}
    months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    need = ["series", "geo", "year"]
    if not all(k in cols for k in need) or not all(m in cols for m in months):
        raise RuntimeError("unexpected BFS columns: %s" % rdr.fieldnames)
    codes = {k.upper() for k in NAMES} | {"US"}
    data = {}
    for r in rdr:
        if r[cols["series"]].strip().upper() != "BA_BA":
            continue
        if "sa" in cols and r[cols["sa"]].strip().upper() not in ("A", "SA", "Y", "1", "TRUE"):
            continue
        if "naics_sector" in cols and r[cols["naics_sector"]].strip().upper() not in ("TOTAL", ""):
            continue
        geo = r[cols["geo"]].strip().upper()
        if geo not in codes:
            continue
        for i, m in enumerate(months):
            v = r[cols[m]].strip().replace(",", "")
            if v and re.fullmatch(r"\d+(\.\d+)?", v):
                data[(geo, int(r[cols["year"]]), i + 1)] = float(v)
    us = sorted(k for k in data if k[0] == "US")
    if not us:
        raise RuntimeError("no BFS rows matched")
    _, y, m = us[-1]
    states = []
    for code in sorted(codes - {"US"}):
        cur, prev = data.get((code, y, m)), data.get((code, y - 1, m))
        if cur is None:
            continue
        states.append({"state": NAMES[code.lower()], "code": code, "applications": int(cur),
                       "vsYearAgoPct": round((cur / prev - 1) * 100, 1) if prev else None})
    states.sort(key=lambda d: -(d["vsYearAgoPct"] if d["vsYearAgoPct"] is not None else -999))
    return {
        "label": "New business applications, seasonally adjusted (EIN filings)",
        "asOf": "%d-%02d" % (y, m),
        "us": int(data[("US", y, m)]),
        "usVsYearAgoPct": round((data[("US", y, m)] / data[("US", y - 1, m)] - 1) * 100, 1) if ("US", y - 1, m) in data else None,
        "source": ["U.S. Census Bureau, Business Formation Statistics", "https://www.census.gov/econ/bfs/current/index.html"],
        "statesByGrowth": states,
    }


FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=%sRPPALL"
ZORI_URLS = ["https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv",
             "https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_sa_month.csv"]


def cost_live():
    """Cost of living: BEA price levels by state (U.S. = 100) and Zillow typical rent in the 100 largest metros."""
    out, errors = {}, []
    states, year = [], None
    for ab, name in NAMES.items():
        try:
            rows = list(csv.reader(io.StringIO(get(FRED_CSV % ab.upper(), 30)[0].decode("utf-8"))))
            last = [r for r in rows[1:] if len(r) > 1 and r[1] not in ("", ".")][-1]
            states.append({"code": ab.upper(), "state": name, "rpp": round(float(last[1]), 1)})
            year = max(year or last[0][:4], last[0][:4])
        except Exception as e:
            errors.append("BEA %s: %s" % (ab.upper(), str(e)[:80]))
    if len(states) >= 45:
        out.update(asOf=year, states=sorted(states, key=lambda x: x["rpp"]))
    for url in ZORI_URLS:
        try:
            rows = list(csv.DictReader(io.StringIO(get(url, 90)[0].decode("utf-8"))))
            months = [k for k in rows[0] if re.match(r"\d{4}-\d{2}-\d{2}$", k)]
            metros, month = [], None
            for row in rows:
                if row.get("RegionType") != "msa" or not row.get("SizeRank") or int(float(row["SizeRank"])) > 100:
                    continue
                val = next(((m, row[m]) for m in reversed(months) if row.get(m)), None)
                if val:
                    metros.append({"name": row["RegionName"], "rent": int(round(float(val[1]))), "sizeRank": int(float(row["SizeRank"]))})
                    month = max(month or val[0], val[0])
            if len(metros) >= 50:
                out.update(rentAsOf=month[:7], metros=sorted(metros, key=lambda x: x["rent"]))
                break
        except Exception as e:
            errors.append("Zillow %s: %s" % (url.rsplit("/", 1)[-1], str(e)[:80]))
    if errors:
        out["errors"] = errors[:8]
    if not out.get("states") and not out.get("metros"):
        raise RuntimeError("; ".join(errors[:3]) or "no cost data")
    return out


CENSUS = "https://api.census.gov/data/{y}/acs/acs1"
AGE_BANDS = [("20s", (20, 29)), ("30s", (30, 39)), ("40s", (40, 49)), ("50-64", (50, 64)), ("65+", (65, 200))]


def _age_range(txt):
    m = re.match(r"(\d+) (?:to|and) (\d+) years", txt) or re.match(r"(\d+) years and over", txt)
    if not m:
        return None
    lo = int(m.group(1))
    return lo, int(m.group(2)) if m.lastindex == 2 else 200


def singles_age_live():
    """Census ACS 1-year B12002: share of people who are single (never married, divorced or widowed) in each age band,
    single men per 100 single women, and the share of singles who are divorced. By state and the 100 largest metros."""
    errors = []
    for y in range(date.today().year - 1, date.today().year - 4, -1):
        base = CENSUS.format(y=y)
        try:
            labels = json.loads(get(base + "/groups/B12002.json", 60)[0])["variables"]
        except Exception as e:
            errors.append("%s labels: %s" % (y, str(e)[:80]))
            continue
        cols = {}   # variable -> (sex, status, band index)
        for var, meta in labels.items():
            if not re.match(r"B12002_\d+E$", var):
                continue
            parts = [x.rstrip(":") for x in meta["label"].split("!!")]
            if len(parts) < 5:
                continue
            ar = _age_range(parts[-1])
            band = next((i for i, (_, (lo, hi)) in enumerate(AGE_BANDS) if ar and ar[0] >= lo and ar[1] <= hi), None)
            if band is None:
                continue
            cols[var] = (parts[2], parts[3], band)
        if len(cols) < 50:
            errors.append("%s: only %d age columns" % (y, len(cols)))
            continue

        def table(geo):
            # the API takes at most 50 variables per call, so ask in chunks and merge by geography
            need = sorted(cols) + ["B12002_001E"]
            merged = {}
            for k in range(0, len(need), 45):
                raw = get(base + "?get=NAME," + ",".join(need[k:k + 45]) + "&for=" + geo, 120)[0]
                try:
                    rows = json.loads(raw)
                except ValueError:
                    raise RuntimeError("not JSON: " + raw[:160].decode("utf-8", "replace"))
                head = rows[0]
                for r in rows[1:]:
                    d = dict(zip(head, r))
                    merged.setdefault(d["NAME"], {}).update(d)
            out = []
            for row in merged.values():
                tot = [[0, 0] for _ in AGE_BANDS]   # [all, single] per band
                sm = [0] * len(AGE_BANDS)
                sw = [0] * len(AGE_BANDS)
                dv = [0] * len(AGE_BANDS)
                for var, (sex, status, b) in cols.items():
                    v = int(float(row.get(var) or 0))
                    tot[b][0] += v
                    if status in ("Never married", "Divorced", "Widowed"):
                        tot[b][1] += v
                        (sm if sex == "Male" else sw)[b] += v
                        if status == "Divorced":
                            dv[b] += v
                bands = [[round(100 * t[1] / t[0], 1) if t[0] else None,
                          round(100 * sm[i] / sw[i]) if sw[i] else None,
                          round(100 * dv[i] / t[1]) if t[1] else None] for i, t in enumerate(tot)]
                out.append((row, bands, int(float(row.get("B12002_001E") or 0))))
            return out

        try:
            st = table("state:*")
        except Exception as e:
            errors.append("%s states: %s" % (y, str(e)[:80]))
            continue
        abbr = {v: k.upper() for k, v in NAMES.items()}
        states = {abbr[r["NAME"]]: b for r, b, _ in st if r["NAME"] in abbr}
        if len(states) < 45:
            errors.append("%s: %d states" % (y, len(states)))
            continue
        out = {"asOf": str(y), "bands": [b for b, _ in AGE_BANDS],
               "fields": ["% single", "single men per 100 single women", "% of singles who are divorced"],
               "source": ["U.S. Census Bureau, American Community Survey 1-year, table B12002", "https://data.census.gov/table/ACSDT1Y%s.B12002" % y],
               "states": states}
        try:
            us = table("us:1")
            out["us"] = us[0][1]
        except Exception as e:
            errors.append("%s US: %s" % (y, str(e)[:80]))
        try:
            m = [x for x in table("metropolitan%20statistical%20area/micropolitan%20statistical%20area:*") if "Metro Area" in x[0]["NAME"]]
            m.sort(key=lambda x: -x[2])
            out["metros"] = [{"name": r["NAME"].replace(" Metro Area", ""), "bands": b} for r, b, _ in m[:100]]
        except Exception as e:
            errors.append("%s metros: %s" % (y, str(e)[:80]))
        if errors:
            out["errors"] = errors[:6]
        return out
    raise RuntimeError("; ".join(errors[:3]) or "no ACS data")


def page_signature(html):
    t = html.decode("utf-8", "replace")
    pick = lambda pat: (re.search(pat, t, re.I | re.S) or [None, ""])[1].strip()
    title = re.sub(r"\s+", " ", pick(r"<title[^>]*>(.*?)</title>"))
    modified = (pick(r'"dateModified"\s*:\s*"([^"]+)"') or pick(r'article:modified_time"\s+content="([^"]+)"')
                or pick(r'"datePublished"\s*:\s*"([^"]+)"'))
    return title, modified


def watch_sources(old):
    prev = {w["url"]: w for w in (old or [])}
    today = date.today().isoformat()
    out = []
    for topic, label, url in WATCH:
        p = prev.get(url, {})
        rec = {"topic": topic, "label": label, "url": url, "checked": today,
               "title": p.get("title"), "modified": p.get("modified"), "sig": p.get("sig"),
               "lastChanged": p.get("lastChanged"), "needsReview": p.get("needsReview", False), "status": None}
        try:
            html, _ = get(url, timeout=45)
            title, modified = page_signature(html)
            sig = hashlib.sha256((title + "|" + modified).encode()).hexdigest()[:16]
            rec["status"] = "ok"
            if p.get("sig") and p["sig"] != sig:
                rec["lastChanged"], rec["needsReview"] = today, True
            rec.update(title=title, modified=modified, sig=sig)
        except Exception as e:
            rec["status"] = "unreachable: %s" % type(e).__name__
        out.append(rec)
    return out


def fmt_list(items):
    return ", ".join(items[:-1]) + " and " + items[-1] if len(items) > 1 else "".join(items)


def says_now(feed):
    """Turn live blocks into ready-to-say lines for the chat (saysNow), keeping the static 'says' as backup."""
    t = feed["topics"]
    h = t["hiring"].get("live")
    if h and h.get("states"):
        top = ["%s (%s)" % (x["state"], x["index"]) for x in h["states"][:3]]
        low = ["%s (%s)" % (x["state"], x["index"]) for x in h["states"][-3:]]
        t["hiring"]["saysNow"] = ("Right now job postings are furthest above their pre-pandemic level in %s, where 100 = Feb 2020. "
                                  "They're weakest in %s. (Indeed Hiring Lab, week of %s.)" % (fmt_list(top), fmt_list(low), h["asOf"]))
    m = t["married"].get("live")
    if m and m.get("states"):
        top = ["%s (%s)" % (x["state"], x["marriageRate"]) for x in m["states"][:5] if x["marriageRate"]]
        t["married"]["saysNow"] = (t["married"]["says"] + " Most weddings per 1,000 residents in %s: %s (CDC)." % (m["asOf"], fmt_list(top)))
        div = sorted([x for x in m["states"] if x["divorceRate"]], key=lambda x: x["divorceRate"])[:5]
        t["family"]["saysNow"] = (t["family"]["says"] + " Lowest divorce rates in %s: %s per 1,000 residents (CDC)."
                                  % (m["divorceYear"], fmt_list(["%s (%s)" % (x["state"], x["divorceRate"]) for x in div])))
    b = t["business"].get("live")
    if b and b.get("statesByGrowth"):
        fast = ["%s (+%s%%)" % (x["state"], x["vsYearAgoPct"]) for x in b["statesByGrowth"][:3] if x["vsYearAgoPct"] is not None]
        yo = b.get("usVsYearAgoPct")
        t["business"]["saysNow"] = (t["business"]["says"] + " Latest month (%s): %s U.S. business applications%s. Fastest growth vs. a year ago: %s (Census)."
                                    % (b["asOf"], format(b["us"], ","), "" if yo is None else " (%+.1f%% vs. a year ago)" % yo, fmt_list(fast)))
    c = t.get("cost", {}).get("live")
    if c and c.get("states"):
        lo = ["%s (%s)" % (x["state"], x["rpp"]) for x in c["states"][:3]]
        hi = ["%s (%s)" % (x["state"], x["rpp"]) for x in c["states"][-3:][::-1]]
        line = "Prices compared with the U.S. average (100): lowest in %s; highest in %s (BEA, %s)." % (fmt_list(lo), fmt_list(hi), c["asOf"])
        if c.get("metros"):
            a, z = c["metros"][0], c["metros"][-1]
            line += " Among the 100 largest metros, typical rent runs from $%s a month in %s to $%s in %s (Zillow, %s)." % (
                format(a["rent"], ","), a["name"], format(z["rent"], ","), z["name"], datetime.strptime(c["rentAsOf"], "%Y-%m").strftime("%b %Y"))
        t["cost"]["saysNow"] = line
    a = t.get("singles", {}).get("live")
    if a and a.get("states"):
        full = {k.lower(): v for k, v in NAMES.items()}
        def top3(band, field):
            rows = [(full.get(code.lower(), code), b[band][field]) for code, b in a["states"].items() if b[band][field] is not None]
            return sorted(rows, key=lambda x: -x[1])[:3]
        hi30 = top3(1, 0)
        t["singles"]["saysNow"] = t["singles"]["says"] + " By age: people in their 30s are most often single in %s (Census, %s)." % (
            fmt_list(["%s (%s%%)" % (n, v) for n, v in hi30]), a["asOf"])
        if "startover" in t:
            dv40 = top3(2, 2)
            t["startover"]["saysNow"] = t["startover"]["says"] + " You'd have company here: among singles in their 40s, the share who are divorced is highest in %s (Census, %s)." % (
                fmt_list(["%s (%s%%)" % (n, v) for n, v in dv40]), a["asOf"])
    for k, v in t.items():
        v.setdefault("saysNow", v.get("says"))


def main():
    feed = json.loads((ROOT / "data" / "monie-base.json").read_text())
    try:
        feed["topics"]["hiring"]["live"] = indeed_live()
    except Exception as e:  # keep the last good live block if a pull fails
        old = ROOT / "data" / "monie-feed.json"
        if old.exists():
            feed["topics"]["hiring"]["live"] = json.loads(old.read_text())["topics"]["hiring"].get("live")
        print("Indeed pull failed:", e)
    old_feed = {}
    old = ROOT / "data" / "monie-feed.json"
    if old.exists():
        old_feed = json.loads(old.read_text())
    for topic, key, fn in [("married", "live", cdc_live), ("business", "live", bfs_live), ("cost", "live", cost_live), ("singles", "live", singles_age_live)]:
        try:
            feed["topics"][topic][key] = fn()
        except Exception as e:
            feed["topics"][topic][key] = old_feed.get("topics", {}).get(topic, {}).get(key)
            print(topic, "pull failed:", e)
    feed["topics"]["family"]["live"] = {"see": "married.live (divorce rates)"}
    feed["sourceWatch"] = watch_sources(old_feed.get("sourceWatch"))
    flagged = [w for w in feed["sourceWatch"] if w["needsReview"] and w["lastChanged"] == date.today().isoformat()]
    if flagged:
        (ROOT / "changed_sources.md").write_text(
            "These Monie sources published something new this week. Update the matching Monie tab in the Sheet, "
            "then set `needsReview` to false in data/monie-feed.json.\n\n"
            + "\n".join("- **%s** (%s): [%s](%s)" % (w["topic"], w["title"] or "", w["label"], w["url"]) for w in flagged) + "\n")
    says_now(feed)
    feed["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    (ROOT / "data" / "monie-feed.json").write_text(json.dumps(feed, ensure_ascii=False, indent=1) + "\n")
    print("wrote data/monie-feed.json")


if __name__ == "__main__":
    main()
