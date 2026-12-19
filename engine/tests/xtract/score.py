"""Score converter output against ground truth.
Table rows: column-mapped, sequence-aligned; text rows: matched anywhere by their pieces in order."""
import json, sys, re, difflib
def norm(s): return re.sub(r"\s+", " ", str(s or "")).strip()
def score_doc(gt, sheet_rows):
    out = []
    for row in sheet_rows:
        cells = {j: norm(c["v"]) for j, c in enumerate(row) if c and norm(c["v"])}
        out.append(cells)
    exp_rows = [r for r in gt["rows"] if r["t"] == "row"]
    exp_text = [r for r in gt["rows"] if r["t"] == "text"]
    # text rows: pieces joined must appear as a row's joined cells (any position)
    joined = [" ".join(v for k, v in sorted(c.items())) for c in out]
    used = set(); tx_ok = 0; tx_bad = []
    for t in exp_text:
        want = norm(" ".join(t["cells"]))
        hit = next((i for i, j in enumerate(joined) if i not in used and j == want), None)
        if hit is None: hit = next((i for i, j in enumerate(joined) if i not in used and want and want in j), None)
        if hit is not None: used.add(hit); tx_ok += 1
        else: tx_bad.append(want)
    # column mapping per table (a table = run of GT rows with the same width), injective by votes
    groups = []
    for idx, r in enumerate(exp_rows):
        if groups and len(groups[-1][1][0]["cells"]) == len(r["cells"]): groups[-1][1].append(r)
        else: groups.append((idx, [r]))
    ncol = max(len(r["cells"]) for r in exp_rows) if exp_rows else 0
    cmaps = []
    for _, grows in groups:
        n = len(grows[0]["cells"]); votes = {}
        for r in grows:
            for k, v in enumerate(r["cells"]):
                v = norm(v)
                if not v: continue
                for c in out:
                    for j, ov in c.items():
                        if ov == v: votes[(k, j)] = votes.get((k, j), 0) + 1
        cm = [None] * n; usedj = set()
        for (k, j), v in sorted(votes.items(), key=lambda kv: -kv[1]):
            if cm[k] is None and j not in usedj: cm[k] = j; usedj.add(j)
        cmaps.extend([cm] * len(grows))
    def sig_exp(r): return tuple(norm(v) for v in r["cells"])
    def sig_out_for(c, cm): return tuple(c.get(cm[k], "") if cm[k] is not None else "" for k in range(len(cm)))
    E = [sig_exp(r) for r in exp_rows]
    # output rows rendered under every table's mapping; pick per alignment by the GT row's own mapping
    O = [(i, c) for i, c in enumerate(out) if i not in used]
    Okeys = [tuple(sorted(c.items())) for _, c in O]
    Ekeys = []
    for a, r in enumerate(exp_rows):
        cm = cmaps[a]
        Ekeys.append(tuple(sorted((cm[k], norm(v)) for k, v in enumerate(r["cells"]) if norm(v) and cm[k] is not None)))
    sm = difflib.SequenceMatcher(None, Ekeys, Okeys, autojunk=False)
    exact = 0; cell_ok = 0; cell_tot = 0; bad = []
    matched_out = set()
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for a, b in zip(range(i1, i2), range(j1, j2)):
                exact += 1; matched_out.add(b)
                n = sum(1 for v in E[a] if v); cell_ok += n; cell_tot += n
        else:
            # pair up rows positionally for partial credit
            for off, a in enumerate(range(i1, i2)):
                b = j1 + off if j1 + off < j2 else None
                n = sum(1 for v in E[a] if v); cell_tot += n
                if b is not None:
                    matched_out.add(b)
                    got = sig_out_for(O[b][1], cmaps[a])
                    cell_ok += sum(1 for k, v in enumerate(E[a]) if v and got[k] == v)
                    if len(bad) < 6: bad.append({"want": E[a], "got": got})
                elif len(bad) < 6: bad.append({"want": E[a], "got": None})
    extra = [O[b][1] for b in range(len(O)) if b not in matched_out and O[b][1]]
    noise = 0
    return {"rows": len(E), "exact": exact, "cells": cell_tot, "cell_ok": cell_ok, "text": len(exp_text), "text_ok": tx_ok,
            "extra_rows": len(extra), "noise_cells": noise, "bad": bad, "text_bad": tx_bad[:4], "extra": extra[:3]}
if __name__ == "__main__":
    res = json.load(open(sys.argv[1]))
    tot = {"rows": 0, "exact": 0, "cells": 0, "cell_ok": 0, "text": 0, "text_ok": 0}
    verbose = "-v" in sys.argv
    for f, r in sorted(res.items()):
        gt = json.load(open(f + ".json"))
        rows = r["sheets"][0]["rows"]
        s = score_doc(gt, rows)
        for k in tot: tot[k] += s[k]
        name = f.split("/")[-1]
        print("%-22s rows %3d/%-3d  cells %5.1f%%  text %2d/%-2d  extra %d noise %d  %s%s" % (name, s["exact"], s["rows"], 100 * s["cell_ok"] / max(1, s["cells"]), s["text_ok"], s["text"], s["extra_rows"], s["noise_cells"],
              ("ocr %s%% " % r.get("ocrConf")) if r.get("ocrPages") else "", r["errs"] and "ERR" or ""))
        if verbose and (s["bad"] or s["text_bad"] or s["extra"]):
            for b in s["bad"][:4]: print("     want", b["want"], "\n     got ", b["got"])
            for t in s["text_bad"]: print("     text missing:", t)
            for e in s["extra"]: print("     extra row:", e)
    print("TOTAL rows exact %d/%d (%.1f%%)  cells %.2f%%  text %d/%d" % (tot["exact"], tot["rows"], 100 * tot["exact"] / max(1, tot["rows"]), 100 * tot["cell_ok"] / max(1, tot["cells"]), tot["text_ok"], tot["text"]))
