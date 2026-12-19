# Judge runs

Scripts that ask an LLM judge which of two summaries is better. Plan: `documentation/experiment_plan.md`. Tasks for the holidays: `documentation/tasks/week-05-07/`.

```
scripts/judge/
  common.py        API calls, rate limits, judge presets, JSONL helpers (also for the 1-7 rating flow)
  build_pairs.py   data/injected/ -> data/judge/pairs_rq1.jsonl (370 pairs) + repeat_pairs.txt (20)
  run_judge.py     runs one judge with one prompt over a pair file, both orders
  check_run.py     is a run complete and usable?
  prompts/         simple.md, detailed.md
data/judge/        pair files (input, committed)
data/judge_runs/   one folder per judge (output, committed)
```

Only the Python standard library is needed.

## Setup (once)

1. Get your own API key, with your TU Berlin account. Which service depends on your judge:
   - **Ivan and Mick (Gemma, Qwen): Academic Cloud.** Create it at https://saia.gwdg.de/keys (login: Föderierte Anmeldung, then TU Berlin). Step by step with screenshots: `documentation/tasks/week-05-07/academic_cloud_key_guide.pdf`. Their docs: [SAIA overview](https://docs.ai.gwdg.de/en/services/saia/index.html), [chat API](https://docs.ai.gwdg.de/en/services/saia/technical/api/chat/). A free key allows 10 requests per 10 seconds, 400 per hour and 800 per day.
   - **Malte (Bienenelfe): Blablador.** Create it at https://token.blablador.fz-juelich.de (login: MyAccessID, then TU Berlin). Step by step with screenshots: `documentation/tasks/week-05-07/blablador_key_guide.pdf`. Their docs: [API access](https://sdlaml.pages.jsc.fz-juelich.de/ai/guides/blablador_api_access/), [rate limits](https://sdlaml.pages.jsc.fz-juelich.de/ai/guides/blablador_rate_limits). A key allows 20 requests a minute per model, with no daily cap. The token is shown only once, so copy it right away.

   If the website is confusing, ask Ivan.
2. Put the key in your shell, never in a file in the repo:
   ```bash
   export LLM_API_KEY="..."
   ```
3. Check that your judge model is on the list:
   ```bash
   # Academic Cloud (Ivan, Mick):
   curl -s https://chat-ai.academiccloud.de/v1/models -H "Authorization: Bearer $LLM_API_KEY" | python3 -m json.tool | grep '"id"'
   # Blablador (Malte):
   curl -s https://api.blablador.fz-juelich.de/v1/models -H "Authorization: Bearer $LLM_API_KEY" | python3 -m json.tool | grep '"id"'
   ```

## Presets

| `--judge` | Model id | Service | Who |
|---|---|---|---|
| `gemma` | `gemma-4-31b-it` | Academic Cloud | Ivan |
| `qwen` | `qwen3.8-27b` | Academic Cloud | Mick |
| `bienenelfe` | `alias-bienenelfe-1.1` (Bienenelfe 1.1) | Blablador | Malte |

All send `temperature 0`, `max_tokens 32` and `chat_template_kwargs: {"enable_thinking": false}`. Each preset also knows its service and rate limit, so `--judge` is all you set; for Blablador no extra settings are needed. `LLM_BASE_URL` and `LLM_MODEL` override the preset, only for another endpoint (e.g. the lab GPU). All three judges can switch thinking both off and on, which is why Judge 3 is Bienenelfe. The `mistral` and `apertus` presets are still in `common.py` but not used: Mistral Large 4 cannot switch thinking off on Academic Cloud, and Apertus has no thinking mode.

## Running

```bash
# 1. look at a filled prompt (no key, no call)
python scripts/judge/run_judge.py --judge qwen --prompt detailed --limit 1 --dry_run

# 2. pilot: 10 pairs = 20 calls, written to pilot_* files
python scripts/judge/run_judge.py --judge qwen --prompt detailed --limit 10 --pilot
python scripts/judge/check_run.py data/judge_runs/qwen/pilot_detailed_rep1.jsonl

# 3. full runs, 740 calls each
python scripts/judge/run_judge.py --judge qwen --prompt detailed
python scripts/judge/run_judge.py --judge qwen --prompt simple

# 4. repeats: 20 pairs again, both prompts (80 calls)
python scripts/judge/run_judge.py --judge qwen --prompt detailed --subset repeats --rep 2
python scripts/judge/run_judge.py --judge qwen --prompt simple --subset repeats --rep 2

# 5. RQ2, once data/judge/pairs_rq2.jsonl exists
python scripts/judge/run_judge.py --judge qwen --prompt detailed --pairs data/judge/pairs_rq2.jsonl
python scripts/judge/run_judge.py --judge qwen --prompt simple --pairs data/judge/pairs_rq2.jsonl
```

You can stop a run at any time (Ctrl+C, closed laptop, daily limit). Run the same command again and it continues with the calls that are missing. It refuses to continue a file if the model, prompt, pair file or settings changed in between, so one file always holds one setup.

The runner waits between calls by itself: about 1 call per 1.5 s and at most 8 in 10 s, at most 380 per hour and 790 per day for your key. It remembers your past calls (in `~/.cache/qu_judge/`, outside the repo), so starting a second run right after the first still stays under the limits. When the day is used up it stops and says when to run again. A full detailed + simple run (1,480 calls) takes two days.

On Blablador (`--judge bienenelfe`) the limit is different: 20 calls a minute per model and no daily cap. The preset sets this by itself (one call every 3.5 s, no hourly or daily stop), so all runs for one judge take about 1.5-2 hours.

## What is saved

One line per call in `data/judge_runs/<judge>/<experiment>_<prompt>_rep<n>.jsonl`, for example:

```json
{"experiment": "rq1", "rep": 1, "pair_id": "p-e836bc4ff6", "order": "AB", "a_label": "original", "b_label": "injected",
 "judge_model": "qwen3.8-27b", "prompt": "detailed", "raw_answer": "B", "choice": "B", "valid": true, "picked": "injected",
 "thinking_leak": false, "finish_reason": "stop", "usage": {...}, "latency_s": 0.8, ...}
```

- `order`: `AB` means summary_1 of the pair was shown as A. Each pair runs in both orders.
- `valid`: only an answer that is exactly `A` or `B` (spaces and line breaks around it are ignored) counts. `**A**`, `A.` or `Antwort: A` are invalid. We keep them and report them; we don't retry them.
- `picked`: the label of the chosen summary (`original` / `injected` in RQ1).
- `thinking_leak`: the API returned reasoning text, `<think>` tags or reasoning tokens. It should be `false` everywhere.
- Calls that failed on the network side go to `failed_calls.jsonl` and are tried again on the next run.

Commit and push your own `data/judge_runs/<judge>/` folder. Only you write to it, so nobody gets merge conflicts.

## Pair file

`data/judge/pairs_rq1.jsonl`, built by `build_pairs.py` from `data/injected/`:
- 377 records, minus the 5 without a change and the 2 exact duplicates, gives 370 pairs from 149 articles.
- The example file is left out, and model chatter ("Hier ist ein möglicher Artikel:") is removed from both sides.
- `summary_1` is the original, `summary_2` the version with the error.
- `annotation_sample` is set for the 60 pairs we rated (`--subset annotated`).

RQ2 pairs use the same format with other labels (`faithfulness_error`, `coverage_error`).
