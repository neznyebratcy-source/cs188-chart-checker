'use strict';
const sample = [
  {month: 'January', sales: 100},
  {month: 'February', sales: 120},
  {month: 'March', sales: 90},
  {month: 'April', sales: 150},
];
const claims = {
  peak: {text: 'Sales peak in March.', kind: 'max', month: 'March'},
  minimum: {text: 'Sales is the lowest in March.', kind: 'min', month: 'March'},
  trend: {text: 'Sales increased continuously.', kind: 'continuous'},
};
function evaluateClaim(claim, rows) {
  if (claim.kind === 'continuous') {
    const drop = rows.findIndex((row, i) => i > 0 && row.sales <= rows[i - 1].sales);
    return {verified: drop === -1, explanation: drop === -1
      ? 'Every adjacent value increased.'
      : `${rows[drop - 1].month} has ${rows[drop - 1].sales} sales; ${rows[drop].month} has ${rows[drop].sales}. That interval did not increase, even though sales rose overall.`};
  }
  const extreme = (claim.kind === 'max' ? Math.max : Math.min)(...rows.map(row => row.sales));
  const actual = rows.filter(row => row.sales === extreme).map(row => row.month).join(', ');
  const claimed = rows.find(row => row.month === claim.month);
  return {verified: claimed.sales === extreme,
    explanation: `${claim.month} has ${claimed.sales} sales. The ${claim.kind === 'max' ? 'highest' : 'lowest'} value is ${extreme} in ${actual}.`};
}
function selectClaim(key) {
  const claim = claims[key];
  const result = evaluateClaim(claim, sample);
  document.getElementById('demo-quote').textContent = `“${claim.text}”`;
  const verdict = document.getElementById('demo-verdict');
  verdict.textContent = result.verified ? 'Verified' : 'Contradicted';
  verdict.className = `verdict ${result.verified ? 'verified' : 'conflict'}`;
  document.getElementById('demo-explanation').textContent = result.explanation;
  document.querySelectorAll('[data-claim]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.claim === key));
  });
}
document.querySelectorAll('[data-claim]').forEach(button => {
  button.addEventListener('click', () => selectClaim(button.dataset.claim));
});
selectClaim('peak');
