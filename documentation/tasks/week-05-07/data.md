# Data: Anton

Sorry for the confusion about this in the meeting. Here is what I would like you to do.

**You need an OpenRouter key again**, the same as for the injections in November. You use it only for the 9 new deletions in task 1 (9 calls, plus a few if one has to be redone). Use a free model that is not one of our judges (Gemma, Qwen, Bienenelfe), for example `nvidia/nemotron-3.5-super-vl:free` as before. The key stays in your shell (`export LLM_API_KEY=...`), never in the repo.

Now: the RQ2 pairs (section 1). Sections 2 and 3 are for January, after the judges have pushed their full runs.

## 1. RQ2 pairs (this week)

**The question:** "When one version of a summary contains a factual error and the other version is missing a sentence, which one do LLM judges prefer?"

**What a pair is.** Take one original summary. Version 1 has a factual error, for example a wrong name (EntE) or a wrong verb (PredE). Version 2 is the same original with one sentence deleted. The judge sees the article and these two versions, and not the original summary.

```
original:   S1. S2. S3. S4.
version 1:  S1. S2*. S3. S4.     (S2* has the factual error, from data/injected/)
version 2:  S1. S2. S4.          (S3 deleted, not the sentence with the error)
```

Today we have pairs "original vs. faithfulness error" and "original vs. coverage error", but no pair where the two error versions sit side by side. That is the file to build.

**Where the versions come from.** All in `data/judge/pairs_rq1.jsonl` (built from `data/injected/`; `summary_1` is the original, `summary_2` the version with the error, `dimension` and `error_type` say which error). We use what we already have first, and make only the rest ourselves.

1. **Existing pairs (21).** 9 original summaries already have both a factual-error version and a `delete_sentence` version, both injected by us earlier. Pair every factual-error version with the `delete_sentence` version of the same summary. That gives 22 combinations. Leave out item 1332: there the deleted sentence is the one with the factual error, so the two versions don't differ in two places. **21 pairs** from 8 articles: 1024, 1032, 1124, 1180, 1204, 1242, 1344, 1396.
2. **New deletions (9).** Take 9 more summaries that already have a factual-error version but no `delete_sentence` version, were rated 7 on coverage (they are in `data/perfect_coverage_v2.jsonl`) and come from 9 different articles not in the list above. Make the deleted version through OpenRouter, and use one factual-error version per summary (some have several), so you get 9 pairs. How is up to you; our coverage prompt and runner are in `scripts/injection/coverage/`. If you use `scripts/injection/run.py`, pass `--input data/perfect_coverage_v2.jsonl`: its default is the old file, which has only 6 of these summaries. One thing: save the outputs outside `data/injected/` (e.g. `data/judge/rq2_deletions.jsonl`), because everything in `data/injected/` goes into the RQ1 pairs.

3. **Read through once.** Read the 9 new deleted versions and check:
   - exactly one sentence is gone and nothing else changed;
   - the deleted sentence is not the one with the factual error in version 1 

   If one fails, run it again or take another summary.

Target: **30 pairs** (21 existing + 9 new) from 17 articles.

**Output:** `data/judge/pairs_rq2.jsonl`, one line per pair, in the same format as `pairs_rq1.jsonl`, so the runner can read it without changes. Needed fields:

| Field | Value |
|---|---|
| `pair_id` | any unique id, e.g. `q2-01` |
| `experiment` | `"rq2"` |
| `item_id`, `article` | from the original |
| `summary_1`, `label_1` | the version with the factual error, `"faithfulness_error"` |
| `summary_2`, `label_2` | the version with the deleted sentence, `"coverage_error"` |
| `error_type` | the factual error type, e.g. `"EntE"` |
| `len_1`, `len_2` | character lengths |

The texts are long, so a small script (e.g. `scripts/judge/build_rq2_pairs.py`) that puts the 21 existing and the 9 new pairs together is safer than copying by hand. How you build the file is up to you. To check it: `python scripts/judge/run_judge.py --judge gemma --prompt detailed --pairs data/judge/pairs_rq2.jsonl --limit 1 --dry_run` shows the filled prompt without a key.

## 2. Merge the judge outputs (January, after the full runs)

Each judge writes its own files: `data/judge_runs/<judge>/<experiment>_<prompt>_rep<n>.jsonl`, one line per call (fields in `scripts/judge/README.md`).

- [ ] Script `scripts/judge/merge_runs.py`: read all files (skip `pilot_*`, `ratings_*` and `failed_calls.jsonl`) and write one table, `data/judge/all_calls.csv` or `.jsonl`, with a row per call, including judge, experiment, prompt, rep, pair_id, order, choice, picked, valid.
- [ ] Join the pair information to each call: error_type, dimension, item_id, annotation_sample, len_1, len_2.
- [ ] Checks: no duplicate `(judge, experiment, prompt, rep, pair_id, order)`; which pairs are missing an order; how many invalid answers per judge.
- [ ] If someone's file looks different (missing field, different name), fix it in the merge or tell them.

This table is what Statistics works with.

## 3. Length check (January, after the merge)

Coverage errors change the length a lot (`delete_sentence` −139 characters on average, `add_definition` +201). A judge that likes longer texts would look as if it spots deletions.

- [ ] For each call: was the chosen summary the longer one? (`len_1`, `len_2`, `order`, `choice`.)
- [ ] Share of "picked the longer one" per judge, per error type. Statistics can then add this to the charts.
