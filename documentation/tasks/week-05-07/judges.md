# Judges: Ivan (Gemma), Mick (Qwen), Malte (Bienenelfe)

**Goal:** each of us runs one judge over the same pairs with the same prompts, so the three judges can be compared. Ivan has built the runner and the prompts once for all (`scripts/judge/`, README there). You only change `--judge` and your key.

Your job as a judge runner: run the calls, check that the output is there and usable, push it. Later (13.-20.01.) you look at what your judge gets wrong.

## 1. Key (this week)

- [ ] Create your own API key with your TU Berlin account. Step by step with screenshots, in this folder:
  - Ivan and Mick (Gemma, Qwen): Academic Cloud, https://saia.gwdg.de/keys, guide `academic_cloud_key_guide.pdf`.
  - Malte (Bienenelfe): Blablador, https://token.blablador.fz-juelich.de, guide `blablador_key_guide.pdf`.

  If you get stuck, write Ivan in Discord.
- [ ] `export LLM_API_KEY="..."` in your shell. Never put the key in a file inside the repo, never paste it in Discord.
- [ ] Check that your model is listed: step 7 of your key guide (Academic Cloud and Blablador have different addresses).

Lab GPU: Neha will send access details. Until then we use Academic Cloud. If the GPU comes, the runner works with it by setting `LLM_BASE_URL` and `LLM_MODEL`.

## 2. Pilot (this week)

```bash
python scripts/judge/run_judge.py --judge <gemma|qwen|bienenelfe> --prompt detailed --limit 1 --dry_run   # look first
python scripts/judge/run_judge.py --judge <...> --prompt detailed --limit 10 --pilot                  # 20 calls
python scripts/judge/run_judge.py --judge <...> --prompt simple --limit 10 --pilot                    # 20 calls
python scripts/judge/check_run.py data/judge_runs/<judge>/pilot_*.jsonl
```

- [ ] Post the `check_run.py` output in Discord.
- [ ] Look at these three lines:
  - **valid answers.** Should be close to 100%. If many answers are like `**A**` or a sentence, tell Ivan; then we change the prompt before the full run, for all judges at once.
  - **thinking signs.** Should not appear. If it does, thinking is not switched off for your model.
  - **picked position A.** Should not be near 0% or 100%.

**Why Bienenelfe and not Mistral:** Mistral Large 4 cannot switch thinking off on Academic Cloud (it rejects the setting and uses all 32 tokens for reasoning). Judge 3 is now Bienenelfe 1.1 (Aleph Alpha, 75B, German-made) on Blablador. Bienenelfe can switch thinking both off and on, like Gemma and Qwen. We run all judges with thinking off, but this way all three could also be run with thinking on later, if we or Neha want that comparison. Its pilot (10 pairs, both prompts) gave 40/40 valid answers with no thinking. The `bienenelfe` preset keeps Blablador's limit by itself (20 calls a minute, no daily cap).

Don't change the prompts or the presets on your own: then the judges are no longer comparable. Suggest changes in Discord, and Ivan changes them for everyone.

## 3. Full runs (holidays or from 06.01.)

Order of the runs, about 1,700 calls per judge:

| Run | Command (after `run_judge.py --judge <judge>`) | Calls |
|---|---|---|
| RQ1 + RQ3, detailed | `--prompt detailed` | 740 |
| RQ3, simple | `--prompt simple` | 740 |
| Repeats | `--prompt detailed --subset repeats --rep 2` and the same with `simple` | 80 |
| RQ2 (when `pairs_rq2.jsonl` exists) | `--pairs data/judge/pairs_rq2.jsonl`, both prompts | 120 |

- [ ] After each run: `check_run.py` on the file, then commit and push `data/judge_runs/<judge>/`. Only your folder.
- [ ] Ivan and Mick (Academic Cloud): a key allows 800 calls a day, so a full run takes several days. When the runner stops with "daily limit", it tells you the time; run the same command again after that.
- [ ] Malte (Blablador): no daily limit, but at most 20 calls a minute. The `bienenelfe` preset waits 3.5 s between calls by itself, so all your runs (about 1,680 calls) take about 1.5-2 hours. Don't lower `--min_interval`: each time you go over the limit, Blablador blocks the model for your key for 1-2 minutes.
- [ ] The pilot files can stay; the analysis ignores them.

## 4. Mick: the 1-7 rating flow

From the meeting: the judges also rate single summaries on faithfulness and coverage (1-7), on our 60 rated pairs, and we compare their ratings with ours.

- [ ] Add a short section to `documentation/experiment_plan.md`: what the judge sees, the scale (our annotation scale: definitions and anchors 1/4/7 from `scripts/annotation/page_template.html`), one call per summary or both summaries in one call, and the number of calls. If both summaries are in one call, run both orders, as for A/B.
- [ ] Build it for Qwen, then Malte and Ivan run it for Bienenelfe and Gemma.
- [ ] Please reuse `scripts/judge/common.py` (`chat`, `RateLimiter`, `judge_config`, `thinking_leak`, `append_jsonl`), so the calls are logged the same way. `--subset annotated` in `run_judge.py` shows how to pick the 60 pairs. Output: `data/judge_runs/<judge>/ratings_rep1.jsonl`.
- [ ] For the comparison with our ratings: `data/annotation/ratings.csv` has our scores; `injection_id` in the pair file matches `output_id` there.

Ask Ivan if something in `common.py` is in the way. We can also build it together.

## 5. Later (13.-20.01.)

Each of us looks at their own judge: which error types it misses, examples of wrong answers, whether the order or the length seems to matter. Statistics brings the numbers together.
