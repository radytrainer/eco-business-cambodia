const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd(), require('path').resolve(__dirname, '../../apps/web')] }));
const fs = require('fs');
const dir = require('path').resolve(process.env.SNAPSHOT_DIR || 'data/legacy-snapshot') + '/pages/';
fs.mkdirSync(dir, { recursive: true });
const paths = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--disable-dev-shm-usage'] });
  for (const path of paths) {
    const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
    const data = [];
    p.on('response', async (r) => {
      const u = r.url(); const ct = r.headers()['content-type'] || '';
      if (ct.includes('json') && !u.includes('manifest') && !u.includes('google')) { try { data.push({ url: u, post: r.request().postData(), body: await r.json() }); } catch {} }
    });
    await p.goto('https://www.eco-business-cambodia.com/' + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(10000);
    for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 3000); await p.waitForTimeout(700); }
    const name = (path || 'home').replace(/[^a-z0-9-]/gi, '_');
    const links = await p.$$eval('a[href]', (as) => [...new Set(as.map((a) => a.href + ' | ' + a.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)))]);
    const text = await p.evaluate(() => document.body.innerText);
    fs.writeFileSync(dir + name + '.links.txt', links.join('\n'));
    fs.writeFileSync(dir + name + '.txt', text);
    fs.writeFileSync(dir + name + '.data.json', JSON.stringify(data, null, 1));
    console.log(`== ${path}: ${links.length} links, ${text.length} chars text, ${data.length} json`);
    data.forEach((d) => console.log('   json', d.url.slice(0, 120), d.post ? 'POST ' + d.post.slice(0, 160) : ''));
    await p.close();
  }
  await b.close();
})();
