# Statistics: Giuseppe (optional until 06.01.)

**This whole file is optional.** Your main work starts in January, once the judge outputs are in. If you have time over the holidays, these steps make January easier. Pick what you like; nothing here blocks anyone else.

No API key needed. You can work with the pilot files once the judges push them (`data/judge_runs/<judge>/pilot_*.jsonl`), or with a fake run you generate yourself (step 1).

## 1. Fake data to build on

- [ ] A small script that writes a fake run in the same format as the real ones (fields in `scripts/judge/README.md`, section "What is saved"). Use the real `data/judge/pairs_rq1.jsonl`, and for each pair and order pick A or B at random, with the original winning e.g. 80% of the time. Then all the following steps can be built and tested before real data exists. Write it outside `data/judge_runs/` so it doesn't get mixed up with real runs.

## 2. Score per pair and error type (RQ1)

- [ ] Score per pair and judge, from the detailed prompt, rep 1 (that is the RQ1 run; the simple prompt is for RQ3, rep 2 for the repeats): original picked in both orders = 1, in one order = 0.5, in none = 0. Pairs with an invalid answer in one order: leave out and count them.
- [ ] Mean score per error type, with a 95% confidence interval. Bootstrap over **articles** (`item_id`), not over pairs: several pairs come from the same article, so they are not independent. Resample articles, take all their pairs, repeat about 2,000 times.
- [ ] Also the share of "inconsistent" pairs (score 0.5), per error type.

## 3. Prompt comparison (RQ3)

- [ ] Per judge and pair: did the original win in both orders, with the detailed prompt and with the simple one? McNemar test on these yes/no pairs. Report the difference detailed minus simple in percentage points, overall and per error type.

## 4. Order effect

- [ ] Per judge: share of answers "A" (position bias), and share of pairs where the picked summary (`picked`, not the letter) changes when A and B are swapped.
- [ ] Repeats: for the 20 pairs in `data/judge/repeat_pairs.txt`, how often rep 2 gives the same answer as rep 1.

## 5. Comparison with our ratings (60 pairs)

- [ ] `data/annotation/ratings.csv` has our scores for all 60 pairs (rerun `python scripts/annotation/agreement.py` if batch 2 looks empty); `output_id` there equals `injection_id` in the pair file.
- [ ] Spearman correlation between the judge's pair score and our rating of the injected summary (faithfulness for faithfulness errors, coverage for coverage errors). Expectation: the worse we rated a summary, the more often the judge picks the original.
- [ ] Mick builds 1-7 ratings by the judges on the same 60 pairs. For judge vs. us, Krippendorff's alpha. `scripts/annotation/agreement.py` has the interval version we used for us; reuse it so the numbers are comparable.

## 6. Charts for the final presentation

- [ ] One chart per question, with the fake data for now:
  - RQ1: share of original wins per error type, one bar per judge, with error bars;
  - RQ2: share "complete but wrong" picked, per judge and prompt;
  - RQ3: detailed vs. simple per error type.
- [ ] PNGs are fine; the slide builder is in `documentation/presentations/build/`.

Put scripts in `scripts/analysis/`. If a step is unclear, write in Discord. The order of the steps is only a suggestion.
