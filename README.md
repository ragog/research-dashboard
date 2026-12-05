# Infant mindreading evidence dashboard

A prototype dashboard for getting a synoptic view of experimental studies on infant mindreading.

## What it is

The dashboard shows a database of experiments. You can filter them by paradigm, measures, parameters, participants, statistical results and replication status.

Every value in the database carries its evidence. Click a value and the dashboard opens the source PDF at the right page, with the passage it was taken from highlighted.

It runs locally in a browser. It is plain HTML and JavaScript, with no framework and no build step.

## Getting started

Follow these steps in order. They take you from nothing installed to your own paper showing in the dashboard.

### What you need first

| You need | Why | Check it is there |
|---|---|---|
| [Node.js](https://nodejs.org) 22.13 or newer | Runs the dashboard and the build | `node --version` |
| [Git](https://git-scm.com) | Downloads this project | `git --version` |
| A current web browser | Shows the dashboard | Chrome, Edge, Firefox or Safari |
| [Claude Code](https://claude.com/claude-code), signed in with your Claude subscription | Reads a paper and codes it. Only needed to add papers. | `claude --version` |
| The PDF of each paper you want to add | The source of the data and of every highlight | It must have real text, not scanned images |

You can run steps 1 to 3 without Claude Code. It is only needed from step 4.

No API key is needed. Adding a paper uses the Claude Code you already have, under your subscription and its usage limits.

### 1. Download the project and install it

```
git clone https://github.com/ragog/research-dashboard.git
cd research-dashboard
npm install
```

### 2. Start the dashboard

```
npm start
```

Leave this running. To stop it later, press Ctrl+C in that terminal.

### 3. Open it

Go to http://localhost:4173 in your browser.

You will see a small example dataset under a banner that says so. Everything in it is made up. It is there so you can try the filters, charts and record view before adding anything.

### 4. Add your first paper

Copy the PDF into the `papers/` folder. Create the folder if it is not there. Give the file a short name without spaces, for example `papers/smith-2020.pdf`.

### 5. Let Claude Code read the paper

Open a second terminal in the project folder and start Claude Code:

```
claude
```

Then type this inside Claude Code, with your own file name:

```
/ingest papers/smith-2020.pdf
```

Claude reads the PDF, writes one file in `data/sources/`, and checks every quoted passage against the PDF. It repeats until the check passes, then prints a short report. Read the report. It lists anything a person should look at first.

### 6. See your data

Reload the browser page. Your paper replaces the example data, and the banner goes away.

Click an experiment, then any value, to see the passage it came from highlighted in the PDF.

### If something goes wrong

| What you see | What to do |
|---|---|
| `npm install` or `npm start` reports a syntax or engine error | Your Node.js is too old. Install 22.13 or newer. |
| "address already in use" on `npm start` | Another program uses the port. Run `PORT=8080 npm start` and open http://localhost:8080. |
| "the source PDF is missing" from the build | A file in `data/sources/` has no matching PDF in `papers/`. Put the PDF back, or remove that file. |
| The dashboard still shows example data | The build did not pass. Run `npm run build-data` and read its message. |
| `/ingest` is not recognised | Start `claude` from inside the project folder, not from another one. |
| `/ingest` says the PDF has no text | The PDF is a scan. It needs text recognition before it can be used. |

## How it works

There are two separate stages. Keeping them apart is the main design idea.

![Workflow: five ingest steps run once per paper, then the dashboard reads the resulting data file](docs/workflow.svg)

1. **Ingest** turns a paper into structured records. Each record is one experiment. Each value comes with the exact passage that supports it. A script then searches for every passage in the PDF and stores where it sits on the page. If a passage cannot be found, the build fails.
2. **The dashboard** only reads `data/studies.json`. Starting the server does not scan PDFs and does not call any AI model, so browsing is instant.

This means a value can only reach the dashboard if its quoted passage really exists in the PDF.

## What a fresh clone shows

Data is not stored in this repository. The source PDFs in `papers/`, the coding of each paper in `data/sources/` and the generated `data/studies.json` are all ignored by git, so your own data stays on your machine.

A fresh clone therefore has no data of its own. So that you can see the dashboard working straight away, it shows a small example dataset instead, under a banner that says so.

To see highlights in the PDF viewer, each source PDF must be in `papers/` under the file name its source file refers to. Without the PDF, a dashboard that has data still works and shows the quoted passages as text.

### The example data

`data/example.json` is the one dashboard data file that is committed. It holds 6 experiments from 3 papers, described by one review.

**All of it is made up.** The papers, authors, journals, values, statistics and quoted passages do not exist. They are dated in the 2090s and titled as inventions so that nobody mistakes them for findings. The values reuse the dashboard's existing vocabulary, so every filter, both charts and the table have something to show.

- **Load order.** The dashboard reads `data/studies.json` first. Only when that file is missing or has no experiments does it read `data/example.json`. The two are never merged.
- **Banner.** While the example is showing, a banner at the top says it is example data and how to replace it.
- **Replacing it.** Run `npm run build-data` with your own paper and reload. Your data then takes precedence and the banner goes away. See [Adding to the data](#adding-to-the-data).
- **The build leaves it alone.** `npm run build-data` writes only `data/studies.json`. It never reads or writes the example. The example is written by hand, not generated.
- **Evidence without a PDF.** The example ships no PDF. Its evidence carries a page number and a quote, and the viewer pane says there is no PDF and points to the quoted text. This was chosen over committing a self-made PDF because it is simpler and keeps the rule that no PDF lives in the repository. It means the example does not demonstrate highlighting on a page. That needs a real paper in `papers/`.
- **No quote check.** Example quotes are not verified against anything, because there is nothing to verify them against. The rule that every quote must be found in its PDF applies to everything `npm run build-data` produces.
- **Broken data.** If `data/studies.json` exists but is not valid JSON, the dashboard reports that instead of quietly showing the example.

If the example file is also missing, the overview and the "Source paper" tab show a "No data yet" message with the steps to add a paper.

## Commands

| Command | What it does | When to run it |
|---|---|---|
| `npm install` | Installs PDF.js, the only dependency | Once, after cloning |
| `npm start` | Serves the dashboard at http://localhost:4173 | Every time you want to use it |
| `/ingest papers/<file>.pdf` | Typed inside Claude Code, not in the shell. Codes one paper into `data/sources/<source-id>.json` and repeats until the build passes | Once per paper, after putting its PDF in `papers/` |
| `npm run build-data` | Rebuilds `data/studies.json` from `data/sources/` and verifies every passage against the PDFs | After changing a source file or adding a paper |
| `npm run pdf-text -- papers/<file>.pdf [page]` | Prints the text of a PDF page by page, in the order the build reads it. Fails if the PDF has no text layer | When a quote is not found, or before coding a table |
| `npm test` | Runs the build and checks its output, then smoke-tests the dashboard in a headless browser | After changing code or a source file |
| `PORT=8080 npm start` | Same as `npm start` on another port | If port 4173 is taken |

After `npm run build-data`, reload the browser page. The server does not need a restart.

`npm test` needs no extra packages. The browser part uses a Chrome or Chromium already on the machine and is skipped if there is none. Set `CHROME_PATH` to point at one. The parts that need a coded paper use whatever is in `data/sources/` and `papers/`, and are skipped on a fresh clone that has none.

## Adding to the data

### What can be added

- **More experiments**, from new papers or from papers already covered.
- **More fields per experiment**, for example sample size, exclusions, effect size, or coder type.
- **Replication links** between an original experiment and an attempt to replicate it.
- **Better sources for existing records**: coding the original papers directly, so that evidence points into them.

### Where the coding lives

Each source PDF has one source file, `data/sources/<source-id>.json`. It is plain JSON: the values coded from that PDF, and for each value the page and the passage as printed. These files are written by the `/ingest` command or by hand. They are your own data and are ignored by git.

The format, its rules and its fixed vocabulary are described in [docs/source-format.md](docs/source-format.md). In short:

```json
{
  "schema": 1,
  "source": { "id": "song-2008", "kind": "original", "citation": "…", "short": "…", "pdf": "papers/song-2008.pdf" },
  "papers": { "song2008": { "cite": "…", "title": "…", "journal": "…", "year": 2008 } },
  "passages": {
    "test-row": { "page": 3, "quote": "1 test 6 2 30", "where": "Table 2, test trial", "after": ["Table 2", "Song and Baillargeon (2008)"] }
  },
  "experiments": [
    {
      "id": "song2008-e1", "paper": "song2008", "exp": "1",
      "…": "summary values used by the filters, charts and table",
      "fields": [
        { "group": "Parameters", "label": "Minimum looking time, test trial", "value": "6 s cumulative", "evidence": ["test-row"] }
      ]
    }
  ]
}
```

- **Passages are stored once** and cited by id, so one table row can support several values.
- **`after`** lists texts that come before the wanted passage on the page. It picks the right one when the same text occurs several times, as table cells often do.
- **Statistics are coded as printed.** The build computes the p values and labels them as computed.
- **Vocabulary is fixed.** Paradigm, measure, criteria and result categories come from `shared/vocabulary.js`. The build rejects other terms.

### What the build does

`npm run build-data` knows nothing about any one paper. For every file in `data/sources/` it:

1. checks the structure and the vocabulary,
2. looks up every passage in the source's PDF and records where it sits on the page,
3. computes the derived values: bands, result categories and p values,
4. writes `data/studies.json`.

If a file breaks a rule, a PDF is missing or a passage is not found, the build lists the problems and writes nothing.

In `data/studies.json`, each record names its source, and each field cites its passages by id:

```json
{
  "sources": [{ "id": "rubio-fernandez-2019", "pdf": "papers/rubio-fernandez-2019.pdf", "pages": 12, "fields": [] }],
  "passages": {
    "rubio-fernandez-2019:t2-song2008a-test": {
      "source": "rubio-fernandez-2019", "page": 3, "quote": "1 test 6 2 30",
      "where": "Table 2, Song and Baillargeon (2008), test trial",
      "rects": [[179.28, 388.17, 231.03, 7.65]]
    }
  },
  "experiments": [{
    "id": "song2008a-e1", "source": "rubio-fernandez-2019",
    "fields": [{
      "group": "Parameters", "label": "Minimum looking time, test trial", "value": "6 s cumulative",
      "evidence": ["rubio-fernandez-2019:t2-song2008a-test"], "status": "unreviewed"
    }]
  }]
}
```

The viewer opens the PDF of the source that the selected passage names, so records from different PDFs can sit side by side.

Do not edit `data/studies.json` by hand. It is generated, and the next build overwrites it. It is also ignored by git, so it is never committed.

`data/example.json` has the same shape, plus `"example": true` at the top, which is what turns the banner on. Its passages have empty `rects` because there is no PDF to locate the quotes in.

### How to add a paper

Coding a paper is done by [Claude Code](https://claude.com/claude-code), the tool you may already use on your machine. It runs under your own Claude login. No API key is needed and nothing in this repository calls a model.

1. Put the PDF in `papers/`. This folder is ignored by git, so PDFs are never committed.
2. Start Claude Code in this folder and type the command with the path of the PDF:

   ```
   claude
   /ingest papers/song-2008.pdf
   ```

3. Wait for the report. Claude reads the paper, writes `data/sources/<source-id>.json` and runs `npm run build-data`. If a quote is not found it re-reads the PDF and corrects the quote or removes the value, and it repeats this until the build passes.
4. Read the report. It lists the experiments found, the values coded, the values left as not reported, any vocabulary terms added, and what a reviewer should look at first.
5. Add the number of records for the new source to `EXPECTED_RECORDS` in `test/build.test.mjs`, and run `npm test`.
6. Reload the dashboard.

What to expect:

- **The build decides, not the model.** The command tells Claude what to do. `npm run build-data` decides whether the result stands, and a value whose quote is not in the PDF cannot get through.
- **The build checks that a quote exists, not that it supports the value.** Every value enters as "Not yet reviewed". Check the values against their highlighted passages in the dashboard.
- **One file is written.** The command writes the source file of that paper and nothing else. The one exception is a new vocabulary term in `shared/vocabulary.js`, which the report names.
- **Running it again updates the file.** A paper that already has a source file is updated in place. No second file is made.
- **Scanned PDFs are refused.** If the PDF has no text layer the command stops and says so.
- **Review articles are marked.** A paper that describes other people's experiments is coded as `"kind": "review"`, so its evidence is shown as evidence about what the review says.

The procedure itself is in `.claude/skills/ingest/SKILL.md`. Change it there if the coding should work differently.

### Several papers at once

Claude Code can run the command without the interactive screen, one paper per run:

```
for pdf in papers/*.pdf; do
  claude -p "/ingest $pdf" --permission-mode acceptEdits
done
```

- `-p` runs one prompt and exits. `--permission-mode acceptEdits` lets it write the source file without asking. The command itself is allowed to run `npm run build-data`, `npm run pdf-text` and `npm test`. Anything else that would need your approval is denied.
- Each run prints its report. Redirect it to a file per paper if you want to keep it.
- **This uses your Claude subscription, and its usage limits apply.** A long paper uses a good share of a session's allowance, and a batch can exhaust it. Runs that start after the limit is reached fail until it resets.
- **Check that no API key is set.** If `ANTHROPIC_API_KEY` is in your environment, `claude -p` uses it and the run is billed to that key. Run `unset ANTHROPIC_API_KEY` first to use your subscription.
- Do not add `--bare`. It skips the project's commands and needs an API key.
- A paper that is already ingested is coded again and its file updated. Leave such PDFs out of the loop if you do not want that.

### Coding a paper by hand

A source file can still be written by hand. Follow [docs/source-format.md](docs/source-format.md), then run `npm run build-data`. It reports how many passages were located and stops with a list if any are missing.

Passages are matched on letters and digits only. Line breaks, hyphenation and spacing in the PDF do not matter, but the wording must be exact. `npm run pdf-text -- papers/<file>.pdf 3` prints page 3 as the build reads it, which shows the order of table cells.

### Workflow

An AI model is used once per paper, at ingest time only:

1. **Drop** a PDF into `papers/`.
2. **Extract.** `/ingest` in Claude Code reads the PDF with the fixed coding scheme and writes the source file: values plus the exact supporting passage for each.
3. **Verify.** `npm run build-data` searches for each passage in the PDF. If one is not found, nothing is written.
4. **Review.** A person accepts, edits or rejects each value in the browser, seeing flagged ones first.
5. **Publish.** Accepted values are marked as reviewed and appear so in the dashboard.

Step 4 is not built yet. Until it is, every value appears in the dashboard as "Not yet reviewed".

## Project layout

| Path | Contents |
|---|---|
| `index.html`, `css/`, `js/` | The dashboard |
| `js/app.js` | Overview, filters, charts, table and record screen |
| `js/viewer.js` | PDF viewer and highlight drawing. Loads the PDF of the source being shown. |
| `shared/vocabulary.js` | Fixed vocabulary, filter list and band edges. Used by the build and the dashboard. |
| `shared/format.js` | How statistics and p values are printed. Used by both. |
| `shared/filters.js` | Filter logic, free of the page so it can be tested |
| `data/sources/<source-id>.json` | The coding of one source PDF. Written by `/ingest` or by hand. Not in git. |
| `.claude/skills/ingest/SKILL.md` | The `/ingest` command: the step-by-step procedure Claude Code follows to code a paper |
| `data/studies.json` | The database the dashboard reads. Generated. Not in git. |
| `data/example.json` | Made-up example data, shown when there is no `data/studies.json`. Hand-written. Committed. |
| `scripts/build-data.mjs` | The build command: reads the source files, writes `data/studies.json` |
| `scripts/lib/build.mjs` | The build steps, generic over sources |
| `scripts/lib/validate.mjs` | Structure and vocabulary check of a source file |
| `scripts/pdf-text.mjs` | Prints the text of a PDF as the build reads it |
| `scripts/lib/pdf.mjs`, `scripts/lib/match.mjs` | Find quoted passages in a PDF and compute highlight rectangles |
| `scripts/lib/derive.mjs`, `scripts/lib/stats.mjs` | Derived values: bands, result categories, p values from F and t |
| `test/` | Checks run by `npm test` |
| `server.js` | Small local web server, no dependencies |
| `papers/` | Source PDFs. Not in git. |
| `docs/source-format.md` | The source file format |
| `docs/workflow.svg` | The workflow diagram shown above |
| `mockups/` | The original static design mockups |

## Known limits

- Scanned PDFs without a text layer cannot be matched or highlighted. They would need text recognition first. `/ingest` stops and says so when it meets one.
- The vocabulary, the filters and the overview charts are tailored to the first source: violation-of-expectation studies of false belief. A broader corpus will need more terms in `shared/vocabulary.js`, and summary values beyond looking-time criteria.
- An experiment is coded from one source. Combining a review's account of an experiment with the original paper's in one record is not supported yet.
- p values are computed only for t tests and for F tests with 1 numerator degree of freedom.
- This is a local prototype. It has no user accounts and is not set up for public hosting. Sharing copyrighted PDFs would need to be settled first.
