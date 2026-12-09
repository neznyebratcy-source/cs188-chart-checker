'use strict';
// Side panel logic. Uses the same checker.js and results layout as ../web/app.html.
{
  const el = (id) => document.getElementById(id);
  const error = el('error');
  const GROUPS = [['contradicted', 'Conflicts with the data'], ['missing', 'Potentially missing'],
    ['unverifiable', 'Cannot be assessed from these data'], ['verified', 'Consistent with the data']];
  let agent = null, hits = new Set(), charts = [];

  function markActivated(button) {
    if (!button) return;
    document.querySelectorAll('button.is-last-activated').forEach((b) => b.classList.remove('is-last-activated'));
    button.classList.add('is-last-activated');
  }
  document.addEventListener('click', (event) => markActivated(event.target.closest('button')));

  async function activeTabId() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab');
    return tab.id;
  }

  // ---- 1. Scan the page -------------------------------------------------
  el('scan-button').addEventListener('click', async () => {
    error.textContent = '';
    el('scan-status').textContent = 'Scanning…';
    el('chart-list').replaceChildren();
    try {
      const [result] = await chrome.scripting.executeScript({ target: { tabId: await activeTabId() }, files: ['scan.js'] });
      charts = (result && result.result) || [];
    } catch (e) {
      el('scan-status').textContent = 'This page cannot be scanned. Browser pages and the Chrome Web Store are blocked, and local files need "Allow access to file URLs" turned on for this extension. You can still paste data and a description below.';
      return;
    }
    if (!charts.length) {
      el('scan-status').textContent = 'No charts with a description were found on this page. You can paste data and a description below.';
      return;
    }
    const withData = charts.filter((c) => c.data).length;
    el('scan-status').textContent = `Found ${charts.length} ${charts.length === 1 ? 'chart' : 'charts'} with a description; ${withData} with data.`;
    charts.forEach((chart, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `Check chart ${i + 1}: ${chart.title}`;
      const source = document.createElement('p');
      source.className = 'chart-source';
      source.id = `chart-source-${i}`;
      source.textContent = chart.source + '.';
      button.setAttribute('aria-describedby', source.id);
      button.addEventListener('click', () => chooseChart(chart));
      el('chart-list').append(button, source);
    });
  });

  async function chooseChart(chart) {
    el('format').value = chart.format;
    el('data').value = chart.data;
    el('description').value = chart.description;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: await activeTabId() },
        args: [chart.id],
        func: (id) => {
          document.querySelectorAll('[data-blindata-active]').forEach((n) => { n.style.outline = ''; n.removeAttribute('data-blindata-active'); });
          const node = document.querySelector(`[data-blindata-id="${id}"]`);
          if (!node) return;
          node.setAttribute('data-blindata-active', '');
          node.style.outline = '4px solid #f39c12';
          node.scrollIntoView({ block: 'center' });
        },
      });
    } catch (e) { /* highlighting is optional */ }
    if (chart.data) runVerification();
    else {
      el('explorer').hidden = true;
      error.textContent = 'No data was found for this chart. Paste the chart data in the Reference chart data box, then press Run verification.';
      el('data').focus();
    }
  }

  // ---- 2. Verify and explore (same as the web app) -----------------------
  function findingButtonLabel(finding) {
    const subjects = { maximum: 'peak claim', minimum: 'minimum claim', trend: 'trend claim', value: 'reported number', unit: 'stated unit', claim: 'claim' };
    const subject = subjects[finding.kind] || 'claim';
    const about = finding.series ? ` for ${finding.series}` : '';
    let action;
    switch (finding.status) {
      case 'contradicted': action = `See why the ${subject}${about} conflicts with the data.`; break;
      case 'verified': action = `See how the ${subject}${about} matches the data.`; break;
      case 'unverifiable': action = `See why the data cannot verify this ${subject}${about}.`; break;
      case 'missing': action = finding.series ? `See why ${finding.series} is listed as missing from the description.`
        : 'See which data series the description leaves out.'; break;
      default: action = 'Explore this finding and its source evidence.';
    }
    return `Finding ${finding.id}: ${action}`;
  }

  function runVerification() {
    error.textContent = '';
    agent = null;
    el('explorer').hidden = true;
    if (!el('data').value.trim() || !el('description').value.trim()) {
      error.textContent = 'Enter both reference chart data and an accessible description.';
      return;
    }
    try {
      agent = Blindata.EvidenceAgent.fromText(el('data').value, el('format').value, el('description').value);
    } catch (e) {
      error.textContent = 'The data could not be read: ' + e.message + '. Check the format and that every value is a number.';
      return;
    }
    el('explorer').hidden = false;
    renderFindings();
    showResult(agent.summary());
    el('explore-title').focus();
  }

  function showResult(result) {
    el('answer').textContent = result.answer;
    const body = el('evidence-rows');
    body.replaceChildren();
    for (const row of result.evidence || []) {
      const tr = body.insertRow();
      for (const value of [row.row_index, row.label, row.series, Blindata.fmt(row.value)]) tr.insertCell().textContent = String(value);
    }
    el('evidence-section').hidden = !(result.evidence || []).length;
    hits = new Set((result.evidence || []).map((r) => r.series + '|' + r.label));
    renderData();
  }

  function ask(question) {
    if (!agent) return;
    error.textContent = '';
    showResult(agent.ask(String(question || '').trim()));
  }

  async function copyText(text, statusId, label) {
    const status = el(statusId);
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = `${label} copied to the clipboard.`;
    } catch {
      status.textContent = `Unable to copy the ${label.toLowerCase()}. Check browser clipboard permissions.`;
    }
  }

  function renderFindings() {
    const b = agent.buckets;
    const count = (k) => b[k].length;
    el('verdict').textContent = `Results: ${count('verified')} consistent with the data, ${count('contradicted')} conflicting, ` +
      `${count('unverifiable')} cannot be assessed, ${count('missing')} potentially missing.`;
    const parent = el('finding-buttons');
    parent.replaceChildren();
    for (const [status, title] of GROUPS) {
      const items = agent.findings.filter((f) => f.status === status);
      if (!items.length) continue;
      const group = document.createElement('div');
      group.className = 'finding-group';
      const heading = document.createElement('h4');
      heading.className = 'group-title';
      heading.textContent = `${title} (${items.length})`;
      group.appendChild(heading);
      for (const finding of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = findingButtonLabel(finding);
        const text = document.createElement('p');
        text.className = 'finding-text';
        text.id = `finding-text-${finding.id}`;
        text.textContent = finding.message;
        button.setAttribute('aria-describedby', text.id);
        button.addEventListener('click', () => ask(`inspect ${finding.id}`));
        group.append(button, text);
      }
      parent.appendChild(group);
    }
    const notes = b.number_notes;
    el('notes-box').hidden = !notes.length;
    el('notes-summary').textContent = `Number notes, ${notes.length} (presence only, not verification)`;
    el('notes').replaceChildren(...notes.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  }

  function renderData() {
    if (!agent) return;
    const names = Object.keys(agent.series);
    const table = el('data-table');
    table.replaceChildren();
    table.createCaption().textContent = 'Source values' + (agent.unit ? ` (${agent.unit})` : '');
    const head = table.createTHead().insertRow();
    for (const text of ['Category', ...names]) {
      const th = document.createElement('th');
      th.scope = 'col'; th.textContent = text;
      if (text !== 'Category') th.className = 'num';
      head.appendChild(th);
    }
    const body = table.createTBody();
    agent.labels.forEach((label, i) => {
      const tr = body.insertRow();
      const th = document.createElement('th');
      th.scope = 'row'; th.textContent = label; tr.appendChild(th);
      for (const name of names) {
        const td = tr.insertCell();
        td.className = 'num';
        td.textContent = Blindata.fmt(agent.series[name][i]);
        if (hits.has(name + '|' + label)) {
          td.classList.add('hit');
          const flag = document.createElement('span');
          flag.className = 'sr-only'; flag.textContent = ', in latest evidence';
          td.appendChild(flag);
        }
      }
    });
  }

  el('verify-form').addEventListener('submit', (event) => { event.preventDefault(); runVerification(); });
  el('ask-form').addEventListener('submit', (event) => { event.preventDefault(); ask(el('question').value); });
  el('summary-button').addEventListener('click', () => ask('summary'));
  el('source-button').addEventListener('click', () => ask('show evidence'));
  el('correction-button').addEventListener('click', () => ask('corrected description'));
  el('copy-response-button').addEventListener('click', () => copyText(el('answer').textContent, 'copy-response-status', 'Response'));
  el('copy-report-button').addEventListener('click', () => {
    copyText(Blindata.report('the accessible description', agent.buckets), 'copy-report-status', 'Report');
  });
}
