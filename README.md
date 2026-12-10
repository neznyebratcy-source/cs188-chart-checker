<img src="docs/images/logo.png" alt="Blindata logo: a bar chart whose last bar is a question mark, above the words blind data." width="160">

# Blindata: chart description checker and evidence explorer

Blindata helps a blind or low-vision reader compare a chart's text description
with its underlying data, then investigate the results through an interactive
agent. The existing checker runs first; the agent explains findings and retrieves
original data evidence. You can use the entire workflow offline, or enable an
AI model for natural-language follow-up questions.

The project has three front ends that share the same rule-based checker:

| Front end | Where | AI |
| --- | --- | --- |
| **Web page** (`web/`) | Public, no install, no account: <https://ucla-cs188-fall26.github.io/blindata/app/> | Claude, through the team's AI server (`server/`) |
| **Chrome extension** (`extension/`) | Load unpacked in Chrome or Edge; try it without installing at <https://ucla-cs188-fall26.github.io/blindata/try-extension/> | None |
| **Python app** (`agent_web.py`), first version | Runs on your computer at `http://127.0.0.1:8765` (sections 1 to 8 below) | Optional OpenAI model |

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

### The first version (Python app)

Before the walkthroughs with blind users we built a first version as a Python
app with a different design, where every finding is a button. It still works
and shares `checker.py` with the terminal tools and tests. Sections 1 to 8
below explain how to install and run it. You don't need it for the two
scenarios above.

## 1. Install the prerequisites

You need:

- **Python 3.9 or newer.** Install from [python.org](https://www.python.org/downloads/).
- **Git.** Install from [git-scm.com](https://git-scm.com/downloads).
- A web browser for the web interface.
- Optional: an OpenAI API key with available quota and access to the configured
  model, if you want LLM follow-up questions.

Check your installation in a terminal:

```bash
git --version
python3 --version
```

On Windows, use `python` instead of `python3` in every command below. If neither
command is available, finish installing Python and reopen your terminal.

The Python app uses only the Python standard library. **No pip packages, frontend
build, or separate agent installation are required.** Node.js is needed only to
rebuild or test the public web page (see [The web page](#the-web-page-web)).

## 2. Download the entire project

```bash
git clone https://github.com/ucla-cs188-fall26/blindata.git
cd blindata
```

If you already cloned it, open a terminal in that folder and update it:

```bash
git pull --ff-only
```

Run all remaining commands from this repository directory. Keep `static/`,
`agent_ui.html`, and the Python files together.

## 3. Start the Python app offline

Start here to confirm the complete local workflow works without an API key.

On macOS or Linux:

```bash
export BLINDATA_AGENT_MODE=rules
python3 agent_web.py
```

On Windows PowerShell:

```powershell
$env:BLINDATA_AGENT_MODE = 'rules'
python agent_web.py
```

Leave the terminal running and open [http://127.0.0.1:8765](http://127.0.0.1:8765).
Open this address through the Python server; opening `agent_ui.html` directly
will not start the backend. Press **Ctrl+C** in the terminal to stop the server.

## 4. Complete an end-to-end example

1. In the web page, select **CSV** as the data format.
2. Paste the following into **Reference chart data** (the page also includes
   this sample by default):

   ```csv
   Month,Sales
   Jan,100
   Feb,120
   Mar,90
   Apr,150
   ```

3. Paste this into **Accessible description**:

   ```text
   Sales peak in March. Sales rise overall.
   ```

4. Click **Run verification**. The backend loads the data, computes facts, and
   calls the existing checker's rules. Expect one contradicted peak claim
   (the actual peak is 150 in April) and one verified overall trend claim
   (100 in January to 150 in April).
5. Click a finding button to explore its explanation and evidence. The most
   recently activated button keeps a gold border.
6. Enter `compare sales February and March` in **Your question**, then click
   **Ask**. Expect values of 120 and 90, a change of -30, and a percentage
   change of -25.0%. The source evidence table shows the original data points.
7. Try **Show summary**, **Show evidence**, and **Suggested description**.
   Suggested text is labeled separately from your original description.
8. Replace the sample with your own data and description, then click
   **Run verification** again to create a new report and conversation.

In offline mode, use supported commands such as `summary`, `why 1`,
`show original values for sales`, `compare sales February and March`,
`maximum sales`, and `corrected description`.

In the Python app, the data must come from the chart's underlying table or
supported specification; it does not extract values from a chart screenshot or
image. The web page can read values from a chart image or PDF page with AI
(see [The web page](#the-web-page-web)).

## 5. Enable LLM follow-up questions in the Python app (optional)

This is only for the Python app. The online web page already has AI and needs
no key. Create a key in [OpenAI Platform API Keys](https://platform.openai.com/api-keys).
Set it in the **same terminal that starts the server**. The client reads
`OPENAI_API_KEY` from the process environment; it does not automatically load a
`.env` file. See the [official OpenAI quickstart](https://developers.openai.com/api/docs/quickstart).

Stop any running server with **Ctrl+C**, then run the following.

On macOS or Linux:

```bash
export OPENAI_API_KEY='replace-with-your-api-key'
export BLINDATA_AGENT_MODE=llm
export BLINDATA_LLM_MODEL=gpt-6-luna
python3 agent_web.py
```

On Windows PowerShell:

```powershell
$env:OPENAI_API_KEY = 'replace-with-your-api-key'
$env:BLINDATA_AGENT_MODE = 'llm'
$env:BLINDATA_LLM_MODEL = 'gpt-6-luna'
python agent_web.py
```

These settings apply to the current terminal session. Refresh the page, click
**Run verification** again, and ask, for example:

- `Why is the peak claim wrong?`
- `Did sales increase continuously? Show the evidence.`
- `Compare sales February and March.`

If you previously exported another `BLINDATA_LLM_MODEL`, update it to
`gpt-6-luna` and restart the server; an environment override takes priority over
the code default. Luna requests use `reasoning.effort=none` for brief answers
within the existing output budget. See the [model documentation](https://developers.openai.com/api/docs/models/gpt-6-luna).

The initial checker still runs locally. For follow-up questions, the model
chooses read-only tools; the server retrieves or computes evidence from the
same dataset, then returns an explanation and original evidence rows. The
agent does not change the original checker verdicts.

Never commit your key or put it in browser JavaScript. In LLM mode, questions
and chart information returned by tools are sent to OpenAI. Use data you are
permitted to send. If the model is unavailable, the app reports the failure.

| Environment variable | Behavior |
| --- | --- |
| `BLINDATA_AGENT_MODE=rules` | Offline commands; no API calls, even if a key is set. |
| `BLINDATA_AGENT_MODE=llm` | Requires a key for follow-up answers. |
| `BLINDATA_AGENT_MODE=auto` | Default: uses LLM if a key exists, otherwise offline commands. |
| `OPENAI_API_KEY` | API key used by the Python backend. |
| `BLINDATA_LLM_MODEL` | Model name; defaults to `gpt-6-luna`. Must be accessible to your API project. |

## 6. Use the checker and agent in the terminal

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
Use `help` for offline commands and `quit` to exit. It uses the same environment
variables as the web app, so set `BLINDATA_AGENT_MODE=rules` for offline use or
configure LLM mode as above. The terminal interface does not require the web server.

## 7. Prepare your own input files

Supported formats are CSV, TSV, tab-separated or whitespace-aligned pasted text,
JSON label/series objects, JSON row objects, and supported Vega-Lite specs with
inline `data.values`. In the web interface, choose **JSON** for a Vega-Lite spec.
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

## 8. Run the tests

```bash
python3 -m unittest discover -v
node web/test.js
```

The first command runs the Python tests; the second runs the web checker tests
(see [Run the web tests](#run-the-web-tests)).

The suite covers the checker adapter, evidence operations, simulated LLM tool
calls, API error handling, and local HTTP integration across all seven example
formats. It requires no API key and makes no external API calls. The HTTP tests
start a temporary server on an available local port. Live model access and
screen-reader usability studies are separate from these automated tests.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Browser cannot connect | Keep `python3 agent_web.py` running and open `http://127.0.0.1:8765`. Check the terminal for startup errors. |
| `Address already in use` | Stop the previous server with Ctrl+C in its terminal, then start one instance. |
| Page still shows old buttons or wording | Refresh the page (hard refresh if necessary), then click **Run verification** again. Restart the server after Python changes. |
| `LLM mode requires OPENAI_API_KEY` | Set the key in the terminal used to launch Python, then restart the server. |
| HTTP 401 | Check that the API key is correct, active, and permitted to access the endpoint. |
| HTTP 429 with `insufficient_quota` or `credit_balance_exhausted` | Check [API billing](https://platform.openai.com/settings/organization/billing/overview) and credits before retrying. |
| HTTP 429 with a spend or usage limit code | Review the relevant project or organization [limits](https://platform.openai.com/settings/organization/limits). |
| HTTP 429 with `rate_limit_exceeded` or `slow_down` | Wait before retrying and reduce request frequency. |
| Model or permission error | Check that the API project can access the model named by `BLINDATA_LLM_MODEL`. |
| `Session expired` | Click **Run verification** again. Sessions are in memory and disappear on restart or eviction. |
| Invalid input or request too large | Check the selected format, table headers, and numeric values. The web API accepts request bodies up to 1 MB. |

For API failures, see the [official error guide](https://developers.openai.com/api/docs/guides/error-codes).
To continue offline, stop the server and repeat step 3.

The Python web server is a local prototype bound to `127.0.0.1`; it is not
configured for public hosting. For the public version, use the web page on
GitHub Pages. See [README_AGENT.md](README_AGENT.md) for agent architecture,
data handling, and further limitations.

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
| `agent_web.py` | Local HTTP server connecting the checker and agent to the UI. |
| `agent_ui.html`, `static/agent_ui.js` | Accessible web interface and interactions. |
| `examples/` | Equivalent data formats and descriptions with known findings. |
| `web/app.html`, `web/checker.js` | Public web page and the JavaScript port of the checker. |
| `web/build.js`, `web/test.js` | Builds `docs/app/` and `docs/try-extension/`; tests `web/checker.js`. |
| `web/vendor/` | pdf.js, used only to read PDF pages. |
| `extension/` | Chrome extension (side panel) and its demo page; see [extension/README.md](extension/README.md). |
| `server/` | Cloudflare Worker that lets the public page use Claude; see [server/README.md](server/README.md). |
| `docs/` | GitHub Pages site. `docs/app/` and `docs/try-extension/` are generated by `node web/build.js`. |
| `docs/constraints.md` | Constraints and checker behavior. |
| `test_*.py` | Offline unit and HTTP integration tests. |
| `README_AGENT.md` | Detailed agent documentation. |
