// מצייר את אייקוני מסך הבית מתוך app/icons/app-icon.svg (בסגנון המותג MAOR BELL).
// הרצה: node make_app_icons.js (צריך Playwright עם Chromium)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'app', 'icons');
const svg = fs.readFileSync(path.join(dir, 'app-icon.svg'), 'utf8');
// ריבוע מלא (בלי פינות שקופות): לאייפון ול-maskable, שהמערכת מעגלת בעצמה
const full = svg.replace(/<rect width="300" height="300" rx="64"/, '<rect width="300" height="300"');
// maskable: התוכן מוקטן לאזור הבטוח (80% מרכזי)
const mask = full.replace(/(<rect width="300" height="300" fill="#0E2238"\/>)([\s\S]*)<\/svg>/, '$1<g transform="translate(30 30) scale(.8)">$2</g></svg>');
const jobs = [['icon-192.png', 192, svg], ['icon-512.png', 512, svg], ['apple-touch-icon.png', 180, full], ['icon-maskable-512.png', 512, mask]];
(async () => {
  const b = await chromium.launch();
  for (const [name, size, src] of jobs) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
    await p.screenshot({ path: path.join(dir, name), omitBackground: true });
    await p.close();
  }
  await b.close();
  console.log('icons written');
})();
