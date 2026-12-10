/*
 * Blindata checker and offline evidence agent, ported from checker.py and
 * interactive_agent.py (ucla-cs188-fall26/blindata) to run in the browser.
 * Rule-based and deterministic; no network access.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Blindata = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_UNIT = 'units';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
  const re = (src, flags) => new RegExp(src, flags || '');
  const search = (src, text) => re(src).test(text);
  const findAll = (src, text) => [...text.matchAll(re(src, 'g'))];

  // Python's "{:g}" formatting.
  function fmt(x) {
    if (!isFinite(x)) return String(x);
    if (x === 0) return '0';
    const exp = Math.floor(Math.log10(Math.abs(Number(x.toPrecision(6)))));
    if (exp < -4 || exp >= 6) {
      let [m, e] = x.toExponential(5).split('e');
      if (m.includes('.')) m = m.replace(/\.?0+$/, '');
      const sign = e[0] === '-' ? '-' : '+';
      let d = e.replace(/^[+-]/, '');
      if (d.length < 2) d = '0' + d;
      return m + 'e' + sign + d;
    }
    let s = x.toFixed(Math.max(0, 5 - exp));
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    return s;
  }

  // ------------------------------------------------------------------
  // 1. Data loading: every format ends up as {labels, series, unit}
  // ------------------------------------------------------------------
  function toNumber(cell) {
    if (typeof cell === 'number') {
      if (!isFinite(cell)) throw new Error(`could not convert ${cell} to a number`);
      return cell;
    }
    const s = String(cell ?? '').trim().replace(/,/g, '');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) {
      throw new Error(`could not convert "${String(cell ?? '').trim()}" to a number`);
    }
    return Number(s);
  }
  function isNumber(cell) {
    try { toNumber(cell); return true; } catch (e) { return false; }
  }

  function parseDelimited(text, delim) {
    const rows = []; let row = []; let field = ''; let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
        } else field += c;
      } else if (c === '"' && field === '') quoted = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function fromTable(rows) {
    rows = rows.filter((r) => r.some((c) => String(c).trim()));
    if (rows.length < 2) throw new Error('the table needs a header row and at least one data row');
    const header = rows[0].map((h) => String(h).trim());
    if (header.length < 2) throw new Error('the table needs a label column and at least one series column');
    const body = rows.slice(1);
    const labels = body.map((r) => String(r[0]).trim());
    const series = {};
    header.forEach((name, i) => {
      if (i === 0) return;
      series[name] = body.map((r, k) => {
        if (r[i] === undefined) throw new Error(`row ${k + 2} has no value for "${name}"`);
        return toNumber(r[i]);
      });
    });
    return { labels, series, unit: null };
  }

  function fromRowObjects(rows, labelKey) {
    if (!rows.length) throw new Error('the list of rows is empty');
    const keys = Object.keys(rows[0]);
    if (labelKey == null) labelKey = keys.find((k) => !isNumber(rows[0][k])) ?? keys[0];
    const labels = rows.map((r) => String(r[labelKey]));
    const series = {};
    for (const k of keys) {
      if (k !== labelKey && isNumber(rows[0][k])) series[k] = rows.map((r) => toNumber(r[k]));
    }
    return { labels, series, unit: null };
  }

  function fromVegaLite(spec) {
    const values = spec.data.values;
    const enc = spec.encoding || {};
    const x = (enc.x || {}).field, y = (enc.y || {}).field, color = (enc.color || {}).field;
    const yEnc = enc.y || {};
    const unit = yEnc.title || (yEnc.axis || {}).title || null;
    if (x && y && color) {
      const labels = [], bySeries = {};
      for (const row of values) {
        const label = String(row[x]), name = String(row[color]);
        if (!labels.includes(label)) labels.push(label);
        (bySeries[name] = bySeries[name] || {})[label] = toNumber(row[y]);
      }
      const series = {};
      for (const [name, d] of Object.entries(bySeries)) {
        series[name] = labels.map((l) => {
          if (!(l in d)) throw new Error(`series "${name}" has no value for "${l}"`);
          return d[l];
        });
      }
      return { labels, series, unit };
    }
    if (x && y) {
      return { labels: values.map((r) => String(r[x])), series: { [y]: values.map((r) => toNumber(r[y])) }, unit };
    }
    const out = fromRowObjects(values, x);
    out.unit = unit;
    return out;
  }

  function fromJson(obj) {
    if (Array.isArray(obj)) return fromRowObjects(obj);
    if (obj && typeof obj === 'object' && 'labels' in obj && 'series' in obj) {
      const unit = obj.unit || obj.y_title || null;
      const series = {};
      for (const [k, vals] of Object.entries(obj.series)) series[k] = vals.map(toNumber);
      return { labels: obj.labels.map(String), series, unit };
    }
    if (obj && typeof obj === 'object' && obj.data && typeof obj.data === 'object' && 'values' in obj.data) {
      return fromVegaLite(obj);
    }
    throw new Error('unrecognized JSON shape: expected {labels, series}, a list of row objects, or a Vega-Lite spec');
  }

  function fromPastedText(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.some((l) => l.includes('\t'))) return fromTable(lines.map((l) => l.split('\t')));
    let rows = lines.map((l) => l.trim().split(/\s{2,}/));
    if (rows[0].length < 2 || rows.some((r) => r.length !== rows[0].length)) {
      rows = lines.map((l) => l.trim().split(/\s+/));
    }
    return fromTable(rows);
  }

  function sniff(text) {
    const trimmed = text.replace(/^\s+/, '');
    if (trimmed[0] === '{' || trimmed[0] === '[') return fromJson(JSON.parse(text));
    const first = trimmed.split(/\r?\n/)[0];
    if (!first.includes('\t') && first.includes(',') && !first.includes('  ')) {
      return fromTable(parseDelimited(text, ','));
    }
    return fromPastedText(text);
  }

  // format: 'csv' | 'tsv' | 'json' | 'txt' (txt = detect from content)
  function load(text, format) {
    text = text.replace(/^﻿/, '');
    if (!text.trim()) throw new Error('no data was provided');
    let out;
    if (format === 'csv') out = fromTable(parseDelimited(text, ','));
    else if (format === 'tsv') out = fromTable(parseDelimited(text, '\t'));
    else if (format === 'json') {
      let parsed;
      try { parsed = JSON.parse(text); } catch (e) { throw new Error('the JSON could not be read: ' + e.message); }
      out = fromJson(parsed);
    } else out = sniff(text);
    const series = {};
    for (const [name, vals] of Object.entries(out.series)) series[name.trim().toLowerCase()] = vals;
    const labels = out.labels.map((l) => l.trim());
    if (!labels.length || !Object.keys(series).length) {
      throw new Error('at least one data row and one numeric series are required');
    }
    for (const [name, vals] of Object.entries(series)) {
      if (vals.length !== labels.length) throw new Error(`series "${name}" does not have a value for every category`);
    }
    return { labels, series, unit: out.unit ? String(out.unit).trim().toLowerCase() : null };
  }

  // ------------------------------------------------------------------
  // 2. Ground-truth facts and the checks
  // ------------------------------------------------------------------
  function facts(labels, series) {
    const out = {};
    for (const [name, vals] of Object.entries(series)) {
      const first = vals[0], last = vals[vals.length - 1];
      const trend = last > first ? 'rises' : last < first ? 'falls' : 'flat';
      const mx = Math.max(...vals), mn = Math.min(...vals);
      out[name] = { start: first, end: last, trend, max: [mx, labels[vals.indexOf(mx)]],
                    min: [mn, labels[vals.indexOf(mn)]], values: new Set(vals) };
    }
    return out;
  }

  const UNIT_WORDS = ['kilogram', 'gram', 'pound', 'ton', 'liter', 'litre', 'dollar', 'euro', 'percent', 'unit'];

  const UNVERIFIABLE_CUES = {
    'a causal claim': [String.raw`\bcaused?\b`, String.raw`\bcauses\b`, String.raw`\bled to\b`, String.raw`\bleads? to\b`,
      String.raw`\bbecause\b`, String.raw`\bdue to\b`, String.raw`\bresult(?:ed|s)? in\b`,
      String.raw`\bas a result\b`, String.raw`\bthanks to\b`, String.raw`\bdriven by\b`],
    'a prediction': [String.raw`\bwill\b`, String.raw`\b(?:is|are) expected to\b`, String.raw`\blikely to\b`,
      String.raw`\bgoing to\b`, String.raw`\bforecast\w*\b`, String.raw`\bpredict\w*\b`],
    'an opinion or judgment': [String.raw`\bimpressive\w*\b`, String.raw`\bdramatic\w*\b`, String.raw`\bremarkabl\w*\b`,
      String.raw`\bsignificant\w*\b`, String.raw`\bdisappointing\w*\b`, String.raw`\bsurprising\w*\b`,
      String.raw`\bamazing\w*\b`, String.raw`\bstunning\w*\b`, String.raw`\bexcellent\b`, String.raw`\bpoor\b`,
      String.raw`\bworrying\b`],
  };

  function findCue(sentence) {
    for (const [kind, patterns] of Object.entries(UNVERIFIABLE_CUES)) {
      for (const p of patterns) {
        const m = sentence.match(re(p));
        if (m) return [kind, m[0]];
      }
    }
    return null;
  }

  const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december'];
  const MONTH_ALIASES = {};
  for (const full of MONTH_NAMES) { MONTH_ALIASES[full] = full; MONTH_ALIASES[full.slice(0, 3)] = full; }
  MONTH_ALIASES.sept = 'september';

  const NUMBER = String.raw`(?<![\w.])[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?!\w|\.\d)`;
  const MAX_CUE = String.raw`\b(?:peaks?|peaked|peaking|max|maximum|maxima|highest|largest|greatest|biggest|high point|record high|all-time high|top value|(?:reach(?:es|ed)?|hits?|hit) (?:a |its |the )?high)\b`;
  const MIN_CUE = String.raw`\b(?:min|minimum|minima|lowest|smallest|fewest|troughs?|bottoms?(?:ed)? out|low point|record low|all-time low|(?:reach(?:es|ed)?|hits?|hit) (?:a |its |the )?low)\b`;
  const TREND_CUES = {
    rises: String.raw`\b(?:ris(?:e[sd]?|ing)|rose|increas(?:e[sd]?|ing)|grow[sn]?|grew|growing|climb(?:s|ed|ing)?|went up|go(?:es|ing)? up|upward(?:s)?|uptrend)\b`,
    falls: String.raw`\b(?:falls?|fell|fallen|falling|decreas(?:e[sd]?|ing)|declin(?:e[sd]?|ing)|drop(?:s|ped|ping)?|dip(?:s|ped|ping)?|shrink(?:s|ing)?|shrank|shrunk|went down|go(?:es|ing)? down|downward(?:s)?|downtrend)\b`,
    flat: String.raw`\b(?:flat|stable|constant|unchanged|steady|no change|did not change|does not change|do not change|remain(?:s|ed)? (?:the same|level))\b`,
  };

  const wordPattern = (value) => String.raw`(?<!\w)` + esc(value) + String.raw`(?!\w)`;

  function labelMentions(text, labels) {
    const found = new Map();
    labels.forEach((label, index) => {
      const canonical = MONTH_ALIASES[label.toLowerCase().replace(/\.+$/, '')];
      const aliases = new Set([label.toLowerCase()]);
      if (canonical) for (const [a, full] of Object.entries(MONTH_ALIASES)) if (full === canonical) aliases.add(a);
      for (const alias of aliases) {
        for (const m of findAll(wordPattern(alias), text)) {
          const key = `${m.index},${m.index + m[0].length},${index}`;
          found.set(key, [m.index, m.index + m[0].length, index]);
        }
      }
    });
    return [...found.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  }

  function* claimClauses(text, labels, series) {
    const byLen = (a, b) => b.length - a.length;
    const names = Object.keys(series).sort(byLen).map(esc).join('|');
    const aliases = new Set([...labels.map((l) => l.toLowerCase()), ...Object.keys(MONTH_ALIASES)]);
    const categories = [...aliases].sort(byLen).map(esc).join('|');
    const separator = re(String.raw`\b(?:but|while|whereas)\b|\band\b(?!\s+(?:` + categories + String.raw`)\b)` +
      String.raw`|\bwith\b(?=\s*(?:` + names + String.raw`)\b)` +
      String.raw`|,\s*with\s+(?:a|an)\s+|,(?=\s*(?:` + names + String.raw`|highest|lowest|maximum|minimum|peak|trough)\b)`);
    const sentences = text.toLowerCase().split(/(?<!\d)\.(?!\d)|(?<=\d)\.(?=\s|$)|[!?;\n]/);
    for (const sentence of sentences) {
      let previous = [], pending = [];
      for (const clause of sentence.split(separator)) {
        const explicit = Object.keys(series).filter((n) => search(wordPattern(n), clause));
        if (Object.prototype.hasOwnProperty.call(series, clause.trim())) {
          for (const n of explicit) if (!pending.includes(n)) pending.push(n);
          previous = pending.slice();
          continue;
        }
        let subjects = explicit.length ? explicit : previous;
        if (explicit.length && pending.length) subjects = [...new Set([...pending, ...explicit])];
        pending = [];
        if (explicit.length) previous = subjects;
        if (subjects.length) yield [clause.trim(), subjects];
      }
    }
  }

  const isNegated = (text) => /\b(?:not|never)\b|n['’]t\b/.test(text);

  function checkLanguage(text, labels, series, f, verified, contradicted, unverifiable) {
    for (const [clause, subjects] of claimClauses(text, labels, series)) {
      if (!clause) continue;
      if (/\b(?:will|would|could|might|if|expected|forecast\w*|predict\w*)\b/.test(clause)) {
        if (!findCue(clause)) unverifiable.push(`The hypothetical claim "${clause}" cannot be confirmed from the data alone.`);
        continue;
      }
      if (/\b(?:highest|lowest|largest|smallest|greatest|biggest|maximum|minimum)\s+(?:increase|decrease|rise|fall|growth|drop|change)\b|\b(?:increased|decreased|rose|fell|grew|dropped)\s+(?:the\s+)?(?:most|least)\b/.test(clause)) {
        unverifiable.push(`Change: comparing the size of changes in "${clause}" is not supported by this rule.`);
        continue;
      }
      const extrema = [...findAll(MAX_CUE, clause).map((m) => [m, 'max']), ...findAll(MIN_CUE, clause).map((m) => [m, 'min'])]
        .sort((a, b) => a[0].index - b[0].index);
      if (subjects.length > 1 && extrema.length > 1) {
        unverifiable.push(`Extremum: cannot assign the claims in "${clause}" to individual series. State each series claim separately.`);
        continue;
      }
      extrema.forEach(([cue, kind], i) => {
        const cueEnd = cue.index + cue[0].length;
        const tail = clause.slice(cueEnd);
        if (/^\s+(?:increase|decrease|rise|fall|growth|drop|change)\b/.test(tail)) return;
        const end = i + 1 < extrema.length ? extrema[i + 1][0].index : clause.length;
        let context = clause.slice(cueEnd, end);
        let mentions = labelMentions(context, labels);
        if (!mentions.length && extrema.length === 1) { context = clause; mentions = labelMentions(context, labels); }
        const indices = new Set(mentions.map((m) => m[2]));
        const numbers = findAll(NUMBER, context)
          .filter((m) => !mentions.some(([s, e]) => s <= m.index && m.index < e))
          .map((m) => toNumber(m[0]));
        if ((indices.size > 1 && !/\band\b/.test(context)) || new Set(numbers).size > 1 || !(indices.size || numbers.length)) {
          unverifiable.push(`Extremum: cannot identify a single category or value for "${clause}". State one maximum or minimum claim per clause.`);
          return;
        }
        for (const name of subjects) {
          const vals = series[name];
          const extreme = f[name][kind][0];
          const winners = labels.filter((_, j) => vals[j] === extreme);
          let matches = (!indices.size || [...indices].every((j) => vals[j] === extreme)) &&
            (!numbers.length || Math.abs(numbers[0] - extreme) <= 1e-9);
          if (/\b(?:only|sole|unique|uniquely)\b/.test(clause) && winners.length > 1) matches = false;
          const negated = isNegated(clause.slice(0, cueEnd)) || /^\s+(?:is |was )?not\b/.test(tail);
          const agrees = negated ? !matches : matches;
          const [heading, noun] = kind === 'max' ? ['Peak', 'maximum'] : ['Minimum', 'minimum'];
          const statement = `${heading}: the ${noun} claim for ${name}`;
          if (agrees) verified.push(`${statement} matches the data. The ${noun} is ${fmt(extreme)} at ${winners.join(', ')}.`);
          else contradicted.push(`${statement} conflicts with the data. The real ${noun} is ${fmt(extreme)} at ${winners.join(', ')}.`);
        }
      });
      if (extrema.length) continue;

      let trends = [];
      for (const [direction, pattern] of Object.entries(TREND_CUES)) {
        for (const m of findAll(pattern, clause)) trends.push([direction, m]);
      }
      const directional = trends.filter(([d]) => d !== 'flat');
      if (directional.length) trends = directional;
      if (!trends.length) continue;
      if (new Set(trends.map(([d]) => d)).size !== 1) {
        unverifiable.push(`Trend: cannot isolate one trend claim in "${clause}".`);
        continue;
      }
      const [claimed, cue] = trends[0];
      for (const name of subjects) {
        const vals = series[name];
        const categoryIndices = [...new Set(labelMentions(clause, labels).map((m) => m[2]))];
        const ranged = /\bfrom\b.*\bto\b|\bbetween\b.*\band\b/.test(clause);
        let start = 0, end = vals.length - 1;
        if (ranged && categoryIndices.length === 2) [start, end] = categoryIndices;
        else if (categoryIndices.length === 1 && /\b(?:in|at|during)\b/.test(clause)) {
          end = categoryIndices[0];
          if (end === 0) {
            unverifiable.push(`Trend: no preceding category is available for ${name} at ${labels[end]}.`);
            continue;
          }
          start = end - 1;
        } else if (categoryIndices.length) {
          unverifiable.push(`Trend: cannot resolve the range for ${name} in "${clause}". Use "from <category> to <category>" for a local trend.`);
          continue;
        }
        const step = end >= start ? 1 : -1;
        const selected = [];
        for (let j = start; j !== end + step; j += step) selected.push(vals[j]);
        const a = selected[0], b = selected[selected.length - 1];
        const real = b > a ? 'rises' : b < a ? 'falls' : 'flat';
        let continuous = /\b(?:steadily|steady|continuously|consistently|monotonically|throughout)\b|\bevery\s+(?:month|quarter|year|interval)\b/.test(clause);
        if (claimed === 'flat' && !/\boverall\b/.test(clause)) continuous = true;
        let agrees = real === claimed;
        if (continuous) {
          const diffs = selected.slice(1).map((v, k) => v - selected[k]);
          agrees = diffs.length > 0 && diffs.every((d) => claimed === 'rises' ? d > 0 : claimed === 'falls' ? d < 0 : d === 0);
        }
        if (isNegated(clause.slice(0, cue.index + cue[0].length)) && !/^(?:no change|(?:did|does|do) not change)$/.test(cue[0])) {
          agrees = !agrees;
        }
        let detail = `From ${labels[start]} to ${labels[end]}, the value goes from ${fmt(a)} to ${fmt(b)}.`;
        if (continuous) detail += ' Each change from one point to the next was checked.';
        const message = `Trend: the claim for ${name} ` + (agrees ? 'matches' : 'conflicts with') + ` the data. ${detail}`;
        (agrees ? verified : contradicted).push(message);
      }
    }
  }

  function check(text, labels, series, f, unit) {
    const low = text.toLowerCase();
    const verified = [], contradicted = [], unverifiable = [], missing = [], numberNotes = [];

    const chartUnits = UNIT_WORDS.filter((w) => search(String.raw`\b` + w, unit));
    if (chartUnits.length) {
      for (const w of UNIT_WORDS) {
        const m = low.match(re(String.raw`\b` + w + String.raw`s?\b`));
        if (!m) continue;
        if (chartUnits.includes(w)) verified.push(`Units: the description says ${m[0]}, which matches the chart unit, ${unit}.`);
        else contradicted.push(`Units: the description says ${m[0]}, but the chart unit is ${unit}.`);
      }
    }

    checkLanguage(text, labels, series, f, verified, contradicted, unverifiable);

    const allvals = new Set();
    for (const s of Object.values(f)) for (const v of s.values) allvals.add(v);
    const seen = [];
    for (const m of findAll(NUMBER, text)) {
      const num = m[0];
      if (seen.includes(num)) continue;
      seen.push(num);
      if (allvals.has(toNumber(num))) {
        numberNotes.push(`The number ${num} appears among the source values. This only records presence; it does not establish that the description uses it correctly.`);
      } else {
        numberNotes.push(`The number ${num} was not found among the source values. Without matching it to a series, category, or transformation, this alone does not establish an error.`);
      }
    }

    for (let sent of text.split(/(?<=[.!?])\s+|\n/)) {
      sent = sent.trim();
      if (!sent) continue;
      const cue = findCue(sent.toLowerCase());
      if (cue) {
        const [kind, word] = cue;
        unverifiable.push(`The sentence "${sent}" is ${kind} (it says "${word}"). The data alone cannot confirm or deny it.`);
      }
    }

    for (const name of Object.keys(series)) {
      if (!search(wordPattern(name), low)) missing.push(`The series ${name} is in the data but is never mentioned.`);
    }

    return { verified, contradicted, unverifiable, missing, number_notes: numberNotes };
  }

  // ------------------------------------------------------------------
  // 3. Plain-text report (summary first, reads well aloud)
  // ------------------------------------------------------------------
  const plural = (n, word, many) => `${n} ${n === 1 ? word : (many || word + 's')}`;

  function report(title, b) {
    const [v, c, u, m] = ['verified', 'contradicted', 'unverifiable', 'missing'].map((k) => b[k].length);
    const notes = b.number_notes || [];
    const lines = [`Report for ${title}.`,
      `Summary: ${plural(v + c + u, 'claim')} compared with the data. ` +
      `Consistent details: ${v}; conflicting details: ${c}; ` +
      `claims not assessable from these data: ${u}; potentially missing items: ${m}.`];
    const groups = [['verified', 'Details consistent with the data'],
      ['contradicted', 'Details that conflict with the data'],
      ['unverifiable', 'Claims the data cannot assess'],
      ['missing', 'Potentially missing items, present in the data but not the description']];
    for (const [key, heading] of groups) {
      if (b[key].length) { lines.push(`${heading}: ${b[key].length}.`); lines.push(...b[key]); }
    }
    if (notes.length) { lines.push(`Number presence notes (not claim verification): ${notes.length}.`); lines.push(...notes); }
    return lines.join('\n');
  }

  // ------------------------------------------------------------------
  // 4. Offline evidence agent (port of EvidenceAgent rule mode)
  // ------------------------------------------------------------------
  const GROUPS = ['contradicted', 'missing', 'unverifiable', 'verified'];
  const MONTHS = { jan: 'january', feb: 'february', mar: 'march', apr: 'april', may: 'may', jun: 'june',
    jul: 'july', aug: 'august', sep: 'september', sept: 'september', oct: 'october', nov: 'november', dec: 'december' };
  const words = (text, needle) => search(String.raw`(?<!\w)` + esc(needle.toLowerCase()) + String.raw`(?!\w)`, text.toLowerCase());
  const STATUS_LABEL = { verified: 'Consistent with the data', contradicted: 'Conflicts with the data',
    unverifiable: 'Cannot be assessed from these data', missing: 'Potentially missing' };

  class EvidenceAgent {
    constructor(labels, series, unit, description, buckets) {
      if (!labels.length || !Object.keys(series).length) throw new Error('At least one label and one data series are required.');
      if (Object.values(series).some((v) => v.length !== labels.length)) throw new Error('All data series must have the same length as labels.');
      Object.assign(this, { labels, series, unit, description, buckets });
      this.numberNotes = buckets.number_notes || [];
      this.findings = [];
      for (const status of GROUPS) {
        for (const message of buckets[status] || []) {
          this.findings.push({ id: this.findings.length + 1, status, message,
            kind: EvidenceAgent.kind(message, status), series: this.seriesIn(message) });
        }
      }
      const firstBad = this.findings.find((x) => x.status === 'contradicted');
      this.activeId = firstBad ? firstBad.id : (this.findings[0] ? this.findings[0].id : null);
    }

    static fromText(dataText, format, description) {
      const { labels, series, unit } = load(dataText, format);
      const buckets = check(description, labels, series, facts(labels, series), unit || DEFAULT_UNIT);
      return new EvidenceAgent(labels, series, unit, description, buckets);
    }

    static kind(message, status) {
      if (status === 'missing') return 'completeness';
      const prefix = message.split(':')[0].trim().toLowerCase();
      return { trend: 'trend', values: 'value', peak: 'maximum', minimum: 'minimum', units: 'unit' }[prefix] || 'claim';
    }

    seriesIn(text) {
      for (const name of Object.keys(this.series).sort((a, b) => b.length - a.length)) if (words(text, name)) return name;
      return null;
    }
    selected() { return this.findings.find((x) => x.id === this.activeId) || null; }

    findByKind(text) {
      const category = /trend|increas|decreas|ris|fall|fell|grow/.test(text) ? 'trend'
        : /minimum|lowest|trough/.test(text) ? 'minimum'
        : /peak|max|highest/.test(text) ? 'maximum'
        : /unit|axis/.test(text) ? 'unit'
        : /number|value/.test(text) ? 'value'
        : /miss|omit|series/.test(text) ? 'completeness' : null;
      if (!category) return null;
      return this.findings.find((x) => x.kind === category && (x.status === 'contradicted' || x.status === 'missing')) || null;
    }

    seriesChoice(question) {
      const explicit = this.seriesIn(question);
      if (explicit) return explicit;
      const sel = this.selected();
      if (sel && sel.series) return sel.series;
      const names = Object.keys(this.series);
      return names.length === 1 ? names[0] : null;
    }

    labelMentions(question) {
      const out = [];
      for (const label of this.labels) {
        if (words(question, label)) { out.push(label); continue; }
        const lower = label.toLowerCase();
        const canonical = MONTHS[lower] || lower;
        const alternatives = [...Object.keys(MONTHS).filter((k) => MONTHS[k] === canonical), canonical];
        if (alternatives.some((v) => words(question, v))) out.push(label);
      }
      return out;
    }

    rows(series, labels) {
      const targets = labels ? new Set(labels) : null;
      return this.labels.map((label, i) => ({ label, series, value: this.series[series][i], row_index: i + 1 }))
        .filter((r) => !targets || targets.has(r.label));
    }
    result(answer, evidence, finding) { return { answer, evidence: evidence || [], finding: finding || null }; }

    summary() {
      const counts = {};
      for (const g of GROUPS) counts[g] = (this.buckets[g] || []).length;
      const parts = [`Data comparison counts: consistent with data, ${counts.verified}; conflicts with data, ${counts.contradicted}; ` +
        `cannot assess from data, ${counts.unverifiable}; potentially missing, ${counts.missing}.`];
      if (this.numberNotes.length) { parts.push('Number presence notes (not claim verification):'); parts.push(...this.numberNotes); }
      if (this.findings.length) {
        parts.push('Findings:');
        for (const item of this.findings) parts.push(`${item.id}. ${STATUS_LABEL[item.status] || 'Needs review'}. ${item.message}`);
        parts.push("Ask 'why 1', 'show evidence', 'compare Feb and Mar', or 'corrected description'.");
      } else parts.push('No findings were reported. This is not proof that every chart claim is correct.');
      return this.result(parts.join('\n'));
    }

    inspect(findingId) {
      if (findingId != null) {
        if (!this.findings.some((x) => x.id === findingId)) return this.result(`Finding ${findingId} does not exist. Ask for 'summary' to see the list.`);
        this.activeId = findingId;
      }
      const finding = this.selected();
      if (!finding) return this.result('No findings are available to inspect.');
      const lines = [`Finding ${finding.id}: ${STATUS_LABEL[finding.status]}. ${finding.message}`];
      let rows = [];
      if (finding.kind === 'unit') {
        lines.push(this.unit ? `Reference chart axis unit: ${this.unit}.`
          : 'The source data has no unit metadata; units cannot be independently confirmed.');
      } else if (finding.series) {
        rows = this.rows(finding.series);
        const vals = this.series[finding.series];
        if (finding.kind === 'maximum' || finding.kind === 'minimum') {
          const extreme = finding.kind === 'maximum' ? Math.max(...vals) : Math.min(...vals);
          const at = this.labels.filter((_, i) => vals[i] === extreme);
          lines.push(`Source ${finding.kind} for ${finding.series}: ${fmt(extreme)} at ${at.join(', ')}.`);
        } else if (finding.kind === 'trend') {
          const first = vals[0], last = vals[vals.length - 1];
          const direction = last > first ? 'rises' : last < first ? 'falls' : 'is flat';
          lines.push(`Source series ${finding.series} ${direction} overall: ${fmt(first)} to ${fmt(last)}.`);
          const i = vals.findIndex((v, k) => k > 0 && v < vals[k - 1]);
          if (i > 0) lines.push(`Example decrease: ${this.labels[i - 1]} ${fmt(vals[i - 1])} to ${this.labels[i]} ${fmt(vals[i])}.`);
        } else lines.push(`Source values for series ${finding.series} are listed as evidence.`);
      } else lines.push('This finding does not identify a specific series. You can inspect the entire dataset or name a series.');
      return this.result(lines.join('\n'), rows, finding);
    }

    compare(question) {
      const labels = this.labelMentions(question);
      const series = this.seriesChoice(question);
      if (!series) return this.result('Which data series would you like to compare? Say its name. Available series: ' + Object.keys(this.series).join(', ') + '.');
      if (labels.length !== 2) return this.result("Please name exactly two categories, for example 'compare February and March'.");
      const [first, second] = labels;
      const a = this.series[series][this.labels.indexOf(first)], b = this.series[series][this.labels.indexOf(second)];
      const change = a ? `${(((b - a) / a) * 100).toFixed(1)}%` : 'undefined (initial value is zero)';
      return this.result(`For ${series}, ${first} is ${fmt(a)} and ${second} is ${fmt(b)}. ` +
        `Change from ${first} to ${second}: ${fmt(b - a)}; percentage change: ${change}.`, this.rows(series, labels));
    }

    sourceValues(question) {
      const series = this.seriesChoice(question);
      if (!series) return this.result('Please specify the series name. Available series: ' + Object.keys(this.series).join(', '));
      const labels = this.labelMentions(question);
      const rows = this.rows(series, labels.length ? labels : null);
      const shown = rows.slice(0, 50);
      let answer = `Original source values for ${series}: ` + shown.map((r) => `${r.label} ${fmt(r.value)}`).join('; ');
      if (rows.length > shown.length) answer += `. ${rows.length - shown.length} more values not spoken.`;
      return this.result(answer, rows);
    }

    extrema(question) {
      const series = this.seriesChoice(question);
      if (!series) return this.result('Please specify the series name to inspect the maximum or minimum. Available series: ' + Object.keys(this.series).join(', ') + '.');
      const vals = this.series[series];
      const mx = Math.max(...vals), mn = Math.min(...vals);
      const maxL = this.labels.filter((_, i) => vals[i] === mx), minL = this.labels.filter((_, i) => vals[i] === mn);
      return this.result(`For ${series}, maximum is ${fmt(mx)} at ${maxL.join(', ')}; minimum is ${fmt(mn)} at ${minL.join(', ')}.`,
        this.rows(series, [...maxL, ...minL]));
    }

    correctedDescription() {
      const sentences = [];
      for (const [name, vals] of Object.entries(this.series)) {
        const first = vals[0], last = vals[vals.length - 1];
        const change = last > first ? 'increased' : last < first ? 'decreased' : 'did not change overall';
        const mx = Math.max(...vals), mn = Math.min(...vals);
        const peak = this.labels.filter((_, i) => vals[i] === mx).join(', ');
        const lowest = this.labels.filter((_, i) => vals[i] === mn).join(', ');
        sentences.push(`${name} ${change} overall from ${fmt(first)} in ${this.labels[0]} to ${fmt(last)} in ${this.labels[this.labels.length - 1]}. ` +
          `Maximum: ${fmt(mx)} at ${peak}. Minimum: ${fmt(mn)} at ${lowest}.`);
      }
      let prefix = 'Suggested data-grounded summary (not the original description): ';
      if (this.unit) prefix += `Unit: ${this.unit}. `;
      return this.result(prefix + sentences.join(' '));
    }

    ask(question) {
      const q = String(question || '').toLowerCase().trim();
      if (!q) return this.result("Please enter a question, or type 'help' for examples.");
      if (q === 'help' || q === '?') {
        return this.result('Try: summary; why 1; show evidence; inspect 2; show original values for ' +
          Object.keys(this.series)[0] + '; compare ' + this.labels[0] + ' and ' + (this.labels[1] || this.labels[0]) +
          '; what is the maximum?; corrected description.');
      }
      if (/\b(summary|all findings|list findings|report|status)\b/.test(q)) return this.summary();
      const id = q.match(/\b(?:finding|issue|item|claim|why|inspect|explain)\s*#?(\d+)\b/);
      if (id) return this.inspect(Number(id[1]));
      if (/\b(compare|difference|versus|vs)\b/.test(q)) return this.compare(q);
      if (/\b(corrected|correction|correct|rewrite|suggested description|alternative description)\b/.test(q)) return this.correctedDescription();
      if (/\b(maximum|minimum|highest|lowest)\b/.test(q)) return this.extrema(q);
      if (/\b(why|explain|wrong|contradict|missing|discrepancy)\b/.test(q)) {
        const match = this.findByKind(q);
        return match ? this.inspect(match.id) : this.inspect();
      }
      if (/\b(evidence|inspect|source|original|values|data point|data points)\b/.test(q)) {
        if (this.seriesIn(q) || this.labelMentions(q).length) return this.sourceValues(q);
        return this.inspect();
      }
      if (/\b(trend|increase|decrease)\b/.test(q)) {
        const match = this.findByKind(q);
        return match ? this.inspect(match.id) : this.sourceValues(q);
      }
      return this.result("I can only answer data-grounded questions supported by this prototype. " +
        "Try 'summary', 'why 1', 'show evidence', or 'compare Feb and Mar'.");
    }
  }

  return { DEFAULT_UNIT, load, facts, check, report, fmt, EvidenceAgent, STATUS_LABEL };
});
