#!/usr/bin/env python3
"""Pairwise judge runner: the judge sees the article and two summaries and answers "A" or "B".

Every pair runs in both orders (AB: summary_1 shown as A, BA: summary_1 shown as B).
One line per call goes to data/judge_runs/<judge>/<experiment>_<prompt>_rep<rep>.jsonl.
Stopping is safe: run the same command again and it continues where it stopped.

    export LLM_API_KEY="..."        # your own Academic Cloud key, never commit it

    # look at one filled prompt, no API call, no key needed
    python scripts/judge/run_judge.py --judge gemma --prompt detailed --limit 1 --dry_run

    # pilot: 10 pairs (20 calls), then check the output
    python scripts/judge/run_judge.py --judge gemma --prompt detailed --limit 10 --pilot
    python scripts/judge/check_run.py data/judge_runs/gemma/pilot_detailed_rep1.jsonl

    # full runs (RQ1 + RQ3): 370 pairs x 2 orders = 740 calls per prompt
    python scripts/judge/run_judge.py --judge gemma --prompt detailed
    python scripts/judge/run_judge.py --judge gemma --prompt simple

    # repeats: the 20 pairs in data/judge/repeat_pairs.txt, second time
    python scripts/judge/run_judge.py --judge gemma --prompt detailed --subset repeats --rep 2

    # RQ2, once the Data person has built the file
    python scripts/judge/run_judge.py --judge gemma --prompt detailed --pairs data/judge/pairs_rq2.jsonl

--judge picks a preset from common.py (gemma, qwen, bienenelfe). LLM_MODEL / LLM_BASE_URL override it,
e.g. for the lab GPU.
"""
import argparse
import random
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (PAIRS_DIR, PROMPTS_DIR, PRESETS, ROOT, RUNS_DIR, DEFAULT_MIN_INTERVAL,  # noqa: E402
                    DEFAULT_PER_DAY, DEFAULT_PER_HOUR, FatalAPIError, RateLimiter, append_jsonl, chat, fill,
                    judge_config, load_jsonl, repair_tail, sha, thinking_leak)

ORDERS = ("AB", "BA")
SEED = 2026


def parse_choice(raw: str):
    """Strict: only "A" or "B" after trimming spaces and line breaks counts. Everything else is invalid."""
    s = (raw or "").strip()
    return s if s in ("A", "B") else None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--judge", required=True, help=f"preset: {', '.join(PRESETS)} (or any name, with LLM_MODEL set)")
    ap.add_argument("--prompt", required=True, help="simple, detailed, or a path to a .md template")
    ap.add_argument("--pairs", type=Path, default=PAIRS_DIR / "pairs_rq1.jsonl")
    ap.add_argument("--subset", choices=["all", "annotated", "repeats"], default="all",
                    help="annotated = our 60 rated pairs, repeats = data/judge/repeat_pairs.txt")
    ap.add_argument("--limit", type=int, help="only the first N pairs (after shuffling), e.g. for a pilot")
    ap.add_argument("--rep", type=int, default=1, help="repetition number, 2 for the repeat run")
    ap.add_argument("--pilot", action="store_true", help="write to pilot_* files instead of the real ones")
    ap.add_argument("--max_tokens", type=int, default=32)
    # Rate limits: default from the preset ("limits"), else the Academic Cloud values.
    ap.add_argument("--min_interval", type=float)
    ap.add_argument("--per_hour", type=int)
    ap.add_argument("--per_day", type=int)
    ap.add_argument("--dry_run", action="store_true", help="print the filled prompt and the request, no call")
    a = ap.parse_args()
    if a.limit is not None and a.limit < 1:
        ap.error("--limit must be at least 1")

    template_path = PROMPTS_DIR / f"{a.prompt}.md" if not a.prompt.endswith(".md") else Path(a.prompt)
    template = template_path.read_text(encoding="utf-8")
    prompt_name = template_path.stem
    pairs = load_jsonl(a.pairs)
    if not pairs:
        sys.exit(f"No pairs in {a.pairs}")
    experiment = pairs[0]["experiment"]
    if a.subset == "annotated":
        pairs = [p for p in pairs if p.get("annotation_sample")]
    elif a.subset == "repeats":
        wanted = set((PAIRS_DIR / "repeat_pairs.txt").read_text().split())
        pairs = [p for p in pairs if p["pair_id"] in wanted]
    random.Random(SEED).shuffle(pairs)
    if a.limit:
        pairs = pairs[: a.limit]

    cfg = judge_config(a.judge)
    if not cfg["model"]:
        sys.exit(f"Unknown judge '{a.judge}'. Use one of {', '.join(PRESETS)} or set LLM_MODEL.")
    if not a.dry_run and not cfg["api_key"]:
        sys.exit("Set LLM_API_KEY (your own key), or use --dry_run.")
    config_hash = sha(repr((cfg["model"], cfg["base_url"], sorted(cfg["body"].items()), sha(template),
                            sha(a.pairs.read_text(encoding="utf-8")), 0.0, a.max_tokens)))

    tag = "pilot" if a.pilot else experiment
    out = RUNS_DIR / a.judge / f"{tag}_{prompt_name}_rep{a.rep}.jsonl"
    failures = RUNS_DIR / a.judge / "failed_calls.jsonl"
    done = {}
    repair_tail(out)
    for r in load_jsonl(out):
        if r["config_hash"] != config_hash:
            sys.exit(f"{out.relative_to(ROOT)} was made with a different setup (model, prompt, pairs or "
                     f"settings changed). Move that file away or use another --rep.")
        done[(r["pair_id"], r["order"])] = r

    # Both orders of every pair, in a fixed random sequence.
    jobs = [(p, o) for p in pairs for o in ORDERS if (p["pair_id"], o) not in done]
    random.Random(SEED + a.rep).shuffle(jobs)
    print(f"{cfg['model']} | {prompt_name} | {experiment} rep{a.rep} | {len(pairs)} pairs, "
          f"{len(done)} calls done, {len(jobs)} to go -> {out.relative_to(ROOT)}")

    lim = cfg.get("limits", {})
    limiter = RateLimiter(cfg["api_key"],
                          a.min_interval or lim.get("min_interval", DEFAULT_MIN_INTERVAL),
                          a.per_hour or lim.get("per_hour", DEFAULT_PER_HOUR),
                          a.per_day or lim.get("per_day", DEFAULT_PER_DAY))
    invalid = 0
    failed_in_a_row = 0
    for i, (p, order) in enumerate(jobs, 1):
        first, second = ("1", "2") if order == "AB" else ("2", "1")
        prompt = fill(template, article=p["article"], summary_a=p["summary_" + first],
                      summary_b=p["summary_" + second])
        if a.dry_run:
            body = {"model": cfg["model"], "temperature": 0.0, "max_tokens": a.max_tokens, **cfg["body"]}
            print(f"===== {p['pair_id']} {order} =====\nrequest: {body}\n\n{prompt}\n")
            continue
        try:
            res = chat(prompt, cfg, limiter, temperature=0.0, max_tokens=a.max_tokens, failures=failures)
        except FatalAPIError as e:
            sys.exit(f"Stopped: {e}\nRun the same command again later to continue.")
        except RuntimeError as e:
            print(f"[{i}/{len(jobs)}] {p['pair_id']} {order} FAILED: {e} (will be retried on the next run)",
                  file=sys.stderr)
            failed_in_a_row += 1
            if failed_in_a_row >= 5:
                sys.exit("Stopped: 5 calls in a row failed, the service seems down. Run the same command later.")
            continue
        failed_in_a_row = 0
        choice = parse_choice(res["content"])
        labels = {"A": p["label_" + first], "B": p["label_" + second]}
        rec = {
            "experiment": experiment, "rep": a.rep, "pilot": a.pilot,
            "pair_id": p["pair_id"], "order": order,
            "a_label": labels["A"], "b_label": labels["B"],
            "judge": a.judge, "judge_model": cfg["model"], "returned_model": res["returned_model"],
            "provider": urlparse(cfg["base_url"]).netloc,
            "prompt": prompt_name, "prompt_sha": sha(template), "config_hash": config_hash,
            "temperature": 0.0, "max_tokens": a.max_tokens, "request_extra": cfg["body"],
            "raw_answer": res["content"], "reasoning": res["reasoning"][:2000],
            "choice": choice, "valid": choice is not None,
            "picked": labels.get(choice), "picked_position": choice,
            "thinking_leak": thinking_leak(res), "finish_reason": res["finish_reason"],
            "usage": res["usage"], "latency_s": res["latency_s"], "attempts": res["attempts"],
            "time": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        append_jsonl(out, rec)
        invalid += not rec["valid"]
        flag = "" if rec["valid"] else f"  INVALID: {res['content'][:60]!r}"
        flag += "  THINKING?" if rec["thinking_leak"] else ""
        print(f"[{i}/{len(jobs)}] {p['pair_id']} {order} -> {choice or '-'} ({rec['picked'] or 'invalid'}){flag}")
    if not a.dry_run:
        print(f"done. {invalid} invalid answers in this session. Check: python scripts/judge/check_run.py {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
