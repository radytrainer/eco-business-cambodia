/**
 * Turns the API's sanitised article HTML into plain text blocks for native rendering.
 * (The API already strips scripts/attributes; this only flattens structure.)
 */
export type TableRow = { header: boolean; cells: string[] };
export type TableBlock = { kind: 'table'; rows: TableRow[] };
export type TextBlock = { kind: 'h' | 'p' | 'li'; text: string };
export type Block = TextBlock | TableBlock;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+|#39);/gi, (m, e: string) => {
    if (ENTITIES[e]) return ENTITIES[e];
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return m;
  });

const MAX_COLUMNS = 30; // guards against absurd colspan values

/** Rows of equal length; a merged cell keeps its text in the first position and leaves the rest empty. */
function tableRows(html: string): TableRow[] {
  const grid: string[][] = [];
  const headers: boolean[] = [];
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<(t[hd])\b([^>]*)>([\s\S]*?)<\/\1>/gi)]);
  rows.forEach((cells, y) => {
    grid[y] ??= [];
    headers[y] = cells.length > 0 && cells.every((c) => c[1].toLowerCase() === 'th');
    let x = 0;
    for (const [, , attrs, inner] of cells) {
      while (grid[y][x] !== undefined) x++;
      if (x >= MAX_COLUMNS) break;
      const span = (name: string) => Math.max(1, Number(new RegExp(`\\b${name}="(\\d+)"`, 'i').exec(attrs)?.[1] ?? 1));
      const right = Math.min(x + span('colspan'), MAX_COLUMNS);
      const bottom = Math.min(y + span('rowspan'), rows.length);
      for (let yy = y; yy < bottom; yy++) for (let xx = x; xx < right; xx++) (grid[yy] ??= [])[xx] = '';
      grid[y][x] = decode(inner.replace(/<br\s*\/?>|<\/(?:p|li|h[1-6]|blockquote)>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
      x = right;
    }
  });
  const width = Math.max(0, ...grid.map((r) => r.length));
  return grid
    .map((r, y) => ({ header: headers[y], cells: Array.from({ length: width }, (_, x) => r[x] ?? '') }))
    .filter((r) => r.cells.some(Boolean));
}

export function htmlToBlocks(html: string): Block[] {
  const out: Block[] = [];
  const re = /<(table|h[1-6]|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1].toLowerCase() === 'table') {
      const rows = tableRows(m[2]);
      if (rows.length) out.push({ kind: 'table', rows });
      continue;
    }
    const text = decode(m[2].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').trim();
    if (!text) continue;
    const tag = m[1].toLowerCase();
    out.push({ kind: tag[0] === 'h' ? 'h' : tag === 'li' ? 'li' : 'p', text });
  }
  if (!out.length) {
    const text = decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (text) out.push({ kind: 'p', text });
  }
  return out;
}
