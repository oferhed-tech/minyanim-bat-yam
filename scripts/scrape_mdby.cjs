const { chromium } = require('playwright'); const fs = require('fs');
const P = ['synagogues', 'mikve', 'kashrut/businesses', 'info/mikve', 'info/lessons-men', 'info/lessons-women', 'info/gmahim', 'info/kolelim', 'eruvin', 'contact', 'stam', 'marriage', 'avlut'];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ locale: 'he-IL', viewport: { width: 1280, height: 900 } });
  const out = {};
  for (const path of P) {
    await p.goto('https://www.mdby.org.il/' + path, { waitUntil: 'networkidle', timeout: 60000 }); await p.waitForTimeout(1200);
    out[path] = await p.evaluate(() => {
      const main = document.querySelector('main') || document.body;
      const blocks = []; let ctx = [];
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
      let n;
      while ((n = walker.nextNode())) {
        if (/^H[1-6]$/.test(n.tagName) || n.matches('.title, .card-title, strong.sub, .section-title')) {
          const t = n.innerText.trim(); if (t && t.length < 120) ctx.push({ tag: n.tagName, t });
          if (ctx.length > 6) ctx = ctx.slice(-6);
        }
        if (n.tagName === 'TABLE') {
          const heads = [...n.querySelectorAll('thead th')].map(th => th.innerText.trim());
          const rows = [...n.querySelectorAll('tbody tr')].map(tr => [...tr.children].map((td, i) => [td.getAttribute('data-label') || heads[i] || ('c' + i), td.innerText.trim()]));
          // text right before table (address lines etc.)
          let prev = n.previousElementSibling, before = [];
          for (let k = 0; k < 3 && prev; k++) { before.unshift(prev.innerText.trim().slice(0, 200)); prev = prev.previousElementSibling; }
          blocks.push({ ctx: ctx.slice(-3), before, heads, rows });
        }
      }
      return { blocks, text: main.innerText };
    });
    console.log(path, out[path].blocks.length, 'tables', out[path].blocks.reduce((a, x) => a + x.rows.length, 0), 'rows');
  }
  fs.writeFileSync('tables.json', JSON.stringify(out));
  await b.close();
})();
