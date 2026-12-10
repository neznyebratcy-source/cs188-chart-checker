'use strict';
// Side panel logic. Same checker.js, results layout and wording as ../web/app.html (without the AI parts).
{
  const el = (id) => document.getElementById(id);
  const error = el('error');
  const GROUPS = [['contradicted', 'Mistakes'], ['missing', 'Missing from the description'],
    ['unverifiable', 'Cannot be checked'], ['verified', 'Correct statements']];
  const KIND_TITLE = { maximum: 'Peak', minimum: 'Lowest point', trend: 'Overall trend', value: 'Number', unit: 'Unit', completeness: 'Missing series', claim: 'Statement' };
  let agent = null, hits = new Set(), charts = [], lastAnswer = '', presets = [];

  const make = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const fmt = (v) => Blindata.fmt(v);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  function markActivated(button) {
    if (!button) return;
    document.querySelectorAll('button.is-last-activated').forEach((b) => b.classList.remove('is-last-activated'));
    button.classList.add('is-last-activated');
  }
  document.addEventListener('click', (event) => markActivated(event.target.closest('button')));

  async function copyText(text, statusId, label) {
    const status = el(statusId);
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = `${label} copied to the clipboard.`;
    } catch {
      status.textContent = `Unable to copy the ${label.toLowerCase()}. Your browser blocked the clipboard.`;
    }
  }

  // In Chrome the panel runs code in the active tab. On the "try it" web page (docs/try-extension)
  // there is no extension API: the panel sits in a frame beside the page it checks, so it runs the
  // same code in that page directly.
  const hasExtensionApi = typeof chrome !== 'undefined' && !!(chrome.scripting && chrome.tabs);
  async function runOnPage(options) {
    if (hasExtensionApi) return chrome.scripting.executeScript({ target: { tabId: await activeTabId() }, ...options });
    const page = window.parent;
    if (page === window) throw new Error('No page to scan');
    if (options.files) {
      const source = await (await fetch(options.files[0])).text();
      return [{ result: page.eval(source) }];
    }
    return [{ result: page.eval(`(${options.func})(...${JSON.stringify(options.args || [])})`) }];
  }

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
      const [result] = await runOnPage({ files: ['scan.js'] });
      charts = (result && result.result) || [];
    } catch (e) {
      el('scan-status').textContent = 'This page cannot be scanned. Browser pages and the Chrome Web Store are blocked, and local files need "Allow access to file URLs" turned on for this extension. You can still paste data and a description in section 2.';
      return;
    }
    if (!charts.length) {
      el('scan-status').textContent = 'No charts with a description were found on this page. You can paste data and a description in section 2.';
      return;
    }
    const withData = charts.filter((c) => c.data).length;
    el('scan-status').textContent = `Found ${charts.length} ${charts.length === 1 ? 'chart' : 'charts'} with a description; ${withData} of them ${withData === 1 ? 'has' : 'have'} data on the page.`;
    charts.forEach((chart, i) => {
      const button = make('button', `Check chart ${i + 1}: ${chart.title}`);
      button.type = 'button';
      const source = make('p', chart.source + '.', 'note');
      source.id = `chart-source-${i}`;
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
      await runOnPage({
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
      error.textContent = 'No data was found on the page for this chart. Paste its data into the Chart data box in section 2, then press Check description.';
      el('data').focus();
    }
  }

  // ---- Questions and answers ---------------------------------------------
  function answerBox(id, question) {
    const box = el(id + '-answer');
    box.hidden = false;
    box.querySelector('h4').textContent = 'Answer: ' + question;
    return box.querySelector('p');
  }
  function showResult(result, question, from) {
    el('history').querySelector('.empty')?.remove();
    const entry = make('div', null, 'finding');
    entry.append(make('h4', question), make('p', result.answer));
    el('history').prepend(entry);
    if (from) answerBox(from, question).textContent = result.answer;
    lastAnswer = result.answer;
    el('answer').textContent = `${question.replace(/[.?!]+$/, '')}. ${result.answer}`;
    hits = new Set((result.evidence || []).map((r) => r.series + '|' + r.label));
    renderData();
  }

  // ---- 2. Verify ---------------------------------------------------------
  function accurateText() {
    return agent.ask('corrected description').answer.replace(/^Suggested data-grounded summary \(not the original description\):\s*/, '')
      .replace(/(^|\. )([a-z])/g, (_, gap, letter) => gap + letter.toUpperCase());
  }

  function truthFor(finding) {
    if (finding.kind === 'unit') {
      return agent.unit ? `The chart's unit is ${agent.unit}.`
        : 'The data does not name a unit, so the checker uses the default unit, units.';
    }
    if (finding.status === 'unverifiable') return 'The numbers cannot confirm or deny this. It is not an error.';
    const name = finding.series;
    if (!name) return agent.inspect(finding.id).answer.split('\n').slice(1).join(' ');
    const v = agent.series[name], L = agent.labels, at = (x) => L.filter((_, i) => v[i] === x).join(' and ');
    const mx = Math.max(...v), mn = Math.min(...v), first = v[0], last = v[v.length - 1];
    let main = '';
    if (finding.kind === 'maximum') main = `The highest value for ${name} is ${fmt(mx)}, in ${at(mx)}.`;
    else if (finding.kind === 'minimum') main = `The lowest value for ${name} is ${fmt(mn)}, in ${at(mn)}.`;
    else if (finding.kind === 'trend') main = `${name}: ${last > first ? 'up' : last < first ? 'down' : 'flat'} overall, from ${fmt(first)} in ${L[0]} to ${fmt(last)} in ${L[L.length - 1]}.`;
    return cap(`${main} All values for ${name}: ${L.map((l, i) => `${l} ${fmt(v[i])}`).join(', ')}.`.trim());
  }

  function renderFindings() {
    const b = agent.buckets, count = (k) => (b[k] || []).length;
    const bad = count('contradicted');
    const n = (k, one, many) => `${count(k)} ${count(k) === 1 ? one : many}`;
    const extra = [count('verified') && n('verified', 'statement is correct', 'statements are correct'),
      count('unverifiable') && n('unverifiable', 'cannot be checked with numbers', 'cannot be checked with numbers'),
      count('missing') && n('missing', 'thing in the data is not mentioned', 'things in the data are not mentioned')].filter(Boolean);
    const verdict = el('verdict');
    verdict.className = 'info ' + (bad ? 'bad' : 'good');
    verdict.textContent = (bad
      ? `This description has ${bad === 1 ? '1 mistake' : bad + ' mistakes'}. The correct values are listed below. `
      : 'No mistakes found. ') + (extra.length ? `Also: ${extra.join(', ')}.` : '');
    const parent = el('findings');
    parent.replaceChildren();
    for (const [status, title] of GROUPS) {
      const items = agent.findings.filter((f) => f.status === status);
      if (!items.length) continue;
      parent.appendChild(make('h3', `${title} (${items.length})`));
      for (const finding of items) {
        const box = make('div', null, 'finding ' + status);
        const about = finding.series ? ` for ${finding.series}` : '';
        box.appendChild(make('h4', `Finding ${finding.id}: ${KIND_TITLE[finding.kind] || 'Statement'}${about}`));
        box.appendChild(make('p', finding.message));
        if (status === 'contradicted') {
          const p = make('p', null, 'truth');
          p.append('Correct, from the data: ', truthFor(finding));
          box.appendChild(p);
        } else if (status === 'verified' || status === 'unverifiable') {
          box.appendChild(make('p', truthFor(finding)));
        }
        parent.appendChild(box);
      }
    }
    if (!agent.findings.length) parent.appendChild(make('p', 'The checker found no statements it could compare with the data.'));
  }

  function fillSelects() {
    const options = (select, selected) => {
      select.replaceChildren(...agent.labels.map((l) => { const o = make('option', l); o.value = l; return o; }));
      select.value = selected;
    };
    options(el('compare-a'), agent.labels[0]);
    options(el('compare-b'), agent.labels[Math.min(1, agent.labels.length - 1)]);
    const names = Object.keys(agent.series), L = agent.labels;
    const join = (results) => ({ answer: results.map((r) => r.answer).join('\n'), evidence: results.flatMap((r) => r.evidence || []) });
    presets = [
      ['What are the mistakes in the description?', () => {
        const bad = agent.findings.filter((f) => f.status === 'contradicted');
        return { answer: bad.length ? bad.map((f) => `${f.message} Correct: ${truthFor(f)}`).join('\n')
          : 'There are no mistakes. No statement conflicts with the data.' };
      }],
      ['What are the highest and lowest values?', () => join(names.map((n) => agent.ask(`maximum ${n}`)))],
      ['Does each series go up or down overall?', () => join(names.map((n) => {
        const v = agent.series[n], first = v[0], last = v[v.length - 1];
        const dir = last > first ? 'up' : last < first ? 'down' : 'flat';
        return { answer: cap(`${n}: ${dir} overall, from ${fmt(first)} in ${L[0]} to ${fmt(last)} in ${L[L.length - 1]}.`),
          evidence: agent.rows(n, [L[0], L[L.length - 1]]) };
      }))],
      ...L.map((label, i) => [`What are the values in ${label}?`, () => ({
        answer: `In ${label}: ` + names.map((n) => `${n} ${fmt(agent.series[n][i])}`).join(', ') + (agent.unit ? ` (${agent.unit})` : '') + '.',
        evidence: names.flatMap((n) => agent.rows(n, [label])) })]),
      ...names.map((n) => [`What are all the values for ${n}?`, () => agent.ask(`show original values for ${n}`)]),
    ];
    el('preset').replaceChildren(...presets.map(([label], k) => { const o = make('option', label); o.value = String(k); return o; }));
  }

  function renderData() {
    if (!agent) return;
    const names = Object.keys(agent.series);
    const table = el('data-table');
    table.replaceChildren();
    table.createCaption().textContent = 'Source data' + (agent.unit ? ` (${agent.unit})` : '');
    const headRow = table.createTHead().insertRow();
    for (const text of ['Category', ...names]) {
      const th = make('th', text, text === 'Category' ? '' : 'num');
      th.scope = 'col';
      headRow.appendChild(th);
    }
    const body = table.createTBody();
    agent.labels.forEach((label, i) => {
      const tr = body.insertRow();
      const th = make('th', label); th.scope = 'row'; tr.appendChild(th);
      for (const name of names) {
        const td = tr.insertCell();
        td.className = 'num';
        td.textContent = fmt(agent.series[name][i]);
        if (hits.has(name + '|' + label)) {
          td.classList.add('hit');
          td.appendChild(make('span', ', used in the latest answer', 'sr-only'));
        }
      }
    });
  }

  function runVerification() {
    error.textContent = '';
    agent = null;
    el('explorer').hidden = true;
    if (!el('data').value.trim() || !el('description').value.trim()) {
      error.textContent = 'Enter both the chart data and the description to check.';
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
    el('accurate').textContent = accurateText();
    fillSelects();
    el('history').replaceChildren(make('p', 'No questions asked yet.', 'note empty'));
    for (const id of ['preset', 'compare']) el(id + '-answer').hidden = true;
    lastAnswer = '';
    hits = new Set();
    renderData();
    el('check-status').textContent = 'Check finished. ' + el('verdict').textContent;
    el('results-title').focus();
  }

  el('verify-form').addEventListener('submit', (event) => { event.preventDefault(); runVerification(); });

  el('preset-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!agent) return;
    const [label, run] = presets[Number(el('preset').value)];
    showResult(run(), label, 'preset');
  });

  el('compare-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!agent) return;
    const a = el('compare-a').value, b = el('compare-b').value;
    const question = `Compare ${a} and ${b}`;
    if (a === b) { showResult({ answer: 'Choose two different categories to compare.' }, question, 'compare'); return; }
    const results = Object.keys(agent.series).map((n) => agent.ask(`compare ${n} ${a} and ${b}`));
    showResult({ answer: results.map((r) => r.answer).join('\n'), evidence: results.flatMap((r) => r.evidence || []) }, question, 'compare');
  });

  el('copy-response-button').addEventListener('click', () => copyText(lastAnswer || 'No question asked yet.', 'copy-response-status', 'Answer'));
  el('copy-all-button').addEventListener('click', () => {
    if (!agent) return;
    const names = Object.keys(agent.series);
    const findings = [...el('findings').children].map((n) => n.innerText.trim()).join('\n\n');
    const data = ['Category: ' + names.join(', '), ...agent.labels.map((l, i) => `${l}: ` + names.map((n) => fmt(agent.series[n][i])).join(', '))].join('\n');
    const text = ['Blindata results', 'Description checked:\n' + agent.description, 'Verdict:\n' + el('verdict').textContent,
      'Findings:\n' + findings, 'Accurate description:\n' + el('accurate').textContent,
      'Source data' + (agent.unit ? ` (${agent.unit})` : '') + ':\n' + data].join('\n\n');
    copyText(text, 'copy-all-status', 'All results');
  });
}
