#!/usr/bin/env python3
"""Quick check of judge output files: is everything there, and is it usable?

    python scripts/judge/check_run.py data/judge_runs/gemma/rq1_detailed_rep1.jsonl
    python scripts/judge/check_run.py data/judge_runs/gemma/*.jsonl

Not the analysis (that is the Statistics part). It only tells the runner whether a run is complete and sane.
"""
import argparse
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PAIRS_DIR, load_jsonl  # noqa: E402


def check(path: Path, expected: int | None) -> None:
    recs = load_jsonl(path)
    if not recs:
        print(f"{path}: empty\n")
        return
    n = len(recs)
    keys = Counter((r["pair_id"], r["order"]) for r in recs)
    dups = sum(c - 1 for c in keys.values() if c > 1)
    by_pair = defaultdict(dict)
    for r in recs:
        by_pair[r["pair_id"]][r["order"]] = r
    complete = [o for o in by_pair.values() if len(o) == 2 and all(r["valid"] for r in o.values())]
    valid = [r for r in recs if r["valid"]]
    first = recs[0]

    def share(k, total):
        return f"{k}/{total} ({100 * k / total:.0f}%)" if total else "-"

    print(f"== {path}")
    print(f"   judge {first['judge_model']}, prompt {first['prompt']}, {first['experiment']} rep{first['rep']}")
    print(f"   calls: {n}" + (f" of {expected}" if expected else "") + f", pairs: {len(by_pair)}, duplicates: {dups}")
    print(f"   valid answers: {share(len(valid), n)}")
    bad = Counter(r["raw_answer"].strip()[:40] for r in recs if not r["valid"])
    if bad:
        print("   most common invalid answers: " + ", ".join(f"{a!r} x{c}" for a, c in bad.most_common(5)))
    leaks = sum(r["thinking_leak"] for r in recs)
    if leaks:
        print(f"   WARNING thinking signs in {share(leaks, n)} calls (reasoning text, <think> tags or reasoning tokens)")
    cut = sum(r["finish_reason"] == "length" for r in recs)
    if cut:
        print(f"   answer cut off at max_tokens: {share(cut, n)}")
    print(f"   picked position A: {share(sum(r['choice'] == 'A' for r in valid), len(valid))}")
    picked = Counter(r["picked"] for r in valid)
    print("   picked: " + ", ".join(f"{k} {share(v, len(valid))}" for k, v in picked.most_common()))
    flips = sum(o["AB"]["picked"] != o["BA"]["picked"] for o in by_pair.values()
                if len(o) == 2 and all(r["valid"] for r in o.values()))
    print(f"   pairs with both orders valid: {len(complete)}; answer changes with the order: {share(flips, len(complete))}")
    tokens = [r["usage"].get("completion_tokens") for r in recs if r["usage"].get("completion_tokens") is not None]
    lat = sorted(r["latency_s"] for r in recs)
    if tokens:
        print(f"   completion tokens: max {max(tokens)}, mean {sum(tokens) / len(tokens):.1f}")
    print(f"   latency: median {lat[len(lat) // 2]:.1f}s, max {lat[-1]:.1f}s")
    models = Counter(r["returned_model"] for r in recs)
    if len(models) > 1:
        print(f"   WARNING the API reported different models: {dict(models)}")
    print()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+", type=Path)
    a = ap.parse_args()
    n_rq1 = len(load_jsonl(PAIRS_DIR / "pairs_rq1.jsonl"))
    for f in a.files:
        if f.name == "failed_calls.jsonl" or f.name.startswith("ratings"):
            continue
        expected = 2 * n_rq1 if f.name.startswith("rq1_") and f.name.endswith("_rep1.jsonl") else None
        check(f, expected)


if __name__ == "__main__":
    main()
