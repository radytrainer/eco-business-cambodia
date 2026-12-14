// Resolves Google Maps short links in the snapshot to coordinates (one request per link, slow on purpose).
const fs = require('fs'); const path = require('path');
const D = path.resolve(process.env.SNAPSHOT_DIR || 'data/legacy-snapshot') + '/raw/';
const out = fs.existsSync(D + 'resolved-links.json') ? JSON.parse(fs.readFileSync(D + 'resolved-links.json')) : {};
const links = new Set();
for (const r of Object.values(JSON.parse(fs.readFileSync(D + 'business-details.json')))) if (r.fields['new GM link']) links.add(r.fields['new GM link'].trim());
for (const r of JSON.parse(fs.readFileSync(D + 'repair-shops.json'))) if (r.fields['Maps Link']) links.add(r.fields['Maps Link'].trim());
const parse = (u) => { const m = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/); return m ? { lat: +m[1], lng: +m[2] } : null; };
(async () => {
  for (const l of links) {
    if (out[l]) continue;
    let u = l;
    try { for (let i = 0; i < 5; i++) { const r = await fetch(u, { redirect: 'manual' }); const loc = r.headers.get('location'); if (!loc) break; u = new URL(loc, u).toString(); if (parse(u)) break; } } catch {}
    out[l] = { final: u.slice(0, 300), ...(parse(u) || {}) };
    await new Promise((r) => setTimeout(r, 250));
  }
  fs.writeFileSync(D + 'resolved-links.json', JSON.stringify(out, null, 1));
  console.log('links', links.size, 'with coords', Object.values(out).filter((x) => x.lat).length);
})();
