const fs = require('fs'); const path = require('path');
const D = require('path').resolve(process.env.SNAPSHOT_DIR || 'data/legacy-snapshot') + '/';
fs.mkdirSync(D + 'media', { recursive: true });
const files = ['business-details.json', 'eco-businesses-f-b.json', 'eco-businesses-accom.json', 'eco-businesses.json', 'articles.json', 'videos.json', 'infographics.json', 'eco-organisations.json', 'diy.json', 'recyclers.json', 'repair-shops.json'];
const jobs = new Map();
const add = (rec, field, i, url, filename) => { const ext = (path.extname(filename || '') || '.jpg').toLowerCase().slice(0, 6); const key = `${rec}__${field.replace(/[^a-z0-9]/gi, '_')}__${i}${ext}`; if (!jobs.has(key)) jobs.set(key, { url, filename, rec, field }); };
for (const f of files) {
  const raw = JSON.parse(fs.readFileSync(D + 'raw/' + f));
  const recs = Array.isArray(raw) ? raw : Object.values(raw);
  for (const r of recs) for (const [field, v] of Object.entries(r.fields || {})) {
    if (typeof v === 'string') { let i = 0; for (const m of v.matchAll(/([^,()]+?)\s*\((https:\/\/v5\.airtableusercontent\.com[^)\s]+)\)/g)) add(r.id, field, i++, m[2], m[1].trim()); }
    else if (Array.isArray(v)) v.forEach((a, i) => { if (a && typeof a === 'object' && typeof a.url === 'string' && a.url.includes('airtableusercontent')) add(r.id, field, i, a.thumbnails?.large?.url && a.width > 2000 ? a.thumbnails.large.url : a.url, a.filename); });
  }
}
console.log('images to fetch', jobs.size);
(async () => {
  const list = [...jobs.entries()]; const manifest = {}; let ok = 0, fail = 0;
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async ([key, j]) => {
      if (fs.existsSync(D + 'media/' + key)) { manifest[key] = j; ok++; return; }
      try { const r = await fetch(j.url); if (!r.ok) throw new Error(r.status); fs.writeFileSync(D + 'media/' + key, Buffer.from(await r.arrayBuffer())); manifest[key] = { ...j, type: r.headers.get('content-type') }; ok++; }
      catch (e) { fail++; manifest[key] = { ...j, error: String(e) }; }
    }));
  }
  fs.writeFileSync(D + 'raw/media-manifest.json', JSON.stringify(manifest, null, 1));
  console.log('done ok', ok, 'fail', fail);
})();
