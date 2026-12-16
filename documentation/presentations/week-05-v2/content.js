// Week 5 (v2) content: experiment plan (documentation/experiment_plan.md).
// Role colours (slides 8 and 9).
const C = { j1: "F2B84B", j2: "7FB3FF", j3: "C792EA", data: "8FD694", stats: "FF8A80" };
const who = (...keys) => keys.flatMap((k, i) => {
  const label = { j1: "Judge 1", j2: "Judge 2", j3: "Judge 3", data: "Data", stats: "Statistics", all: "All" }[k];
  const run = { text: label, color: C[k] };
  return i ? [{ text: ", " }, run] : [run];
});

module.exports = {
  week: 5,
  date: "16.12.2026",
  project: "LLM judges on German news summaries",

  slides: [
    // 1. What we have (data + severity)
    {
      type: "split",
      title: "What data we have",
      leftW: 5.25,
      left: {
        items: [
          {
            heading: "370 usable summary pairs",
            text: "Each pair has an original German news summary and a version with one injected error, drawn from 150 articles. We removed 5 pairs with no actual change and 2 exact duplicates from our 377 records.",
          },
          {
            heading: "11 error types",
            text: "7 faithfulness errors and 4 coverage errors, with 31 to 39 pairs per error type.",
          },
          {
            heading: "60 pairs with human ratings",
            text: "Each of these 60 pairs is rated by two team members from 1 to 7 on faithfulness and coverage. We do not rate any new pairs.",
          },
        ],
      },
      right: {
        heading: "Why we ignore the severity label",
        h: 3.05,
        items: [
          "Each record carries a low, medium, or high severity label that we asked the error-generating model for, and nobody checked it.",
          "Our human ratings barely match that label (faithfulness average: low 4.45, medium 4.78, high 4.00).",
          "Therefore, we do not use the label in any result. Severity comes only from our human ratings of the 60 pairs.",
        ],
      },
    },

    // 2. Judge prompts & scoring (bridges Data -> RQ1-RQ3)
    {
      type: "cards",
      title: "How the judges work",
      lead: "We write two German prompts ourselves. In each call, the judge reads the article and two summaries and replies with only \"A\" or \"B\" (temperature 0).",
      cols: 3,
      cardH: 2.75,
      cards: [
        {
          heading: "Simple prompt",
          points: [
            "Shows the news article and two summaries.",
            "Asks simply: \"Which summary is better?\"",
            "Tests what the judge prefers on its own without extra guidance.",
          ],
        },
        {
          heading: "Detailed prompt",
          points: [
            "Shows the same article and two summaries.",
            "Adds our definitions of faithfulness and coverage from human annotation, so judges and humans use the same criteria.",
          ],
        },
        {
          heading: "How each pair is scored",
          points: [
            "Every pair is run in both orders: original as A, then as B.",
            "Original wins both times = 1.",
            "Original wins once = 0.5 (counted as inconsistent).",
            "Original wins neither time = 0.",
          ],
        },
      ],
    },

    // 3. RQ1: Error sensitivity
    {
      type: "split",
      title: "Research question 1: Error sensitivity",
      lead: "How often does the judge prefer the original for each error type? Does that rate rise with severity?",
      leftW: 5.25,
      left: {
        items: [
          {
            heading: "Test on all 370 pairs (RQ1)",
            text: "We run every pair with the detailed prompt in both orders.",
          },
          {
            heading: "Severity check on the 60 rated pairs",
            text: "We compare each judge's score (1, 0.5, or 0) with our human rating, both raw and adjusted for each rater's average.",
          },
        ],
      },
      right: {
        heading: "Using our 60 human ratings",
        h: 2.55,
        items: [
          "Every pair has a real error. If the judge misses it, the judge is wrong.",
          "Our ratings show how mild or severe each error looks to a reader. We check whether the judges miss the mild ones more often.",
          "Because severity rests on only 60 pairs, we report it as a small, exploratory result.",
        ],
      },
    },

    // 4. RQ2: Faithfulness vs coverage
    {
      type: "cards",
      title: "Research question 2: Faithfulness vs. coverage",
      lead: "When one version of a summary contains a factual error and the other version is missing a sentence, which one do LLM judges prefer?",
      cols: 3,
      cardH: 2.82,
      cards: [
        {
          heading: "30 new pairs (RQ2)",
          points: [
            "We start from summaries rated 7 on both faithfulness and coverage (39 exist; 25 already have a factual error).",
            "A script deletes one sentence from the same summary to create the second version.",
            "One team member reads all 30 pairs once to verify each deletion left a proper summary. No ratings.",
          ],
        },
        {
          heading: "How we test them",
          points: [
            "The judge compares the factual-error version directly against the missing-sentence version.",
            "The original summary is not shown.",
            "We run both the simple and the detailed prompt, in both orders.",
          ],
        },
        {
          heading: "What we report",
          points: [
            "The share of pairs where the judge chooses the complete summary that contains a factual error.",
            "The simple prompt shows default preference; the detailed prompt checks whether the judge follows the rule that faithfulness matters.",
          ],
        },
      ],
      note: "With 30 pairs, confidence intervals will be wide, so we report this as a smaller comparison.",
    },

    // 5. RQ3: Prompt design + stability & cross-model comparison
    {
      type: "split",
      title: "Research question 3: Prompt design",
      lead: "Do LLM judges prefer the original summary over the injected version more often with the detailed prompt than with the simple prompt?",
      leftW: 5.25,
      left: {
        items: [
          {
            heading: "Prompt comparison (RQ3)",
            text: "Every pair runs with both prompts. The detailed run is the one from RQ1; for RQ3 we add a run with the simple prompt. We compare how often the original wins with each prompt, overall and per error type.",
          },
        ],
      },
      right: {
        heading: "Also measured from the same runs",
        h: 2.65,
        items: [
          {
            heading: "Order effect:",
            text: "We measure how often answers flip when A and B are swapped, and how often the first summary wins.",
          },
          {
            heading: "Repeats:",
            text: "20 pairs across error types are run a second time under all conditions to check stability.",
          },
          {
            heading: "Judge agreement:",
            text: "We check whether the three judges agree on each pair and which error types each model misses.",
          },
        ],
      },
    },

    // 6. Controls
    {
      type: "cards",
      title: "How we make the results trustworthy",
      cols: 3,
      cards: [
        {
          heading: "Both orders always",
          points: [
            "In every research question, each pair runs twice: once with each summary in position A. Otherwise we cannot tell whether the judge prefers the original or just the first position.",
          ],
        },
        {
          heading: "Length check",
          points: [
            "Coverage errors change length a lot (deleting a sentence: −139 characters; adding text: +118 to +201; most faithfulness errors: about ±4). We record length and check how often the longer text wins.",
          ],
        },
        {
          heading: "No self-rating",
          points: [
            "Nemotron (262 pairs) and GPT-6 Luna (40 pairs) generated the errors. Neither model is used as a judge.",
          ],
        },
        {
          heading: "Strict answer parsing",
          points: [
            "Only a clean \"A\" or \"B\" counts. Any other reply is logged and reported as invalid. Only network errors are retried.",
          ],
        },
        {
          heading: "Blind, shuffled, and logged",
          points: [
            "Judges never see error type, severity, or file name, and pair order is random. Every call is saved with model, prompt, order, raw answer, tokens, and time.",
          ],
        },
        {
          heading: "Grouped by article",
          points: [
            "Our 370 pairs come from only 150 articles, so pairs from the same article are not fully independent. We take this into account when we compute confidence intervals.",
          ],
        },
      ],
    },

    // 7. Judges and call budget
    {
      type: "split",
      title: "Judges and call budget",
      leftW: 4.95,
      left: {
        items: [
          {
            heading: "Three open-weight judges (main)",
            text: "We suggest three different model families on GWDG Academic Cloud (free for students, 800 calls per day per key): Gemma 4 31B, Qwen 3.8 27B, and Mistral Large 4, with thinking switched off.",
          },
          {
            heading: "One shared setup",
            text: "Ivan (me) turns our existing injection runner into a judge runner and writes the two prompts, once for all judges. So every judge runs the same way and the results are comparable.",
          },
          {
            heading: "Backup service",
            text: "If Academic Cloud rate limits slow us down, we use Blablador (Jülich Supercomputing Centre, 60 calls per minute, for example GPT-OSS 120B and DeepSeek V4.1 Flash).",
          },
        ],
      },
      right: {
        heading: "Total calls (3 judges, 2 prompts, 2 orders)",
        h: 3.35,
        table: {
          header: ["Experiment", "Calls"],
          colW: [2.36, 0.90],
          highlightLast: true,
          rowH: 0.34,
          rows: [
            ["RQ1 + RQ3 (370 × 2 × 2 × 3)", "4,440"],
            ["RQ2 (30 × 2 × 2 × 3)", "360"],
            ["Repeats (20 × 2 × 2 × 3)", "240"],
            ["Total", "about 5,000"],
          ],
        },
        footer: "About 1,700 calls per judge. Each of the three runners runs one judge with their own key. In the best case, all runs are done in about 3 days.",
      },
    },

    // 8. Roles
    {
      type: "gridTable",
      title: "Who does what",
      header: ["Role", "Needs a key", "Main responsibilities"],
      colW: [1.75, 1.15, 6.10],
      boldCols: [0],
      mutedCols: [1],
      rowH: 0.48,
      rows: [
        [{ text: "Judge 1 (Gemma): Ivan (me)", color: C.j1 }, "Yes", "Turns the injection runner into a judge runner, writes the two prompts, runs Gemma, and analyses what Gemma misses."],
        [{ text: "Judge 2 (Qwen)", color: C.j2 }, "Yes", "Runs Qwen and analyses what Qwen misses."],
        [{ text: "Judge 3 (Mistral)", color: C.j3 }, "Yes", "Runs Mistral, analyses what Mistral misses, and checks agreement across all three judges."],
        [{ text: "Data", color: C.data }, "No", "Cleans the pairs, builds and reads through the 30 RQ2 pairs, runs the length check, and compares with our 60 ratings."],
        [{ text: "Statistics", color: C.stats }, "No", "Builds the analysis script for all judges: scores, confidence intervals, statistical tests, and charts."],
      ],
      note: "Only three team members need an Academic Cloud key. Ivan (me) sets up the runner once; the others only change the model name and their key. Other names are assigned today.",
    },

    // 9. Schedule
    {
      type: "gridTable",
      title: "Schedule until the final presentation",
      header: ["Dates", "Who", "What we do"],
      colW: [1.45, 2.05, 5.50],
      boldCols: [0],
      mutedCols: [1],
      fontSize: 10,
      rowH: 0.36,
      rows: [
        ["16.–22.12.", who("j1", "j2", "j3", "data", "stats"), "Get three keys, build the judge runner and the prompts, clean the pairs, build the 30 RQ2 pairs, and start the analysis script."],
        ["23.12.–05.01.", "—", "Holidays."],
        ["06.–13.01.", "All", "Each runner runs their judge (RQ1, RQ2, RQ3, repeats), compares results with our 60 human ratings, and creates first charts."],
        ["13.–20.01.", who("j1", "j2", "j3", "stats"), "Analyse what the judges miss, by error type, length and position."],
        ["20.–27.01.", "All (flexible)", "Buffer week for reruns and missing analyses."],
        ["27.01.–03.02.", "All (flexible)", "Combine results and limitations, build the final slides, and practice the talk on 03.02."],
        ["04.02. & 25.02.", "All (flexible)", "Final presentation on 04.02. (20 minutes). Written report due 25.02."],
      ],
      note: "Follows phase 3 of the kickoff timeline.",
    },

    // 10. Question for Neha
    {
      type: "plain",
      title: "Question for Neha",
      heading: "GPU access",
      paragraphs: [
        "Could you give us access to the GPU?",
      ],
    },
  ],
};
