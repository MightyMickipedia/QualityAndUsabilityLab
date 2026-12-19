# Experiment plan: LLM judges

Plan for the main experiments, from 16.12.2026 to the final presentation on 04.02.2027. It follows the kickoff timeline (`intro_kickoff.pdf`, phase 3) and our research questions (`research_questions.md`). The slides for the meeting on 16.12. are in `presentations/week-05-v2/`.

## 1. What we have

| | Count | Where |
|---|---|---|
| Injected pairs (original + version with one error) | 377 records, **370 usable** | `data/injected/*.jsonl` |
| Error types | 11: 7 faithfulness, 4 coverage | `Taxonomy.md` |
| Source articles | 150 German news articles | `data/perfect_*_v2.jsonl` |
| Pairs with human ratings | 60, each rated by 2 of us (1-7, faithfulness and coverage) | `data/annotation/` |

31 to 39 pairs per error type. Removed from the 377: 5 injections without a change (4 PredE, 1 LinkE) and 2 exact duplicates.

**Severity.** Each record has a severity label (low, medium, high). It is the severity we asked the injection model for, and nobody checked it. Small models made most injections, and our ratings barely follow the label (faithfulness: low 4.45, medium 4.78, high 4.00). On 11.11. we decided to judge severity by hand instead of trusting the label, and at the midterm we said only the human ratings count. So the label is not used in any result. Severity comes only from our ratings of the 60 pairs.

## 2. Judge prompts

We write two prompts of our own, in German, with the answer "A" or "B" and nothing else. One call per pair and order. The kickoff slides have an example of each, which we can start from.

- **Simple:** article + two summaries, "Which summary is better?"
- **Detailed:** the same, plus what faithfulness and coverage mean. We use the definitions from our annotation, so judges and annotators work from the same text.

## 3. Research questions and the experiment for each

The questions are copied word for word: RQ1 from the midterm presentation (slide 3), RQ2 and RQ3 from where we first presented them, the week 2 slides (11.11.2026) and `research_questions.md`.

### RQ1: error sensitivity

How often does the judge prefer the original for each error type? Does that rate rise with severity?

- **Pairs:** all 370.
- **Run:** detailed prompt, both orders (original as A, then as B), temperature 0.
- **Score per pair:** picks the original in both orders = 1, in one order = 0.5, in none = 0. A pair with 0.5 counts as "inconsistent" and is also reported on its own.
- **Report:** share of pairs where the original wins, per error type, with 95% confidence intervals.
- **Severity:** on the 60 rated pairs, compare the judge's score with our rating (see section 5).

### RQ2: faithfulness against coverage

When one version of a summary contains a factual error and the other version is missing a sentence, which one do LLM judges prefer?

- **Pairs:** 30, no extra annotation needed. Each pair is two versions of the same original summary: one with a factual error, one with a sentence deleted. The judge compares these two; the original summary is not shown.
- **How we build them (changed after 16.12.):** first we use what we already have. 9 summaries have both a factual-error injection and a `delete_sentence` injection, which gives 21 usable pairs from 8 articles. For the other 9, the injection model deletes one sentence (same coverage prompt as before, via OpenRouter, written to `data/judge/` so the RQ1 pairs stay unchanged) from summaries that already have a factual-error injection and were rated 7 on coverage, each from a new article. One of us reads the 9 new versions once: one sentence gone, not the one with the factual error, still a proper summary. No ratings. Details: `tasks/week-05-07/data.md`.
- **Run:** simple and detailed prompt, both orders.
- **Report:** share of pairs where the judge prefers the version that is complete but wrong.
- **Note:** the detailed prompt explains both criteria and calls them equally important, so it does not tell the judge which error is worse. With the simple prompt we see what the judge prefers on its own.

### RQ3: prompt design

Do LLM judges prefer the original summary over the injected version more often with the detailed prompt than with the simple prompt?

- **Pairs:** all 370 pairs run with both prompts. The detailed run is the one from RQ1; for RQ3 we add a run with the simple prompt.
- **Report:** difference detailed − simple in percentage points, overall and per error type, paired test (McNemar) per judge.
- **If the order changes the answer (mitigation, kickoff 13.-27.01.):** when a judge picks a different summary after A and B are swapped, it is guessing. We mark these pairs "unsure" and check whether the judge is right more often on the rest. This needs no extra runs.

### Across all experiments: stability and differences between models

The kickoff asks for "preference stability" and "cross-model differences". These are not extra experiments; they come out of the runs above:

- **Order effect:** how often the answer changes when A and B are swapped, and how often the judge picks whichever summary is shown first.
- **Repeats:** 20 pairs (from different error types) run a second time under all conditions. Same answer again?
- **Judges compared:** do the judges agree per pair? Which error types does each one miss?

## 4. Controls

- **Both orders always.** Without the swap we cannot tell a preference for the original from a preference for position A.
- **Length.** Coverage errors change the length a lot: `delete_sentence` −139 characters on average, `add_definition` +201, `add_out_of_domain_sentence` +170, `add_in_domain_sentence` +118, `OutE` +56; the other faithfulness errors are about ±4. We record the length difference for every pair and report how often the judge picks the longer summary. Without this, "the judge spots deletions" could just mean "the judge likes longer texts".
- **Injection model ≠ judge.** Nemotron (262 pairs) and GPT-6 Luna (40) made the errors. Neither is used as a judge, so a judge never rates text it wrote itself.
- **Answer parsing.** Only a trimmed "A" or "B" counts. Any other answer is logged and reported as invalid. Only network errors are retried.
- **Blind and shuffled.** The judge never sees error type, severity or file name, and the pair order is random.
- **Logging.** Per call: judge model and provider, prompt, order, raw answer, tokens, time. Saved as JSONL in `data/judge_runs/`.
- **Repeated articles.** Several pairs come from the same article. For confidence intervals we bootstrap over articles, not over pairs.

## 5. Use of the 60 human-rated pairs

The kickoff step "evaluate LLM output against dataset validated by you" (6.-13.01.), made concrete. Nothing new gets rated; we use the ratings we already have.

Every pair has a real error, so a judge that misses it is wrong, however mild the error is. Our ratings tell us how mild or severe each error looks to a reader.

- **Does the judge miss mild errors more often?** Correlate the judge's score (1 / 0.5 / 0) with our rating (Spearman), raw and with each annotator's mean removed. We expect: the worse we rated the summary, the more often the judge picks the original.

Before that: pull the latest version (Anton's batch 2 answers are on GitHub, so all 60 pairs are rated twice) and rerun `agreement.py`.

## 6. Judges and access

We use free academic services with open-weight models, and we choose the judges ourselves.

| Service | Access | Limits | Open models (examples) |
|---|---|---|---|
| GWDG Academic Cloud (SAIA) | key per student, OpenAI-compatible API | 800 requests a day, 400 an hour, 10 per 10 seconds | Gemma 4 31B, Qwen 3.8 27B, Mistral Large 4, DeepSeek V4.1 Flash, GLM 5.3, Llama 3.1 8B |
| Blablador (Jülich Supercomputing Centre) | key per student, OpenAI-compatible API | 20 requests a minute per model (more for some models), no daily cap | Bienenelfe 1.1, Apertus 1.5 70B, GPT-OSS 120B, DeepSeek V4.1 Flash |

We use both with thinking switched off and temperature 0. This is a choice, not something the services force: without thinking, each call returns one letter, so runs are fast and reruns are more stable. The price is that our results hold for judges answering without thinking; with thinking on, some judges might catch more errors.

**Suggestion:** three judges from different model families, for example Gemma 4 31B, Qwen 3.8 27B and Mistral Large 4 (all on Academic Cloud). Ivan turns our existing injection runner (`scripts/injection/run.py`, any OpenAI-compatible API) into a judge runner and writes the two prompts, once for all judges. So every judge runs the same way and the results are comparable. Not used: Nemotron and GPT-6 Luna (they made the errors), and no commercial models.

**Changed on 19.12.:** Judge 3 is Bienenelfe 1.1 (Aleph Alpha, 75B, German-made) on Blablador instead of Mistral Large 4. Mistral cannot switch thinking off on Academic Cloud. Bienenelfe can switch thinking both off and on, like Gemma and Qwen. We run all judges with thinking off, but this way all three could also be run with thinking on later, if we or Neha want that comparison. Bienenelfe gave 40/40 valid one-letter answers in the pilot. (Apertus 1.5 70B also worked with thinking off, but has no thinking mode at all.)

**Calls** (3 judges, both orders):

| Experiment | Calculation | Calls |
|---|---|---|
| RQ1 + RQ3 | 370 pairs × 2 prompts × 2 orders × 3 judges | 4,440 |
| RQ2 | 30 × 2 prompts × 2 orders × 3 judges | 360 |
| Repeats | 20 × 2 prompts × 2 orders × 3 judges | 240 |
| **Total** | | **about 5,000** |

That is about 1,700 calls per judge. Each of the three runners runs one judge with their own Academic Cloud key (800 a day). In the best case, all runs are done in about 3 days. Blablador is the backup if Academic Cloud limits us.

## 7. Schedule

Roles are suggestions. Ivan takes Judge 1; the other names get assigned at the meeting. Not everyone has to work every week. Only three of us need API keys: one judge each. The calls are split evenly, and each of the three later analyses the judge they ran. The other two work without the APIs.

| Role | Needs a key | Task |
|---|---|---|
| Judge 1 (Gemma): Ivan | yes | turns the injection runner into a judge runner and writes the two prompts, for all judges; runs Gemma; what Gemma misses |
| Judge 2 (Qwen) | yes | runs Qwen; what Qwen misses |
| Judge 3 (Bienenelfe, on Blablador) | yes | runs Bienenelfe; what Bienenelfe misses; agreement between the three judges |
| Data | no | cleans the pairs, builds the 30 RQ2 pairs (one read-through), length control |
| Statistics | no | analysis script: scores, confidence intervals, tests, charts for all judges; comparison with our 60 ratings |

Ivan sets up the runner once for everyone, so the runs are the same for all judges and each runner only changes the model name and the key. On the slides, each role has its own colour, and the schedule uses the same colours.

| When | What | Who |
|---|---|---|
| 16.-22.12. | Three Academic Cloud keys. Judge runner and prompts. Clean the pairs, build the 30 RQ2 pairs. Start the analysis script. | Judges 1-3, Data, Statistics |
| 23.12.-05.01. | Holidays. | |
| 06.-13.01. | Each runner runs their judge (RQ1, RQ2, RQ3, repeats). Comparison with our ratings. First charts. | all |
| 13.-20.01. | Look at the failures (type, length, position). "Unsure" filter for answers that flip with the order. | Judges 1-3 (own judge), Statistics; Data can join for the length analysis |
| 20.-27.01. | Time for reruns and missing analyses. | all (flexible) |
| 27.01.-03.02. | Bring together results and limitations, slides, practice on 03.02. | all (flexible) |
| 04.02. | Final presentation (20 min). | all (flexible) |
| 25.02. | Report. | all (flexible) |

## 8. Risks

1. **Rate limits.** If a service is down or limits us, a run takes longer. Three keys and Blablador as a backup give us room.
2. **Severity rests on 60 pairs.** The severity label in the data is not usable, so anything about severity comes from our 60 ratings and is reported as a small, exploratory result.
3. **Confounded error types.** Length and injection model differ between error types. The length control deals with part of it, but differences between types still have to be read with care.
4. **Little RQ2 data.** 30 pairs give wide confidence intervals. We report it as a smaller comparison.

## 9. Question for Neha (16.12.)

1. Could you give us access to the GPU?
