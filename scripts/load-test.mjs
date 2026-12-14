/**
 * Small load test for the public API (Phase 8). N concurrent clients call each endpoint for a few
 * seconds; prints requests per second and latency percentiles.
 *
 *   node scripts/load-test.mjs [apiBase] [businessSlug] [concurrency] [seconds]
 *   node scripts/load-test.mjs http://localhost:4000/api/v1 babel-guesthouse-cafe 25 10
 *
 * Against production, run it from another machine and keep it short: the API's per-IP rate limit
 * (120 requests a minute) will answer 429 to a single address, so this script spreads requests over
 * made-up X-Forwarded-For addresses, which only works when the API trusts the proxy in front of it.
 */
const [base = 'http://localhost:4000/api/v1', slug = 'babel-guesthouse-cafe', conc = '25', secs = '10'] = process.argv.slice(2);
const CONC = Number(conc), SECS = Number(secs);
const targets = [
  ['search (no filter)', '/businesses?pageSize=24'],
  ['search (text)', '/businesses?q=cafe&pageSize=24'],
  ['search (near me 5 km)', '/businesses?lat=11.556&lng=104.928&radiusKm=5&sort=distance&pageSize=24'],
  ['map pins (all Cambodia)', '/businesses/map?bbox=102.3,9.5,107.7,14.8&zoom=7'],
  ['map pins (Phnom Penh)', '/businesses/map?bbox=104.85,11.5,104.98,11.62&zoom=14'],
  ['business page', `/businesses/${slug}`],
  ['categories', '/categories'],
  ['articles list', '/articles?pageSize=12'],
];
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
for (const [name, path] of targets) {
  const lat = [];
  let errors = 0;
  const end = Date.now() + SECS * 1000;
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (Date.now() < end) {
      const t = performance.now();
      try {
        const r = await fetch(base + path, { headers: { 'X-Forwarded-For': ip() } });
        await r.arrayBuffer();
        if (r.status >= 400) errors++;
      } catch { errors++; }
      lat.push(performance.now() - t);
    }
  }));
  lat.sort((a, b) => a - b);
  console.log(`${name.padEnd(26)} ${String(Math.round(lat.length / SECS)).padStart(5)} req/s  p50 ${pct(lat, 0.5).toFixed(0).padStart(4)} ms  p95 ${pct(lat, 0.95).toFixed(0).padStart(5)} ms  p99 ${pct(lat, 0.99).toFixed(0).padStart(5)} ms  errors ${errors}`);
}
