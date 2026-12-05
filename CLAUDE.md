# Rules for working in this repository

This is a local prototype dashboard over a database of infant mindreading experiments. Read `README.md` for what it is and how it works.

## The one rule that matters most

Every value in the database must carry evidence: the page number and the passage, quoted exactly as printed in the source PDF.

- Never write a value without a quote.
- Never paraphrase, tidy or reconstruct a quote. Copy it from the PDF text.
- Never invent a value, a statistic, a sample size or a citation. If the source does not state something, record it as "Not reported in this source".
- If a quote cannot be located by the build, fix the quote or drop the value. Do not weaken the check, skip it, or mark the value as found.

`npm run build-data` is the judge. It looks up every quote in the PDF and fails if one is missing. Work is not done until it passes.

## Data

- The coding lives in `data/sources/<source-id>.json`, one plain JSON file per source PDF. The format is in `docs/source-format.md`. Read it before writing or changing a source file.
- A paper is coded with the `/ingest` command. Its procedure is in `.claude/skills/ingest/SKILL.md`. Keep the steps there and the standing rules here.
- One source PDF has one source file. Ingesting a paper again updates its file. Never create a second file for the same paper.
- `data/studies.json` is generated. Never edit it by hand. Change the source file and rebuild.
- The build is generic. Never put anything about one paper into `scripts/`.
- Source files in `data/sources/` are the user's own data and are ignored by git, like `data/studies.json`. Do not commit them or weaken that ignore rule.
- `papers/` holds source PDFs and is never committed. Do not add PDFs or long excerpts of them anywhere else in the repository.
- New values enter as `"status": "unreviewed"`. Only a person marks a value as reviewed. Never change a value a person has marked as reviewed. Report it instead.
- Use the existing vocabulary for paradigm, measure, parameters and result categories. It is fixed in `shared/vocabulary.js`, and the build rejects other terms. Reuse an existing term before adding a new one, and say so when you add one.
- Store each passage once in the source file and cite it by id. Use `after` anchors when the quoted text occurs more than once on the page.
- Never write a p value into a source file. Code the statistic as printed.
- Record where a value comes from. Every record and every passage names its source. A value taken from a review article is evidence about what the review says, not about the original paper, so mark such a source as `"kind": "review"`.
- Values the dashboard derives, such as p values computed from F or t statistics, must be labelled as computed.

## Code

- Plain HTML, CSS and ES modules. No framework, no bundler, no build step for the front end.
- PDF.js is the only runtime dependency. Ask before adding another.
- Ingest runs inside the user's own Claude Code. Never add code that calls a model API or needs an API key.
- Keep the two stages separate: ingest writes the data file, the dashboard only reads it. The dashboard must never call an AI model or scan PDFs.
- Code used by both the build and the dashboard goes in `shared/`. Do not copy vocabulary terms or formatting into `js/` or `scripts/`.
- `data/example.json` is hand-written and must keep the shape of `data/studies.json`. Update it when that shape changes.
- `mockups/` is a frozen design reference. Do not edit it.

## Commands

```
npm install          # once
npm start            # serve the dashboard at http://localhost:4173
npm run build-data   # rebuild data/studies.json from data/sources/ and verify every quote
npm run pdf-text -- papers/x.pdf [page]   # print the PDF text as the build reads it
npm test             # run the build, check its output, smoke-test the dashboard in a headless browser
```

## Before saying something is done

- Run `npm run build-data` after any change to a source file or the build, and report the counts it prints.
- Run `npm test` and report what passed and what was skipped. The browser test is skipped when no Chrome or Chromium is found.
- If you could not check the result in a browser, say so plainly.
- Do not commit or push unless asked.
