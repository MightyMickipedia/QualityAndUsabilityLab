#!/usr/bin/env python3
"""Build the RQ1/RQ3 pair file from the injected data.

    python scripts/judge/build_pairs.py            # writes data/judge/pairs_rq1.jsonl

One line per pair: the original summary and the version with one error, plus the article.
Removed: the example file, injections without a change, exact duplicates (expected: 377 -> 370 pairs).
The file is committed, so all three judges get exactly the same input.
Also writes data/judge/repeat_pairs.txt: 20 pair ids spread over the error types, for the repeat run.

Pair format (also used for RQ2, where both summaries have an error):
    pair_id, experiment, item_id, summary_model, title, article,
    summary_1, label_1, summary_2, label_2,     # RQ1: 1 = original, 2 = injected
    error_type, dimension, asked_severity, injection_id, annotation_sample, len_1, len_2
"""
import argparse
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PAIRS_DIR, ROOT, clean, load_jsonl, sha  # noqa: E402

SKIP_FILES = {"example_EntE_high.jsonl"}
CHATTER = re.compile(r"^\s*Hier (ist|sind)[^\n]*:\s*\n+")  # model chatter before a few summaries (item 1262)


def normalize(text: str) -> str:
    # doubled quotes ("" -> ") as in the annotation pages, so texts match what we rated
    return CHATTER.sub("", clean(text)).replace('""', '"').strip()


def articles() -> dict:
    out = {}
    for name in ["perfect_faithfulness_v2", "perfect_coverage_v2", "perfect_faithfulness", "perfect_coverage"]:
        for r in load_jsonl(ROOT / "data" / f"{name}.jsonl"):
            out.setdefault((r["item_id"], r["model"]), r)
    return out


def annotated() -> dict:
    """injection id -> annotation sample id (the 60 pairs we rated)."""
    out = {}
    for path in [ROOT / "data/annotation/sample.json", ROOT / "data/annotation/batch2/sample.json"]:
        for s in json.loads(path.read_text(encoding="utf-8"))["samples"]:
            out[s["output_id"]] = s["sample_id"]
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=PAIRS_DIR / "pairs_rq1.jsonl")
    a = ap.parse_args()

    arts, ann = articles(), annotated()
    pairs, seen, dropped = [], set(), Counter()
    for path in sorted((ROOT / "data" / "injected").glob("*.jsonl")):
        if path.name in SKIP_FILES:
            continue
        for r in load_jsonl(path):
            original, injected = normalize(r["original_summary"]), normalize(r["modified_summary"])
            if original == injected:
                dropped["no change"] += 1
                continue
            key = (r["item_id"], r["model"], r["error_type"], injected)
            if key in seen:
                dropped["duplicate"] += 1
                continue
            seen.add(key)
            art = arts[(r["item_id"], r["model"])]
            pairs.append({
                "pair_id": "p-" + sha(r["id"], 10),
                "experiment": "rq1",
                "item_id": r["item_id"], "summary_model": r["model"],
                "title": clean(art.get("title", "")), "article": clean(art["article"]),
                "summary_1": original, "label_1": "original",
                "summary_2": injected, "label_2": "injected",
                "error_type": r["error_type"], "dimension": r["dimension"], "asked_severity": r["severity"],
                "injection_id": r["id"], "injection_method": r.get("method", ""),
                "annotation_sample": ann.get(r["id"]),
                "len_1": len(original), "len_2": len(injected),
            })

    assert len({p["pair_id"] for p in pairs}) == len(pairs), "pair_id collision"
    a.out.parent.mkdir(parents=True, exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        for p in sorted(pairs, key=lambda p: p["pair_id"]):
            f.write(json.dumps(p, ensure_ascii=False) + "\n")

    if len(pairs) < 20:
        sys.exit(f"only {len(pairs)} pairs, need at least 20 for the repeat subset")
    # 20 pairs for the repeat run: spread over the error types, fixed seed.
    by_type = {}
    for p in sorted(pairs, key=lambda p: p["pair_id"]):
        by_type.setdefault(p["error_type"], []).append(p["pair_id"])
    rng = random.Random(2026)
    for ids in by_type.values():
        rng.shuffle(ids)
    repeats, k = [], 0
    while len(repeats) < 20:
        for t in sorted(by_type):
            if len(repeats) < 20 and k < len(by_type[t]):
                repeats.append(by_type[t][k])
        k += 1
    (a.out.parent / "repeat_pairs.txt").write_text("\n".join(repeats) + "\n", encoding="utf-8")

    print(f"{len(pairs)} pairs -> {a.out.relative_to(ROOT)}  (dropped: {dict(dropped)})")
    print(f"repeat subset: {len(repeats)} pairs -> {(a.out.parent / 'repeat_pairs.txt').relative_to(ROOT)}")
    print(f"articles: {len({p['item_id'] for p in pairs})}, "
          f"with our ratings: {sum(p['annotation_sample'] is not None for p in pairs)}")
    for t, n in sorted(Counter(p["error_type"] for p in pairs).items()):
        print(f"  {t:28} {n}")


if __name__ == "__main__":
    main()
