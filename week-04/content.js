// Week 4 content.
module.exports = {
  week: 4,
  date: "25.11.2026",
  project: "LLM judges on German news summaries",

  slides: [
    {
      type: "done",
      title: "Done this week",
      pm: "Project manager: Ivan",
      headline: "Human annotation done: 30 summaries, 2 ratings each. Agreement α = 0.46 / 0.32",
      headlineNote: "data/annotation/ · scripts/annotation/agreement.py",
      rows: [
        ["Giuseppe", "Rated 12 summaries."],
        ["Malte", "Rated 12 summaries."],
        ["Anton", "Rated 12 summaries."],
        ["Mick", "Rated 12 summaries."],
        ["Ivan", "Annotation setup: sample of 30, a rating page each, agreement script. Rated 12."],
      ],
    },
    {
      type: "image",
      title: "The annotation task",
      image: "annotation_page.png",
      alt: "Screenshot of an annotation page: the article on the left, the summary with the added sentence marked green on the right, below it the faithfulness scale from 1 to 7 with Neha's anchors",
      heading: "data/annotation/pages/",
      points: [
        "30 summaries drawn at random from the week-3 outputs: 2 or 3 per error type, 10 per severity.",
        "Each rated by 2 of us, so 60 ratings, 12 per person. Nobody rated their own error types.",
        "Faithfulness and coverage, 1-7, with Neha's anchors. Change marked; type, severity and model hidden.",
      ],
    },
    {
      type: "table",
      title: "How much we agree",
      header: ["Who", "Rating", "Krippendorff's α", "Same rating", "At most 1 apart"],
      colW: [1.3, 2.4, 1.8, 1.6, 1.9],
      rows: [
        ["Us", "Faithfulness", "0.46", "20 %", "67 %"],
        ["Us", "Coverage", "0.32", "20 %", "57 %"],
        ["SummEval", "Crowd workers", "0.49", "–", "–"],
        ["SummEval", "Experts, first round", "0.41", "–", "–"],
        ["SummEval", "Experts, second round", "0.71", "–", "–"],
      ],
      note: "Us: 30 pairs of ratings, scale 1-7. α: 1 = always the same rating, 0 = no better than chance. SummEval (Fabbri et al., 2021): news summaries, scale 1-5.",
    },
    {
      type: "chart",
      title: "Ratings by asked severity",
      alt: "Bar chart of the mean rating per asked severity. Faithfulness: low 4.80, medium 4.85, high 4.40. Coverage: low 5.00, medium 5.30, high 4.70.",
      chart: {
        categories: ["Low", "Medium", "High"],
        series: [
          { name: "Faithfulness rating", values: [4.80, 4.85, 4.40] },
          { name: "Coverage rating", values: [5.00, 5.30, 4.70] },
        ],
        min: 1, max: 7, format: "0.00",
      },
      heading: "10 summaries per severity",
      points: [
        "No clear order: medium is rated as well as low, or better.",
        "Only high is a bit lower, by 0.4 to 0.6 points.",
        "So the severity we asked the model for says little about how bad the error looks to a reader.",
      ],
    },
    {
      type: "chart",
      title: "Ratings by kind of error",
      alt: "Bar chart of the mean rating per kind of injected error. Faithfulness errors (19 summaries): faithfulness 4.74, coverage 5.26. Coverage errors (11 summaries): faithfulness 4.59, coverage 4.55.",
      chart: {
        categories: ["Faithfulness errors (19)", "Coverage errors (11)"],
        series: [
          { name: "Faithfulness rating", values: [4.74, 4.59] },
          { name: "Coverage rating", values: [5.26, 4.55] },
        ],
        min: 1, max: 7, format: "0.00",
      },
      heading: "Mean of the two ratings",
      points: [
        "Coverage errors lower the coverage rating: 4.55 against 5.26.",
        "Faithfulness is about the same for both kinds (4.74 and 4.59): an added sentence costs faithfulness too.",
      ],
    },
    {
      type: "table",
      title: "Ratings by error type",
      header: ["Kind", "Error type", "Summaries", "Faithfulness", "Coverage"],
      colW: [1.3, 2.6, 1.5, 1.8, 1.8],
      rows: [
        ["Faithfulness", "EntE", "3", "3.67", "4.33"],
        ["Faithfulness", "OutE", "2", "3.75", "4.50"],
        ["Faithfulness", "PredE", "3", "3.83", "4.83"],
        ["Faithfulness", "CorefE", "3", "4.83", "3.83"],
        ["Faithfulness", "CircE", "2", "5.00", "6.25"],
        ["Faithfulness", "LinkE", "3", "5.50", "6.67"],
        ["Faithfulness", "GramE", "3", "6.33", "6.50"],
        ["Coverage", "add_out_of_domain", "2", "3.50", "6.50"],
        ["Coverage", "add_in_domain", "3", "3.83", "5.17"],
        ["Coverage", "delete_sentence", "3", "5.33", "2.83"],
        ["Coverage", "add_definition", "3", "5.33", "4.33"],
      ],
      note: "Mean of both ratings, 1-7. Only 2 or 3 summaries per type, so one summary moves a mean a lot. From data/annotation/ratings.csv.",
    },
    {
      type: "plain",
      title: "What we noticed",
      heading: "First observations, small sample",
      paragraphs: [
        "Grammar errors (GramE) and link errors (LinkE) barely lower the ratings (5.5 to 6.7). Maybe readers miss them, or don't count them as factual errors.",
        "Deleted sentences show up where they should: coverage 2.83, the lowest of all types. Off-topic and invented sentences lower faithfulness (3.50 and 3.83), not coverage.",
        "We use the scale differently: the mean coverage rating per person goes from 3.4 to 6.2, faithfulness from 4.1 to 5.4. Several large disagreements may come from this, e.g. s017 (PredE): coverage 1 against 7.",
      ],
    },
    {
      type: "plain",
      title: "Next steps",
      heading: "Kickoff timeline, 25.11.-9.12.: prepare the midterm presentation",
      paragraphs: [
        "Talk through the summaries we read differently (largest gaps: s017, s023, s006) and note what we decided. The ratings stay as they are.",
        "Decide whether 30 summaries are enough or we draw more.",
        "First LLM judge runs (RQ1) on the same outputs, to compare with our ratings.",
        "Start the midterm slides (midterm on 10.12.).",
      ],
    },
    {
      type: "plain",
      title: "Questions for Neha",
      heading: "Agreement, severity",
      paragraphs: [
        "Agreement: coverage α is 0.32, below SummEval's first round (0.41 to 0.49). Should we agree on the scale and do a second round, as SummEval's experts did (0.71)?",
        "Severity: our ratings barely differ between low, medium and high. Should RQ1 still compare the asked severities, or group the summaries by our ratings instead?",
      ],
    },
  ],
};
