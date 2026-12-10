<img src="docs/images/logo.png" alt="Blindata logo: a bar chart whose last bar is a question mark, above the words blind data." width="160">

# Blindata: chart description checker and evidence explorer

Blindata helps a blind or low-vision reader check a chart's text description
against the chart's data. A rule-based checker finds the mistakes and gives the
correct values. Then you can look into each mistake and ask questions about the
data. The checker never uses AI. AI is used only for your own typed questions
and for reading values from a chart image or a PDF page.

The project has two front ends that share the same checker:

| Front end | Where | AI |
| --- | --- | --- |
| **Web page** (`web/`) | Public, no install, no account: <https://ucla-cs188-fall26.github.io/blindata/app/> | Claude, through the team's AI server (`server/`) |
| **Chrome extension** (`extension/`) | Load unpacked in Chrome or Edge; try it without installing at <https://ucla-cs188-fall26.github.io/blindata/try-extension/> | None |

## Quick start

There are two ways to run Blindata. Both cover the two core scenarios: check a
chart description, then look into a mistake and ask questions about the data.
Option A takes about a minute. Option B takes a few minutes.

### Option A: online, nothing to install

1. Open <https://ucla-cs188-fall26.github.io/blindata/app/> in any browser.
2. **Scenario 1, check a description.** The example "Fruit sales, description
   with mistakes" is already loaded. Press **Check description** at the end of
   section 1. Expect: "This description has 3 mistakes. The correct values are
   listed below. Also: 1 cannot be checked with numbers."
3. **Scenario 2, look into a mistake and ask about the data.** Under
   **2. Results**, every mistake has a "Correct, from the data" line. In
   **4. Ask about the data**:
   - **Choose a question** (no AI): keep "What are the mistakes in the
     description?" and press **Ask**. The answer appears right under it.
   - **Compare two categories** (no AI): keep Jan and Feb and press
     **Compare**. Expect "For apples, Jan is 10 and Feb is 14. Change from Jan
     to Feb: 4; percentage change: 40.0%."
   - **Ask the AI a question** (Claude, no account or key needed): type, for
     example, "Which month had the most apples?" and press **Ask the AI**.
   **5. Source data** shows the original table.

A tutorial at the top of the page explains every section. The Chrome extension
can be tried the same way at <https://ucla-cs188-fall26.github.io/blindata/try-extension/>.
The project website is <https://ucla-cs188-fall26.github.io/blindata/>.

### Option B: on your computer

You need Python 3.9 or newer and Git. No pip packages, no Node.js, no API key.

```bash
git clone https://github.com/ucla-cs188-fall26/blindata.git
cd blindata
python3 -m http.server 8770 --bind 127.0.0.1 --directory docs
```

On Windows, use `python` in place of `python3`. Open
<http://127.0.0.1:8770/app/> and follow the same steps as Option A. The check,
the questions without AI and the comparison work without internet. The AI parts
work too while you are online. Press **Ctrl+C** in the terminal to stop.

## Use the checker in the terminal

Run the original checker on both built-in descriptions:

```bash
python3 checker.py
```

Or check a specific data/description pair:

```bash
python3 checker.py examples/chart1_data.csv examples/chart1_description_wrong.txt
```

Start an interactive conversation about the same report:

```bash
python3 interactive_agent.py examples/chart1_data.csv examples/chart1_description_wrong.txt
```

This prints the checker findings, then accepts questions at the `You:` prompt.
Use `help` for offline commands and `quit` to exit. Set
`BLINDATA_AGENT_MODE=rules` to keep it offline. The optional OpenAI mode is
described in [README_AGENT.md](README_AGENT.md).

## Prepare your own input files

Supported formats are CSV, TSV, tab-separated or whitespace-aligned pasted text,
JSON label/series objects, JSON row objects, and supported Vega-Lite specs with
inline `data.values`. On the web page, choose **JSON or Vega-Lite** for a Vega-Lite spec.
See [examples/README.md](examples/README.md) for sample files in every format.

For CSV or TSV, include a header, put category labels in the first column, and
use numeric values in the remaining series columns. Include at least one data
row and one series, with a value for every category in every series. Store
file-based descriptions as UTF-8 text.

Reports describe details that are consistent with or conflict with the supplied
data, claims the data cannot assess, and potentially missing items. These are
rule-based checks, not a guarantee that every statement is correct. For example,
overall trends compare endpoints, while continuous/steady trends
check adjacent intervals. Maximum and minimum claims recognize common synonyms
and month abbreviations; see [the supported vocabulary](docs/constraints.md). The core numeric check does not
associate a number with its claimed series or category: it reports whether the
number appears among the source values, but does not count that as support or a
conflict. Model explanations can also be wrong; inspect the original source
evidence.

## Run the tests

```bash
python3 -m unittest discover -v
node web/test.js
```

The first command runs the Python tests; the second runs the web checker tests
(see [Run the web tests](#run-the-web-tests)). The Python tests need only Python. The web
tests need [Node.js](https://nodejs.org/), with no packages.

The suite covers the checker adapter, evidence operations, simulated LLM tool
calls, API error handling, and local HTTP integration across all seven example
formats. It requires no API key and makes no external API calls. The HTTP tests
start a temporary server on an available local port. Live model access and
screen-reader usability studies are separate from these automated tests.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| `python3` not found | On Windows, use `python`. Otherwise install Python 3.9 or newer from [python.org](https://www.python.org/downloads/) and reopen the terminal. |
| Browser cannot connect to `127.0.0.1:8770` | Keep the `http.server` command running in its terminal, and open `http://127.0.0.1:8770/app/` with `/app/` at the end. |
| `Address already in use` | Another server uses port 8770. Stop it with Ctrl+C, or use another port, for example `8771`. AI works only on GitHub Pages and port 8770. |
| The AI part says it is unavailable | The check, **Choose a question** and **Compare two categories** still work without AI. |
| Page shows old wording | Refresh the page (hard refresh if necessary). |

## For developers

The sections below are for changing and publishing the code.

## The web page (`web/`)

`web/app.html` is the whole page: HTML, styles and the page script. It reuses
`web/checker.js`, the JavaScript port of `checker.py`. Its sections are:

1. **Enter the chart data and description**: examples, data format, data file,
   and **No data? Read it from a chart image or PDF** (AI).
2. **Results**: a plain-language verdict, then findings grouped as Mistakes,
   Missing from the description, Cannot be checked and Correct statements. Each
   mistake has a "Correct, from the data" line. **Copy all results** copies the
   whole report.
3. **Accurate description**: written from the data by rules, without AI.
4. **Ask about the data**: **Ask the AI a question** (AI), **Choose a question**
   and **Compare two categories** (no AI). Each answer appears right under the
   question and is also kept in "All questions and answers".
5. **Source data**: the data table and a text description of the bar chart.

Everything is shown open under headings (h1 to h4) for screen-reader heading
navigation; the only buttons are actions (Check description, Ask, Compare, copy).

### Where the AI comes from

The checker itself never uses AI. The two AI features (typed questions, and
reading values from a chart image or one PDF page) call Claude
(`claude-sonnet-5-5`) in one of three ways, chosen automatically:

| Where the page runs | How AI works |
| --- | --- |
| GitHub Pages (normal case) | Through the Cloudflare Worker in [`server/`](server/README.md), which keeps the Claude API key as a secret. The page's `AI_PROXY_URL` constant points to it. |
| As a Claude artifact | On the viewer's own Claude account (the page asks permission first). |
| Anywhere with `AI_PROXY_URL` empty | A **Turn on AI for testing** box takes a Claude API key that stays only in that tab's memory. |

PDF pages are drawn with pdf.js (`web/vendor/`, Apache-2.0) and sent as an
image. Values read from an image are estimates, and the page says so.

### Build and publish

The page is published from `docs/`, which GitHub Pages serves. After changing
`web/app.html`, `web/checker.js` or anything in `extension/`, rebuild and commit
the generated files:

```bash
node web/build.js
```

It writes `docs/app/` (the checker page plus pdf.js), `docs/try-extension/`
(the extension preview, built from `extension/demo/demo.html` and
`extension/panel.*`), and `web/dist/` for local testing (not committed).
To try the published version locally:

```bash
python3 -m http.server 8770 --bind 127.0.0.1 --directory docs
```

Then open <http://127.0.0.1:8770/app/>. The AI server accepts requests from
GitHub Pages and from `http://127.0.0.1:8770`, so AI works locally on that port.

`web/checker.js` and `extension/checker.js` must stay identical:

```bash
cp web/checker.js extension/checker.js
```

### Run the web tests

```bash
node web/test.js
```

This checks `web/checker.js` against the same cases and examples as the Python
checker. It needs Node.js but no packages and no network.

## Run the project website locally

The project website (`docs/`) has the problem statement and links to the
checker and the extension preview. Open
[`docs/index.html`](docs/index.html) directly in a browser, or serve it locally
with these steps.

1. Clone the repository and enter its folder. If you already have a copy,
   open a terminal in that folder.

   ```bash
   git clone https://github.com/ucla-cs188-fall26/blindata.git
   cd blindata
   ```

2. Start the static server. On Windows, use `python` in place of `python3`.

   ```bash
   python3 -m http.server 8770 --bind 127.0.0.1 --directory docs
   ```

3. Open [http://127.0.0.1:8770/](http://127.0.0.1:8770/) in your browser.
   Press **Ctrl+C** in the terminal to stop the server.

GitHub Pages is turned on (**Settings → Pages**: **Deploy from a branch**,
**main**, **/docs**). Every push to `main` republishes the site within a couple
of minutes at <https://ucla-cs188-fall26.github.io/blindata/>.


## Repository layout

| Path | Purpose |
| --- | --- |
| `checker.py` | Original data loading, facts, constraint checks, and report CLI. |
| `interactive_agent.py` | Checker adapter, local evidence operations, and interactive CLI. |
| `llm_agent.py` | Responses API client and read-only tool orchestration. |
| `agent_web.py` | First version: a local Python web app (not needed for the web page). |
| `agent_ui.html`, `static/agent_ui.js` | The first version's interface. |
| `examples/` | Equivalent data formats and descriptions with known findings. |
| `web/app.html`, `web/checker.js` | Public web page and the JavaScript port of the checker. |
| `web/build.js`, `web/test.js` | Builds `docs/app/` and `docs/try-extension/`; tests `web/checker.js`. |
| `web/vendor/` | pdf.js, used only to read PDF pages. |
| `extension/` | Chrome extension (side panel) and its demo page; see [extension/README.md](extension/README.md). |
| `server/` | Cloudflare Worker that lets the public page use Claude; see [server/README.md](server/README.md). |
| `docs/` | GitHub Pages site. `docs/app/` and `docs/try-extension/` are generated by `node web/build.js`. |
| `docs/constraints.md` | Constraints and checker behavior. |
| `test_*.py` | Offline unit and HTTP integration tests. |
| `README_AGENT.md` | Documentation of the Python agent and the first version. |
