// Injected into the current page. Finds charts that have a text description and,
// where possible, the chart's data. The value of the last expression is returned
// to the side panel by chrome.scripting.executeScript.
(() => {
  const clean = (node) => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');
  const csvCell = (value) => (/[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value);
  const tableToCsv = (table) => [...table.rows]
    .map((row) => [...row.cells].map((cell) => csvCell(clean(cell))).join(','))
    .join('\n');

  const describedBy = (node) => (node.getAttribute('aria-describedby') || '')
    .split(/\s+/).filter(Boolean).map((id) => clean(document.getElementById(id))).filter(Boolean);

  const chartSelector = 'img[alt], svg[role="img"], [role="img"][aria-label], canvas[aria-label]';
  const found = [];
  const seen = new Set();

  for (const node of document.querySelectorAll(`${chartSelector}, figure`)) {
    const figure = node.tagName === 'FIGURE' ? node : node.closest('figure');
    const root = figure || node;
    if (seen.has(root)) continue;

    const chart = root.matches(chartSelector) ? root : root.querySelector(chartSelector);
    const parts = [];
    if (chart) {
      parts.push(chart.getAttribute('alt') || chart.getAttribute('aria-label') || '');
      parts.push(...describedBy(chart));
    }
    const caption = clean(figure && figure.querySelector('figcaption'));
    if (caption && !parts.some((p) => p.includes(caption))) parts.push(caption);
    const description = parts.filter(Boolean).join(' ').trim();
    if (description.length < 15) continue; // skip icons and decorative images
    seen.add(root);

    let data = '', format = 'csv', source = 'No data found on the page';
    const spec = root.querySelector('script[type="application/json"], script[type="application/vnd.vegalite+json"]');
    if (spec) {
      data = spec.textContent.trim(); format = 'json'; source = 'Vega-Lite spec embedded in the page';
    } else {
      let table = root.querySelector('table');
      for (let next = root.nextElementSibling, i = 0; !table && next && i < 3; next = next.nextElementSibling, i++) {
        table = next.matches('table') ? next : next.querySelector('table');
      }
      if (table) { data = tableToCsv(table); source = 'Data table on the page'; }
    }

    const id = `blindata-${found.length + 1}`;
    root.setAttribute('data-blindata-id', id);
    found.push({ id, description, data, format, source, title: caption || description.slice(0, 70) });
  }
  return found;
})();
