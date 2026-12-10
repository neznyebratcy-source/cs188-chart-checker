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

// "Try the extension" page for GitHub Pages: the extension's demo article and its real side panel
// (extension/panel.*) in a frame beside it, so it can be tried in any browser without installing.
{
  const root = path.join(__dirname, '..');
  const out = path.join(root, 'docs', 'try-extension');
  fs.mkdirSync(path.join(out, 'panel'), { recursive: true });
  for (const f of ['panel.html', 'panel.js', 'checker.js', 'scan.js']) {
    fs.copyFileSync(path.join(root, 'extension', f), path.join(out, 'panel', f));
  }
  const demo = fs.readFileSync(path.join(root, 'extension', 'demo', 'demo.html'), 'utf8');
  const body = demo.slice(demo.indexOf('>', demo.indexOf('<body')) + 1, demo.indexOf('</body>'))
    .replace(/<h1>[\s\S]*?<\/h1>/, '').replace(/<h2>/g, '<h3>').replace(/<\/h2>/g, '</h3>');
  const style = (demo.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
  fs.writeFileSync(path.join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Try the Blindata extension</title>
<style>${style}
  body {max-width: none; margin: 0; padding: 0}
  .intro {max-width: 60rem; margin: 1.5rem auto 0; padding: 0 1rem}
  .intro a {color: #1249a6}
  .layout {display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 420px); gap: 1rem; padding: 0 1rem 1rem}
  article {max-width: 48rem}
  aside iframe {width: 100%; height: calc(100vh - 2rem); position: sticky; top: 1rem; border: 2px solid #202020; border-radius: .25rem}
  a:focus-visible, iframe:focus-visible {outline: 4px solid #f39c12; outline-offset: 2px}
  @media (max-width: 800px) {.layout {grid-template-columns: 1fr} aside iframe {position: static; height: 90vh}}
</style>
</head>
<body>
<div class="intro">
  <h1>Try the Blindata browser extension</h1>
  <p>This page shows the Blindata extension without installing it. It has two parts: first an article with four sample charts, then the Blindata panel, the same panel the real extension opens beside any web page in Chrome with Alt+Shift+B.</p>
  <p>To try it: <a href="#panel-frame">go to the Blindata panel</a>, press <strong>Scan this page</strong>, then press <strong>Check chart</strong> for any chart. The panel checks the chart's description against its data on this page.</p>
</div>
<div class="layout">
  <article aria-labelledby="article-title">
    <h2 id="article-title">Sample article with charts</h2>
${body}
  </article>
  <aside aria-labelledby="panel-title">
    <h2 id="panel-title" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Blindata panel</h2>
    <iframe id="panel-frame" src="panel/panel.html" title="Blindata extension panel" tabindex="0"></iframe>
  </aside>
</div>
</body>
</html>
`);
  console.log('wrote docs/try-extension/index.html');
}
