
import json, os, re, urllib.request, gzip, shutil
meta = json.load(open("run.json"))
acc = meta["accession"]
stub = re.match(r"(GSE\d+?)\d{3}$", acc).group(1) + "nnn"
base = "https://ftp.ncbi.nlm.nih.gov/geo/series/%s/%s" % (stub, acc)
E = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
import urllib.parse
ids = json.loads(urllib.request.urlopen(E + "esearch.fcgi?db=gds&retmode=json&term=" + urllib.parse.quote(acc + "[Accession]"), timeout=30).read())["esearchresult"]["idlist"]
info = {}
if ids:
    j = json.loads(urllib.request.urlopen(E + "esummary.fcgi?db=gds&retmode=json&id=" + ids[0], timeout=30).read())["result"]
    info = j[ids[0]]
listing = urllib.request.urlopen(base + "/suppl/", timeout=30).read().decode()
files = re.findall(r'href="([^"?][^"]*)"', listing)
files = [f for f in files if not f.startswith("/") and not f.startswith("http")]
pref = meta.get("prefix")
trios = {}
for f in files:
    m = re.match(r"(.+)_(barcodes|features|matrix)\.(tsv|mtx)\.gz$", f)
    if m:
        trios.setdefault(m.group(1), {})[m.group(2)] = f
if not trios:
    raise SystemExit("No 10x-style matrix trios in this accession. Unsupported layout for the MVP.")
chosen = pref if pref in trios else (next((t for t in sorted(trios) if pref and pref in t), None) or sorted(trios)[0])
os.makedirs("data", exist_ok=True)
got = {}
for kind in ("barcodes", "features", "matrix"):
    fn = trios[chosen][kind]
    out = os.path.join("data", fn)
    if not os.path.exists(out):
        print("downloading", fn)
        with urllib.request.urlopen(base + "/suppl/" + fn, timeout=300) as r, open(out, "wb") as w:
            shutil.copyfileobj(r, w)
    got[kind] = fn
json.dump({"accession": acc, "prefix": chosen, "files": got, "available_prefixes": sorted(trios),
           "title": info.get("title", ""), "organism": info.get("taxon", ""),
           "n_samples": info.get("n_samples", ""), "geo_url": "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=" + acc,
           "ftp_base": base + "/suppl/"}, open("fetch.json", "w"), indent=1)
print("RESULT " + json.dumps({
    "dataset_title": info.get("title", ""),
    "organism": info.get("taxon", ""),
    "sample_prefix": chosen,
    "claim_dataset": ["Dataset %s (%s), prefix %s, %s samples" % (acc, info.get("title", ""), chosen, info.get("n_samples", "")), "fetch.json"]}))
