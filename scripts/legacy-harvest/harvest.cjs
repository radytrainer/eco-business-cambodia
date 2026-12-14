const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd(), require('path').resolve(__dirname, '../../apps/web')] }));
const fs = require('fs');
const D = require('path').resolve(process.env.SNAPSHOT_DIR || 'data/legacy-snapshot') + '/';
const pages = D + 'pages/';
fs.mkdirSync(D + 'raw', { recursive: true });
const lists = ['eco-businesses-f-b', 'eco-businesses-accom', 'eco-businesses', 'articles', 'videos', 'recyclers', 'eco-organisations', 'diy', 'repair-shops', 'eco-events'];
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.goto('https://www.eco-business-cambodia.com/about-us', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(5000);
  for (const name of lists) {
    const cap = JSON.parse(fs.readFileSync(pages + name + '.data.json')).find((x) => x.post);
    if (!cap) { console.log('skip', name); continue; }
    const all = await p.evaluate(async ({ url, post }) => {
      const out = []; let offset = null; let guard = 0;
      do {
        const body = JSON.parse(post);
        if (body.pagingOption) { body.pagingOption.offset = offset; body.pagingOption.count = 50; }
        else { body.page_size = 50; if (offset) body.offset = offset; else delete body.offset; }
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (!r.ok) return { error: r.status + ' ' + (await r.text()).slice(0, 200), out };
        const j = await r.json();
        const recs = j.records || j.items || [];
        out.push(...recs);
        offset = j.items ? (j.complete || out.length >= j.total || recs.length === 0 ? null : String(out.length)) : j.offset || null;
      } while (offset && ++guard < 100);
      return { out };
    }, cap);
    if (all.error) console.log(name, 'ERROR', all.error);
    fs.writeFileSync(D + 'raw/' + name + '.json', JSON.stringify(all.out, null, 1));
    console.log(name, all.out.length);
  }
  // Business detail records (full fields: eco-actions EN/KM, links, photos, locations).
  const ids = [...new Set(['eco-businesses-f-b', 'eco-businesses-accom', 'eco-businesses'].flatMap((n) => JSON.parse(fs.readFileSync(D + 'raw/' + n + '.json')).map((r) => r.id)))];
  const detailUrl = (id) => `https://www.eco-business-cambodia.com/v1/integrations/airtable/b9b0fe57-6106-4ad0-8b0a-ca9a2718ef21/apps50SJ44jGYQWy0/Survey/records/${id}?block_id=aa329973-8fa5-42fc-8955-fee93bfe1b45`;
  const details = {};
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const res = await p.evaluate(async (urls) => Promise.all(urls.map(async (u) => { const r = await fetch(u); return r.ok ? r.json() : { error: r.status }; })), batch.map(detailUrl));
    batch.forEach((id, k) => { details[id] = res[k]; });
    await p.waitForTimeout(400);
  }
  fs.writeFileSync(D + 'raw/business-details.json', JSON.stringify(details, null, 1));
  console.log('details', Object.keys(details).length, 'errors', Object.values(details).filter((d) => d.error).length);
  await b.close();
})();
