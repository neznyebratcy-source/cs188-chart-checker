// Port of test_checker.py (and key agent tests) against checker.js. Run: node test.js
const B = require('./checker.js');
const fs = require('fs');
const path = require('path');
const EX = path.join(__dirname, '..', 'examples');

let failures = 0, passes = 0;
function ok(cond, msg, detail) {
  if (cond) passes++;
  else { failures++; console.log('FAIL:', msg, detail ? JSON.stringify(detail, null, 1) : ''); }
}
const LABELS = ['Jan', 'Feb', 'Mar', 'Apr'];
const SERIES = { sales: [100, 120, 90, 150] };
function checkText(text, { labels = LABELS, series = SERIES } = {}) {
  return B.check(text, labels, series, B.facts(labels, series), 'units');
}
function assertFinding(text, status, prefix, opts) {
  const r = checkText(text, opts);
  ok(r[status].some((s) => s.startsWith(prefix + ':')), `${text} -> ${status} ${prefix}`, r);
  const opposite = status === 'verified' ? 'contradicted' : 'verified';
  ok(!r[opposite].some((s) => s.startsWith(prefix + ':')), `${text} -> not ${opposite} ${prefix}`, r);
  return r;
}

// lowest wording
for (const w of ['Sales is the lowest in March.', 'Sales were lowest during Mar.',
  'Sales reached their minimum in March.', 'Sales hit a low in March.', 'Sales bottomed out in March.',
  'Sales reached a trough in March.', 'March has the smallest sales.', 'The minimum for sales occurs in March.',
  'Sales has its fewest units in March.', 'Sales min is in March.']) assertFinding(w, 'verified', 'Minimum');

let r = assertFinding('Sales is the lowest in March.', 'contradicted', 'Minimum', { series: { sales: [10, 14, 18, 27] } });
ok(r.contradicted.join('\n').includes('10 at Jan'), 'explains actual minimum category');

for (const w of ['Sales is highest in April.', 'Sales peaked in Apr.', 'Sales reaches its maximum in April.',
  'Sales hit a high in April.', 'Sales reaches the top value in April.', 'Sales has the largest value in April.',
  'The greatest sales occur in April.', 'Sales max is in April.', 'Sales reached a record high in April.',
  'Sales reached their high point in April.']) assertFinding(w, 'verified', 'Peak');
assertFinding('Sales is highest in March.', 'contradicted', 'Peak');

const tie = { series: { sales: [90, 120, 90, 150] } };
for (const t of ['Sales is lowest in January.', 'Sales is lowest in March.', 'Sales is lowest in January and March.'])
  assertFinding(t, 'verified', 'Minimum', tie);
assertFinding('Sales has its only minimum in January.', 'contradicted', 'Minimum', tie);
assertFinding('Sales is lowest in January and February.', 'contradicted', 'Minimum', tie);

assertFinding('Sales is not lowest in January.', 'verified', 'Minimum');
assertFinding('Sales is not lowest in March.', 'contradicted', 'Minimum');
assertFinding('Sales did not peak in March.', 'verified', 'Peak');
assertFinding('The sales peak is not in April.', 'contradicted', 'Peak');

assertFinding('Sales is lowest in MARCH.', 'verified', 'Minimum', { labels: ['January', 'February', 'March', 'April'] });
assertFinding('Sales is lowest in Sept.', 'verified', 'Minimum', { labels: ['Jun', 'Jul', 'September', 'Oct'] });
assertFinding('Sales is lowest at New York.', 'verified', 'Minimum', { labels: ['Boston', 'Chicago', 'New York', 'Los Angeles'] });
assertFinding('Sales is lowest in Q3.', 'verified', 'Minimum', { labels: ['Q1', 'Q2', 'Q3', 'Q4'] });

assertFinding('Sales is lowest in March at 100.', 'contradicted', 'Minimum');
assertFinding('Sales has a minimum of 90.', 'verified', 'Minimum');
assertFinding('Sales has a maximum of 120.', 'contradicted', 'Peak');
assertFinding('Sales has a minimum of -1,200.5 in March.', 'verified', 'Minimum', { series: { sales: [100, 120, -1200.5, 150] } });

r = checkText('Sales is lowest in March, while costs are highest in February.', { series: { sales: [100, 120, 90, 150], costs: [10, 50, 20, 30] } });
ok(r.verified.length === 2 && !r.contradicted.length, 'subjects do not bleed (while)', r);
r = checkText('Sales is highest in April and lowest in March.');
ok(r.verified.length === 2, 'two extrema one subject', r);
r = checkText('Sales and costs are lowest in March.', { series: { sales: [100, 120, 90, 150], costs: [10, 50, 2, 30] } });
ok(r.verified.length === 2 && !r.contradicted.length, 'shared subject', r);

r = checkText('Wholesale is lowest in March.', { series: { sale: [1, 2, 3, 4] } });
ok(!r.verified.length && !r.contradicted.length && r.missing.length === 1, 'literal whole series names', r);
assertFinding('Net sales (USD) is lowest in March.', 'verified', 'Minimum', { series: { 'net sales (usd)': [100, 120, 90, 150] } });

for (const t of ['Sales is lowest in December.', 'Sales is lowest.', 'Sales is lowest in March or April.', 'Sales had the highest increase in March.']) {
  r = checkText(t);
  ok(r.unverifiable.length && !r.verified.length && !r.contradicted.length, 'unresolved: ' + t, r);
}
for (const t of ['Sales will be lowest in March.', 'Sales might be highest in April.', 'If sales is lowest in March, something changes.']) {
  r = checkText(t);
  ok(r.unverifiable.length && !r.verified.length && !r.contradicted.length, 'prediction: ' + t, r);
}
for (const w of ['increased', 'rose', 'grew', 'climbed', 'went up', 'is rising', 'shows an upward trend', 'has been growing'])
  assertFinding(`Sales ${w} overall.`, 'verified', 'Trend');
for (const w of ['decreased', 'fell', 'declined', 'dropped', 'shrank', 'went down', 'is falling'])
  assertFinding(`Sales ${w} overall.`, 'contradicted', 'Trend');

assertFinding('Sales increased continuously.', 'contradicted', 'Trend');
assertFinding('Sales rose steadily.', 'contradicted', 'Trend');
assertFinding('Sales increased every month.', 'contradicted', 'Trend');
assertFinding('Sales increased continuously.', 'verified', 'Trend', { series: { sales: [1, 2, 3, 4] } });
assertFinding('Sales dropped consistently.', 'verified', 'Trend', { series: { sales: [4, 3, 2, 1] } });

assertFinding('Sales decreased from February to March.', 'verified', 'Trend');
assertFinding('Sales increased between February and March.', 'contradicted', 'Trend');
assertFinding('Sales dipped in March.', 'verified', 'Trend');
assertFinding('Sales did not decrease overall.', 'verified', 'Trend');
assertFinding('Sales did not increase overall.', 'contradicted', 'Trend');
assertFinding('Sales did not increase continuously.', 'verified', 'Trend');

for (const w of ['remained stable', 'stayed flat', 'was constant', 'did not change', 'remained the same'])
  assertFinding(`Sales ${w}.`, 'verified', 'Trend', { series: { sales: [2, 2, 2, 2] } });
assertFinding('Sales remained stable.', 'contradicted', 'Trend', { series: { sales: [2, 3, 1, 2] } });
assertFinding('Sales was unchanged overall.', 'verified', 'Trend', { series: { sales: [2, 3, 1, 2] } });
assertFinding('Sales is not stable.', 'verified', 'Trend');

const out = B.report('chart.txt', { verified: ['Trend matches the data.'], contradicted: ['Peak conflicts with the data.'],
  unverifiable: ['The data cannot assess the prediction.'], missing: ['The series may be missing from the description.'],
  number_notes: ['The number 90 appears in the source values.'] });
ok(out.includes('Consistent details: 1; conflicting details: 1') && !out.includes('verified') && !out.includes('contradicted'), 'report framing', out);

r = checkText('Sales is 10 in February.', { labels: ['Jan', 'Feb', 'Mar'], series: { sales: [10, 20, 30] } });
ok(!r.verified.length && !r.contradicted.length && !r.unverifiable.length && r.number_notes.some((s) => s.includes('number 10 appears among the source values')), 'number presence', r);
r = checkText('Sales is 99 in February.', { labels: ['Jan', 'Feb', 'Mar'], series: { sales: [10, 20, 30] } });
ok(r.number_notes.some((s) => s.includes('number 99 was not found among the source values')), 'number absence', r);

// Original examples, every format gives identical buckets
const correctText = fs.readFileSync(path.join(EX, 'chart1_description_correct.txt'), 'utf8');
const wrongText = fs.readFileSync(path.join(EX, 'chart1_description_wrong.txt'), 'utf8');
const files = [['chart1_data.csv', 'csv'], ['chart1_data.tsv', 'tsv'], ['chart1_data_pasted_tabs.txt', 'txt'],
  ['chart1_data_pasted_aligned.txt', 'txt'], ['chart1_data_labels.json', 'json'], ['chart1_data_rows.json', 'json'], ['chart1_vegalite.json', 'json']];
let baseline = null;
for (const [file, format] of files) {
  const d = B.load(fs.readFileSync(path.join(EX, file), 'utf8'), format);
  const f = B.facts(d.labels, d.series);
  const correct = B.check(correctText, d.labels, d.series, f, d.unit || 'units');
  const wrong = B.check(wrongText, d.labels, d.series, f, d.unit || 'units');
  ok(!correct.contradicted.length && !correct.missing.length && !correct.unverifiable.length && correct.number_notes.length === 5, file + ' correct example', correct);
  ok(wrong.contradicted.length === 3 && wrong.unverifiable.length === 1 && wrong.number_notes.length === 4, file + ' wrong example', wrong);
  const key = JSON.stringify([correct, wrong]);
  if (baseline === null) baseline = key; else ok(key === baseline, file + ' matches CSV report');
}

// Agent
const agent = new B.EvidenceAgent(LABELS, { sales: [10, 14, 18, 27] }, null, 'Sales is lowest in March.',
  checkText('Sales is lowest in March.', { series: { sales: [10, 14, 18, 27] } }));
const bad = agent.findings.find((x) => x.status === 'contradicted');
ok(bad && bad.kind === 'minimum', 'agent minimum kind', agent.findings);
ok(agent.inspect(bad.id).answer.includes('Source minimum for sales: 10 at Jan.'), 'agent minimum evidence');

const web = B.EvidenceAgent.fromText('Month,Sales\nJan,100\nFeb,120\nMar,90\nApr,150', 'csv', 'Sales peak in March. Sales rise overall.');
ok(web.buckets.contradicted.length === 1 && web.buckets.verified.length === 1, 'README example buckets', web.buckets);
const cmp = web.ask('compare sales February and March');
ok(cmp.answer.includes('120') && cmp.answer.includes('90') && cmp.answer.includes('-30') && cmp.answer.includes('-25.0%') && cmp.evidence.length === 2, 'README compare', cmp);
ok(web.ask('why 1').finding.id === 1, 'why 1');
ok(web.ask('corrected description').answer.startsWith('Suggested data-grounded summary'), 'suggestion label');
ok(web.ask('maximum sales').answer.includes('150 at Apr'), 'maximum');
ok(web.ask('inspect 99').answer.includes('does not exist'), 'no fabricated finding');

let threw = false;
try { B.load('Month,Sales\nJan,abc', 'csv'); } catch (e) { threw = true; }
ok(threw, 'invalid number rejected');
ok(B.fmt(27) === '27' && B.fmt(-1200.5) === '-1200.5' && B.fmt(0.5) === '0.5' && B.fmt(1234567) === '1.23457e+06', 'fmt g');

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);

