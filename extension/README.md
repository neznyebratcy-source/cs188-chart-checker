# Blindata Chrome extension (prototype)

Checks a chart's accessible description against the chart's data on the page you're reading, in Chrome's side panel. Uses the same checker, layout and wording as the web version (`checker.js` is a copy of `../web/checker.js`), runs locally, uses no AI and sends nothing anywhere.

Works in Chrome and Edge (it uses Chrome's side panel). Firefox is not supported yet.

## Try it without installing

<https://ucla-cs188-fall26.github.io/blindata/try-extension/> shows the demo article with this extension's panel in a frame beside it. It uses the same `panel.html`, `panel.js`, `checker.js` and `scan.js`, so it works in any browser, including Firefox with a screen reader. What it cannot show is opening the panel on other websites.

After changing any file here, run `node web/build.js` from the repository root so the preview (`docs/try-extension/`) gets the change.

## Load it

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and choose this `extension` folder.
3. On the extension's **Details** page, turn on **Allow access to file URLs** (needed for the demo page, which is a local file).
4. Pin it from the puzzle-piece menu if you want the toolbar button visible.

## Use it

1. Open a page with charts, for example `demo/demo.html` (drag it into Chrome).
2. Click the Blindata toolbar button or press **Alt+Shift+B** (Option+Shift+B on a Mac) to open the side panel.
3. Press **Scan this page**. Each chart with a description gets a "Check chart N" button, with a note saying where its data came from.
4. Choose a chart. The page scrolls to it and outlines it, and the results appear in the panel, the same as in the web version.
5. If no data was found, paste it into the data box and press **Check description**.

## How it finds charts

| What | Where it looks |
| --- | --- |
| Description | `alt` or `aria-label` on an image, SVG or canvas; text linked with `aria-describedby`; the `figcaption` |
| Data | A Vega-Lite or JSON spec in a `<script type="application/json">` inside the figure; otherwise a `<table>` inside the figure or within the next three elements after it |

## Demo page

`demo/demo.html` has four sample charts, one per case: a table inside the figure (description with errors), an embedded Vega-Lite spec, a table after the figure (accurate description), and a chart with no data on the page.

## Limits

- Only finds data that is on the page as a table or an embedded spec. It does not read values from chart images.
- Can't scan `chrome://` pages or the Chrome Web Store.
- Asks for access to all sites so the scan works on any page. A real release would use `activeTab` only.
- If `../web/checker.js` changes, copy it here again: `cp ../web/checker.js .`
- AI questions and reading data from a chart image are only in the web version for now: an extension would need its own server and API key.
- Tested by loading it in Chromium and running the panel against the demo page (scan, all four charts, questions, compare), plus an automated accessibility check; not yet tested with a real screen reader.
