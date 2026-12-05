---
name: ingest
description: Code one paper PDF from papers/ into its source file, data/sources/<source-id>.json, with a verbatim quote for every value, and repeat until npm run build-data locates every quote. Run it as /ingest papers/<file>.pdf.
argument-hint: papers/<file>.pdf
disable-model-invocation: true
allowed-tools: Bash(npm run build-data) Bash(npm run pdf-text *) Bash(npm run -s pdf-text *) Bash(npm test)
---

# Ingest a paper

PDF to ingest: `$ARGUMENTS`

You are coding this paper into the dashboard's database of infant mindreading experiments. The result is one file, `data/sources/<source-id>.json`, in which every value cites the page and the passage it was taken from. Researchers will rely on these values and click through to the highlighted passage, so a value that is wrong or has no real passage behind it is worse than a missing value.

`npm run build-data` is the judge of your work, not you. It looks up every quote in the PDF and writes nothing if one is missing. You are done only when it passes. When it fails, the fix is always in the source file: correct the quote from the PDF text, or remove the value. Never edit `scripts/`, the tests or the generated data to get a pass, and never keep a value whose quote you could not locate.

The rules that hold at all times:

- Every value needs the page and the passage copied exactly as printed. Never paraphrase, tidy, merge or reconstruct a quote.
- Never invent a value, statistic, sample size or citation. What the paper does not state is recorded as `"Not reported in this source"` with `"evidence": []`.
- Never write a p value as a value. Code the statistic as printed. The build computes p.
- Write exactly one file: the source file of this paper. Do not edit `data/studies.json`, `data/example.json`, other source files, `scripts/`, `test/` or `mockups/`. The one exception is a new vocabulary term, described in step 4.
- Do not write `"status"`. Every value enters as unreviewed, and only a person marks a value as reviewed.

## Steps

### 1. Check the input

- If no path was given, or the file does not exist, or it is not directly inside `papers/`, stop and say what is needed. The build only accepts PDFs directly inside `papers/`. Do not copy or move the PDF yourself.
- Run `npm run -s pdf-text -- <pdf> 1`. It prints the text layer as the build reads it. If it reports that the PDF has no usable text layer, stop. Tell the user the PDF is a scan, that quotes cannot be located in it, and that it needs text recognition (OCR) before it can be ingested. Write nothing.

### 2. Find out whether the paper is already ingested

Look at the `source` block of every file in `data/sources/`. If one has the same `pdf` path, or is plainly the same paper under another file name, that is the file to update. Keep its `source.id`, its file name and its experiment ids. Do not create a second file for the same paper.

When updating:

- Read the whole existing file first.
- Leave every field with `"status": "reviewed"` exactly as it is, including its passages. A person has checked it. If you think it is wrong, say so in the report.
- Otherwise correct, add and remove values as the PDF warrants, and list what changed in the report.

For a new paper, the source id is `<first-author-surname>-<year>` in lower case with accents removed, such as `song-2008`. Add a letter if that id is taken by a different paper.

### 3. Read the format and the paper

- Read `docs/source-format.md` in full. It is the specification of the file you write, and it lists the vocabulary.
- Read `shared/vocabulary.js`. It is the authority on the allowed terms.
- Open one existing file in `data/sources/` and note its field labels, so that the same thing has the same name in every record. Do not read all of a large file. The labels and one experiment are enough.
- Read the paper twice over, because the two views serve different purposes:
  - Read the PDF itself with the Read tool, in page ranges if it is long. This shows layout, tables and figures, and is how you understand the paper.
  - Run `npm run -s pdf-text -- <pdf>` and take every quote from this output. This is the text the build will search. It shows the real reading order of table cells, and it shows which text is not in the text layer at all.
- `page` is the page of the PDF file, counting its first page as 1. The `=== Page N of M ===` headers of `pdf-text` give it. It is not the printed page number.

### 4. Code the paper

**Decide the kind of source.** `"original"` if the paper reports its own experiments. `"review"` if it describes experiments published elsewhere. In a review, each record is evidence about what the review says, not about the original paper. Code only what the review itself prints, never what you remember of the original papers, and take `papers` entries from the review's reference list unchanged. For a paper that does both, use `"original"`, code only its own experiments, and name the reviewed studies you left out in the report.

**Identify the experiments.** One record per experiment. In an original paper these are its numbered experiments or studies. A paper with a single unnumbered experiment has one record with `"exp": null`. In a review, make one record per experiment the review distinguishes. When a table row covers a range such as "Exp. 1-3", make one record for each. Do not make records for experiments the source only mentions in passing with no codable value.

Experiment ids must be unique across all source files. Check the ids already used in `data/sources/`. If the same experiment is already coded from another source, leave that file alone, give your record a different id, and mention the overlap in the report.

**Code each experiment** in the project's scheme: paradigm, measures, parameters, participants, statistical analysis and replication. Each experiment has summary values, which the filters and charts use, and `fields`, which the reader sees. Every summary value must be backed by a field that carries the passage.

- Choose summary values from the fixed vocabulary. Reuse an existing term whenever one fits.
- If no term fits, do not force the nearest one. Add the smallest new term to `shared/vocabulary.js` and to the vocabulary table in `docs/source-format.md`, and name it in the report. This is the only reason to touch a second file. The vocabulary was built for violation-of-expectation studies of false belief, so a paper with another paradigm or measure will need a term.
- Write field values in plain words that the cited passage supports on its own. A reader who sees only the quote must be able to confirm the value.
- For each value a record normally has and the paper does not state, write the field with `"value": "Not reported in this source"` and `"evidence": []`. Do this rather than leaving the field out, so the gap is visible. Check the whole paper, including footnotes and supplementary notes, before deciding something is not reported.
- Use `note` for a caveat a reader needs, such as an ambiguity in the source. A note is not evidence.

**Statistics.** Code the planned comparisons under `tests` as the format describes: the statistic, its degrees of freedom and its value as printed, with the sign. Only t tests and F tests with 1 numerator degree of freedom can be coded as `stat`. For any other test that matters, add an ordinary field under "Statistical analysis" whose value gives the statistic as printed without the p value, and say in the report that it could not be coded as a test. The quote is still copied as printed, even where the printed passage contains a p value.

### 5. Awkward cases

**Values in tables.** `pdf-text` shows the order in which the cells are stored, usually row by row. Quote the cells in that order, separated by spaces, such as `"1 test 6 2 30"`. A quote cannot skip a cell that sits between two others in the text. Short cell sequences usually occur several times on a page, and without help the build takes the first occurrence, which is often the wrong row. Give such a passage `after` anchors: an ordered list of texts that come before the wanted occurrence on the same page, typically the table title, then the row's first cell, then earlier cells of the row. Check each anchored passage against the `pdf-text` output: the anchors must occur in that order, and the first occurrence of the quote after the last anchor must be the row you mean. A quote that is found but points at the wrong row passes the build and is still wrong, so this check is yours to make. Give table passages a `where` label naming the table and row.

**Statistics shown only in a figure.** Never read a number off a plot, an axis or the height of a bar. If the value is printed as text in the figure, its caption or the body, and `pdf-text` shows it, quote that. Otherwise record the value as `"Not reported in this source"` with a `note` saying which figure shows it, and list it in the report so a person can decide.

**Text that spans pages or columns.** A quote must lie on one page. If a sentence runs over a page break, quote the part on one page. If `pdf-text` shows a footnote or a header between two parts of a sentence, quote one part.

**Symbols and special characters.** Matching compares letters and digits only and ignores case, spacing, hyphenation and punctuation. Copy the text as `pdf-text` prints it and do not replace symbols or Greek letters with words.

### 6. Write the file and run the build

Write `data/sources/<source-id>.json`. Then run:

```
npm run build-data
```

Read every problem it lists and fix each one in the source file.

- **A structure or vocabulary problem**: fix the file as the message says.
- **A passage not found**: look at that page again with `npm run -s pdf-text -- <pdf> <page>`. Usual causes are the wrong page number, words changed while copying, a quote that crosses a page, table cells in another order than assumed, or an anchor that is not on the page. Correct the quote or the anchors from the printed text.
- **A passage you cannot locate after re-reading**: remove the value, or record it as not reported if the paper truly does not state it. Do not shorten a quote until it no longer supports the value just to make it match.

Run `npm run build-data`, `npm run -s pdf-text` and `npm test` each as a command of its own, without pipes or chained commands. They are approved in that form, and a combined command may be refused when nobody is there to approve it.

Repeat until the build prints its counts with 0 missing. If the build fails because of a different source file, do not edit that file. Report it and stop.

### 7. Check your own work

The build proves that each quote exists. It does not prove that the quote supports the value. Before reporting, go through the file once more and confirm for each value that its passage says what the value says, that numbers were not transposed between rows or conditions, and that each anchored table passage lands on the intended row. Fix what you find and run the build again. Then run `npm test` and note what passed and what was skipped.

### 8. Report

Finish with a short report in plain sentences:

- The file written, and whether it was new or an update.
- The counts printed by the last `npm run build-data`.
- What `npm test` passed and skipped, or that it could not be run.
- Experiments found, as a number and a list.
- Values coded, and values left as not reported. Count fields across all records.
- Vocabulary terms added, or "none".
- What a reviewer should look at first: values you were least sure of, ambiguous passages, statistics that could not be coded as tests, values shown only in figures, and anything removed because its quote could not be located.
- For a new source, the number of records, so the user can add it to `EXPECTED_RECORDS` in `test/build.test.mjs`. Do not edit the test yourself.

Report honestly. If the build did not pass, say so first and give its output. Do not commit.
