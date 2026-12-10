// Inline checker.js into app.html to make the page, and copy pdf.js next to it: node build.js
// The page is dist/index.html. dist/vendor/ holds pdf.js (Apache-2.0), used only to read PDF pages.
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');
const checker = fs.readFileSync(path.join(__dirname, 'checker.js'), 'utf8');
if (checker.includes('</script')) throw new Error('checker.js must not contain a closing script tag');
const dist = path.join(__dirname, 'dist');
fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), app.replace('/*CHECKER*/', () => checker));
for (const f of fs.readdirSync(path.join(__dirname, 'vendor'))) {
  fs.copyFileSync(path.join(__dirname, 'vendor', f), path.join(dist, 'vendor', f));
}
console.log('wrote dist/index.html and dist/vendor/');
