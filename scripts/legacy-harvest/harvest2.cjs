const { chromium } = require(require.resolve('@playwright/test', { paths: [process.cwd(), require('path').resolve(__dirname, '../../apps/web')] }));
const fs = require('fs');
const D = require('path').resolve(process.env.SNAPSHOT_DIR || 'data/legacy-snapshot') + '/';
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--disable-dev-shm-usage'] });
  const p = await b.newPage();
  let pageId = null;
  p.on('request', async (r) => { if (r.url().includes('/v1/')) { const h = await r.allHeaders(); if (h['softr-page-id']) pageId = h['softr-page-id']; } });
  // Videos: replay from the videos page itself.
  await p.goto('https://www.eco-business-cambodia.com/videos', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  const cap = JSON.parse(fs.readFileSync(D + 'pages/videos.data.json')).find((x) => x.post);
  const vids = await p.evaluate(async ({ url, post, pageId }) => {
    const out = []; let offset; let g = 0;
    do { const body = JSON.parse(post); body.page_size = 50; if (offset) body.offset = offset;
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'softr-page-id': pageId, 'x-requested-with': 'XMLHttpRequest' }, body: JSON.stringify(body) });
      if (!r.ok) return { error: r.status + (await r.text()).slice(0, 200), out };
      const j = await r.json(); out.push(...j.records); offset = j.offset; } while (offset && ++g < 50);
    return { out };
  }, { ...cap, pageId });
  console.log('videos', vids.out.length, vids.error || '');
  fs.writeFileSync(D + 'raw/videos.json', JSON.stringify(vids.out, null, 1));
  // Details: from a detail page, so the block is in context.
  const ids = [...new Set(['eco-businesses-f-b', 'eco-businesses-accom', 'eco-businesses'].flatMap((n) => JSON.parse(fs.readFileSync(D + 'raw/' + n + '.json')).map((r) => r.id)))];
  await p.goto('https://www.eco-business-cambodia.com/item-detail-businesses?recordId=' + ids[0], { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  console.log('detail page id', pageId);
  const url = (id) => `https://www.eco-business-cambodia.com/v1/integrations/airtable/b9b0fe57-6106-4ad0-8b0a-ca9a2718ef21/apps50SJ44jGYQWy0/Survey/records/${id}?block_id=aa329973-8fa5-42fc-8955-fee93bfe1b45`;
  const details = {};
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    const res = await p.evaluate(async ({ urls, pageId }) => Promise.all(urls.map(async (u) => { const r = await fetch(u, { headers: { 'softr-page-id': pageId, 'x-requested-with': 'XMLHttpRequest', 'content-type': 'application/json; charset=utf-8' } }); return r.ok ? r.json() : { error: r.status + ' ' + (await r.text()).slice(0, 150) }; })), { urls: batch.map(url), pageId });
    batch.forEach((id, k) => { details[id] = res[k]; });
    if (i === 0) console.log('first', JSON.stringify(res[0]).slice(0, 200));
    await p.waitForTimeout(300);
  }
  fs.writeFileSync(D + 'raw/business-details.json', JSON.stringify(details, null, 1));
  console.log('details', Object.keys(details).length, 'errors', Object.values(details).filter((d) => d.error).length);
  await b.close();
})();
