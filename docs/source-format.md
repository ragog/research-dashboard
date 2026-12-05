# Source file format

One file per source PDF: `data/sources/<source-id>.json`. It holds everything coded from that PDF, as plain JSON. `npm run build-data` reads every file in the folder, checks it against the rules below, looks up every quote in the PDF and writes `data/studies.json`.

The build is the judge. It writes nothing if any file breaks a rule or any quote is not found, and it lists each problem with the place it refers to.

## Rules

1. Every value needs at least one passage: the page and the text, copied from the PDF exactly as printed.
2. If the source does not state something, the value is one of the absence terms below and the evidence list is empty. Nothing else may have empty evidence.
3. Never write a p value. Code the statistic as printed. The build computes p and labels it as computed.
4. Use only the terms listed under [Vocabulary](#vocabulary) where a field has one. Adding a term means editing `shared/vocabulary.js` and saying so.
5. Do not set `status`. Values enter as `unreviewed`. Only a person marks a value as reviewed.
6. Unknown keys are errors, so a misspelt key cannot silently drop a value.

## Overall shape

```json
{
  "schema": 1,
  "source": { },
  "papers": { },
  "passages": { },
  "sourceFields": [ ],
  "experiments": [ ]
}
```

`papers` and `sourceFields` are optional. Ids throughout are lower-case letters, digits and hyphens.

## `source`

The PDF this file was coded from.

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | Must equal the file name without `.json`. |
| `kind` | yes | `"review"` if the PDF describes other people's experiments, `"original"` if it reports its own. Evidence from a review is evidence about what the review says. |
| `citation` | yes | Full reference. |
| `short` | yes | Short form, such as `"Rubio-Fernández (2019)"`. |
| `pdf` | yes | Path of the PDF, directly inside `papers/`, such as `"papers/rubio-fernandez-2019.pdf"`. |
| `doi` | no | String or `null`. |

## `passages`

Each passage is stored once, under an id, and cited by that id wherever it supports a value. Every passage must be cited at least once.

```json
"passages": {
  "corpus": { "page": 2, "quote": "A corpus of 15 VoE studies published to date on false-belief reasoning in infancy" },
  "t2-song2008a-test": {
    "page": 3,
    "quote": "1 test 6 2 30",
    "where": "Table 2, Song and Baillargeon (2008), test trial",
    "after": ["Table 2", "Song and Baillargeon (2008)", "4 familiarization 5 2 60 1 box-orientation 5 2 30"]
  }
}
```

| Key | Required | Meaning |
|---|---|---|
| `page` | yes | Page of the PDF file, counting its first page as 1. This is not the printed page number. |
| `quote` | yes | The text as printed. |
| `where` | no | A label shown with the quote, for example the table and row. Defaults to `"Page N"`. |
| `after` | no | Anchors for text that occurs more than once on the page. See below. |

**How a quote is matched.** Only letters and digits are compared, and case is ignored. Line breaks, hyphenation, spacing and punctuation do not matter. The wording and its order must be exact. A quote must lie on one page.

**Seeing the text.** `npm run pdf-text -- papers/<file>.pdf 3` prints page 3 as the build reads it. Copy quotes from that output. It fails if the PDF has no text layer.

**Table cells.** Text is read in the order the PDF stores it, usually row by row. Quote the cells of a row in that order, separated by spaces, as in `"1 test 6 2 30"`.

**Repeated text and `after`.** Without `after`, the first occurrence on the page is taken. Cells such as `"1 test 2 30"` or `"No sig. diff. predicted"` occur many times, so the first one is usually the wrong row. `after` is an ordered list of texts that come before the wanted occurrence on the same page. The build finds the first anchor, then the second after it, and so on, and takes the first occurrence of the quote after the last anchor. Typical anchors are the table title, then the row's first cell, then earlier cells of the row. If an anchor is not found, the passage counts as not found.

## `papers`

The papers the experiments were published in, keyed by an id of your choice. For an original paper this has one entry, the paper itself.

```json
"papers": {
  "song2008a": { "cite": "Song & Baillargeon (2008)", "title": "Infants’ reasoning about others’ false perceptions", "journal": "Developmental Psychology", "year": 2008 }
}
```

All four keys are required. Take them from the source's reference list, without changing them.

## `experiments`

One entry per experiment. It has two parts: summary values, which the filters, charts and table use, and `fields`, which is what a reader sees in the record, each with its evidence. Every summary value must be backed by a field that carries the passage.

```json
{
  "id": "song2008a-e1",
  "paper": "song2008a",
  "exp": "1",
  "paradigm": "Violation of expectation",
  "measure": "Total looking time",
  "age": 14.5,
  "paramSet": "Variable criteria",
  "criteria": { "minLook": 6, "maxAway": 2, "maxLook": 30 },
  "finalScene": "Paused",
  "justification": "Discussed in the paper",
  "replication": "None reported in this source",
  "tests": {
    "fb": [{ "kind": "stat", "stat": "F", "df1": 1, "df2": 40, "value": 18.07, "label": "doll", "evidence": "t3-song2008a-e1-doll-fb" }],
    "tb": [{ "kind": "stat", "stat": "F", "df1": 1, "df2": 40, "value": 5.58, "label": "doll", "evidence": "t3-song2008a-e1-doll-tb" }]
  },
  "fields": [
    { "group": "Parameters", "label": "Minimum looking time, test trial", "value": "6 s cumulative", "evidence": ["t2-song2008a-test"] },
    { "group": "Participants", "label": "Sample size", "value": "Not reported in this source", "evidence": [] },
    { "group": "Statistical analysis", "label": "False-belief condition, expected vs unexpected", "tests": "fb" }
  ]
}
```

| Key | Meaning |
|---|---|
| `id` | Unique across all source files. |
| `paper` | A key of `papers`. |
| `exp` | The experiment's number as a string, such as `"2"`, or `null` if the source does not single one out. |
| `paradigm`, `measure`, `paramSet`, `finalScene`, `justification`, `replication` | A term from the vocabulary. |
| `age` | Mean age in months as a number, or `null` if not reported. |
| `criteria` | The end-of-trial criteria of the test trial, or `null` if the source does not report them. |
| `tests` | Optional. The planned comparisons, see below. |
| `fields` | The values shown in the record, in display order. |

All keys except `tests` are required.

**`criteria`** holds `minLook`, `maxAway` and `maxLook` in seconds. Inside it, `null` means the study had no such criterion. That differs from `"criteria": null`, which means the source says nothing. Add `"maxLookConsecutive": true` when the maximum looking time is counted in consecutive seconds.

**`tests`** has two optional lists: `fb` for the false-belief condition and `tb` for the true-belief control, each comparing expected and unexpected outcomes. Each test cites one passage in `evidence`, and may have a `label` when an experiment has several.

| `kind` | Use it when | Further keys |
|---|---|---|
| `stat` | The source prints the statistic. | `stat`: `"F"` or `"t"`. `df2`: error degrees of freedom. `df1`: 1, for `F` only. `value`: the statistic as printed, with its sign. |
| `null-predicted` | The source says no difference was predicted. | none |
| `not-reported` | The source says the statistic was not reported. | none |
| `na` | The source marks the cell as not applicable. | none |

Only `F` tests with 1 numerator degree of freedom and `t` tests can be coded as `stat` today.

**`fields`** come in two forms.

- A coded value: `group`, `label`, `value`, `evidence`, and optionally `note`. `evidence` is a list of passage ids. `note` is for a caveat about the value. It is shown to the reader and is not evidence.
- A value derived from tests: `group`, `label` and `"tests": "fb"` or `"tests": "tb"`. The build writes the value, including the computed p, and cites the passages of those tests.

Reuse the labels of existing source files, so that the same thing has the same name in every record.

## `sourceFields`

Values about the source itself, such as the main findings of a review. Same form as a coded field. `group` is free text here. They appear on the "Source paper" tab.

## Vocabulary

`shared/vocabulary.js` is the authority. The build prints the allowed terms when it rejects one.

| Key | Terms |
|---|---|
| `paradigm` | `Violation of expectation` |
| `measure` | `Total looking time` |
| `paramSet` | `Standard twofold criterion`, `Variable criteria`, `Fixed looking window` |
| `finalScene` | `Paused`, `Last action looped`, `Not reported` |
| `justification` | `Discussed in the paper`, `None offered`, `Not applicable (standard)`, `Not reported` |
| `replication` | `Failed replication reported`, `Is a replication`, `None reported in this source` |
| field `group` | `Paradigm`, `Measures`, `Parameters`, `Participants`, `Statistical analysis`, `Replication` |
| absence terms | `Not reported in this source`, `Not covered by this source`, `None reported in this source` |

## What the build derives

Do not write these. The build computes them from the summary values.

- Age band, minimum looking band and look-away band, used by the filters and the heatmap.
- The display texts of the three criteria in the table.
- The p value of each `stat` test, two-tailed.
- The result category of each condition. It is "Significant (p < .05)" only if every `stat` test of the condition has p below .05.
- Highlight rectangles and the page count of the PDF.

## Checking a file

```
npm run build-data
```

It prints the number of records and passages when all is well. Otherwise it prints each problem, for example:

```
data/sources/example-2020.json: 1 of 14 passages were not found in papers/example-2020.pdf
  t1-row-3, p.4: 2 familiarization 1 test 5 2 60
```

Fix the quote from the PDF text, add `after` anchors if the wrong occurrence is the issue, or drop the value. Do not change the build to make a quote pass.
