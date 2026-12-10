// Inline checker.js into app.html to make the page, and copy pdf.js next to it: node build.js
// Writes the page twice: dist/index.html (local testing, ignored by git) and
// ../docs/app/index.html (published by GitHub Pages at /blindata/app/, no account needed).
// vendor/ holds pdf.js (Apache-2.0), used only to read PDF pages.
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');
const checker = fs.readFileSync(path.join(__dirname, 'checker.js'), 'utf8');
if (checker.includes('</script')) throw new Error('checker.js must not contain a closing script tag');
const page = app.replace('/*CHECKER*/', () => checker);
for (const out of [path.join(__dirname, 'dist'), path.join(__dirname, '..', 'docs', 'app')]) {
  fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), page);
  for (const f of fs.readdirSync(path.join(__dirname, 'vendor'))) {
    fs.copyFileSync(path.join(__dirname, 'vendor', f), path.join(out, 'vendor', f));
  }
  console.log('wrote', path.relative(path.join(__dirname, '..'), path.join(out, 'index.html')));
}
