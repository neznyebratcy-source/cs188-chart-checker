// Inline checker.js into app.html to make one self-contained page: node build.js
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, 'app.html'), 'utf8');
const checker = fs.readFileSync(path.join(__dirname, 'checker.js'), 'utf8');
if (checker.includes('</script')) throw new Error('checker.js must not contain a closing script tag');
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), app.replace('/*CHECKER*/', () => checker));
console.log('wrote dist/index.html');